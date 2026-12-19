import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initTheme } from "@earendil-works/pi-coding-agent";
import { openConfigPage } from "../dist/config-page.js";
import { createDefaultConfig, getConfigPath, setConfig } from "../dist/config.js";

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
		assert.ok(!lines.some((line) => line.includes("Type to search")));
		assert.ok(!lines.some((line) => line.includes("to change")));
		assert.ok(!lines.some((line) => line.includes("config:")));
		assert.ok(!lines.some((line) => line.includes("unset")));
		assert.ok(lines.some((line) => line.includes("PgUp/PgDn") && line.includes("Enter/空格")));
		assert.ok(!lines.some((line) => line.includes("已保存")));
		assert.ok(lines.some((line) => line.includes("工具 · edit") && line.includes("diff")));

		// Selecting edit shows the diff mode in its description.
		for (let i = 0; i < 5; i++) component.handleInput("\x1b[B");
		assert.ok(component.render(80).some((line) => line.includes("diff=最多 3 行")));
		for (let i = 0; i < 5; i++) component.handleInput("\x1b[A");

		// The selected item starts at preset=balanced; Enter cycles to quiet.
		component.handleInput("\r");
		let written = JSON.parse(readFileSync(getConfigPath(dir), "utf8"));
		assert.equal(written.default.mode, "compact");
		assert.equal(written.tools.read.mode, "compact");
		assert.equal(written.language, "zh-CN");
		assert.ok(!component.render(80).some((line) => line.includes("已保存")));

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

test("config page refreshes preview options after leaving a custom limit", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-page-ui-"));
	const previous = process.env.PI_CODING_AGENT_DIR;
	const previousConfig = createDefaultConfig();
	process.env.PI_CODING_AGENT_DIR = dir;
	const config = createDefaultConfig();
	config.previewMaxChars = 128;
	setConfig(config);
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
		// preset -> grouping -> default -> previewMaxChars
		for (let i = 0; i < 3; i++) component.handleInput("\x1b[B");
		for (let i = 0; i < 5; i++) component.handleInput("\r");
		const written = JSON.parse(readFileSync(getConfigPath(dir), "utf8"));
		assert.equal(written.previewMaxChars, 16384, "the custom 128 value must not stay in the cycle");
	} finally {
		setConfig(previousConfig);
		if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous;
		rmSync(dir, { recursive: true, force: true });
	}
});

test("config page shows the effective mode instead of unset", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-page-ui-"));
	const previous = process.env.PI_CODING_AGENT_DIR;
	const previousConfig = createDefaultConfig();
	process.env.PI_CODING_AGENT_DIR = dir;
	const config = createDefaultConfig();
	config.tools.edit = {};
	setConfig(config);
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
		const editLine = lines.find((line) => line.includes("工具 · edit"));
		assert.ok(editLine?.includes("diff"), `edit should show its effective mode: ${editLine}`);
		assert.ok(!lines.some((line) => line.includes("unset")));
	} finally {
		setConfig(previousConfig);
		if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous;
		rmSync(dir, { recursive: true, force: true });
	}
});
