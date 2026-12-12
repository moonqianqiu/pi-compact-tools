// Headless probe for tools registered via pi.registerTool (not just renderers).
// Usage:
//   node scripts/probe-tool.mjs <target-module> <tool-name> [wrapper-package]
// Prints native rows, then the same rows wrapped by a compact plugin, for
// edit/read fixtures shaped like pi-tiny-better-edit.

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
const tuiUrl = pathToFileURL(packageEntry("@earendil-works/pi-tui")).href;
const { ToolExecutionComponent, initTheme } = await import(hostUrl);
const { Text } = await import(tuiUrl);
initTheme("dark", false);

const target = process.argv[2];
const toolName = process.argv[3] ?? "edit";
const wrapper = process.argv[4];
if (!target) {
  console.error("usage: node scripts/probe-tool.mjs <target-module> <tool-name> [wrapper-package]");
  process.exit(2);
}

const moduleUrl = (spec) =>
  /^[./]/.test(spec) || /^[A-Za-z]:\\/.test(spec)
    ? pathToFileURL(resolve(spec)).href
    : pathToFileURL(packageEntry(spec)).href;

function fakePi(onTool) {
  const target = {
    registerTool(def) { onTool?.(def); },
    getFlag() { return undefined; },
    getAllTools() { return []; },
    getAllCommands() { return []; },
  };
  return new Proxy(target, {
    get(t, p) {
      if (p in t) return t[p];
      return () => undefined;
    },
  });
}

const tools = new Map();
const targetMod = await import(moduleUrl(target));
const factory = targetMod.default?.default ?? targetMod.default ?? targetMod.compactTools;
if (typeof factory !== "function") throw new Error("target has no default export");
await factory(fakePi((def) => tools.set(def.name, def)));

const base = tools.get(toolName);
if (!base) throw new Error(`target did not register tool ${toolName}; got ${[...tools.keys()].join(", ")}`);

let def = base;
if (wrapper) {
  let resolver;
  const wrapperMod = await import(moduleUrl(wrapper));
  const wrapFactory = wrapperMod.default ?? wrapperMod.compactTools;
  const pi = new Proxy({
    registerToolRenderer(fn) { resolver = fn; },
    getFlag() { return undefined; },
    getAllTools() { return [...tools.values()]; },
    getAllCommands() { return []; },
  }, { get(t, p) { return p in t ? t[p] : () => undefined; } });
  await wrapFactory(pi);
  if (!resolver) throw new Error("wrapper did not call registerToolRenderer");
  def = resolver(toolName, () => base);
}

const ui = { requestRender() {} };
const cwd = process.cwd();

const editArgs = {
  path: "src/auth.ts",
  edits: [{ from: "k3f", text: "  const token = await refresh();" }],
};
const editResult = {
  content: [{
    type: "text",
    text:
      "edited src/auth.ts (-1 +1)\n" +
      "@@ -12,1 +12,1 @@\n" +
      "-  const token = old();\n" +
      "+  const token = await refresh();",
  }],
  details: { path: "src/auth.ts", added: 1, removed: 1, publication: "PUBLISHED" },
};

const readArgs = { path: "src/auth.ts", limit: 40 };
const readResult = {
  content: [{
    type: "text",
    text:
      "src/auth.ts · lines 1-40 of 120\n" +
      "  1|a1b|import { refresh } from \"./token\";\n" +
      "  2|k3f|export async function login() {\n" +
      "  3|p9q|  const token = old();",
  }],
  details: { lines: 120 },
};

const fixtures = toolName === "read"
  ? [{ label: "read", args: readArgs, result: readResult }]
  : [
      { label: "edit rpc-running", args: editArgs },
      { label: "edit success", args: editArgs, result: editResult },
      { label: "edit expanded", args: editArgs, result: editResult, expanded: true },
    ];

function render(f, definition) {
  const c = new ToolExecutionComponent(toolName, `id-${f.label}`, f.args, {}, definition, ui, cwd);
  if (f.result) {
    c.markExecutionStarted();
    c.setArgsComplete();
    c.updateResult(f.result, false);
  }
  if (f.expanded) c.setExpanded(true);
  return c.render(78);
}

console.log(`\n=== native: ${toolName} (renderer ${base.renderCall ? "yes" : "NONE"}) ===`);
for (const f of fixtures) {
  const lines = render({ ...f, expanded: false }, base);
  console.log(`\n## ${f.label} — ${lines.length} rows`);
  for (const line of lines) console.log(`|${line}`);
}

if (wrapper) {
  console.log(`\n=== wrapped by ${wrapper} ===`);
  for (const f of fixtures) {
    const lines = render(f, def);
    console.log(`\n## ${f.label}${f.expanded ? " (expanded)" : ""} — ${lines.length} rows`);
    for (const line of lines) console.log(`|${line}`);
  }
}
