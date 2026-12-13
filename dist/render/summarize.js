import { stripTerminalSequences, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { resolve } from "node:path";
import { getConfig } from "../config.js";
import { displayPath, firstStringArg, formatBytes, formatDuration, lineCount, sanitizeLabel, textLines, textOf, truncateMiddle, } from "../util.js";
function recordOf(args) {
    return args && typeof args === "object" ? args : {};
}
function numeric(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function capCount(count) {
    return count >= 1000 ? "999+" : String(count);
}
function countLabel(count, more) {
    const text = capCount(count);
    return more && !text.endsWith("+") ? `${text}+` : text;
}
function resultLimitMarkers(details, toolName) {
    const truncation = details.truncation && typeof details.truncation === "object"
        ? details.truncation
        : undefined;
    const limit = numeric(details.matchLimitReached) ??
        numeric(details.resultLimitReached) ??
        numeric(details.entryLimitReached);
    return {
        more: Boolean(limit) || truncation?.truncated === true,
        linesTruncated: toolName === "grep" && details.linesTruncated === true,
    };
}
function plural(count, one, many) {
    return count === 1 ? one : many;
}
function pathOf(args, cwd) {
    const record = recordOf(args);
    return displayPath(record.file_path ?? record.path, cwd);
}
function searchScopeOf(args, cwd) {
    const value = recordOf(args).path;
    if (typeof value !== "string" || value.trim().length === 0)
        return "";
    const path = value.trim();
    if (path === ".")
        return "";
    try {
        if (resolve(cwd, path) === resolve(cwd))
            return "";
    }
    catch {
        // Fall through to the sanitized display value below.
    }
    const display = displayPath(path, cwd);
    return display ? `in ${display}` : "";
}
function quoted(value) {
    try {
        return JSON.stringify(value);
    }
    catch {
        return `"${sanitizeLabel(value)}"`;
    }
}
function parseExitCode(text) {
    const match = text.match(/\b(?:exit(?:ed)?(?: with)? code|exit)\s*[:=]?\s*(-?\d+)\b/i);
    if (!match)
        return undefined;
    const value = Number(match[1]);
    return Number.isFinite(value) ? value : undefined;
}
function countDiff(text) {
    let added = 0;
    let removed = 0;
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trimEnd();
        if (line.startsWith("+++") || line.startsWith("---"))
            continue;
        if (line.startsWith("+"))
            added++;
        else if (line.startsWith("-"))
            removed++;
    }
    return { added, removed };
}
function firstDiffLine(lines) {
    for (const line of lines) {
        const text = line.trimStart();
        if (/^\+\s|^\+\S/.test(text) && !text.startsWith("+++"))
            return text;
    }
    for (const line of lines) {
        const text = line.trimStart();
        if (/^-\s|^-\S/.test(text) && !text.startsWith("---"))
            return text;
    }
    return undefined;
}
/**
 * Pick the first changed block: one removed line and one added line. Staying
 * inside the first block avoids pairing a `-` from one hunk with a `+` from
 * another, which would misrepresent the edit.
 */
function diffPreviewLines(lines, max = 2) {
    const block = [];
    for (const raw of lines) {
        const text = raw.trimStart();
        if (!text || text.startsWith("+++") || text.startsWith("---"))
            continue;
        if (text.startsWith("@@")) {
            if (block.length > 0)
                break;
            continue;
        }
        if (text.startsWith("+") || text.startsWith("-")) {
            block.push(text);
            const hasRemoved = block.some((line) => line.startsWith("-"));
            const hasAdded = block.some((line) => line.startsWith("+"));
            if (hasRemoved && hasAdded)
                break;
            continue;
        }
        if (block.length > 0)
            break;
    }
    if (block.length === 0)
        return [];
    const removed = block.find((line) => line.startsWith("-"));
    const added = block.find((line) => line.startsWith("+"));
    return [removed, added]
        .filter((line) => Boolean(line))
        .slice(0, Math.max(1, max));
}
function renderedLines(component, width) {
    if (!component)
        return [];
    try {
        return component
            .render(Math.max(1, width))
            .map((line) => sanitizeLabel(stripTerminalSequences(line)))
            .filter(Boolean);
    }
    catch {
        return [];
    }
}
function readStatsWithTotal(args, total, lines) {
    const record = recordOf(args);
    const offset = numeric(record.offset) ?? 1;
    const limit = numeric(record.limit);
    // Pi 1.10 returns read content without a path/line-count header. Older
    // results may still carry one; use the header only to recover the total,
    // never subtract it from the content line count.
    const totalLines = total ?? (lines.length > 0 ? lines.length : undefined);
    if (totalLines && totalLines > 0) {
        if (limit && limit > 0) {
            const end = Math.min(totalLines, offset + limit - 1);
            return `${offset}-${end}/${totalLines}`;
        }
        return `${totalLines} lines`;
    }
    if (limit && limit > 0)
        return `${offset}-${offset + limit - 1}`;
    return undefined;
}
/**
 * Drop the optional `path · N lines` / `path · lines 1-40 of 120` header
 * emitted by older Pi read results. Pi 1.10 emits only file content.
 */
function readContentLines(lines) {
    if (lines.length === 0)
        return [];
    const first = lines[0] ?? "";
    const looksLikeHeader = /^\S.*\s·\s+(?:lines?\s+)?\d+(?:-\d+)?(?:\s+of\s+\d+)?\s+lines?\b/.test(first) ||
        /^\S.*\s·\s+lines?\s+\d+-\d+\s+of\s+\d+\b/.test(first);
    return looksLikeHeader ? lines.slice(1) : [...lines];
}
function editStats(args, state, lines) {
    const details = (state.result?.details ?? {});
    const added = numeric(details.added);
    const removed = numeric(details.removed);
    if (added !== undefined || removed !== undefined) {
        return `+${added ?? 0} -${removed ?? 0}`;
    }
    const diff = typeof details.diff === "string" ? details.diff : lines.join("\n");
    const counts = countDiff(diff);
    if (counts.added || counts.removed)
        return `+${counts.added} -${counts.removed}`;
    for (const line of lines) {
        const match = line.match(/\(([+-]?\d+)\s+([+-]?\d+)\)/);
        if (match) {
            let plus = 0;
            let minus = 0;
            for (const token of [match[1], match[2]]) {
                const value = Math.abs(Number(token));
                if (token?.startsWith("-"))
                    minus += value;
                else
                    plus += value;
            }
            if (plus || minus)
                return `+${plus} -${minus}`;
        }
    }
    const record = recordOf(args);
    const editCount = Array.isArray(record.edits) ? record.edits.length : 0;
    if (editCount > 0)
        return `${editCount} ${plural(editCount, "edit", "edits")}`;
    if (typeof record.oldText === "string" && typeof record.newText === "string")
        return "1 edit";
    return undefined;
}
function grepStats(text, lines, markers) {
    if (/no matches/i.test(text))
        return "0 matches";
    const files = new Set();
    let matches = 0;
    for (const line of lines) {
        if (line.startsWith("...") || line.startsWith("[Truncated"))
            continue;
        const match = line.match(/^(.+?):(\d+)(?::\d+)?:/);
        if (match) {
            matches++;
            files.add(match[1] ?? "");
        }
    }
    if (matches === 0)
        return "0 matches";
    const fileSuffix = files.size > 0 ? ` · ${capCount(files.size)} ${plural(files.size, "file", "files")}` : "";
    const truncatedSuffix = markers.linesTruncated ? " · lines truncated" : "";
    return `${countLabel(matches, markers.more)} ${plural(matches, "match", "matches")}${fileSuffix}${truncatedSuffix}`;
}
function plainCount(text, lines, singular, pluralWord, markers) {
    if (/no (?:files|entries|results)/i.test(text))
        return `0 ${pluralWord}`;
    const visible = lines.filter((line) => !line.startsWith("...") && !line.startsWith("[Truncated"));
    const count = visible.length;
    return `${countLabel(count, markers.more)} ${plural(count, singular, pluralWord)}`;
}
function bashPreview(text, lines, running) {
    if (running)
        return lines[lines.length - 1] ?? "… running";
    return lines[lines.length - 1] ?? "(no output)";
}
function editPreview(args, state, lines, width) {
    const fromResult = firstDiffLine(lines);
    if (fromResult)
        return fromResult;
    const details = (state.result?.details ?? {});
    if (typeof details.diff === "string") {
        const fromDetails = firstDiffLine(details.diff.split(/\r?\n/));
        if (fromDetails)
            return fromDetails;
    }
    const fromBase = firstDiffLine(renderedLines(state.callBase, width));
    if (fromBase)
        return fromBase;
    const record = recordOf(args);
    const edits = Array.isArray(record.edits) ? record.edits : [];
    const first = edits[0];
    if (first && typeof first === "object") {
        const edit = first;
        const from = edit.from;
        const text = edit.text;
        if (typeof from === "string" && from.trim()) {
            if (typeof text === "string") {
                const count = lineCount(text);
                return `${from} → ${count} ${plural(count, "line", "lines")}`;
            }
            return `${from} → ${edits.length} ${plural(edits.length, "edit", "edits")}`;
        }
    }
    if (edits.length > 0)
        return `${edits.length} ${plural(edits.length, "edit", "edits")}`;
    return undefined;
}
function editDiffPreview(args, state, lines, width) {
    const candidates = [];
    candidates.push(diffPreviewLines(lines));
    const details = (state.result?.details ?? {});
    if (typeof details.diff === "string")
        candidates.push(diffPreviewLines(details.diff.split(/\r?\n/)));
    candidates.push(diffPreviewLines(renderedLines(state.callBase, width)));
    for (const candidate of candidates) {
        if (candidate.length > 0)
            return candidate;
    }
    const fallback = editPreview(args, state, lines, width);
    return fallback ? [fallback] : undefined;
}
function writeStats(args) {
    const content = recordOf(args).content;
    if (typeof content !== "string")
        return undefined;
    const lines = lineCount(content);
    return `+${lines} ${plural(lines, "line", "lines")} · ${formatBytes(Buffer.byteLength(content, "utf8"))}`;
}
function runningStats(toolName, state, context) {
    if (state.hasResult && !context.isPartial)
        return undefined;
    switch (toolName) {
        case "read":
            return "reading…";
        case "grep":
        case "find":
            return "searching…";
        case "ls":
            return "listing…";
        case "write":
            return "writing…";
        case "bash":
        case "powershell": {
            const elapsed = state.startedAt ? Date.now() - state.startedAt : undefined;
            return formatDuration(context.durationMs ?? elapsed) ?? "running…";
        }
        case "edit": {
            return "editing…";
        }
        default:
            return undefined;
    }
}
export function targetOf(toolName, args, cwd) {
    const record = recordOf(args);
    switch (toolName) {
        case "read":
        case "write":
        case "edit":
            return pathOf(args, cwd);
        case "bash":
        case "powershell": {
            const command = sanitizeLabel(record.command);
            return command || "";
        }
        case "grep": {
            const pattern = sanitizeLabel(record.pattern);
            if (!pattern)
                return "";
            const scope = searchScopeOf(args, cwd);
            return scope ? `${quoted(pattern)} ${scope}` : quoted(pattern);
        }
        case "find": {
            const pattern = sanitizeLabel(record.pattern);
            if (!pattern)
                return "";
            const scope = searchScopeOf(args, cwd);
            return scope ? `${quoted(pattern)} ${scope}` : quoted(pattern);
        }
        case "ls":
            return displayPath(record.path, cwd) || ".";
        default: {
            const value = firstStringArg(args);
            return value ? sanitizeLabel(value) : "";
        }
    }
}
export function buildSummary(input) {
    const { toolName, args, state, context, width, policy } = input;
    const result = state.result;
    const limit = getConfig().previewMaxChars;
    const text = result ? textOf(result, limit) : "";
    const lines = result ? textLines(result, limit) : [];
    const resultDetails = (result?.details ?? {});
    const limitMarkers = resultLimitMarkers(resultDetails, toolName);
    const running = !state.hasResult || context.isPartial;
    const target = targetOf(toolName, args, context.cwd);
    const wantsPreview = policy.density === "preview" || policy.density === "diff";
    let stats;
    let preview;
    let previewLines;
    let previewKind = "normal";
    let status;
    if (state.isError && result) {
        preview = lines[0] ?? text.split(/\r?\n/).find(Boolean) ?? "failed";
        previewKind = "error";
        if (toolName === "bash" || toolName === "powershell") {
            const code = parseExitCode(text);
            stats = code === undefined ? "failed" : `exit ${code}`;
        }
        return { toolName, target, stats, preview, previewKind, status: "error" };
    }
    switch (toolName) {
        case "read": {
            const detailLines = numeric(resultDetails.lines);
            const contentLines = readContentLines(lines);
            const header = contentLines.length === lines.length ? undefined : lines[0];
            const headerTotal = header?.match(/\bof\s+(\d+)\b/)?.[1] ?? header?.match(/·\s+(\d+)\s+lines?\b/)?.[1];
            stats = readStatsWithTotal(args, detailLines ?? (headerTotal ? Number(headerTotal) : undefined), contentLines);
            if (running)
                stats = "reading…";
            if (wantsPreview)
                preview = contentLines[0] ?? lines[0];
            break;
        }
        case "edit": {
            stats = editStats(args, state, lines);
            if (running)
                stats = "editing…";
            if (wantsPreview) {
                if (policy.density === "diff") {
                    previewLines = editDiffPreview(args, state, lines, width);
                    preview = previewLines?.[0];
                }
                else {
                    preview = editPreview(args, state, lines, width);
                }
            }
            previewKind = "diff";
            break;
        }
        case "bash":
        case "powershell": {
            const elapsed = state.startedAt ? Date.now() - state.startedAt : undefined;
            const duration = formatDuration(context.durationMs ?? elapsed);
            if (running) {
                stats = duration ? `running ${duration}` : "running…";
                previewKind = "muted";
            }
            else {
                stats = duration;
                status = "success";
                previewKind = "normal";
            }
            preview = bashPreview(text, lines, running);
            break;
        }
        case "grep":
            stats = running ? "searching…" : grepStats(text, lines, limitMarkers);
            if (wantsPreview)
                preview = lines.find((line) => /^.+?:\d+(?::\d+)?:/.test(line)) ?? lines[0];
            break;
        case "find":
            stats = running ? "searching…" : plainCount(text, lines, "file", "files", limitMarkers);
            if (wantsPreview)
                preview = lines[0];
            break;
        case "ls":
            stats = running ? "listing…" : plainCount(text, lines, "entry", "entries", limitMarkers);
            if (wantsPreview)
                preview = lines[0];
            break;
        case "write": {
            stats = running ? "writing…" : writeStats(args);
            if (wantsPreview) {
                const content = recordOf(args).content;
                preview = typeof content === "string" ? content.split(/\r?\n/)[0] : lines[0];
            }
            break;
        }
        default: {
            const images = result ? result.content.filter((part) => part.type === "image").length : 0;
            preview = lines[0] ?? (images > 0 ? `[${images} ${plural(images, "image", "images")}]` : result ? "[no output]" : undefined);
            previewKind = "normal";
            break;
        }
    }
    if (running && !stats)
        stats = runningStats(toolName, state, context);
    if (running && wantsPreview && preview === undefined) {
        preview = toolName === "edit" ? "editing…" : "… running";
    }
    if (!running && wantsPreview && preview === undefined) {
        preview = toolName === "edit" ? undefined : "(no output)";
    }
    return { toolName, target, stats, preview, previewLines, previewKind, status };
}
function marker(theme, expanded, error, status) {
    if (error || status === "error")
        return theme.fg("error", "✗");
    if (expanded)
        return theme.fg("accent", "▾");
    if (status === "success")
        return theme.fg("success", "▸");
    return theme.fg("dim", "▸");
}
export function renderTitleLine(theme, summary, width, expanded, error) {
    const statusMark = summary.status === "success" ? theme.fg("success", "✓") : "";
    const statsBody = [statusMark, summary.stats ? theme.fg("muted", summary.stats) : ""].filter(Boolean).join(" ");
    const statsText = statsBody && width >= 50 ? ` ${theme.fg("muted", "· ")}${statsBody}` : "";
    const headWidth = statsText ? Math.max(1, width - visibleWidth(statsText)) : width;
    const name = `${marker(theme, expanded, error, summary.status)} ${theme.fg("toolTitle", theme.bold(summary.toolName))}`;
    const targetWidth = summary.target ? Math.max(1, headWidth - visibleWidth(name) - 1) : 0;
    const shellTarget = summary.toolName === "bash" || summary.toolName === "powershell";
    const searchTarget = (summary.toolName === "grep" || summary.toolName === "find") && summary.target.includes(" in ");
    const target = summary.target
        ? shellTarget || searchTarget
            ? truncateMiddle(summary.target, targetWidth)
            : truncateToWidth(summary.target, targetWidth, "…", false)
        : "";
    const head = name + (target ? ` ${theme.fg("accent", target)}` : "");
    const clipped = truncateToWidth(head, headWidth, "…", false);
    return statsText ? truncateToWidth(`${clipped}${statsText}`, width, "…", false) : clipped;
}
export function renderMemberTitle(theme, summary, width, status) {
    const mark = status === "error" ? theme.fg("error", "✗") : status === "success" ? theme.fg("success", "✓") : theme.fg("dim", "▸");
    const head = `${mark} ${theme.fg("toolTitle", theme.bold(summary.toolName))}` +
        (summary.target ? ` ${theme.fg("accent", summary.target)}` : "");
    const statsText = summary.stats && width >= 50 ? ` ${theme.fg("muted", `· ${summary.stats}`)}` : "";
    if (!statsText)
        return truncateToWidth(head, width, "…", false);
    const headWidth = Math.max(1, width - visibleWidth(statsText));
    return truncateToWidth(`${truncateToWidth(head, headWidth, "…", false)}${statsText}`, width, "…", false);
}
function renderPreviewText(theme, summary, text, width) {
    if (summary.previewKind === "error") {
        return truncateToWidth(`${theme.fg("error", `✗ ${text}`)}`, width, "…", false);
    }
    if (summary.previewKind === "diff") {
        if (text.startsWith("+"))
            return truncateToWidth(theme.fg("toolDiffAdded", text), width, "…", false);
        if (text.startsWith("-"))
            return truncateToWidth(theme.fg("toolDiffRemoved", text), width, "…", false);
        if (text.startsWith("@@"))
            return truncateToWidth(theme.fg("toolDiffContext", text), width, "…", false);
    }
    if (summary.previewKind === "success") {
        return truncateToWidth(theme.fg("success", `✓ ${text}`), width, "…", false);
    }
    if (summary.previewKind === "muted") {
        return truncateToWidth(theme.fg("muted", text), width, "…", false);
    }
    return truncateToWidth(theme.fg("toolOutput", text), width, "…", false);
}
export function renderPreviewLines(theme, summary, width) {
    const texts = summary.previewLines ?? (summary.preview ? [summary.preview] : []);
    return texts
        .filter((text) => text.length > 0)
        .map((text) => renderPreviewText(theme, summary, text, width));
}
export function renderPreviewLine(theme, summary, width) {
    return renderPreviewLines(theme, summary, width)[0];
}
//# sourceMappingURL=summarize.js.map