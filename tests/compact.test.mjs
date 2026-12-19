import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Text, stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import {
	ToolExecutionComponent,
	createBashToolDefinition,
	createEditToolDefinition,
	createGrepToolDefinition,
	createPowerShellToolDefinition,
	createReadToolDefinition,
	createWriteToolDefinition,
	initTheme,
} from "@earendil-works/pi-coding-agent";
import extension from "../dist/index.js";
import { createDefaultConfig, presetConfig, setConfig } from "../dist/config.js";
import { memberOf, resetGrouping, seedHistoricalGroups } from "../dist/grouping.js";
import { GroupCard } from "../dist/render/group.js";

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

// The extension factory loads config.json (so /reload rebuilds with real densities).
// Render tests must not inherit whatever config this machine happens to have.
beforeEach(() => setConfig(createDefaultConfig()));

function render(toolName, args, result, { base, expanded = false, error = false, width = 78, argsComplete } = {}) {
	const definition = resolver(toolName, () => base);
	return renderWith(toolName, args, result, { definition, expanded, error, width, argsComplete });
}

function renderWith(toolName, args, result, { definition, expanded = false, error = false, width = 78, argsComplete } = {}) {
	const component = createComponent(toolName, args, result, { definition, error, argsComplete });
	if (expanded) component.setExpanded(true);
	return component.render(width);
}

function createComponent(toolName, args, result, { definition, error = false, argsComplete = Boolean(result) } = {}) {
	const component = new ToolExecutionComponent(toolName, `id-${toolName}-${Math.random()}`, args, {}, definition, ui, cwd);
	if (argsComplete) component.setArgsComplete();
	if (result) {
		component.markExecutionStarted();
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

test("outputPad keeps the row padded on both sides without overflowing", () => {
	resetGrouping();
	const component = new ToolExecutionComponent(
		"read",
		`id-pad-${Math.random()}`,
		{ path: "src/a.ts", offset: 1, limit: 40 },
		{ outputPad: 1 },
		resolver("read", () => createReadToolDefinition(cwd)),
		ui,
		cwd,
	);
	component.setArgsComplete();
	component.updateResult({
		content: [{ type: "text", text: "src/a.ts · lines 1-40 of 120" }],
		details: {},
	}, false);
	const lines = component.render(40).map((line) => stripTerminalSequences(line));
	assert.equal(lines.length, 2);
	const row = lines[1] ?? "";
	assert.equal(visibleWidth(row), 40, "the content row fills the width");
	assert.equal(row.startsWith(" "), true, "left pad");
	assert.equal(row.endsWith(" "), true, "right pad");
});

test("read of an image shows the image count instead of an empty title", async () => {
	resetGrouping();
	const lines = render("read", { path: "shots/demo.png" }, {
		content: [{ type: "image", data: "abc", mimeType: "image/png" }],
		details: {},
	}, { base: createReadToolDefinition(cwd) });
	assert.equal(lines.length, 2);
	assert.match(plain(lines)[1], /^▸ read shots\/demo\.png · 1 image$/);
});

test("an image read with Pi's caption and resize hints still counts images", () => {
	resetGrouping();
	// Shape of Pi 1.10's real image result: the note is text content next to the image.
	const lines = render("read", { path: "shots/demo.png" }, {
		content: [
			{
				type: "text",
				text: [
					"Read image file [image/png]",
					"[Image: original 1600x900, displayed at 800x450. Multiply coordinates by 2.00 to map to original image.]",
				].join("\n"),
			},
			{ type: "image", data: "abc", mimeType: "image/png" },
		],
		details: {},
	}, { base: createReadToolDefinition(cwd) });
	assert.match(plain(lines)[1], /^▸ read shots\/demo\.png · 1 image$/);
});

test("an empty file keeps a zero-line stat", () => {
	resetGrouping();
	const lines = render("read", { path: "empty.txt" }, {
		content: [{ type: "text", text: "" }],
		details: {},
	}, { base: createReadToolDefinition(cwd) });
	assert.match(plain(lines)[1], /^▸ read empty\.txt · 0 lines$/);
});

test("successful bash collapses to one status row", () => {
	const lines = render("bash", { command: "pnpm test" }, {
		content: [{ type: "text", text: "Test run started\nall good" }],
	}, { base: createBashToolDefinition(cwd) });
	assert.equal(lines.length, 2);
	assert.match(plain(lines)[1], /^▸ bash pnpm test · ✓/);
});

test("running bash stays one status row", () => {
	const lines = render("bash", { command: "pnpm build" }, undefined, {
		base: createBashToolDefinition(cwd),
		argsComplete: true,
	});
	assert.equal(lines.length, 2);
	assert.match(plain(lines)[1], /^▸ bash pnpm build · running/);
});

test("arguments still streaming show a placeholder instead of a half-written target", () => {
	resetGrouping();
	const lines = plain(render("read", { path: "src/au" }, undefined, { base: createReadToolDefinition(cwd) }));
	assert.deepEqual(lines, ["", "▸ read …"]);
});

test("failed bash keeps the exit code and first error line", () => {
	const lines = render("bash", { command: "pnpm test" }, {
		content: [{ type: "text", text: "FAIL src/auth.test.ts: AssertionError\nCommand exited with code 1" }],
	}, { base: createBashToolDefinition(cwd), error: true });
	assert.equal(lines.length, 3);
	assert.match(plain(lines)[1], /^✗ bash pnpm test · exit 1$/);
	assert.match(plain(lines)[2], /^✗ FAIL src\/auth\.test\.ts/);
});

test("bash preview mode still shows the last output line", () => {
	const config = createDefaultConfig();
	config.tools.bash = { mode: "preview" };
	setConfig(config);
	try {
		const lines = render("bash", { command: "pnpm test" }, {
			content: [{ type: "text", text: "Test run started\nall good" }],
		}, { base: createBashToolDefinition(cwd) });
		assert.equal(lines.length, 3);
		assert.match(plain(lines)[1], /^▸ bash pnpm test · ✓/);
		assert.match(plain(lines)[2], /^all good$/);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("write preview strips bidi controls from raw file content", () => {
	const config = createDefaultConfig();
	config.tools.write = { mode: "preview" };
	setConfig(config);
	try {
		const lines = render("write", { path: "src/a.ts", content: "src/\u202Eevil.ts\nnext" }, {
			content: [{ type: "text", text: "written" }],
		});
		assert.equal(lines.length, 3);
		assert.doesNotMatch(lines.join("\n"), /\u202E/);
		assert.match(plain(lines)[2], /^src\/evil\.ts$/);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("edit preview reads a sanitized details.diff", () => {
	const config = createDefaultConfig();
	config.tools.edit = { mode: "diff" };
	setConfig(config);
	try {
		const lines = render("edit", {}, {
			content: [{ type: "text", text: "edited" }],
			details: { diff: "\u202E-a\n+b" },
		});
		assert.equal(lines.length, 4);
		assert.match(plain(lines)[2], /^-a$/);
		assert.match(plain(lines)[3], /^\+b$/);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("errors keep title plus first error line", () => {
	const lines = render("read", { path: "src/auth.ts" }, {
		content: [{ type: "text", text: "ENOENT: no such file or directory" }],
	}, { base: createReadToolDefinition(cwd), error: true });
	assert.equal(lines.length, 3);
	assert.match(plain(lines)[1], /^✗ read src\/auth\.ts$/);
	assert.match(plain(lines)[2], /^✗ ENOENT/);
});

test("image-only fallback has no extra blank lead row", async () => {
	resetGrouping();
	const definition = resolver("mcp/image", () => undefined);
	const component = createComponent("mcp/image", { query: "cat" }, {
		content: [{ type: "image", data: "abc", mimeType: "image/png" }],
		details: {},
	}, { definition });
	component.setShowImages(false);
	component.setExpanded(true);

	const lines = plain(component.render(40));
	const title = lines.findIndex((line) => line.startsWith("▾"));
	const image = lines.findIndex((line) => line.includes("[1 image]"));
	assert.equal(image - title, 1);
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

test("edit diff shows both removed and added lines", () => {
	const diff = "@@ -1,1 +1,1 @@\n-1 not-a-real-regex-content\n+1 edited-by-compact-tools-test";
	const lines = render("edit", { path: "src/a.ts", edits: [{ oldText: "a", newText: "b" }] }, {
		content: [{ type: "text", text: "edited src/a.ts (+1 -1)" }],
		details: { diff, firstChangedLine: 1 },
	}, { base: createEditToolDefinition(cwd) });
	assert.equal(lines.length, 4);
	assert.match(plain(lines)[1], /^▸ edit src\/a\.ts · \+1 -1$/);
	assert.match(plain(lines)[2], /^-1 not-a-real-regex-content$/);
	assert.match(plain(lines)[3], /^\+1 edited-by-compact-tools-test$/);
});

test("edit diff only shows one side when the change is pure add or remove", () => {
	const added = plain(render("edit", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "edited src/a.ts (+1 -0)" }],
		details: { diff: "@@ -0,0 +1,1 @@\n+b" },
	}, { base: createEditToolDefinition(cwd) }));
	assert.equal(added.length, 3);
	assert.match(added[2], /^\+b$/);

	const removed = plain(render("edit", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "edited src/a.ts (+0 -1)" }],
		details: { diff: "@@ -1,1 +0,0 @@\n-a" },
	}, { base: createEditToolDefinition(cwd) }));
	assert.equal(removed.length, 3);
	assert.match(removed[2], /^-a$/);
});

test("edit diff stays inside the first changed block", () => {
	const diff = "@@ -1,1 +1,1 @@\n-a\n+b\n@@ -10,1 +10,1 @@\n-c\n+d";
	const lines = plain(render("edit", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "edited src/a.ts (+2 -2)" }],
		details: { diff },
	}, { base: createEditToolDefinition(cwd) }));
	assert.equal(lines.length, 4);
	assert.match(lines[2], /^-a$/);
	assert.match(lines[3], /^\+b$/);
	assert.ok(!lines.some((line) => line === "-c" || line === "+d"));
});

test("edit preview mode keeps a single diff line", () => {
	const config = createDefaultConfig();
	config.tools.edit = { mode: "preview" };
	setConfig(config);
	try {
		const lines = plain(render("edit", { path: "src/a.ts" }, {
			content: [{ type: "text", text: "edited src/a.ts (+1 -1)" }],
			details: { diff: "@@ -1,1 +1,1 @@\n-a\n+b" },
		}, { base: createEditToolDefinition(cwd) }));
		assert.equal(lines.length, 3);
		assert.match(lines[2], /^\+b$/);
	} finally {
		setConfig(createDefaultConfig());
	}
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

test("expanded native edit stays pixel-identical to native Pi", () => {
	resetGrouping();
	const definition = createEditToolDefinition(cwd);
	const args = { path: "src/a.ts", edits: [{ oldText: "a", newText: "b" }] };
	const result = {
		content: [{ type: "text", text: "edited src/a.ts (+1 -1)" }],
		details: { diff: "@@ -1,1 +1,1 @@\n-a\n+b", firstChangedLine: 1 },
	};
	const nativeLines = renderWith("edit", args, result, { definition, expanded: true });
	const compactLines = render("edit", args, result, { base: definition, expanded: true });
	assert.deepEqual(compactLines, nativeLines);
});

test("expanded edit shows the result text when the host renderer draws an empty block", () => {
	const base = {
		renderCall() {
			return { render: () => ["▸ edit demo.md"], invalidate() {} };
		},
		renderResult() {
			return { render: () => [], invalidate() {} };
		},
	};
	const component = createComponent("edit", { path: "demo.md", edits: [{ from: "0hr", text: "beta" }] }, {
		content: [{ type: "text", text: "edited demo.md (-1 +1)\n- 0hr|alpha\n+ p0x|beta" }],
		details: { path: "demo.md", added: 1, removed: 1, publication: "PUBLISHED" },
	}, { definition: resolver("edit", () => base) });
	component.setExpanded(true);
	const body = plain(component.render(78)).join("\n");
	assert.match(body, /edited demo\.md \(-1 \+1\)/);
	assert.match(body, /0hr\|alpha/);
	assert.match(body, /p0x\|beta/);
});

test("expanded edit shows a single-line foreign result instead of an empty block", () => {
	const base = {
		renderCall() {
			return { render: () => ["▸ edit demo.md"], invalidate() {} };
		},
		renderResult() {
			return { render: () => [], invalidate() {} };
		},
	};
	const component = createComponent("edit", { path: "demo.md", undo: true }, {
		content: [{ type: "text", text: "undone demo.md" }],
		details: { path: "demo.md", publication: "PUBLISHED" },
	}, { definition: resolver("edit", () => base) });
	component.setExpanded(true);
	assert.match(plain(component.render(78)).join("\n"), /undone demo\.md/);
});

test("fallback text stays inside 40 columns", () => {
	const base = {
		renderCall() {
			return { render: () => ["▸ edit demo.md"], invalidate() {} };
		},
		renderResult() {
			return { render: () => [], invalidate() {} };
		},
	};
	const component = createComponent("edit", { path: "demo.md" }, {
		content: [{
			type: "text",
			text: `edited demo.md\n- 0hr│${"长".repeat(40)}\n+ p0x│${"字".repeat(40)}`,
		}],
		details: {},
	}, { definition: resolver("edit", () => base) });
	component.setExpanded(true);
	for (const line of component.render(40)) {
		assert.ok(visibleWidth(stripTerminalSequences(line)) <= 40, `overflow: ${JSON.stringify(line)}`);
	}
});

test("host result renderer keeps its own component across repaints", () => {
	const seen = [];
	const host = { render: () => [""], invalidate() {}, setText() {} };
	const base = {
		renderCall() {
			return { render: () => ["▸ edit demo.md"], invalidate() {} };
		},
		renderResult(_result, _options, _theme, context) {
			seen.push(context.lastComponent);
			return host;
		},
	};
	const component = createComponent("edit", { path: "demo.md", edits: [{ from: "0hr", text: "beta" }] }, {
		content: [{ type: "text", text: "edited demo.md (-1 +1)\n- 0hr|alpha\n+ p0x|beta" }],
		details: { path: "demo.md", added: 1, removed: 1 },
	}, { definition: resolver("edit", () => base) });
	component.setExpanded(true);
	component.invalidate();
	const lines = component.render(78);
	assert.ok(seen.length >= 2, "the result renderer runs on every repaint");
	assert.equal(seen[0], undefined, "first paint has no previous component");
	assert.ok(seen.slice(1).every((previous) => previous === host), "repaints hand back the host component, not the guard");
	assert.match(plain(lines).join("\n"), /0hr\|alpha/);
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

	const edit = render("edit", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "edited src/a.ts (+1 -1)" }],
		details: { diff: "@@ -1,1 +1,1 @@\n-1 " + "x".repeat(100) + "\n+1 " + "y".repeat(100) },
	}, { base: createEditToolDefinition(cwd), width: 40 });
	for (const line of edit) {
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

test("an expanded group member shows text when the host renders an empty block", async () => {
	resetGrouping();
	const config = createDefaultConfig();
	config.grouping.kinds = ["edit"];
	setConfig(config);
	try {
		const base = {
			renderCall() {
				return { render: () => ["edit demo.md"], invalidate() {} };
			},
			renderResult() {
				return { render: () => [], invalidate() {} };
			},
		};
		const definition = resolver("edit", () => base);
		const result = (name) => ({
			content: [{ type: "text", text: `edited ${name} (-1 +1)\n- 0hr|alpha\n+ p0x|beta` }],
			details: { path: name, added: 1, removed: 1 },
		});
		const a = createComponent("edit", { path: "demo1.md", edits: [{ from: "0hr", text: "beta" }] }, result("demo1.md"), { definition });
		createComponent("edit", { path: "demo2.md", edits: [{ from: "0hr", text: "beta" }] }, result("demo2.md"), { definition });
		await tick();

		a.setExpanded(true);
		const expanded = plain(a.render(78));
		assert.match(expanded[1] ?? "", /^▾ 2 calls · edit 2/, "the two edits form a group");
		assert.ok(expanded.some((line) => line.includes("0hr|alpha")), "member body falls back to the receipt");
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("an expanded grouped edit draws the diff kept in details", async () => {
	resetGrouping();
	const config = createDefaultConfig();
	config.grouping.kinds = ["edit"];
	setConfig(config);
	try {
		const definition = resolver("edit", () => createEditToolDefinition(cwd));
		const result = (name) => ({
			content: [{ type: "text", text: `edited ${name} (+1 -1)` }],
			details: { diff: "@@ -1,1 +1,1 @@\n-a\n+b", firstChangedLine: 1 },
		});
		const a = createComponent("edit", { path: "src/a.ts", edits: [{ oldText: "a", newText: "b" }] }, result("src/a.ts"), { definition });
		createComponent("edit", { path: "src/b.ts", edits: [{ oldText: "a", newText: "b" }] }, result("src/b.ts"), { definition });
		await tick();

		a.setExpanded(true);
		const body = plain(a.render(78)).join("\n");
		assert.match(body, /^▾ 2 calls · edit 2/m, "the two edits form a group");
		assert.match(body, /@@ -1,1 \+1,1 @@/, "the member body shows the diff payload");
		assert.match(body, /^\+b$/m);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("a grouped edit body clips its diff and counts the hidden rows", async () => {
	resetGrouping();
	const config = createDefaultConfig();
	config.grouping.kinds = ["edit"];
	setConfig(config);
	try {
		const base = {
			renderCall() {
				return { render: () => ["edit demo.md"], invalidate() {} };
			},
			renderResult() {
				return { render: () => [], invalidate() {} };
			},
		};
		const definition = resolver("edit", () => base);
		const diff = ["@@ -1,40 +1,40 @@", ...Array.from({ length: 40 }, (_, index) => `-old${index}`)].join("\n");
		const result = (name) => ({
			content: [{ type: "text", text: `edited ${name}` }],
			details: { path: name, diff },
		});
		const a = createComponent("edit", { path: "demo1.md" }, result("demo1.md"), { definition });
		createComponent("edit", { path: "demo2.md" }, result("demo2.md"), { definition });
		await tick();

		a.setExpanded(true);
		const expanded = plain(a.render(78)).join("\n");
		assert.match(expanded, /… 37 more lines · click to expand/, "41 diff rows: 4 visible plus 37 hidden");
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("a collapsed grouped edit paints only the visible prefix of a huge diff", async () => {
	resetGrouping();
	const config = createDefaultConfig();
	config.grouping.kinds = ["edit"];
	setConfig(config);
	try {
		const base = {
			renderCall() {
				return { render: () => ["edit demo.md"], invalidate() {} };
			},
			renderResult() {
				return { render: () => [], invalidate() {} };
			},
		};
		const definition = resolver("edit", () => base);
		const diff = ["@@ -1,2000 +1,2000 @@", ...Array.from({ length: 2000 }, (_, index) => `-old${index}`)].join("\n");
		const result = (name) => ({
			content: [{ type: "text", text: `edited ${name}` }],
			details: { path: name, diff },
		});
		const a = createComponent("edit", { path: "demo1.md" }, result("demo1.md"), { definition });
		createComponent("edit", { path: "demo2.md" }, result("demo2.md"), { definition });
		await tick();

		const group = memberOf(a.toolCallId)?.group;
		assert.ok(group, "the two edits form a group");
		let fgCalls = 0;
		const theme = {
			colors: {},
			fg(_token, text) {
				fgCalls++;
				return text;
			},
			bg: (_token, text) => text,
			bold: (text) => text,
		};
		const lines = plain(new GroupCard(group, theme, true, 0, () => {}).render(78));
		assert.match(lines.join("\n"), /… 1997 more lines · click to expand/);
		assert.ok(fgCalls < 100, `collapsed diff should paint only the visible prefix, got ${fgCalls} fg calls`);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("group card paints its title rows to the full width", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const a = createComponent("read", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1\n1|a" }],
		details: {},
	}, { definition });
	createComponent("read", { path: "src/b.ts" }, {
		content: [{ type: "text", text: "src/b.ts · lines 1-1 of 1\n1|b" }],
		details: {},
	}, { definition });
	await tick();

	const collapsed = a.render(78);
	assert.equal(visibleWidth(stripTerminalSequences(collapsed[1])), 78);

	a.setExpanded(true);
	const expanded = a.render(78);
	const titleRows = expanded.filter((line) => {
		const text = stripTerminalSequences(line).trim();
		return text.startsWith("▾") || text.startsWith("✓ read");
	});
	assert.ok(titleRows.length >= 2);
	for (const line of titleRows) {
		assert.equal(visibleWidth(stripTerminalSequences(line)), 78);
	}
});

test("group duration uses the shared minute formatting", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const a = createComponent("read", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1\n1|a" }],
		details: {},
	}, { definition });
	createComponent("read", { path: "src/b.ts" }, {
		content: [{ type: "text", text: "src/b.ts · lines 1-1 of 1\n1|b" }],
		details: {},
	}, { definition });
	await tick();

	const group = memberOf(a.toolCallId)?.group;
	assert.ok(group);
	group.closed = true;
	group.endedAt = Date.now();
	group.startedAt = group.endedAt - 119_600;

	const line = plain(a.render(78))[1];
	assert.match(line, /· 2m 0s$/);
	assert.doesNotMatch(line, /60s/);
});

test("an already-painted first read upgrades to the five-call group", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const result = {
		content: [{ type: "text", text: "probe.txt · 8 lines\nabc|L1" }],
		details: { lines: 8 },
	};

	const first = createComponent("read", { path: "probe.txt" }, result, { definition });
	assert.match(plain(first.render(78))[1], /^▸ read probe\.txt · 8 lines$/, "first row starts standalone");

	const rest = [];
	for (let index = 0; index < 4; index++) {
		rest.push(createComponent("read", { path: "probe.txt" }, result, { definition }));
	}
	await tick();

	assert.match(plain(first.render(78))[1], /^▸ 5 calls · read 5/);
	for (const member of rest) assert.equal(member.render(78).length, 0);
});

test("a failed group shows failure and success counts while collapsed", async () => {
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
	assert.match(lines[1], /· 1 passed/);
	assert.match(lines[2], /^✗ grep "foo" · E_REGEX/);

	read.setExpanded(true);
	const bottom = read.render(78).at(-1);
	assert.ok(bottom && !bottom.includes("\x1b["), `bottom spacer must be transparent: ${JSON.stringify(bottom)}`);
});

test("a live group shows partial pending work as N running", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const done = createComponent("read", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition });
	createComponent("read", { path: "src/b.ts" }, undefined, { definition });
	await tick();

	const line = plain(done.render(78))[1];
	assert.match(line, /^▸ 2 calls · read 2/);
	assert.match(line, /· 1 running/);
	assert.doesNotMatch(line, /· \d+(?:\.\d+)?(?:ms|s)\b/);
});

test("a live group still counts a kind that left grouping.kinds", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const first = createComponent("read", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition });
	createComponent("read", { path: "src/b.ts" }, {
		content: [{ type: "text", text: "src/b.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition });
	await tick();

	const config = createDefaultConfig();
	config.grouping.kinds = ["grep"];
	setConfig(config);

	const line = plain(first.render(78))[1] ?? "";
	assert.match(line, /^▸ 2 calls · read 2/, "the open run keeps its members and count");
	assert.match(line, /src\/a\.ts \+1/);
});

test("a fully pending live group shows running… and no duration", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const first = createComponent("read", { path: "src/a.ts" }, undefined, { definition });
	createComponent("read", { path: "src/b.ts" }, undefined, { definition });
	await tick();

	const line = plain(first.render(60))[1];
	assert.match(line, /^▸ 2 calls · running…$/);
});

test("a failed and pending group shows both states", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const failed = createComponent("read", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "ENOENT: missing" }],
		details: {},
	}, { definition, error: true });
	createComponent("read", { path: "src/b.ts" }, undefined, { definition });
	await tick();

	const line = plain(failed.render(78))[1];
	assert.match(line, /1 failed/);
	assert.match(line, /1 running/);
	assert.doesNotMatch(line, /1 passed/);
});

test("group head drops metadata at narrow width breakpoints", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const first = createComponent("read", { path: "src/a.ts" }, undefined, { definition });
	createComponent("read", { path: "src/b.ts" }, undefined, { definition });
	await tick();

	const at40 = plain(first.render(40))[1];
	assert.equal(at40, "▸ 2 calls");
	assert.equal(plain(first.render(52))[1], "▸ 2 calls · running…");
	assert.match(plain(first.render(62))[1], /^▸ 2 calls · read 2 · running…$/);
	assert.match(plain(first.render(72))[1], /^▸ 2 calls · read 2 · running… · src\/a\.ts \+1$/);
	assert.match(plain(first.render(78))[1], /^▸ 2 calls · read 2 · running… · src\/a\.ts \+1$/);
	assert.match(plain(first.render(120))[1], /^▸ 2 calls · read 2 · running… · src\/a\.ts \+1$/);
});

test("expanded groups cap long bodies and open one member on click", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const longText = [
		"big.txt · lines 1-120 of 120",
		...Array.from({ length: 120 }, (_, index) => `${index + 1}|line ${index + 1}`),
	].join("\n");
	const big = createComponent("read", { path: "big.txt", offset: 1, limit: 120 }, {
		content: [{ type: "text", text: longText }],
		details: {},
	}, { definition });
	const small = createComponent("read", { path: "small.txt" }, {
		content: [{ type: "text", text: "small.txt · lines 1-1 of 1\n1|small" }],
		details: {},
	}, { definition });
	await tick();

	big.setExpanded(true);
	const collapsedBody = plain(big.render(78));
	assert.ok(collapsedBody.some((line) => line.includes("read small.txt")), "sibling title must stay visible");
	assert.ok(collapsedBody.some((line) => line.includes("more lines · click to expand")));
	assert.equal(collapsedBody.filter((line) => /\|line \d+/.test(line)).length, 3);

	const titleRow = collapsedBody.findIndex((line) => line.trim().startsWith("▸ ✓ read big.txt"));
	const overflowRow = collapsedBody.findIndex((line) => line.includes("more lines · click to expand"));
	assert.ok(titleRow > 0);
	assert.ok(overflowRow > titleRow);
	const mouse = {
		type: "click",
		button: "left",
		x: 1,
		y: titleRow,
		screenX: 1,
		screenY: titleRow,
		width: 78,
		height: collapsedBody.length,
		shift: false,
		alt: false,
		ctrl: false,
	};
	assert.equal(big.handleMouse({ ...mouse, y: overflowRow })?.handled, true);

	const fullBody = plain(big.render(78));
	assert.ok(fullBody.some((line) => line.trim().startsWith("▾ ✓ read big.txt")));
	assert.equal(fullBody.filter((line) => /\|line \d+/.test(line)).length, 120);

	assert.equal(big.handleMouse(mouse)?.handled, true);
	assert.equal(plain(big.render(78)).filter((line) => /\|line \d+/.test(line)).length, 3);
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

test("powershell success, failure and preview follow the shell contract", () => {
	const base = createPowerShellToolDefinition(cwd);
	const success = plain(render("powershell", { command: "Get-ChildItem" }, {
		content: [{ type: "text", text: "a\nb" }],
	}, { base }));
	assert.equal(success.length, 2);
	assert.match(success[1], /^▸ powershell Get-ChildItem · ✓/);

	const failure = plain(render("powershell", { command: "Get-ChildItem" }, {
		content: [{ type: "text", text: "Write-Error: access denied\nCommand exited with code 1" }],
	}, { base, error: true }));
	assert.equal(failure.length, 3);
	assert.match(failure[1], /^✗ powershell Get-ChildItem · exit 1$/);
	assert.match(failure[2], /^✗ Write-Error: access denied$/);

	const config = createDefaultConfig();
	config.tools.powershell = { mode: "preview" };
	setConfig(config);
	try {
		const preview = plain(render("powershell", { command: "Get-ChildItem" }, {
			content: [{ type: "text", text: "first\nlast" }],
		}, { base }));
		assert.equal(preview.length, 3);
		assert.match(preview[2], /^last$/);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("write has compact stats and an optional preview", () => {
	const base = createWriteToolDefinition(cwd);
	const result = { content: [{ type: "text", text: "Successfully wrote to src/new.ts" }] };
	const compact = plain(render("write", { path: "src/new.ts", content: "a\nb" }, result, { base }));
	assert.equal(compact.length, 2);
	assert.match(compact[1], /^▸ write src\/new\.ts · \+2 lines · 3 B$/);

	const config = createDefaultConfig();
	config.tools.write = { mode: "preview" };
	setConfig(config);
	try {
		const preview = plain(render("write", { path: "src/new.ts", content: "first line\nsecond" }, result, { base }));
		assert.equal(preview.length, 3);
		assert.match(preview[2], /^first line$/);
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("group title shows a compact unique target summary", async () => {
	resetGrouping();
	const a = createComponent("read", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition: resolver("read", () => createReadToolDefinition(cwd)) });
	createComponent("read", { path: "src/b.ts" }, {
		content: [{ type: "text", text: "src/b.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition: resolver("read", () => createReadToolDefinition(cwd)) });
	await tick();

	const title = plain(a.render(78))[1];
	assert.match(title, /^▸ 2 calls · read 2 · src\/a\.ts \+1/);
	assert.ok(visibleWidth(stripTerminalSequences(title)) <= 78);
});

test("long shell commands keep both ends when middle-truncated", () => {
	const command = `git checkout -b feature/${"very-long-segment-".repeat(8)}final/path.ts`;
	const lines = plain(render("bash", { command }, {
		content: [{ type: "text", text: "ok" }],
	}, { base: createBashToolDefinition(cwd), width: 80 }));
	assert.match(lines[1], /^▸ bash git checkout/);
	assert.ok(lines[1].includes("…"));
	assert.ok(lines[1].includes("final/path.ts"));
	assert.ok(visibleWidth(stripTerminalSequences(lines[1])) <= 80);
});

test("long grep search scopes keep the pattern and path tail", () => {
	const path = `packages/${"very-long-directory-".repeat(8)}app`;
	const lines = plain(render("grep", { pattern: "useEffect", path }, {
		content: [{ type: "text", text: `${path}/view.tsx:1:useEffect` }],
		details: {},
	}, { base: createGrepToolDefinition(cwd), width: 60 }));
	assert.match(lines[1], /^▸ grep "useEffect" in /);
	assert.match(lines[1], /app/);
	assert.ok(lines[1].includes("…"));
	assert.ok(visibleWidth(stripTerminalSequences(lines[1])) <= 60);
});

test("CJK and emoji stay inside narrow widths", () => {
	const lines = render("read", { path: "文档/说明喵😹.txt" }, {
		content: [{ type: "text", text: "文档/说明喵😹.txt · 1 line\n内容😹" }],
		details: { lines: 1 },
	}, { width: 40 });
	for (const line of lines) {
		assert.ok(visibleWidth(stripTerminalSequences(line)) <= 40, `overflow: ${JSON.stringify(line)}`);
	}
});

test("light theme renders the same compact group structure", async () => {
	resetGrouping();
	initTheme("light", false);
	try {
		const first = createComponent("read", { path: "a.txt" }, {
			content: [{ type: "text", text: "a.txt · 1 line\n1|a" }],
			details: { lines: 1 },
		}, { definition: resolver("read", () => createReadToolDefinition(cwd)) });
		createComponent("read", { path: "b.txt" }, {
			content: [{ type: "text", text: "b.txt · 1 line\n1|b" }],
			details: { lines: 1 },
		}, { definition: resolver("read", () => createReadToolDefinition(cwd)) });
		await tick();
		const lines = plain(first.render(78));
		assert.match(lines[1], /^▸ 2 calls · read 2/);
		assert.equal(first.render(78).length, 2);
	} finally {
		initTheme("dark", false);
		resetGrouping();
	}
});

test("below 50 columns a row keeps at most one preview line", () => {
	const result = {
		content: [{ type: "text", text: "@@ -1,1 +1,1 @@\n-a\n+b" }],
		details: {},
	};
	const base = createEditToolDefinition(cwd);
	const narrow = plain(render("edit", { path: "src/a.ts" }, result, { base, width: 40 }));
	assert.equal(narrow.length, 3, "host spacer + title + one preview");
	assert.match(narrow[1], /^▸ edit src\/a\.ts/);
	assert.match(narrow[2], /^-a$/);

	const wide = plain(render("edit", { path: "src/a.ts" }, result, { base, width: 78 }));
	assert.equal(wide.length, 4, "host spacer + title + removed + added");
	assert.match(wide[2], /^-a$/);
	assert.match(wide[3], /^\+b$/);
});

test("a running edit already reports its block count", () => {
	resetGrouping();
	const lines = plain(
		render(
			"edit",
			{ path: "src/a.ts", edits: [{ from: "k3f", text: "const a = 2;" }] },
			undefined,
			{ base: createEditToolDefinition(cwd), argsComplete: true },
		),
	);
	assert.match(lines[1], /^▸ edit src\/a\.ts · 1 edit$/);
	assert.match(lines[2] ?? "", /^k3f → 1 line$/);
});

test("a streaming member keeps the run pending until its final result", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const first = createComponent("read", { path: "src/a.ts" }, undefined, { definition });
	createComponent("read", { path: "src/b.ts" }, {
		content: [{ type: "text", text: "src/b.ts · lines 1-1 of 1" }],
		details: {},
	}, { definition });
	await tick();

	// A partial result is not a finished call: the head must still say one member runs.
	first.updateResult({ content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1" }], details: {} }, true);
	await tick();
	assert.match(plain(first.render(78))[1], /· 1 running/);

	first.updateResult({ content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1" }], details: {} }, false);
	await tick();
	assert.doesNotMatch(plain(first.render(78))[1], /running/);
});

test("a clipped member body keeps the exact overflow count", async () => {
	resetGrouping();
	const lineCount = 60;
	const text = Array.from({ length: lineCount }, (_, index) => `line ${index + 1}`).join("\n");
	const fakeBase = {
		renderCall: () => new Text("call", 0, 0),
		renderResult: (result) =>
			new Text(
				result.content.map((part) => (part.type === "text" ? part.text : "")).join("\n"),
				0,
				0,
			),
	};
	const definition = resolver("read", () => fakeBase);
	const long = createComponent("read", { path: "a.txt" }, {
		content: [{ type: "text", text }],
		details: {},
	}, { definition });
	createComponent("read", { path: "b.txt" }, {
		content: [{ type: "text", text: "b" }],
		details: {},
	}, { definition });
	await tick();

	long.setExpanded(true);
	const lines = plain(long.render(78));
	const overflow = lines.find((line) => line.includes("more lines · click to expand"));
	assert.ok(overflow, "a long body must collapse into an overflow row");
	assert.match(overflow, new RegExp(`… ${lineCount - 4} more lines`));
	assert.equal(lines.filter((line) => /^line \d+$/.test(line)).length, 4);
});

test("an expanded fallback does not leak itself back as the host renderer's lastComponent", async () => {
	resetGrouping();
	const seen = [];
	const base = {
		renderCall: () => new Text("call", 0, 0),
		renderResult(_result, _options, _theme, context) {
			seen.push(context.lastComponent);
			if (seen.length === 1) throw new Error("transient host render failure");
			if (context.lastComponent) throw new Error("host expected its own previous component");
			return new Text("host body", 0, 0);
		},
	};
	const definition = resolver("mcp/custom-body", () => base);
	const component = createComponent("mcp/custom-body", { x: 1 }, {
		content: [{ type: "text", text: "fallback body" }],
		details: {},
	}, { definition });
	component.setExpanded(true);
	assert.ok(plain(component.render(78)).join("\n").includes("fallback body"));

	component.invalidate();
	const lines = plain(component.render(78)).join("\n");
	assert.equal(seen.length, 2);
	assert.equal(seen[1], undefined, "the fallback wrapper must never become lastComponent");
	assert.match(lines, /host body/);
});

test("a grouped edit diff ending with a newline does not count a phantom hidden row", async () => {
	resetGrouping();
	const config = createDefaultConfig();
	config.grouping.kinds = ["edit"];
	setConfig(config);
	try {
		const base = {
			renderCall() {
				return { render: () => ["edit demo.md"], invalidate() {} };
			},
			renderResult() {
				return { render: () => [], invalidate() {} };
			},
		};
		const definition = resolver("edit", () => base);
		const diff = `${["@@ -1,40 +1,40 @@", ...Array.from({ length: 40 }, (_, index) => `-old${index}`)].join("\n")}\n`;
		const result = (name) => ({
			content: [{ type: "text", text: `edited ${name}` }],
			details: { path: name, diff },
		});
		const a = createComponent("edit", { path: "demo1.md" }, result("demo1.md"), { definition });
		createComponent("edit", { path: "demo2.md" }, result("demo2.md"), { definition });
		await tick();

		a.setExpanded(true);
		const expanded = plain(a.render(78)).join("\n");
		assert.match(expanded, /… 37 more lines · click to expand/, "41 diff rows: 4 visible plus 37 hidden");
	} finally {
		setConfig(createDefaultConfig());
	}
});

test("a clipped member body ignores a trailing newline when counting hidden lines", async () => {
	resetGrouping();
	const lineCount = 60;
	const text = `${Array.from({ length: lineCount }, (_, index) => `line ${index + 1}`).join("\n")}\n`;
	const fakeBase = {
		renderCall: () => new Text("call", 0, 0),
		renderResult: (result) =>
			new Text(
				result.content.map((part) => (part.type === "text" ? part.text : "")).join("\n"),
				0,
				0,
			),
	};
	const definition = resolver("read", () => fakeBase);
	const long = createComponent("read", { path: "trailing-newline.txt" }, {
		content: [{ type: "text", text }],
		details: {},
	}, { definition });
	createComponent("read", { path: "peer.txt" }, {
		content: [{ type: "text", text: "peer" }],
		details: {},
	}, { definition });
	await tick();

	long.setExpanded(true);
	const lines = plain(long.render(78));
	const overflow = lines.find((line) => line.includes("more lines · click to expand"));
	assert.ok(overflow, "a long body must collapse into an overflow row");
	assert.match(overflow, new RegExp(`… ${lineCount - 4} more lines`));
	assert.equal(lines.filter((line) => /^line \d+$/.test(line)).length, 4);
});

test("a clipped body spans multiple text parts and still counts every dropped line", async () => {
	resetGrouping();
	const fakeBase = {
		renderCall: () => new Text("call", 0, 0),
		renderResult: (result) =>
			new Text(
				result.content.map((part) => (part.type === "text" ? part.text : "")).join("\n"),
				0,
				0,
			),
	};
	const definition = resolver("read", () => fakeBase);
	const first = Array.from({ length: 8 }, (_, index) => `a${index + 1}`).join("\n");
	const second = Array.from({ length: 8 }, (_, index) => `b${index + 1}`).join("\n");
	const long = createComponent("read", { path: "multi.txt" }, {
		content: [
			{ type: "text", text: first },
			{ type: "text", text: second },
		],
		details: {},
	}, { definition });
	createComponent("read", { path: "peer.txt" }, {
		content: [{ type: "text", text: "peer" }],
		details: {},
	}, { definition });
	await tick();

	long.setExpanded(true);
	const lines = plain(long.render(78));
	const overflow = lines.find((line) => line.includes("more lines · click to expand"));
	// 16 logical lines: the clip must cut inside the second text block, and the
	// dropped lines must still be counted (16 - 4 shown = 12 hidden).
	assert.match(overflow ?? "", /… 12 more lines/);
	assert.deepEqual(
		lines.filter((line) => /^[ab]\d+$/.test(line)),
		["a1", "a2", "a3", "a4"],
	);
});

test("an expanded group repaints its cached member rows after a theme switch", async () => {
	resetGrouping();
	initTheme("dark", false);
	try {
		const definition = resolver("read", () => createReadToolDefinition(cwd));
		const first = createComponent("read", { path: "src/a.ts" }, {
			content: [{ type: "text", text: "src/a.ts · lines 1-1 of 1\n1|a" }],
			details: {},
		}, { definition });
		createComponent("read", { path: "src/b.ts" }, {
			content: [{ type: "text", text: "src/b.ts · lines 1-1 of 1\n1|b" }],
			details: {},
		}, { definition });
		await tick();
		first.setExpanded(true);
		const memberLine = (lines) => lines.find((line) => plain([line])[0]?.startsWith("✓ read src/a.ts"));
		const dark = memberLine(first.render(78));
		assert.ok(dark, "the expanded group shows the member title");
		assert.notEqual(memberLine(first.render(78)), undefined);

		initTheme("light", false);
		const light = memberLine(first.render(78));
		assert.ok(light);
		assert.notEqual(light, dark, "cached member rows must not keep the previous theme's colors");
	} finally {
		initTheme("dark", false);
		resetGrouping();
	}
});

test("an expanded group member drops live timing once restored history marks it historical", async () => {
	resetGrouping();
	const config = createDefaultConfig();
	config.grouping.kinds = ["bash"];
	setConfig(config);
	try {
		const definition = resolver("bash", () => createBashToolDefinition(cwd));
		const result = { content: [{ type: "text", text: "ok" }], details: {} };
		const argsA = { command: "echo alpha" };
		const argsB = { command: "echo beta" };
		const make = (id, args) => {
			const component = new ToolExecutionComponent("bash", id, args, {}, definition, ui, cwd);
			component.setArgsComplete();
			component.markExecutionStarted();
			component.updateResult(result, false);
			return component;
		};
		const first = make("hist-bash-a", argsA);
		make("hist-bash-b", argsB);
		await tick();
		first.setExpanded(true);
		const card = first.callRendererComponent;
		assert.ok(card instanceof GroupCard, "the group head paints a shared card");
		const before = plain(card.render(78)).find((line) => line.includes("bash echo alpha")) ?? "";
		assert.match(before, /· \d+(?:ms|\.\ds|\ds)$/, "a live row shows its elapsed time");
		// This test exercises the member-row cache directly: suppress Pi's repaint so
		// the same result wrapper survives the historical-status change.
		const member = memberOf("hist-bash-a");
		assert.ok(member);
		member.invalidate = undefined;

		seedHistoricalGroups([{
			type: "message",
			id: "hist-entry",
			parentId: null,
			timestamp: "2026-12-12T00:00:00.000Z",
			message: {
				role: "assistant",
				content: [
					{ type: "toolCall", id: "hist-bash-a", name: "bash", arguments: argsA },
					{ type: "toolCall", id: "hist-bash-b", name: "bash", arguments: argsB },
				],
			},
		}, {
			type: "message",
			id: "hist-done",
			parentId: null,
			timestamp: "2026-12-12T00:00:01.000Z",
			message: { role: "assistant", content: [{ type: "text", text: "done" }] },
		}], { preserveMembers: true });
		await tick();

		const restored = memberOf("hist-bash-a")?.group;
		assert.ok(restored);
		const restoredCard = new GroupCard(restored, card.theme, true, card.pad);
		const after = plain(restoredCard.render(78)).find((line) => line.includes("bash echo alpha")) ?? "";
		assert.doesNotMatch(after, /· \d+(?:ms|\.\ds|\ds)$/, "a restored row must not invent a duration");
	} finally {
		setConfig(createDefaultConfig());
		resetGrouping();
	}
});

test("a member's cached rows follow its streaming result", async () => {
	resetGrouping();
	const definition = resolver("read", () => createReadToolDefinition(cwd));
	const first = createComponent("read", { path: "src/a.ts" }, {
		content: [{ type: "text", text: "src/a.ts · lines 1-1 of 10\n1|a" }],
		details: {},
	}, { definition });
	const second = createComponent("read", { path: "src/b.ts" }, {
		content: [{ type: "text", text: "src/b.ts · lines 1-3 of 10\n1|b\n2|c\n3|d" }],
		details: {},
	}, { definition });
	await tick();
	first.setExpanded(true);
	assert.ok(!plain(first.render(78)).some((line) => line.includes("more lines")));

	// The head repaint reuses each member's painted rows; a growing result must
	// invalidate exactly that member instead of freezing the first frame.
	const long = ["src/b.ts · lines 1-40 of 40", ...Array.from({ length: 40 }, (_, i) => `${i + 1}|row ${i + 1}`)].join("\n");
	second.updateResult({ content: [{ type: "text", text: long }], details: {} }, true);
	await tick();
	const streaming = plain(first.render(78));
	assert.ok(streaming.some((line) => line.includes("more lines · click to expand")));
	const head = streaming.find((line) => line.includes("calls")) ?? "";
	assert.match(head, /1 running/);

	second.updateResult({ content: [{ type: "text", text: long }], details: {} }, false);
	await tick();
	const settled = plain(first.render(78)).find((line) => line.includes("calls")) ?? "";
	assert.doesNotMatch(settled, /running/);
});
