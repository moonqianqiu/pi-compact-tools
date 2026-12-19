import type { AgentToolResult, Theme } from "@earendil-works/pi-coding-agent";
import { sanitizeText, textOf } from "../util.js";

const DIFF_HEADER = /^(?:@@|\+\+\+|---)/;

/**
 * Result text as renderable rows: diff rows on the diff palette, everything else
 * on the output palette, plus an image count when the result has no body text.
 * Shared by the expanded-row fallback and the grouped member body.
 */
export function resultTextLines(result: AgentToolResult<unknown>, theme: Theme): string[] {
	const text = textOf(result);
	const images = result.content.filter((part) => part.type === "image").length;
	if (!text.trim() && images === 0) return [theme.fg("muted", "(no output)")];

	const lines = text.trim() ? text.split(/\r?\n/).map((line) => paintLine(theme, expandTabs(line))) : [];
	if (images > 0) lines.push(theme.fg("muted", `[${images} ${images === 1 ? "image" : "images"}]`));
	return lines;
}

/** Diff payload that the tool put in `details` rather than in the text body. */
export function diffBodyLines(result: AgentToolResult<unknown>, theme: Theme): string[] | undefined {
	const diff = sanitizedDiff(result);
	if (diff === undefined) return undefined;
	return diff.split(/\r?\n/).map((line) => paintLine(theme, expandTabs(line)));
}

/**
 * Painted diff rows after trimming outer blank lines, clipped to `limit` rows.
 * Collapsed group bodies only show a few rows, so paint just that prefix while
 * scanning the rest of the diff only to keep the hidden-row count exact.
 */
export function diffBodyRows(
	result: AgentToolResult<unknown>,
	theme: Theme,
	limit = Number.POSITIVE_INFINITY,
): { lines: string[]; total: number } | undefined {
	const diff = sanitizedDiff(result);
	if (diff === undefined) return undefined;
	const maxRows = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : Number.POSITIVE_INFINITY;
	const lines: string[] = [];
	let total = 0;
	let pendingBlank = 0;
	let started = false;
	let index = 0;
	while (index <= diff.length) {
		let end = diff.indexOf("\n", index);
		if (end === -1) end = diff.length;
		const line = diff.slice(index, end);
		if (!started) {
			if (line.trim().length > 0) {
				started = true;
				total = 1;
				if (lines.length < maxRows) lines.push(paintLine(theme, expandTabs(line)));
			}
		} else if (line.trim().length === 0) {
			pendingBlank++;
			if (lines.length < maxRows) lines.push(paintLine(theme, expandTabs(line)));
		} else {
			total += pendingBlank + 1;
			pendingBlank = 0;
			if (lines.length < maxRows) lines.push(paintLine(theme, expandTabs(line)));
		}
		if (end === diff.length) break;
		index = end + 1;
	}
	// Tentatively painted trailing blank rows are outside the trimmed range.
	if (lines.length > total) lines.length = total;
	return { lines, total };
}

function sanitizedDiff(result: AgentToolResult<unknown>): string | undefined {
	const diff = (result.details as { diff?: unknown } | undefined)?.diff;
	if (typeof diff !== "string" || !diff.trim()) return undefined;
	return sanitizeText(diff);
}

function expandTabs(line: string): string {
	return line.replace(/\t/g, "    ");
}

function paintLine(theme: Theme, line: string): string {
	if (DIFF_HEADER.test(line)) return theme.fg("toolDiffContext", line);
	if (line.startsWith("+")) return theme.fg("toolDiffAdded", line);
	if (line.startsWith("-")) return theme.fg("toolDiffRemoved", line);
	return theme.fg("toolOutput", line);
}
