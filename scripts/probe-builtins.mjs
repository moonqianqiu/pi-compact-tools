// Headless probe for built-in and renderer-less tools wrapped by this extension.
// Usage (from .pi-lab; package resolution falls back to the repository root install):
//   node ..\scripts\probe-builtins.mjs ..\dist\index.js

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, parse, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function packageEntry(name) {
	let dir = process.cwd();
	const root = parse(dir).root;
	for (;;) {
		const manifest = join(dir, "node_modules", ...name.split("/"), "package.json");
		if (existsSync(manifest)) {
			const pkg = JSON.parse(readFileSync(manifest, "utf8"));
			const dot = pkg.exports?.["."];
			const entry =
				(typeof dot === "string" ? dot : dot?.import ?? dot?.default) ??
				pkg.main ??
				pkg.pi?.extensions?.[0] ??
				"index.js";
			return join(dirname(manifest), entry);
		}
		if (dir === root) throw new Error(`Cannot find package ${name} from ${process.cwd()}`);
		dir = dirname(dir);
	}
}

const hostUrl = pathToFileURL(packageEntry("@earendil-works/pi-coding-agent")).href;
const host = await import(hostUrl);
const { ToolExecutionComponent, initTheme, createReadToolDefinition, createEditToolDefinition, createBashToolDefinition, createGrepToolDefinition, createFindToolDefinition, createLsToolDefinition, createWriteToolDefinition } = host;
initTheme("dark", false);

const target = process.argv[2];
const width = Number(process.argv[3] ?? 78);
if (!target) {
	console.error("usage: node scripts/probe-builtins.mjs <extension-module> [width]");
	process.exit(2);
}

const targetFile = /^[./]/.test(target) || /^[A-Za-z]:\\/.test(target) ? resolve(target) : packageEntry(target);
const specifier = pathToFileURL(targetFile).href;
const mod = await import(specifier);
const factory = mod.default ?? mod.compactTools;
if (typeof factory !== "function") throw new Error("extension module has no default export");
const grouping = await import(pathToFileURL(resolve(dirname(targetFile), "grouping.js")).href);

let resolver;
const pi = new Proxy({
	registerToolRenderer(fn) { resolver = fn; },
	getFlag() { return undefined; },
	getAllTools() { return []; },
	getAllCommands() { return []; },
}, { get(t, p) { return p in t ? t[p] : () => undefined; } });
await factory(pi);
if (!resolver) throw new Error("extension did not call registerToolRenderer");

const ui = { requestRender() {} };
const cwd = process.cwd();
const builtins = {
	read: createReadToolDefinition(cwd),
	edit: createEditToolDefinition(cwd),
	bash: createBashToolDefinition(cwd),
	grep: createGrepToolDefinition(cwd),
	find: createFindToolDefinition(cwd),
	ls: createLsToolDefinition(cwd),
	write: createWriteToolDefinition(cwd),
};

const diff = "@@ -1,1 +1,1 @@\n-a\n+b";
const fixtures = [
	{
		tool: "read",
		label: "read 1-line",
		args: { path: "src/auth.ts", offset: 1, limit: 40 },
		result: {
			content: [{ type: "text", text: "src/auth.ts · lines 1-40 of 120\n  1|a1b|import x\n  2|k3f|export y" }],
			details: {},
		},
	},
	{
		tool: "read",
		label: "read expanded",
		args: { path: "src/auth.ts", offset: 1, limit: 40 },
		result: {
			content: [{ type: "text", text: "src/auth.ts · lines 1-40 of 120\n  1|a1b|import x\n  2|k3f|export y" }],
			details: {},
		},
		expanded: true,
	},
	{
		tool: "read",
		label: "read error",
		args: { path: "src/auth.ts" },
		result: { content: [{ type: "text", text: "ENOENT: no such file or directory" }] },
		error: true,
	},
	{
		tool: "grep",
		label: "grep count",		args: { pattern: "refresh" },
		result: {
			content: [{ type: "text", text: "src/a.ts:12:refresh()\nsrc/b.ts:3:await refresh()\n\nFound 2 matches" }],
			details: {},
		},
	},
	{
		tool: "find",
		label: "find count",
		args: { pattern: "**/*.ts" },
		result: { content: [{ type: "text", text: "src/a.ts\nsrc/b.ts" }] },
	},
	{
		tool: "ls",
		label: "ls count",
		args: { path: "." },
		result: { content: [{ type: "text", text: "src\na.ts\nb.ts" }] },
	},
	{
		tool: "write",
		label: "write stats",
		args: { path: "src/a.ts", content: "a\nb\nc" },
		result: { content: [{ type: "text", text: "Wrote 3 lines to src/a.ts" }] },
	},
	{
		tool: "bash",
		label: "bash expanded",
		args: { command: "pnpm test" },
		result: { content: [{ type: "text", text: "Test run started\nall good" }] },
		expanded: true,
	},
	{
		tool: "edit",
		label: "edit diff",
		args: { path: "src/a.ts", edits: [{ oldText: "a", newText: "b" }] },
		result: { content: [{ type: "text", text: "edited src/a.ts (+1 -1)" }], details: { diff, firstChangedLine: 1 } },
	},
	{
		tool: "edit",
		label: "edit expanded",		args: { path: "src/a.ts", edits: [{ oldText: "a", newText: "b" }] },
		result: { content: [{ type: "text", text: "edited src/a.ts (+1 -1)" }], details: { diff, firstChangedLine: 1 } },
		expanded: true,
	},
	{
		tool: "mcp/remote_search",
		label: "generic mcp",
		args: { query: "secret-token", limit: 10 },
		result: { content: [{ type: "text", text: "{\"huge\":\"json output\",\"rows\":[1,2,3]}" }] },
	},
];

function render(fixture, definition = resolver(fixture.tool, () => builtins[fixture.tool])) {
	const c = new ToolExecutionComponent(fixture.tool, `id-${fixture.label}`, fixture.args, {}, definition, ui, cwd);
	if (fixture.result) {
		c.markExecutionStarted();
		c.setArgsComplete();
		c.updateResult({ ...fixture.result, isError: fixture.error === true }, false);
	}
	if (fixture.expanded) c.setExpanded(true);
	return c.render(width);
}

for (const fixture of fixtures) {
	if (!fixture.expanded) continue;
	const nativeLines = render(fixture, builtins[fixture.tool]);
	console.log(`\n### native ${fixture.label} — ${nativeLines.length} rows`);
	for (const line of nativeLines) console.log(`|${line}`);
}

for (const fixture of fixtures) {
	grouping.resetGrouping();
	const lines = render(fixture);
	console.log(`\n### ${fixture.label}${fixture.expanded ? " (expanded)" : ""} — ${lines.length} rows`);
	for (const line of lines) console.log(`|${line}`);
}
