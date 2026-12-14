import assert from "node:assert/strict";
import { test } from "node:test";
import { diffBodyLines } from "../dist/render/result-text.js";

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
