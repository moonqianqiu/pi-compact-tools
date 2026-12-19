import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
	applyConfigChange,
	nativeModeChanged,
	nativeModeHint,
} from "../dist/config-page.js";
import {
	createDefaultConfig,
	getConfigPath,
	saveConfig,
} from "../dist/config.js";

test("config page preset keeps grouping, preview limit, language and custom tools", () => {
	const base = createDefaultConfig();
	base.language = "en";
	base.grouping.enabled = false;
	base.previewMaxChars = 128;
	base.tools.custom = { mode: "native" };

	const next = applyConfigChange(base, "preset", "verbose");
	assert.equal(next.config.tools.read.mode, "preview");
	assert.equal(next.config.tools.bash.mode, "preview");
	assert.equal(next.config.language, "en");
	assert.equal(next.config.grouping.enabled, false);
	assert.equal(next.config.previewMaxChars, 128);
	assert.equal(next.config.tools.custom.mode, "native");
	assert.equal(next.regroup, false);
});

test("config page can switch the page language", () => {
	const english = applyConfigChange(createDefaultConfig(), "language", "English");
	assert.equal(english.config.language, "en");
	const chinese = applyConfigChange(english.config, "language", "中文");
	assert.equal(chinese.config.language, "zh-CN");
	assert.throws(() => applyConfigChange(createDefaultConfig(), "language", "fr"));
});

test("config page grouping off asks for a regrouping pass", () => {
	const next = applyConfigChange(createDefaultConfig(), "grouping", "off");
	assert.equal(next.config.grouping.enabled, false);
	assert.equal(next.regroup, true);
});

test("config page can set default, per-tool mode and preview limit", () => {
	let config = applyConfigChange(createDefaultConfig(), "default", "compact").config;
	config = applyConfigChange(config, "tool:read", "native").config;
	config = applyConfigChange(config, "previewMaxChars", "128").config;

	assert.equal(config.default.mode, "compact");
	assert.equal(config.tools.read.mode, "native");
	assert.equal(config.previewMaxChars, 128);
});

test("config page rejects invalid values", () => {
	assert.throws(() => applyConfigChange(createDefaultConfig(), "default", "wat"));
	assert.throws(() => applyConfigChange(createDefaultConfig(), "tool:read", "wat"));
	assert.throws(() => applyConfigChange(createDefaultConfig(), "previewMaxChars", "0"));
	assert.throws(() => applyConfigChange(createDefaultConfig(), "nope", "on"));
});

test("config page rejects reserved and blank tool names", () => {
	for (const name of ["__proto__", "constructor", "prototype", " "]) {
		assert.throws(
			() => applyConfigChange(createDefaultConfig(), `tool:${name}`, "compact"),
			`tool:${JSON.stringify(name)} must be rejected`,
		);
	}
	const config = createDefaultConfig();
	assert.equal(Object.getPrototypeOf(config.tools), Object.prototype);
});

test("only a native switch needs the rebuild warning", () => {
	const base = createDefaultConfig();
	const toNative = applyConfigChange(base, "tool:read", "native").config;
	assert.equal(nativeModeChanged(base, toNative), true, "compact → native rewrites no existing row");
	assert.equal(nativeModeChanged(toNative, base), true, "native → compact leaves native rows alone");
	assert.equal(nativeModeChanged(base, applyConfigChange(base, "tool:read", "preview").config), false);
	assert.equal(nativeModeChanged(base, applyConfigChange(base, "previewMaxChars", "128").config), false);
	assert.equal(nativeModeChanged(base, applyConfigChange(base, "default", "native").config), true);
	assert.equal(nativeModeHint("zh-CN"), "native 只影响之后的新调用；已显示的旧行需 /reload 重建");
});

test("native warning also detects effective policy changes through unset or removed entries", () => {
	const base = createDefaultConfig();
	base.default = { mode: "native" };
	base.tools.custom = { mode: "preview" };
	const unset = structuredClone(base);
	unset.tools.custom = {};
	assert.equal(nativeModeChanged(base, unset), true, "preview → fallback native");

	const removed = structuredClone(base);
	delete removed.tools.custom;
	assert.equal(nativeModeChanged(base, removed), true, "preview → default native when removed");

	const nativeTool = structuredClone(base);
	nativeTool.tools.custom = { mode: "native" };
	const backToPreview = structuredClone(nativeTool);
	backToPreview.tools.custom = { mode: "preview" };
	assert.equal(nativeModeChanged(nativeTool, backToPreview), true);
	assert.equal(nativeModeChanged(base, base), false);
});

test("saveConfig writes a loadable config under the agent dir", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-page-"));
	try {
		const config = createDefaultConfig();
		config.tools.read = { mode: "native" };
		const path = saveConfig(config, dir);
		assert.equal(path, getConfigPath(dir));
		const written = JSON.parse(readFileSync(path, "utf8"));
		assert.equal(written.tools.read.mode, "native");
		assert.equal(written.grouping.enabled, true);
		// Write-then-rename must not leave the temporary file behind...
		assert.equal(existsSync(`${path}.tmp`), false);
		// ...and a second save must replace the existing file in place.
		config.tools.read = { mode: "compact" };
		saveConfig(config, dir);
		assert.equal(JSON.parse(readFileSync(path, "utf8")).tools.read.mode, "compact");
		assert.equal(existsSync(`${path}.tmp`), false);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
