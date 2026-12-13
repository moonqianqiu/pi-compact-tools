// Shared package resolution for the headless probes in scripts/.
// Resolves from the current project (or its parent, when the lab reuses the
// repository root install) instead of from this module's directory. Package
// "exports" may only declare an "import" condition, so walk node_modules and
// read the manifest ourselves.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, parse } from "node:path";

export function packageEntry(name) {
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
