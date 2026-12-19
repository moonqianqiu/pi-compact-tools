import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import {
	applyPresetConfig,
	createDefaultConfig,
	describeConfig,
	getConfigPath,
	loadConfig,
	presetConfig,
	saveConfig,
	setConfig,
	setGroupingEnabled,
} from "../dist/config.js";
import { isGroupKind, kindMatches, resolvePolicy } from "../dist/policy.js";

beforeEach(() => setConfig(createDefaultConfig()));

test("default policy keeps per-tool densities and grouping on", () => {
	assert.equal(resolvePolicy("read").density, "compact");
	assert.equal(resolvePolicy("edit").density, "diff");
	assert.equal(resolvePolicy("bash").density, "compact");
	assert.equal(resolvePolicy("powershell").density, "compact");
	assert.equal(resolvePolicy("mystery").density, "preview");
	assert.equal(isGroupKind("read"), true);
	assert.equal(isGroupKind("todo"), false);
	assert.equal(isGroupKind("bash"), false);
});

test("unconfigured tools whose names shadow Object.prototype use the default policy", () => {
	const config = createDefaultConfig();
	config.default = { mode: "native" };
	setConfig(config);
	for (const name of ["toString", "constructor", "hasOwnProperty", "__proto__"]) {
		assert.equal(resolvePolicy(name).density, "native", `${name} must not resolve through the prototype`);
	}
});

test("a preset preserves custom tools named like Object.prototype members", () => {
	const base = createDefaultConfig();
	base.tools.toString = { mode: "preview" };
	base.tools.hasOwnProperty = { mode: "native" };
	const next = applyPresetConfig(base, "quiet");
	assert.equal(next.tools.toString?.mode, "preview");
	assert.equal(next.tools.hasOwnProperty?.mode, "native");
});

test("MCP kinds match by shorthand and by server wildcard", () => {
	const config = createDefaultConfig();
	config.grouping.kinds = ["mcp"];
	setConfig(config);
	assert.equal(isGroupKind("mcp__docs__search"), true, "bare `mcp` covers every MCP tool");
	assert.equal(isGroupKind("mcp__git__commit"), true);
	assert.equal(isGroupKind("read"), false);

	config.grouping.kinds = ["mcp__docs__*", "read"];
	setConfig(config);
	assert.equal(isGroupKind("mcp__docs__search"), true, "server wildcard covers its own tools");
	assert.equal(isGroupKind("mcp__git__commit"), false, "server wildcard stays on one server");
	assert.equal(isGroupKind("read"), true);
	assert.equal(isGroupKind("readonly"), false, "a plain kind stays exact");

	config.default = { mode: "native" };
	config.grouping.kinds = ["mcp"];
	setConfig(config);
	assert.equal(isGroupKind("mcp__docs__search"), false, "native rows never own a group head");

	config.default = { mode: "preview" };
	setConfig(config);
	assert.equal(kindMatches("*", "read"), false, "a bare `*` must not pull every tool into a group");
	assert.equal(kindMatches("mcp__docs__*", "mcp__docs__search"), true);
	assert.equal(kindMatches("mcp__docs", "mcp__docs__search"), false, "without `*` it stays exact");
});

test("exact tool config beats sub-tool key and default", () => {
	const config = createDefaultConfig();
	config.default = { mode: "line" };
	config.tools.read = { mode: "preview" };
	config.tools.mcp = { mode: "count" };
	setConfig(config);

	assert.equal(resolvePolicy("read").density, "preview");
	assert.equal(resolvePolicy("mcp:search").density, "compact");
	assert.equal(resolvePolicy("unknown").density, "compact");
});

test("legacy line/count/stat normalize to compact", () => {
	const config = createDefaultConfig();
	config.default = { mode: "line" };
	config.tools.grep = { mode: "count" };
	config.tools.write = { mode: "stat" };
	setConfig(config);

	assert.equal(resolvePolicy("unknown").density, "compact");
	assert.equal(resolvePolicy("grep").density, "compact");
	assert.equal(resolvePolicy("write").density, "compact");
});

test("legacy generic normalizes to preview", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-generic-"));
	try {
		const path = getConfigPath(dir);
		mkdirSync(join(dir, "extensions", "pi-compact-tools"), { recursive: true });
		writeFileSync(
			path,
			JSON.stringify({
				default: { mode: "generic" },
				tools: { read: { mode: "generic" }, edit: { mode: "diff" } },
			}),
		);
		const result = loadConfig(dir);
		assert.equal(result.warning, undefined);
		assert.equal(result.config.default.mode, "preview");
		assert.equal(result.config.tools.read?.mode, "preview");
		assert.equal(result.config.tools.edit?.mode, "diff");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("diff outside edit falls back to preview", () => {
	const config = createDefaultConfig();
	config.tools.read = { mode: "diff" };
	config.default = { mode: "diff" };
	setConfig(config);

	assert.equal(resolvePolicy("read").density, "preview");
	assert.equal(resolvePolicy("mystery").density, "preview");
	assert.equal(resolvePolicy("edit").density, "diff");
});

test("grouping.enabled and kinds are live", () => {
	const config = createDefaultConfig();
	config.grouping.enabled = false;
	setConfig(config);
	assert.equal(isGroupKind("read"), false);

	setGroupingEnabled(true);
	assert.equal(isGroupKind("read"), true);
});

test("presets map to the expected modes", () => {
	const quiet = presetConfig("quiet");
	assert.equal(quiet.tools.read.mode, "compact");
	assert.equal(quiet.tools.edit.mode, "compact");
	assert.equal(quiet.tools.bash.mode, "compact");
	assert.equal(quiet.default.mode, "compact");

	const verbose = presetConfig("verbose");
	assert.equal(verbose.tools.read.mode, "preview");
	assert.equal(verbose.tools.edit.mode, "diff");
	assert.equal(verbose.tools.bash.mode, "preview");
	assert.equal(verbose.default.mode, "preview");

	const balanced = presetConfig("balanced");
	assert.equal(balanced.tools.read.mode, "compact");
	assert.equal(balanced.tools.edit.mode, "diff");
	assert.equal(balanced.tools.bash.mode, "compact");
});

test("loadConfig reads a real file under an isolated agent dir", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-config-"));
	try {
		const path = getConfigPath(dir);
		mkdirSync(join(dir, "extensions", "pi-compact-tools"), { recursive: true });
		writeFileSync(
			path,
			JSON.stringify({
				language: "en",
				default: { mode: "line" },
				tools: { bash: { mode: "count" }, read: { mode: "native" } },
				grouping: { enabled: false, kinds: ["read"] },
				previewMaxChars: 128,
			}),
		);
		const result = loadConfig(dir);
		assert.equal(result.warning, undefined);
		assert.equal(result.config.language, "en");
		assert.equal(result.config.default.mode, "compact");
		assert.equal(result.config.tools.bash?.mode, "compact");
		assert.equal(result.config.tools.read?.mode, "native");
		assert.equal(result.config.grouping.enabled, false);
		assert.deepEqual(result.config.grouping.kinds, ["read"]);
		assert.equal(result.config.previewMaxChars, 128);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("grouping.kinds trims entries and drops blanks", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-config-"));
	try {
		const path = getConfigPath(dir);
		mkdirSync(join(dir, "extensions", "pi-compact-tools"), { recursive: true });
		writeFileSync(path, JSON.stringify({ grouping: { kinds: [" mcp ", "read", "   "] } }));
		const result = loadConfig(dir);
		assert.deepEqual(result.config.grouping.kinds, ["mcp", "read"]);
		assert.match(result.warning ?? "", /空白项/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("a bare `*` kind is kept but warned about", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-config-"));
	try {
		const path = getConfigPath(dir);
		mkdirSync(join(dir, "extensions", "pi-compact-tools"), { recursive: true });
		writeFileSync(path, JSON.stringify({ grouping: { kinds: ["*"] } }));
		const result = loadConfig(dir);
		assert.deepEqual(result.config.grouping.kinds, ["*"], "the entry is kept so `show` reflects what was written");
		assert.match(result.warning ?? "", /不是通配/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("invalid JSON falls back to defaults with a warning", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-config-"));
	try {
		const path = getConfigPath(dir);
		mkdirSync(join(dir, "extensions", "pi-compact-tools"), { recursive: true });
		writeFileSync(path, "{ nope");
		const result = loadConfig(dir);
		assert.ok(result.warning?.includes("JSON"));
		assert.equal(result.config.tools.read?.mode, "compact");
		assert.equal(result.config.grouping.enabled, true);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("invalid fields are ignored with warnings instead of crashing", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-config-"));
	try {
		const path = getConfigPath(dir);
		mkdirSync(join(dir, "extensions", "pi-compact-tools"), { recursive: true });
		writeFileSync(
			path,
			JSON.stringify({
				language: "fr",
				default: { mode: "wat" },
				tools: { bash: { mode: "nope" } },
				grouping: { enabled: "yes", kinds: [] },
				previewMaxChars: -1,
			}),
		);
		const result = loadConfig(dir);
		assert.ok(result.warning);
		assert.equal(result.config.language, "zh-CN");
		assert.equal(result.config.default.mode, "preview");
		assert.equal(result.config.tools.edit?.mode, "diff");
		assert.equal(result.config.tools.bash?.mode, "compact");
		assert.equal(result.config.grouping.enabled, true);
		assert.equal(result.config.previewMaxChars, 64 * 1024);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("a __proto__ tool key is rejected without polluting the config", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-config-"));
	try {
		const path = getConfigPath(dir);
		mkdirSync(join(dir, "extensions", "pi-compact-tools"), { recursive: true });
		writeFileSync(path, '{"tools":{"__proto__":{"mode":"native"},"read":{"mode":"native"}}}');
		const result = loadConfig(dir);
		assert.ok(result.warning?.includes("__proto__"));
		assert.equal(Object.getPrototypeOf(result.config.tools), Object.prototype);
		assert.equal(result.config.tools.read?.mode, "native");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("a failed save removes its temporary file", () => {
	const dir = mkdtempSync(join(tmpdir(), "pi-compact-config-"));
	try {
		const path = getConfigPath(dir);
		mkdirSync(path, { recursive: true });
		assert.throws(() => saveConfig(createDefaultConfig(), dir));
		assert.equal(existsSync(`${path}.tmp`), false);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("describeConfig reports grouping, modes and path", () => {
	const text = describeConfig(createDefaultConfig(), "/tmp/config.json").join("\n");
	assert.match(text, /grouping on/);
	assert.match(text, /read=compact/);
	assert.match(text, /\/tmp\/config\.json/);
});
