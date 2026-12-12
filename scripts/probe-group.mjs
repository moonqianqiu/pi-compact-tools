// Headless probe for continuous exploration groups (v0.2).
// Usage from .pi-lab: node ..\scripts\probe-group.mjs ..\dist\index.js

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
			const entry = (typeof dot === "string" ? dot : dot?.import ?? dot?.default) ?? pkg.main ?? "index.js";
			return join(dirname(manifest), entry);
		}
		if (dir === root) throw new Error(`Cannot find package ${name} from ${process.cwd()}`);
		dir = dirname(dir);
	}
}

const hostUrl = pathToFileURL(packageEntry("@earendil-works/pi-coding-agent")).href;
const host = await import(hostUrl);
const { ToolExecutionComponent, initTheme } = host;
initTheme("dark", false);

const target = process.argv[2];
if (!target) {
	console.error("usage: node scripts/probe-group.mjs <extension-module>");
	process.exit(2);
}
const extensionUrl = pathToFileURL(resolve(target)).href;
const extension = await import(extensionUrl);
const groupingUrl = pathToFileURL(resolve(dirname(target), "grouping.js")).href;
const grouping = await import(groupingUrl);

let resolver;
const pi = new Proxy({
	registerToolRenderer(fn) { resolver = fn; },
	on() { return () => undefined; },
	getFlag() { return undefined; },
	getAllTools() { return []; },
	getAllCommands() { return []; },
}, { get(t, p) { return p in t ? t[p] : () => undefined; } });
await extension.default(pi);

const ui = { requestRender() {} };
const cwd = process.cwd();
const width = 78;
const tick = () => new Promise((resolveTick) => setImmediate(resolveTick));

function readDefinition() {
	return host.createReadToolDefinition(cwd);
}
function readArgs(path, limit = 40) {
	return { path, offset: 1, limit };
}
function readResult(path, total = 120) {
	return {
		content: [{
			type: "text",
			text:
				`${path} · lines 1-${Math.min(40, total)} of ${total}\n` +
				`  1|a1b|import { refresh } from "./token";\n` +
				`  2|k3f|export async function login() {`,
		}],
		details: {},
	};
}

function makeRead(path, total = 120, expanded = false) {
	const def = resolver("read", () => readDefinition());
	const c = new ToolExecutionComponent("read", `id-${path}-${Math.random()}`, readArgs(path), {}, def, ui, cwd);
	c.markExecutionStarted();
	c.setArgsComplete();
	c.updateResult({ ...readResult(path, total), isError: false }, false);
	if (expanded) c.setExpanded(true);
	return c;
}

function show(label, lines) {
	console.log(`\n### ${label} — ${lines.length} rows`);
	for (const line of lines) console.log(`|${line}`);
}

grouping.resetGrouping();
const single = makeRead("src/single.ts");
show("single read", single.render(width));

grouping.resetGrouping();
const head = makeRead("src/a.ts", 120);
const second = makeRead("src/b.ts", 42);
const third = makeRead("src/c.ts", 18);
const grep = new ToolExecutionComponent(
	"grep",
	"id-grep",
	{ pattern: "refresh" },
	{},
	resolver("grep", () => host.createGrepToolDefinition(cwd)),
	ui,
	cwd,
);
grep.markExecutionStarted();
grep.setArgsComplete();
grep.updateResult({
	content: [{ type: "text", text: "src/a.ts:12:refresh()\nsrc/b.ts:3:await refresh()\n\nFound 2 matches" }],
	details: {},
}, false);
const grep2 = new ToolExecutionComponent(
	"grep",
	"id-grep-2",
	{ pattern: "old" },
	{},
	resolver("grep", () => host.createGrepToolDefinition(cwd)),
	ui,
	cwd,
);
grep2.markExecutionStarted();
grep2.setArgsComplete();
grep2.updateResult({
	content: [{ type: "text", text: "src/a.ts:5:const token = old()\n\nFound 1 match" }],
	details: {},
}, false);
await tick();
show("5-call group collapsed", head.render(width));
show("5-call group collapsed at 40", head.render(40));
head.setExpanded(true);
show("5-call group expanded", head.render(width));
show("5-call group expanded at 40", head.render(40));

grouping.resetGrouping();
const closedHead = makeRead("src/closed-a.ts");
const closedMember = makeRead("src/closed-b.ts");
await tick();
grouping.closeGroup();
const afterClose = makeRead("src/after-close.ts");
await tick();
show("closed group stays visible", closedHead.render(width));
show("read after close starts a new row", afterClose.render(width));

grouping.resetGrouping();
const failHead = makeRead("src/ok.ts");
const fail = new ToolExecutionComponent(
	"grep",
	"id-fail",
	{ pattern: "foo" },
	{},
	resolver("grep", () => host.createGrepToolDefinition(cwd)),
	ui,
	cwd,
);
fail.markExecutionStarted();
fail.setArgsComplete();
fail.updateResult({
	content: [{ type: "text", text: "E_REGEX: invalid pattern" }],
	details: {},
	isError: true,
}, false);
await tick();
show("group with failure", failHead.render(width));

grouping.resetGrouping();
const beforeBash = makeRead("src/before.ts");
const bash = new ToolExecutionComponent(
	"bash",
	"id-bash",
	{ command: "echo hi" },
	{},
	resolver("bash", () => host.createBashToolDefinition(cwd)),
	ui,
	cwd,
);
bash.markExecutionStarted();
bash.setArgsComplete();
bash.updateResult({ content: [{ type: "text", text: "hi" }] }, false);
const afterBash = makeRead("src/after.ts");
await tick();
show("read then bash then read", beforeBash.render(width));
show("bash itself", bash.render(width));
show("after-bash read", afterBash.render(width));

grouping.resetGrouping();
const imageHead = makeRead("src/head.ts");
const imageMember = new ToolExecutionComponent(
	"read",
	"id-image",
	readArgs("src/pic.png"),
	{},
	resolver("read", () => readDefinition()),
	ui,
	cwd,
);
imageMember.markExecutionStarted();
imageMember.setArgsComplete();
imageMember.updateResult({
	content: [
		{ type: "text", text: "src/pic.png" },
		{ type: "image", data: "iVBORw0KGgo=", mimeType: "image/png" },
	],
	details: {},
	isError: false,
}, false);
await tick();
show("image member is standalone", imageMember.render(width));
show("head before image stays single", imageHead.render(width));

grouping.resetGrouping();
