import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { handleCompactCommand } from "../dist/commands.js";
import { createDefaultConfig, setConfig, setGroupingEnabled } from "../dist/config.js";
import { memberOf, resetGrouping } from "../dist/grouping.js";
import { isGroupKind, resolvePolicy } from "../dist/policy.js";

beforeEach(() => setConfig(createDefaultConfig()));

function readCalls(...ids) {
	return {
		type: "message",
		id: `e${Math.random()}`,
		parentId: null,
		timestamp: "2026-12-12T00:00:00.000Z",
		message: {
			role: "assistant",
			content: ids.map((id) => ({ type: "toolCall", id, name: "read", arguments: { path: `${id}.ts` } })),
			api: "openai-completions",
			provider: "test",
			model: "test",
			usage: {
				input: 1,
				output: 1,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: 2,
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
			},
			stopReason: "toolUse",
			timestamp: Date.parse("2026-12-12T00:00:00.000Z"),
		},
	};
}

function makeContext() {
	const messages = [];
	const customCalls = [];
	return {
		messages,
		customCalls,
		ctx: {
			ui: {
				notify(message, type = "info") {
					messages.push({ message, type });
				},
				async custom(factory) {
					customCalls.push(factory);
					// Real UIs build the page synchronously; only the build call matters here.
					const theme = {
						fg: () => (text) => text,
						bg: () => (text) => text,
						bold: (text) => text,
					};
					try {
						factory({ requestRender() {} }, theme, {}, () => {});
					} catch {
						// The page itself is covered by config-page-ui.test.mjs.
					}
				},
			},
		},
	};
}

test("show reports the current config", async () => {
	const { ctx, messages } = makeContext();
	await handleCompactCommand("show", ctx);
	assert.equal(messages.length, 1);
	assert.match(messages[0].message, /grouping on/);
	assert.match(messages[0].message, /read=compact/);
});

test("empty command opens the config page", async () => {
	const { ctx, customCalls, messages } = makeContext();
	await handleCompactCommand("", ctx);
	assert.equal(customCalls.length, 1);
	assert.equal(messages.length, 0);
});

test("config subcommand opens the config page", async () => {
	const { ctx, customCalls } = makeContext();
	await handleCompactCommand("config", ctx);
	assert.equal(customCalls.length, 1);
});

test("group off and on take effect immediately", async () => {
	const { ctx } = makeContext();
	assert.equal(isGroupKind("read"), true);
	await handleCompactCommand("group off", ctx);
	assert.equal(isGroupKind("read"), false);
	await handleCompactCommand("group on", ctx);
	assert.equal(isGroupKind("read"), true);
});

test("preset quiet keeps grouping and changes densities", async () => {
	const { ctx } = makeContext();
	await handleCompactCommand("group off", ctx);
	await handleCompactCommand("preset quiet", ctx);
	assert.equal(isGroupKind("read"), false);
	assert.equal(resolvePolicy("bash").density, "compact");
	assert.equal(resolvePolicy("read").density, "compact");
});

test("preset verbose shows previews for known tools", async () => {
	const { ctx } = makeContext();
	await handleCompactCommand("preset verbose", ctx);
	assert.equal(resolvePolicy("read").density, "preview");
	assert.equal(resolvePolicy("bash").density, "preview");
});

test("config page falls back to a warning when the UI cannot mount it", async () => {
	const messages = [];
	await handleCompactCommand("", {
		ui: {
			notify(message, type = "info") {
				messages.push({ message, type });
			},
		},
	});
	assert.equal(messages.at(-1)?.type, "warning");
	assert.match(messages.at(-1)?.message ?? "", /交互终端/);

	const rpcMessages = [];
	await handleCompactCommand("config", {
		ui: {
			notify(message, type = "info") {
				rpcMessages.push({ message, type });
			},
			async custom() {
				return undefined;
			},
		},
	});
	assert.equal(rpcMessages.at(-1)?.type, "warning");
	assert.match(rpcMessages.at(-1)?.message ?? "", /不支持配置页/);
});

test("a custom() failure is reported instead of escaping the command", async () => {
	const messages = [];
	await handleCompactCommand("", {
		ui: {
			notify(message, type = "info") {
				messages.push({ message, type });
			},
			async custom() {
				throw new Error("dialog busy");
			},
		},
	});
	assert.equal(messages.at(-1)?.type, "warning");
	assert.match(messages.at(-1)?.message ?? "", /配置页打开失败.*dialog busy/);
});

test("unknown command and invalid preset are warnings", async () => {
	const { ctx, messages } = makeContext();
	await handleCompactCommand("nope", ctx);
	assert.equal(messages.at(-1)?.type, "warning");
	await handleCompactCommand("preset loud", ctx);
	assert.equal(messages.at(-1)?.type, "warning");
});

test("group on rebuilds existing history groups instead of dropping them", async () => {
	setGroupingEnabled(false);
	resetGrouping();
	const ctx = {
		ui: {
			notify() {},
			async custom() {
				return undefined;
			},
		},
		sessionManager: { buildContextEntries: () => [readCalls("t1", "t2")] },
	};
	// Without a re-seed the rows would stay standalone forever: a repaint never
	// re-registers a historical member.
	await handleCompactCommand("group on", ctx);
	const first = memberOf("t1");
	const second = memberOf("t2");
	assert.ok(first?.group, "history member must join a group");
	assert.equal(first.group, second?.group);
	assert.equal(first.group.members.length, 2);
});
