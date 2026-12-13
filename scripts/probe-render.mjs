// Headless render probe for Pi tool-row extensions.
// Usage: node scripts/probe-render.mjs <module-path-or-package>
// Loads the extension, captures its registerToolRenderer resolver, and prints
// the rows Pi would draw for a set of bash scenarios. No TUI, no system ~/.pi.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, parse, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Resolve a package from the current project (or its parent, when the lab
// reuses the repository root install) instead of from this script's directory;
// package "exports" only declare an "import" condition, so walk node_modules
// and read the manifest ourselves.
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
if (!target) {
  console.error("usage: node scripts/probe-render.mjs <module-path-or-package>");
  process.exit(2);
}

const specifier = /^[./]/.test(target) || /^[A-Za-z]:\\/.test(target)
  ? pathToFileURL(resolve(target)).href
  : pathToFileURL(packageEntry(target)).href;
const mod = await import(specifier);
const factory = mod.default ?? mod.compactTools;
if (typeof factory !== "function") throw new Error("Extension module has no default export");

let resolver;
const piTarget = {
  registerToolRenderer(fn) { resolver = fn; },
  getFlag() { return undefined; },
  getAllTools() { return []; },
  getAllCommands() { return []; },
};
// Unknown host APIs are stubs: this probe only exercises the render path.
const pi = new Proxy(piTarget, {
  get(target, prop) {
    if (prop in target) return target[prop];
    return () => undefined;
  },
});
await factory(pi);
if (!resolver) throw new Error("Extension did not call registerToolRenderer");

const ui = { requestRender() {} };
const base = {
  renderShell: "default",
  renderCall(args) { return new Text(`$ ${args.command}`, 0, 0); },
  renderResult(result, { expanded }) {
    const text = result.content.filter((p) => p.type === "text").map((p) => p.text).join("\n");
    const lines = text.split("\n");
    const shown = expanded ? lines : lines.slice(0, 10);
    return new Text(shown.join("\n"), 0, 0);
  },
};

const def = resolver("bash", () => base);

function render(label, { args = { command: "pnpm test" }, result, partial = false, error = false, expanded = false }) {
  const c = new ToolExecutionComponent("bash", `id-${label}`, args, {}, def, ui, process.cwd());
  if (result) {
    c.markExecutionStarted();
    c.setArgsComplete();
    c.updateResult({ ...result, isError: error }, partial);
  }
  if (expanded) c.setExpanded(true);
  const lines = c.render(78);
  console.log(`\n### ${label}${expanded ? " (expanded)" : ""} — ${lines.length} rows`);
  for (const line of lines) console.log(`|${line}`);
}

render("running", { partial: false });
render("success", { result: { content: [{ type: "text", text: "Test run started\nall good" }] } });
render("multiline", { result: { content: [{ type: "text", text: Array.from({ length: 40 }, (_, i) => `line ${i + 1}`).join("\n") }] } });
render("error", { error: true, result: { content: [{ type: "text", text: "boom: exit code 1" }] } });
render("expanded-success", { expanded: true, result: { content: [{ type: "text", text: "Test run started\nall good" }] } });
