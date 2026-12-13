import { isAbsolute, relative, resolve } from "node:path";
import { stripTerminalSequences, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
export const PREVIEW_MAX_CHARS = 64 * 1024;
export function sanitizeLabel(value) {
    if (typeof value !== "string")
        return "";
    return stripTerminalSequences(value)
        .replace(/\r?\n/g, " ")
        .replace(/\t/g, " ")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}
export function textOf(result, limit = PREVIEW_MAX_CHARS) {
    const parts = [];
    let used = 0;
    for (const part of result.content ?? []) {
        if (part.type !== "text" || typeof part.text !== "string")
            continue;
        const remaining = limit - used;
        if (remaining <= 0)
            break;
        const chunk = part.text.slice(0, remaining);
        parts.push(chunk);
        used += chunk.length;
    }
    return parts.join("\n");
}
export function textLines(result, limit = PREVIEW_MAX_CHARS) {
    return textOf(result, limit)
        .split(/\r?\n/)
        .map((line) => stripTerminalSequences(line)
        .replace(/\t/g, "    ")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
        .trimEnd())
        .filter((line) => line.trim().length > 0);
}
export function lineCount(text) {
    if (!text)
        return 0;
    const lines = text.split(/\r?\n/);
    if (lines.length > 1 && lines.at(-1) === "")
        lines.pop();
    return lines.length;
}
export function formatDuration(ms) {
    if (ms === undefined || !Number.isFinite(ms) || ms < 0)
        return undefined;
    if (ms < 1000)
        return `${Math.max(1, Math.round(ms))}ms`;
    if (ms < 60_000)
        return `${(ms / 1000).toFixed(1)}s`;
    const totalSeconds = Math.round(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}m ${seconds}s`;
}
export function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0)
        return "0 B";
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
export function displayPath(raw, cwd) {
    if (typeof raw !== "string" || raw.length === 0)
        return "";
    const normalized = raw.replace(/\\/g, "/");
    try {
        if (!isAbsolute(raw))
            return sanitizeLabel(normalized);
        const rel = relative(cwd, resolve(cwd, raw)).replace(/\\/g, "/");
        return sanitizeLabel(rel && !rel.startsWith("../") ? rel : normalized);
    }
    catch {
        return sanitizeLabel(normalized);
    }
}
export function firstStringArg(args) {
    if (!args || typeof args !== "object")
        return undefined;
    const record = args;
    for (const key of ["file_path", "path", "command", "pattern", "query", "url", "action"]) {
        const value = record[key];
        if (typeof value === "string" && value.trim())
            return value;
    }
    for (const value of Object.values(record)) {
        if (typeof value === "string" && value.trim())
            return value;
    }
    return undefined;
}
export function truncatePlain(text, width) {
    return truncateToWidth(text, Math.max(0, width), "…", false);
}
/**
 * Keep both the beginning and the end of a value. Shell commands are the
 * motivating case: the executable/branch is at the front, while the path or
 * argument that identifies the call is often at the back. A normal end
 * truncation loses exactly the useful half.
 */
export function truncateMiddle(text, width) {
    const max = Math.max(0, Math.floor(width));
    if (max === 0)
        return "";
    if (visibleWidth(text) <= max)
        return text;
    const ellipsis = "…";
    const ellipsisWidth = visibleWidth(ellipsis);
    if (max <= ellipsisWidth)
        return truncateToWidth(ellipsis, max, "", false);
    const graphemes = splitGraphemes(text);
    const available = max - ellipsisWidth;
    // Bias toward the command name, but keep enough tail to identify the target.
    const headBudget = Math.max(1, Math.floor(available * 0.6));
    const tailBudget = Math.max(0, available - headBudget);
    const head = takeStart(graphemes, headBudget);
    const tail = takeEnd(graphemes, head.count, tailBudget);
    const result = `${head.text}${ellipsis}${tail.text}`;
    if (visibleWidth(result) <= max && head.count + tail.count < graphemes.length)
        return result;
    return truncateToWidth(text, max, ellipsis, false);
}
function splitGraphemes(text) {
    try {
        const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
        return Array.from(segmenter.segment(text), (part) => part.segment);
    }
    catch {
        return Array.from(text);
    }
}
function takeStart(graphemes, budget) {
    let text = "";
    let used = 0;
    let count = 0;
    for (const grapheme of graphemes) {
        const width = visibleWidth(grapheme);
        if (used + width > budget)
            break;
        text += grapheme;
        used += width;
        count++;
    }
    return { text, count };
}
function takeEnd(graphemes, headCount, budget) {
    let text = "";
    let used = 0;
    let count = 0;
    for (let index = graphemes.length - 1; index >= headCount; index--) {
        const grapheme = graphemes[index] ?? "";
        const width = visibleWidth(grapheme);
        if (used + width > budget)
            break;
        text = grapheme + text;
        used += width;
        count++;
    }
    return { text, count };
}
export function widthOf(text) {
    return visibleWidth(text);
}
//# sourceMappingURL=util.js.map