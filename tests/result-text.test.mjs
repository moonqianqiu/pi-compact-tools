import assert from "node:assert/strict";
import { test } from "node:test";
import { diffBodyLines, diffBodyRows } from "../dist/render/result-text.js";

const theme = { fg: (_token, text) => text };

test("diff payload is sanitized before painting", () => {
	const lines = diffBodyLines({ content: [], details: { diff: "\u001b[31m-a\u001b[0m\n+b" } }, theme);
	assert.deepEqual(lines, ["-a", "+b"]);
});

test("diff payload expands tabs before painting", () => {
	const lines = diffBodyLines({ content: [], details: { diff: "-\ta" } }, theme);
	assert.deepEqual(lines, ["-    a"]);
});

test("a non-string or blank diff payload is ignored", () => {
	assert.equal(diffBodyLines({ content: [], details: { diff: 1 } }, theme), undefined);
	assert.equal(diffBodyLines({ content: [], details: { diff: "   " } }, theme), undefined);
	assert.equal(diffBodyLines({ content: [], details: {} }, theme), undefined);
});

test("diffBodyRows trims outer blank rows and paints only the limited prefix", () => {
	let paints = 0;
	const counting = {
		fg: (_token, text) => {
			paints++;
			return `<${text}>`;
		},
	};
	const diff = "\n   \n@@ hunk\n-old\n\n+new\n\n";
	const rows = diffBodyRows({ content: [], details: { diff } }, counting, 3);
	assert.deepEqual(rows, { lines: ["<@@ hunk>", "<-old>", "<>"], total: 4 });
	assert.equal(paints, 3, "rows beyond the limit are counted without being painted");
});

test("diffBodyRows counts CR and Unicode line separators after sanitizing", () => {
	const rows = diffBodyRows({ content: [], details: { diff: "\u001b[31m-a\r\n-b\r-c\u2028+d\u001b[0m" } }, theme, 2);
	assert.deepEqual(rows, { lines: ["-a", "-b"], total: 4 });
});

test("diffBodyRows ignores blank diff payloads and yields zero rows for escape-only payloads", () => {
	assert.equal(diffBodyRows({ content: [], details: { diff: 1 } }, theme), undefined);
	assert.equal(diffBodyRows({ content: [], details: { diff: " \n\t\n" } }, theme), undefined);
	assert.deepEqual(diffBodyRows({ content: [], details: { diff: "\u001b[0m" } }, theme), { lines: [], total: 0 });
});
