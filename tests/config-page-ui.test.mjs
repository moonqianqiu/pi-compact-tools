import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initTheme } from "@earendil-works/pi-coding-agent";
import { openConfigPage } from "../dist/config-page.js";
import { getConfigPath } from "../dist/config.js";

test("config page renders and Enter applies a preset", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-page-ui-"));
	const previous = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = dir;
	try {
		initTheme("dark");
		const theme = {
			fg: (_color, text) => text,
			bold: (text) => text,
		};
		let component;
		const tui = { requestRender() {} };
		const ctx = {
			ui: {
				async custom(factory) {
					component = factory(tui, theme, {}, () => {});
				},
				notify() {},
			},
		};

		await openConfigPage(ctx);
		const lines = component.render(80);
		assert.ok(lines.some((line) => line.includes("pi-compact-tools · 配置")));
		assert.ok(lines.some((line) => line.includes("语言 / Language")));
		assert.ok(lines.some((line) => line.includes("预设")));
		assert.ok(lines.some((line) => line.includes("连续读取/搜索合并")));

		// The selected item starts at preset=balanced; Enter cycles to quiet.
		component.handleInput("\r");
		let written = JSON.parse(readFileSync(getConfigPath(dir), "utf8"));
		assert.equal(written.default.mode, "compact");
		assert.equal(written.tools.read.mode, "compact");
		assert.equal(written.language, "zh-CN");

		// Move up to Language and cycle 中文 -> English.
		component.handleInput("\x1b[A");
		component.handleInput("\r");
		const englishLines = component.render(80);
		assert.ok(englishLines.some((line) => line.includes("pi-compact-tools · Settings")));
		assert.ok(englishLines.some((line) => line.includes("Merge consecutive reads")));
		written = JSON.parse(readFileSync(getConfigPath(dir), "utf8"));
		assert.equal(written.language, "en");
	} finally {
		if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous;
		rmSync(dir, { recursive: true, force: true });
	}
});
