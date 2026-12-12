import assert from "node:assert/strict";
import { test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import {
	ToolExecutionComponent,
	createBashToolDefinition,
	createEditToolDefinition,
	createReadToolDefinition,
	initTheme,
} from "@earendil-works/pi-coding-agent";
import extension from "../dist/index.js";

initTheme("dark", false);

function makeResolver() {
	let resolver;
	const calls = [];
	const pi = new Proxy({
		registerToolRenderer(fn) {
			calls.push("registerToolRenderer");
			resolver = fn;
		},
		registerTool() {
			calls.push("registerTool");
		},
		getFlag() { return undefined; },
		getAllTools() { return []; },
		getAllCommands() { return []; },
	}, { get(target, prop) { return prop in target ? target[prop] : () => undefined; } });
	extension(pi);
	assert.ok(resolver, "extension must register a tool renderer");
	return { resolver, calls };
}

const { resolver, calls } = makeResolver();
const ui = { requestRender() {} };
const cwd = process.cwd();

function render(toolName, args, result, { base, expanded = false, error = false, width = 78 } = {}) {
	const definition = resolver(toolName, () => base);
	return renderWith(toolName, args, result, { definition, expanded, error, width });
}

function renderWith(toolName, args, result, { definition, expanded = false, error = false, width = 78 } = {}) {
	const component = new ToolExecutionComponent(toolName, `id-${toolName}-${Math.random()}`, args, {}, definition, ui, cwd);
	if (result) {
		component.markExecutionStarted();
		component.setArgsComplete();
		component.updateResult({ ...result, isError: error }, false);
	}
	if (expanded) component.setExpanded(true);
	return component.render(width);
}

const plain = (lines) => lines.map((line) => stripTerminalSequences(line).trim());

test("render-only: never registers or replaces a tool", () => {
	assert.deepEqual(calls, ["registerToolRenderer"]);
});

test("read collapses to one content row with range stats", () => {
	const lines = render("read", { path: "src/auth.ts", offset: 1, limit: 40 }, {
		content: [{ type: "text", text: "src/auth.ts · lines 1-40 of 120\n  1|a1b|import x" }],
		details: {},
	}, { base: createReadToolDefinition(cwd) });
	assert.equal(lines.length, 2, "host spacer + one compact row");
	assert.match(plain(lines)[1], /^▸ read src\/auth\.ts · 1-40\/120$/);
});

test("bash collapses to title plus last output line", () => {
	const lines = render("bash", { command: "pnpm test" }, {
		content: [{ type: "text", text: "Test run started\nall good" }],
	}, { base: createBashToolDefinition(cwd) });
	assert.equal(lines.length, 3);
	assert.match(plain(lines)[1], /^▸ bash pnpm test/);
	assert.match(plain(lines)[2], /^✓ all good$/);
});

test("errors keep title plus first error line", () => {
	const lines = render("read", { path: "src/auth.ts" }, {
		content: [{ type: "text", text: "ENOENT: no such file or directory" }],
	}, { base: createReadToolDefinition(cwd), error: true });
	assert.equal(lines.length, 3);
	assert.match(plain(lines)[1], /^✗ read src\/auth\.ts$/);
	assert.match(plain(lines)[2], /^✗ ENOENT/);
});

test("tool with no renderer never dumps JSON arguments", () => {
	const args = { query: "secret-token", nested: { huge: "x".repeat(200) } };
	const lines = render("mcp/remote_search", args, {
		content: [{ type: "text", text: "{\"rows\":[1,2,3]}" }],
	});
	assert.equal(lines.length, 3);
	assert.doesNotMatch(plain(lines).join("\n"), /x{200}/);
	assert.match(plain(lines)[1], /^▸ mcp\/remote_search secret-token$/);
	assert.match(plain(lines)[2], /^\{"rows":\[1,2,3\]\}$/);
});

test("edit shows added/removed and a diff preview", () => {
	const diff = "@@ -1,1 +1,1 @@\n-a\n+b";
	const lines = render("edit", { path: "src/a.ts", edits: [{ oldText: "a", newText: "b" }] }, {
		content: [{ type: "text", text: "edited src/a.ts (+1 -1)" }],
		details: { diff, firstChangedLine: 1 },
	}, { base: createEditToolDefinition(cwd) });
	assert.equal(lines.length, 3);
	assert.match(plain(lines)[1], /^▸ edit src\/a\.ts · \+1 -1$/);
	assert.match(plain(lines)[2], /^\+b$/);
});

test("expanded read is pixel-identical to native Pi", () => {
	const args = { path: "src/auth.ts", offset: 1, limit: 40 };
	const result = {
		content: [{ type: "text", text: "src/auth.ts · lines 1-40 of 120\n  1|a1b|import x\n  2|k3f|export y" }],
		details: {},
	};
	const base = createReadToolDefinition(cwd);
	const compact = plain(render("read", args, result, { base, expanded: true }));
	const native = plain(renderWith("read", args, result, { definition: base, expanded: true }));
	assert.deepEqual(compact, native);
});

test("40 columns never overflow", () => {
	const lines = render("mcp/remote_search", { query: "a".repeat(100) }, {
		content: [{ type: "text", text: "x".repeat(200) }],
	}, { width: 40 });
	for (const line of lines) {
		assert.ok(visibleWidth(stripTerminalSequences(line)) <= 40, `overflow: ${JSON.stringify(line)}`);
	}
});
