import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { getConfig } from "../dist/config.js";

test("the extension factory loads config.json before Pi rebuilds the chat", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-boot-"));
	const previous = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = dir;
	try {
		const configDir = join(dir, "extensions", "pi-compact-tools");
		mkdirSync(configDir, { recursive: true });
		writeFileSync(
			join(configDir, "config.json"),
			JSON.stringify({ tools: { read: { mode: "native" } }, grouping: { enabled: false } }),
			"utf8",
		);

		// Pi re-imports the extension module on /reload, so a fresh module instance is
		// what sees the file before the transcript is rebuilt.
		const url = new URL("../dist/index.js", import.meta.url);
		url.search = `?boot=${Date.now()}`;
		const { default: register } = await import(url.href);
		const pi = new Proxy(
			{ registerToolRenderer() {}, registerCommand() {}, on() {} },
			{ get: (target, prop) => (prop in target ? target[prop] : () => undefined) },
		);
		register(pi);

		assert.equal(getConfig().tools.read?.mode, "native");
		assert.equal(getConfig().grouping.enabled, false);
	} finally {
		if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous;
		rmSync(dir, { recursive: true, force: true });
	}
});
