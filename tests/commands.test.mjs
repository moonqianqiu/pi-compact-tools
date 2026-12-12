import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { handleCompactCommand } from "../dist/commands.js";
import { createDefaultConfig, setConfig } from "../dist/config.js";
import { isGroupKind, resolvePolicy } from "../dist/policy.js";

beforeEach(() => setConfig(createDefaultConfig()));

function makeContext() {
	const messages = [];
	return {
		messages,
		ctx: {
			ui: {
				notify(message, type = "info") {
					messages.push({ message, type });
				},
			},
		},
	};
}

test("show reports the current config", () => {
	const { ctx, messages } = makeContext();
	handleCompactCommand("", ctx);
	assert.equal(messages.length, 1);
	assert.match(messages[0].message, /grouping on/);
	assert.match(messages[0].message, /read=line/);
});

test("group off and on take effect immediately", () => {
	const { ctx } = makeContext();
	assert.equal(isGroupKind("read"), true);
	handleCompactCommand("group off", ctx);
	assert.equal(isGroupKind("read"), false);
	handleCompactCommand("group on", ctx);
	assert.equal(isGroupKind("read"), true);
});

test("preset quiet keeps grouping and changes densities", () => {
	const { ctx } = makeContext();
	handleCompactCommand("group off", ctx);
	handleCompactCommand("preset quiet", ctx);
	assert.equal(isGroupKind("read"), false);
	assert.equal(resolvePolicy("bash").density, "line");
	assert.equal(resolvePolicy("read").density, "line");
});

test("preset verbose shows previews for known tools", () => {
	const { ctx } = makeContext();
	handleCompactCommand("preset verbose", ctx);
	assert.equal(resolvePolicy("read").density, "preview");
	assert.equal(resolvePolicy("bash").density, "preview");
});

test("unknown command and invalid preset are warnings", () => {
	const { ctx, messages } = makeContext();
	handleCompactCommand("nope", ctx);
	assert.equal(messages.at(-1)?.type, "warning");
	handleCompactCommand("preset loud", ctx);
	assert.equal(messages.at(-1)?.type, "warning");
});
