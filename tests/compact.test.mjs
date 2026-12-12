import assert from "node:assert/strict";
import { test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import {
	ToolExecutionComponent,
	createBashToolDefinition,
	createEditToolDefinition,
	createGrepToolDefinition,
	createReadToolDefinition,
	initTheme,
} from "@earendil-works/pi-coding-agent";
import extension from "../dist/index.js";
import { createDefaultConfig, presetConfig, setConfig } from "../dist/config.js";
import { resetGrouping } from "../dist/grouping.js";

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
		registerCommand(name) {
			calls.push(`registerCommand:${name}`);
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
	const component = createComponent(toolName, args, result, { definition, error });
	if (expanded) component.setExpanded(true);
	return component.render(width);
}

function createComponent(toolName, args, result, { definition, error = false } = {}) {
	const component = new ToolExecutionComponent(toolName, `id-${toolName}-${Math.random()}`, args, {}, definition, ui, cwd);
	if (result) {
		component.markExecutionStarted();
		component.setArgsComplete();
		component.updateResult({ ...result, isError: error }, false);
	}
	return component;
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

const plain = (lines) => lines.map((line) => stripTerminalSequences(line).trim());

test("render-only: never registers or replaces a tool", () => {
	assert.deepEqual(calls, ["registerToolRenderer", "registerCommand:compact-tools"]);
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

test("expanded edit strips reverse video even without self shell", () => {
	const base = {
		renderCall() {
			return { render: () => ["\x1b[31m-1 \x1b[7mold\x1b[27m\x1b[39m"], invalidate() {} };
		},
		renderResult() {
			return { render: () => [], invalidate() {} };
		},
	};
	const component = createComponent("edit", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "edited src/a.ts" }],
	}, { definition: resolver("edit", () => base) });
	component.setExpanded(true);
	const lines = component.render(78);
	assert.ok(lines.some((line) => line.includes("\x1b[1mold\x1b[22m")));
	assert.ok(!lines.some((line) => line.includes("\x1b[7m")));
});

test("quiet preset collapses bash and edit to one content line", () => {
	setConfig(presetConfig("quiet"));
	try {
		const bash = plain(render("bash", { command: "pnpm test" }, {
			content: [{ type: "text", text: "Test run started\nall good" }],
		}, { base: createBashToolDefinition(cwd) }));
		assert.equal(bash.length, 2);
		assert.match(bash[1], /^▸ bash pnpm test/);

		const edit = plain(render("edit", { path: "src/a.ts", edits: [{ oldText: "a", newText: "b" }] }, {
			content: [{ type: "text", text: "edited src/a.ts (+1 -1)" }],
			details: { diff: "@@ -1,1 +1,1 @@\n-a\n+b", firstChangedLine: 1 },
		}, { base: createEditToolDefinition(cwd) }));
		assert.equal(edit.length, 2);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("group off renders consecutive reads as independent rows", async () => {
	const config = createDefaultConfig();
	config.grouping.enabled = false;
	setConfig(config);
	resetGrouping();
	try {
		const definition = resolver("read", () => createReadToolDefinition(cwd));
		const a = createComponent("read", { path: "src/a.ts", offset: 1, limit: 40 }, {
			content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1\n  1|a1b|a" }],
			details: {},
		}, { definition });
		const b = createComponent("read", { path: "src/b.ts", offset: 1, limit: 40 }, {
			content: [{ type: "text", text: "src/b.ts · lines 1-1 of 1\n  1|k3f|b" }],
			details: {},
		}, { definition });
		await tick();
		const first = plain(a.render(78));
		const second = plain(b.render(78));
		assert.match(first[1], /^▸ read src\/a\.ts/);
		assert.match(second[1], /^▸ read src\/b\.ts/);
		assert.equal(second.length, 2);
	} finally {
		setConfig(createDefaultConfig());
		resetGrouping();
	}
});

test("verbose preset gives read a preview line", () => {
	setConfig(presetConfig("verbose"));
	try {
		const lines = plain(render("read", { path: "src/auth.ts", offset: 1, limit: 40 }, {
			content: [{ type: "text", text: "src/auth.ts · lines 1-1 of 1\n  1|a1b|import x" }],
			details: {},
		}, { base: createReadToolDefinition(cwd) }));
		assert.equal(lines.length, 3);
		assert.match(lines[2], /1\|a1b\|import x/);
	} finally {
		setConfig(createDefaultConfig());
		resetGrouping();
	}
});

test("native mode hands the tool back to its base renderer", () => {
	const config = createDefaultConfig();
	config.tools.read = { mode: "native" };
	setConfig(config);
	try {
		const base = createReadToolDefinition(cwd);
		assert.equal(resolver("read", () => base), base);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("expanded read is pixel-identical to native Pi", () => {
	resetGrouping();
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

test("consecutive reads collapse into a group card and expand all members", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const a = createComponent("read", { path: "src/a.ts", offset: 1, limit: 40 }, {
		content: [{ type: "text", text: "src/a.ts · lines 1-40 of 120\n  1|a1b|a" }],
		details: {},
	}, { definition });
	const b = createComponent("read", { path: "src/b.ts", offset: 1, limit: 40 }, {
		content: [{ type: "text", text: "src/b.ts · lines 1-40 of 42\n  1|k3f|b" }],
		details: {},
	}, { definition });
	await tick();

	const collapsed = plain(a.render(78));
	assert.equal(collapsed.length, 2);
	assert.match(collapsed[1], /^▸ 2 calls · read 2/);
	assert.equal(b.render(78).length, 0, "hidden member must render zero rows");

	a.setExpanded(true);
	const expanded = plain(a.render(78));
	assert.match(expanded[1], /^▾ 2 calls · read 2/);
	assert.ok(expanded.some((line) => /^✓ read src\/a\.ts/.test(line)));
	assert.ok(expanded.some((line) => /^✓ read src\/b\.ts/.test(line)));
	assert.ok(expanded.some((line) => line.includes("src/a.ts · lines 1-40 of 120")));
});

test("a failed group shows the failure line while collapsed", async () => {
	resetGrouping();
	const read = createComponent("read", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition: resolver("read", () => createReadToolDefinition(cwd)) });
	const grep = createComponent("grep", { pattern: "foo" }, {
		content: [{ type: "text", text: "E_REGEX: invalid pattern" }],
		details: {},
	}, { definition: resolver("grep", () => createGrepToolDefinition(cwd)), error: true });
	await tick();

	const lines = plain(read.render(78));
	assert.equal(lines.length, 3);
	assert.match(lines[1], /^▸ 2 calls · read 1 · grep 1 · 1 failed/);
	assert.match(lines[2], /^✗ grep "foo" · E_REGEX/);
});

test("bash breaks the exploration run", async () => {
	resetGrouping();
	const before = createComponent("read", { path: "src/before.ts" }, {
		content: [{ type: "text", text: "src/before.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition: resolver("read", () => createReadToolDefinition(cwd)) });
	createComponent("bash", { command: "echo hi" }, {
		content: [{ type: "text", text: "hi" }],
	}, { definition: resolver("bash", () => createBashToolDefinition(cwd)) });
	const after = createComponent("read", { path: "src/after.ts" }, {
		content: [{ type: "text", text: "src/after.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition: resolver("read", () => createReadToolDefinition(cwd)) });
	await tick();

	assert.match(plain(before.render(78))[1], /^▸ read src\/before\.ts/);
	assert.match(plain(after.render(78))[1], /^▸ read src\/after\.ts/);
});
