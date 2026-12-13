import assert from "node:assert/strict";
import { test } from "node:test";

import { createDefaultConfig, setConfig } from "../dist/config.js";
import {
	activeGroup,
	beginTool,
	memberOf,
	resetGrouping,
	seedHistoricalGroups,
} from "../dist/grouping.js";
import { planHistoricalGroups } from "../dist/history.js";

const BASE_TIME = Date.parse("2026-12-12T00:00:00.000Z");
let nextEntryId = 1;

function resetTestConfig() {
	setConfig(createDefaultConfig());
	resetGrouping();
	nextEntryId = 1;
}

function entry(message, timestampOffset = 0) {
	const id = `entry-${nextEntryId++}`;
	return {
		type: "message",
		id,
		parentId: nextEntryId === 2 ? null : `entry-${nextEntryId - 2}`,
		timestamp: new Date(BASE_TIME + timestampOffset * 1000).toISOString(),
		message,
	};
}

function assistant(content) {
	return {
		role: "assistant",
		content,
		api: "openai-completions",
		provider: "test",
		model: "test",
		usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
		stopReason: "toolUse",
		timestamp: BASE_TIME,
	};
}

function toolCall(id, name, args = {}) {
	return { type: "toolCall", id, name, arguments: args };
}

function calls(ids) {
	return assistant(ids.map((id) => toolCall(id, "read", { path: `${id}.ts` })));
}

function text(value) {
	return assistant([{ type: "text", text: value }]);
}

function result(toolCallId, content = [{ type: "text", text: "ok" }], isError = false) {
	return {
		role: "toolResult",
		toolCallId,
		toolName: "read",
		content,
		details: {},
		isError,
		timestamp: BASE_TIME,
	};
}

function compaction() {
	return {
		type: "compaction",
		id: `compaction-${nextEntryId++}`,
		parentId: null,
		timestamp: new Date(BASE_TIME + 30_000).toISOString(),
		summary: "summary",
		firstKeptEntryId: "entry-1",
		tokensBefore: 100,
	};
}

test("three historical reads become one group seed", () => {
	resetTestConfig();
	const plan = planHistoricalGroups([
		entry(calls(["a", "b", "c"]), 0),
		entry(result("a"), 1),
		entry(result("b"), 2),
		entry(result("c"), 3),
	]);

	assert.equal(plan.toolCallIds.size, 3);
	assert.equal(plan.groups.length, 1);
	assert.deepEqual(plan.groups[0].members.map((member) => member.id), ["a", "b", "c"]);
	assert.ok(plan.groups[0].endedAt >= plan.groups[0].startedAt);
});

test("historical text and non-group tools break the run", () => {
	resetTestConfig();
	const withText = planHistoricalGroups([
		entry(calls(["a"]), 0),
		entry(result("a"), 1),
		entry(text("done"), 2),
		entry(calls(["b"]), 3),
		entry(result("b"), 4),
	]);
	assert.equal(withText.groups.length, 0);
	assert.equal(withText.toolCallIds.size, 2);

	const withBash = planHistoricalGroups([
		entry(calls(["a"]), 0),
		entry(assistant([toolCall("bash", "bash", { command: "echo hi" })]), 1),
		entry(calls(["b"]), 2),
	]);
	assert.equal(withBash.groups.length, 0);
	assert.equal(withBash.toolCallIds.size, 3);
});

test("historical compaction is a boundary", () => {
	resetTestConfig();
	const plan = planHistoricalGroups([
		entry(calls(["a"]), 0),
		compaction(),
		entry(calls(["b"]), 31),
	]);
	assert.equal(plan.groups.length, 0);
	assert.equal(plan.toolCallIds.size, 2);
});

test("historical custom entries and cache-warming notices are boundaries", () => {
	resetTestConfig();
	const custom = {
		type: "custom",
		id: "custom-1",
		parentId: "entry-1",
		timestamp: new Date(BASE_TIME + 1000).toISOString(),
		customType: "test",
	};
	const cacheWarm = {
		type: "usage",
		id: "usage-1",
		parentId: "entry-1",
		timestamp: new Date(BASE_TIME + 2000).toISOString(),
		kind: "cache_warm",
	};
	const plan = planHistoricalGroups([
		entry(calls(["a", "b"]), 0),
		custom,
		entry(calls(["c", "d"]), 3),
		cacheWarm,
		entry(calls(["e", "f"]), 4),
	]);
	assert.equal(plan.groups.length, 3);
	assert.deepEqual(
		plan.groups.map((group) => group.members.map((member) => member.id)),
		[
			["a", "b"],
			["c", "d"],
			["e", "f"],
		],
	);
	assert.equal(plan.toolCallIds.size, 6);
});

test("an image in the middle keeps the prefix grouped", () => {
	resetTestConfig();
	const plan = planHistoricalGroups([
		entry(calls(["a", "b", "c", "d"]), 0),
		entry(result("a"), 1),
		entry(result("b"), 2),
		entry(result("c", [{ type: "image", data: "abc", mimeType: "image/png" }]), 3),
		entry(result("d"), 4),
	]);

	assert.equal(plan.toolCallIds.size, 4);
	assert.equal(plan.groups.length, 1);
	assert.deepEqual(plan.groups[0].members.map((member) => member.id), ["a", "b"]);
});

test("an image at the head starts a new group for later members", () => {
	resetTestConfig();
	const plan = planHistoricalGroups([
		entry(calls(["a", "b", "c"]), 0),
		entry(result("a", [{ type: "image", data: "abc", mimeType: "image/png" }]), 1),
		entry(result("b"), 2),
		entry(result("c"), 3),
	]);
	assert.equal(plan.groups.length, 1);
	assert.deepEqual(plan.groups[0].members.map((member) => member.id), ["b", "c"]);
});

test("an image in the middle keeps the prefix and starts a later group", () => {
	resetTestConfig();
	const plan = planHistoricalGroups([
		entry(calls(["a", "b", "c", "d", "e"]), 0),
		entry(result("a"), 1),
		entry(result("b"), 2),
		entry(result("c", [{ type: "image", data: "abc", mimeType: "image/png" }]), 3),
		entry(result("d"), 4),
		entry(result("e"), 5),
	]);
	assert.deepEqual(
		plan.groups.map((group) => group.members.map((member) => member.id)),
		[
			["a", "b"],
			["d", "e"],
		],
	);
});

test("a later group after an image starts at its own first call", () => {
	resetTestConfig();
	const plan = planHistoricalGroups([
		entry(calls(["a", "b"]), 0),
		entry(calls(["c", "d", "e"]), 2),
		entry(result("a"), 3),
		entry(result("b"), 4),
		entry(result("c", [{ type: "image", data: "abc", mimeType: "image/png" }]), 5),
		entry(result("d"), 6),
		entry(result("e"), 7),
	]);

	assert.equal(plan.groups.length, 2);
	assert.equal(plan.groups[1].startedAt, BASE_TIME + 2000);
	assert.equal(plan.groups[1].members[0].startedAt, BASE_TIME + 2000);
	assert.ok(plan.groups[1].endedAt >= plan.groups[1].startedAt);
});

test("seeded history is reused by beginTool and then hands off to live calls", () => {
	resetTestConfig();
	const entries = [
		entry(calls(["a", "b", "c"]), 0),
		entry(result("a"), 1),
		entry(result("b"), 2),
		entry(result("c"), 3),
	];
	seedHistoricalGroups(entries);

	const first = beginTool("a", "read", { path: "a.ts" });
	assert.equal(activeGroup(first)?.members.length, 3);
	assert.equal(first?.group?.closed, true);
	assert.equal(beginTool("b", "read", { path: "b.ts" }), memberOf("b"));

	const live = beginTool("live-1", "read", { path: "live.ts" });
	assert.ok(live?.group);
	assert.notEqual(live?.group, first?.group);
	const live2 = beginTool("live-2", "read", { path: "live2.ts" });
	assert.equal(live2?.group, live?.group);
	assert.equal(activeGroup(live)?.members.length, 2);
});

test("preserveMembers rebinds history on members already rendered by Pi", () => {
	resetTestConfig();
	const a = beginTool("a", "read", { path: "a.ts" });
	const b = beginTool("b", "read", { path: "b.ts" });
	const c = beginTool("c", "read", { path: "c.ts" });
	assert.equal(activeGroup(a)?.members.length, 3);

	seedHistoricalGroups(
		[
			entry(calls(["a"]), 0),
			entry(text("between"), 1),
			entry(calls(["b", "c"]), 2),
		],
		{ preserveMembers: true },
	);

	assert.equal(memberOf("a")?.group, undefined);
	assert.equal(activeGroup(memberOf("b"))?.members.length, 2);
	assert.deepEqual(activeGroup(memberOf("b"))?.members.map((member) => member.id), ["b", "c"]);
	assert.equal(memberOf("c")?.group, memberOf("b")?.group);
});

test("historical standalone calls do not get folded into a new group", () => {
	resetTestConfig();
	seedHistoricalGroups([
		entry(calls(["a"]), 0),
		entry(text("done"), 1),
		entry(calls(["b"]), 2),
	]);

	assert.equal(beginTool("a", "read", {}), undefined);
	assert.equal(beginTool("b", "read", {}), undefined);
	const live = beginTool("live-1", "read", {});
	assert.ok(live?.group);
	assert.notEqual(live?.group, memberOf("a")?.group);
	const live2 = beginTool("live-2", "read", {});
	assert.equal(live2?.group, live?.group);
});

test("grouping off makes historical calls standalone", () => {
	resetTestConfig();
	const config = createDefaultConfig();
	config.grouping.enabled = false;
	setConfig(config);

	const plan = planHistoricalGroups([entry(calls(["a", "b", "c"]), 0)]);
	assert.equal(plan.groups.length, 0);
	seedHistoricalGroups([entry(calls(["a", "b", "c"]), 0)]);
	assert.equal(beginTool("a", "read", {}), undefined);
	assert.equal(beginTool("b", "read", {}), undefined);
	assert.equal(beginTool("c", "read", {}), undefined);
});

test("history with no result keeps a pending group and a finite timestamp", () => {
	resetTestConfig();
	const plan = planHistoricalGroups([entry(calls(["a", "b"]), 0)]);
	assert.equal(plan.groups.length, 1);
	assert.equal(plan.groups[0].endedAt, plan.groups[0].startedAt);

	seedHistoricalGroups([entry(calls(["a", "b"]), 0)]);
	const first = beginTool("a", "read", {});
	assert.equal(activeGroup(first)?.members.length, 2);
	assert.equal(first?.group?.endedAt, first?.group?.startedAt);
});
