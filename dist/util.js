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
    return text.split(/\r?\n/).length;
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
            return normalized;
        const rel = relative(cwd, resolve(cwd, raw)).replace(/\\/g, "/");
        return rel && !rel.startsWith("../") ? rel : normalized;
    }
    catch {
        return normalized;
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
export function widthOf(text) {
    return visibleWidth(text);
}
//# sourceMappingURL=util.js.map