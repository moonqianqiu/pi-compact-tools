// Group card benchmark. Not a test: it prints the render cost of one group head at
// a few sizes so a change to the card can be compared with the numbers in
// docs/backlog.zh-CN.md (#3). Run `npm run bench` after `npm run build`.
//
// The theme is a pass-through stub: no ANSI codes are emitted, so measured times
// are a lower bound of a real terminal repaint. What matters here is the shape of
// the curve and the cold/warm ratio of the per-member row cache.

import { Text } from "@earendil-works/pi-tui";
import { GroupCard } from "../dist/render/group.js";
import { attachMember, beginTool, resetGrouping } from "../dist/grouping.js";
import { createDefaultConfig, setConfig } from "../dist/config.js";

setConfig(createDefaultConfig());

const theme = {
	fg: (_color, text) => text,
	bg: (_color, text) => text,
	bold: (text) => text,
};
const cwd = "D:/repo";
const width = 100;

function body(lines) {
	return Array.from({ length: lines }, (_, i) => `  ${i + 1}|a1b|const value${i} = await refresh(token);`).join("\n");
}

function makeGroup(n, linesPerResult = 40) {
	resetGrouping();
	const members = [];
	for (let i = 0; i < n; i++) {
		const member = beginTool(`id-${i}`, "read", { path: `src/file${i}.ts`, offset: 1, limit: 40 });
		const state = { hasResult: true, isError: false, isPartial: false };
		state.result = {
			content: [{ type: "text", text: `src/file${i}.ts · lines 1-40 of 120\n${body(linesPerResult)}` }],
			details: {},
		};
		const base = {
			renderCall: () => new Text("call"),
			renderResult: (result) => new Text(result.content.map((part) => (part.type === "text" ? part.text : "")).join("\n")),
		};
		attachMember(member, base, state, {
			cwd,
			isPartial: false,
			isError: false,
			expanded: false,
			outputPad: 0,
			state,
			args: member.args,
			toolCallId: member.id,
			invalidate: () => {},
		});
		members.push(member);
	}
	return members[0].group;
}

const card = (group, expanded) => new GroupCard(group, theme, expanded, 0, () => {});
const time = (fn, rounds) => {
	fn();
	const start = performance.now();
	for (let i = 0; i < rounds; i++) fn();
	return (performance.now() - start) / rounds;
};

console.log(`group card · width ${width} · stub theme (no ANSI)\n`);

// Prime the JIT so the smallest case is not dominated by first-call compilation.
{
	const warm = makeGroup(20);
	for (let i = 0; i < 50; i++) {
		card(warm, false).render(width);
		card(warm, true).render(width);
	}
}

console.log("members  collapsed  expanded   rows");
for (const n of [10, 50, 100, 200, 500]) {
	// Production builds a new card every repaint; the row cache lives on the
	// members, so a fresh card per round measures the steady state.
	const collapsedGroup = makeGroup(n);
	card(collapsedGroup, false).render(width);
	const collapsed = time(() => card(collapsedGroup, false).render(width), 30);
	const expandedGroup = makeGroup(n);
	const expanded = time(() => card(expandedGroup, true).render(width), 5);
	const rows = card(expandedGroup, true).render(width).length;
	console.log(
		`${String(n).padStart(7)}  ${collapsed.toFixed(3).padStart(9)}  ${expanded.toFixed(2).padStart(8)}  ${String(rows).padStart(5)}`,
	);
}

resetGrouping();
global.gc?.();
const before = process.memoryUsage().heapUsed;
const big = makeGroup(1000, 8);
card(big, false).render(width);
card(big, true).render(width);
global.gc?.();
const after = process.memoryUsage().heapUsed;
console.log(`\n1000 members × 8 lines: retained heap ${((after - before) / 1024 / 1024).toFixed(1)} MB (includes row caches)`);
resetGrouping();
