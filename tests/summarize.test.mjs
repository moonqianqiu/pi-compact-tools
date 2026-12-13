import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSummary } from "../dist/render/summarize.js";

const cwd = process.cwd();
const context = {
	cwd,
	isPartial: false,
	isError: false,
	expanded: false,
	outputPad: 0,
};
const policy = { density: "compact" };

function state(overrides = {}) {
	return {
		hasResult: true,
		isError: false,
		...overrides,
	};
}

function result(text, details = {}) {
	return { content: [{ type: "text", text }], details };
}

function summary(toolName, args, stateValue, policyValue = policy, contextValue = context) {
	return buildSummary({
		toolName,
		args,
		state: stateValue,
		context: contextValue,
		policy: policyValue,
		width: 78,
	});
}

test("read summary prefers details.lines and offset/limit", () => {
	const value = summary(
		"read",
		{ path: "src/a.ts", offset: 2, limit: 3 },
		state({ result: result("src/a.ts · lines 2-4 of 10\n1|a", { lines: 10 }) }),
	);
	assert.equal(value.target, "src/a.ts");
	assert.equal(value.stats, "2-4/10");
});

test("running summaries use progress labels without a result", () => {
	assert.equal(summary("read", { path: "a.ts" }, state({ hasResult: false })).stats, "reading…");
	assert.equal(summary("write", { path: "a.ts", content: "x" }, state({ hasResult: false })).stats, "writing…");
	assert.equal(summary("grep", { pattern: "x" }, state({ hasResult: false })).stats, "searching…");
	assert.equal(summary("find", { pattern: "*" }, state({ hasResult: false })).stats, "searching…");
	assert.equal(summary("ls", { path: "." }, state({ hasResult: false })).stats, "listing…");
});

test("grep, find and ls count visible result lines", () => {
	const grep = summary("grep", { pattern: "foo" }, state({
		result: result("src/a.ts:1:foo\nsrc/b.ts:2:foo\n... truncated"),
	}));
	assert.equal(grep.stats, "2 matches · 2 files");

	const find = summary("find", { pattern: "*.ts" }, state({
		result: result("src/a.ts\nsrc/b.ts\n[Truncated]"),
	}));
	assert.equal(find.stats, "2 files");

	const ls = summary("ls", { path: "." }, state({
		result: result("src\ntests"),
	}));
	assert.equal(ls.stats, "2 entries");

	assert.equal(summary("grep", { pattern: "x" }, state({ result: result("No matches found") })).stats, "0 matches");
	assert.equal(summary("find", { pattern: "x" }, state({ result: result("No files found") })).stats, "0 files");
	assert.equal(summary("ls", { path: "." }, state({ result: result("No entries found") })).stats, "0 entries");
});

test("grep and find titles show a non-default search scope", () => {
	const grep = summary("grep", { pattern: "foo", path: "src/lib" }, state({
		result: result("src/lib/a.ts:1:foo"),
	}));
	assert.equal(grep.target, '"foo" in src/lib');

	const find = summary("find", { pattern: "*.ts", path: "tests" }, state({
		result: result("tests/a.test.mjs"),
	}));
	assert.equal(find.target, '"*.ts" in tests');

	assert.equal(summary("grep", { pattern: "foo" }, state({ result: result("src/a.ts:1:foo") })).target, '"foo"');
	assert.equal(summary("grep", { pattern: "foo", path: "." }, state({ result: result("src/a.ts:1:foo") })).target, '"foo"');
	assert.equal(summary("grep", { pattern: "foo", path: cwd }, state({ result: result("src/a.ts:1:foo") })).target, '"foo"');
});

test("limit and byte truncation add an explicit lower-bound marker", () => {
	const grep = summary("grep", { pattern: "foo" }, state({
		result: result("src/a.ts:1:foo\nsrc/b.ts:2:foo", {
			matchLimitReached: 100,
			linesTruncated: true,
		}),
	}));
	assert.equal(grep.stats, "2+ matches · 2 files · lines truncated");

	const find = summary("find", { pattern: "*.ts" }, state({
		result: result("src/a.ts\nsrc/b.ts", { resultLimitReached: 100 }),
	}));
	assert.equal(find.stats, "2+ files");

	const ls = summary("ls", { path: "." }, state({
		result: result("src\ntests", { entryLimitReached: 100 }),
	}));
	assert.equal(ls.stats, "2+ entries");

	const truncated = summary("find", { pattern: "*.ts" }, state({
		result: result("src/a.ts", { truncation: { truncated: true } }),
	}));
	assert.equal(truncated.stats, "1+ file");

	const linesOnly = summary("grep", { pattern: "foo" }, state({
		result: result("src/a.ts:1:foo", { linesTruncated: true }),
	}));
	assert.equal(linesOnly.stats, "1 match · 1 file · lines truncated");
});

test("write, shell success and shell failure expose their own stats", () => {
	const write = summary("write", { path: "a.ts", content: "a\nb" }, state({
		result: result("Successfully wrote to a.ts"),
	}));
	assert.equal(write.stats, "+2 lines · 3 B");

	const trailingNewline = summary("write", { path: "a.ts", content: "a\nb\n" }, state({
		result: result("Successfully wrote to a.ts"),
	}));
	assert.equal(trailingNewline.stats, "+2 lines · 4 B");

	const bash = summary("bash", { command: "pnpm test" }, state({
		result: result("start\ndone"),
		startedAt: Date.now(),
	}), policy, { ...context, durationMs: 1250 });
	assert.equal(bash.stats, "1.3s");
	assert.equal(bash.status, "success");
	assert.equal(bash.preview, "done");

	const failed = summary("powershell", { command: "Get-ChildItem" }, state({
		result: result("Command exited with code 1\naccess denied"),
		isError: true,
	}));
	assert.equal(failed.stats, "exit 1");
	assert.equal(failed.preview, "Command exited with code 1");
	assert.equal(failed.previewKind, "error");
	assert.equal(failed.status, "error");
});

test("generic fallback reports images and empty output", () => {
	const image = summary("mcp/remote_image", { query: "cat" }, state({
		result: { content: [{ type: "image", data: "abc", mimeType: "image/png" }], details: {} },
	}));
	assert.equal(image.preview, "[1 image]");

	const empty = summary("mcp/empty", {}, state({ result: { content: [], details: {} } }));
	assert.equal(empty.preview, "[no output]");
	assert.equal(empty.status, undefined);
});

test("preview density returns one preview line for read and write", () => {
	const previewPolicy = { density: "preview" };
	const read = summary("read", { path: "a.ts" }, state({
		result: result("a.ts · lines 1-2 of 2\n1|a\n2|b"),
	}), previewPolicy);
	assert.equal(read.preview, "1|a");

	const write = summary("write", { path: "a.ts", content: "first\nsecond" }, state({
		result: result("ok"),
	}), previewPolicy);
	assert.equal(write.preview, "first");
});

test("read summary counts Pi 1.10 headerless content", () => {
	const value = summary(
		"read",
		{ path: "demo/alpha.txt" },
		state({ result: result("alpha line 1\nalpha line 2\nalpha line 3\nalpha line 4\n") }),
		{ density: "preview" },
	);
	assert.equal(value.stats, "4 lines");
	assert.equal(value.preview, "alpha line 1");
});

test("read summary drops an old header but keeps its total", () => {
	const value = summary(
		"read",
		{ file_path: "probe.txt" },
		state({ result: result("probe.txt · 8 lines\nabc|L1\nabc|L2") }),
		{ density: "preview" },
	);
	assert.equal(value.stats, "8 lines");
	assert.equal(value.preview, "abc|L1");
});
