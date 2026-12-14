import { sanitizeText, textOf } from "../util.js";
const DIFF_HEADER = /^(?:@@|\+\+\+|---)/;
/**
 * Result text as renderable rows: diff rows on the diff palette, everything else
 * on the output palette, plus an image count when the result has no body text.
 * Shared by the expanded-row fallback and the grouped member body.
 */
export function resultTextLines(result, theme) {
    const text = textOf(result);
    const images = result.content.filter((part) => part.type === "image").length;
    if (!text.trim() && images === 0)
        return [theme.fg("muted", "(no output)")];
    const lines = text.trim() ? text.split(/\r?\n/).map((line) => paintLine(theme, expandTabs(line))) : [];
    if (images > 0)
        lines.push(theme.fg("muted", `[${images} ${images === 1 ? "image" : "images"}]`));
    return lines;
}
/** Diff payload that the tool put in `details` rather than in the text body. */
export function diffBodyLines(result, theme) {
    const diff = result.details?.diff;
    if (typeof diff !== "string" || !diff.trim())
        return undefined;
    return sanitizeText(diff).split(/\r?\n/).map((line) => paintLine(theme, expandTabs(line)));
}
function expandTabs(line) {
    return line.replace(/\t/g, "    ");
}
function paintLine(theme, line) {
    if (DIFF_HEADER.test(line))
        return theme.fg("toolDiffContext", line);
    if (line.startsWith("+"))
        return theme.fg("toolDiffAdded", line);
    if (line.startsWith("-"))
        return theme.fg("toolDiffRemoved", line);
    return theme.fg("toolOutput", line);
}
//# sourceMappingURL=result-text.js.map