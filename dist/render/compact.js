import { Text } from "@earendil-works/pi-tui";
import { activeGroup, attachMember, beginTool, isGroupHead, isHistoricalCall, memberOf, noteResult, trackRenderedRow, } from "../grouping.js";
import { resolvePolicy } from "../policy.js";
import { rowState, isSettled } from "../state.js";
import { textOf } from "../util.js";
import { Frame } from "./frame.js";
import { EmptyFallback } from "./guard.js";
import { GroupCard } from "./group.js";
import { CompactLines } from "./line.js";
import { NoInverse } from "./no-inverse.js";
import { resultTextLines } from "./result-text.js";
import { buildSummary, renderPreviewLines, renderTitleLine } from "./summarize.js";
import { Zero } from "./zero.js";
const ZERO = new Zero();
const COMPACT_MARK = Symbol.for("pi-compact-tools.renderer");
function isCompactRenderer(base) {
    return Boolean(base && base[COMPACT_MARK]);
}
function backgroundToken(context, state) {
    // The shared state is authoritative: a paint closure may still hold the context
    // of an earlier frame, and a streaming result must not look finished.
    if (context.isError || state.isError)
        return "toolErrorBg";
    if (!isSettled(state))
        return "toolPendingBg";
    return "toolSuccessBg";
}
function innerContext(context, expanded, lastComponent, outputPad = 0) {
    return {
        ...context,
        expanded,
        outputPad,
        lastComponent,
    };
}
function hasDiffBody(text) {
    for (const line of text.split(/\r?\n/)) {
        if (line.startsWith("+") || line.startsWith("-"))
            return true;
    }
    return false;
}
function editEmphasis(toolName, component) {
    return toolName === "edit" ? new NoInverse(component) : component;
}
function callBase(base, args, theme, context, state, expanded, outputPad = 0) {
    if (!base?.renderCall)
        return undefined;
    try {
        return base.renderCall(args, theme, innerContext(context, expanded, state.callBase, outputPad));
    }
    catch {
        return undefined;
    }
}
function resultBase(base, result, options, theme, context, state, outputPad = 0) {
    if (!base?.renderResult)
        return undefined;
    try {
        return base.renderResult(result, { ...options, expanded: true }, theme, innerContext(context, true, state.resultBase, outputPad));
    }
    catch {
        return undefined;
    }
}
function fallbackResult(result, theme, padX = 0) {
    return new Text(resultTextLines(result, theme).join("\n"), padX, 0);
}
function createCompactRenderers(toolName, base) {
    const selfShell = base?.renderShell === "self";
    const policy = () => resolvePolicy(toolName);
    if (policy().density === "native" && base)
        return base;
    const renderers = {
        renderShell: "self",
        renderCall(args, theme, context) {
            const state = rowState(context);
            trackRenderedRow(context.toolCallId, context.invalidate);
            // Only the first paint of a row may register a call. Pi re-runs renderCall on
            // every repaint (settings toggles, group refresh), and a repaint of a restored
            // row must never be adopted by the live run that happens to be open.
            const member = memberOf(context.toolCallId) ??
                (context.lastComponent ? undefined : beginTool(context.toolCallId, toolName, args));
            // A row can be created before its argument deltas finish streaming; keep the
            // member's args current so group titles and stats reflect the final call.
            if (member && args !== undefined && member.args !== args)
                member.args = args;
            attachMember(member, base, state, context);
            state.startedAt ??= Date.now();
            const group = activeGroup(member);
            if (group) {
                if (!isGroupHead(member))
                    return ZERO;
                return new GroupCard(group, theme, context.expanded, context.outputPad, () => context.invalidate());
            }
            const paint = (text) => theme.bg(backgroundToken(context, state), text);
            const currentPolicy = policy();
            const summarize = (width) => buildSummary({
                toolName,
                args,
                state,
                context,
                policy: currentPolicy,
                width,
                historical: isHistoricalCall(context.toolCallId),
            });
            if (context.expanded) {
                const baseCall = callBase(base, args, theme, context, state, true, selfShell ? context.outputPad : 0);
                state.callBase = baseCall;
                // The built-in edit renderer is self-framed: it already owns padding and background.
                // Reusing it verbatim keeps expanded output pixel-identical to native Pi, except for
                // the diff emphasis: Pi paints changed words with reverse video, which becomes a
                // saturated red/green block in the terminal. NoInverse turns that into bold text.
                if (selfShell && baseCall) {
                    return editEmphasis(toolName, baseCall);
                }
                const inner = baseCall ??
                    new CompactLines((width) => [renderTitleLine(theme, summarize(width), width, true, state.isError)], (text) => text, 0);
                return new Frame(editEmphasis(toolName, inner), paint, true, () => !state.hasResult, context.outputPad);
            }
            // The built-in edit renderer computes its diff preview asynchronously. Keep its
            // component alive even while collapsed so that preview can appear without a result.
            if (toolName === "edit" && base?.renderCall) {
                state.callBase = callBase(base, args, theme, context, state, false) ?? state.callBase;
            }
            return new CompactLines((width) => {
                const summary = summarize(width);
                const lines = [renderTitleLine(theme, summary, width, false, state.isError)];
                if (currentPolicy.density === "preview" || currentPolicy.density === "diff" || state.isError) {
                    // Below 50 columns a row must stay a title plus at most one preview
                    // line; a two-line edit diff would otherwise eat half a phone-width row.
                    const previews = renderPreviewLines(theme, summary, width);
                    for (const preview of width < 50 ? previews.slice(0, 1) : previews) {
                        lines.push(`  ${preview}`);
                    }
                }
                return lines;
            }, paint, context.outputPad);
        },
        renderResult(result, options, theme, context) {
            const state = rowState(context);
            // Registration only happens in renderCall / tool_execution_start. A result
            // without a member is a restored or unknown row: render it standalone.
            const member = memberOf(context.toolCallId);
            attachMember(member, base, state, context);
            const previous = state.result;
            const partial = context.isPartial === true;
            const changed = !state.hasResult ||
                !previous ||
                previous.content !== result.content ||
                previous.details !== result.details ||
                state.isError !== context.isError ||
                state.isPartial !== partial;
            state.hasResult = true;
            state.isError = context.isError;
            state.isPartial = partial;
            state.result = result;
            const hasImage = result.content.some((part) => part.type === "image");
            if (changed)
                noteResult(member, hasImage);
            const group = activeGroup(member);
            if (group)
                return ZERO;
            if (context.expanded) {
                const padX = selfShell ? 1 : 0;
                const rendered = resultBase(base, result, options, theme, context, state, selfShell ? context.outputPad : 0) ??
                    fallbackResult(result, theme, padX);
                // A host renderer that cannot read the tool's result shape returns an empty
                // component instead of undefined. Keep its tree, but show the text.
                // `state.resultBase` must stay the host's own component: Pi's renderers reuse
                // `lastComponent` and call setters on it, so handing them the wrapper on the
                // next repaint would break their update path.
                const text = textOf(result);
                const previewOwnsBody = typeof result.details?.diff === "string" && !hasDiffBody(text);
                state.resultBase = rendered;
                const inner = base?.renderResult && text.trim() && !previewOwnsBody
                    ? new EmptyFallback(rendered, () => fallbackResult(result, theme, padX))
                    : rendered;
                if (selfShell && base?.renderResult) {
                    return editEmphasis(toolName, inner);
                }
                return new Frame(editEmphasis(toolName, inner), (text) => theme.bg(backgroundToken(context, state), text), false, () => true, context.outputPad);
            }
            // Collapsed rows are rendered entirely by renderCall's CompactLines. The result
            // component only records state, so a 1-line tool never grows a second empty line.
            return ZERO;
        },
    };
    Object.defineProperty(renderers, COMPACT_MARK, { value: true });
    return renderers;
}
export const compactToolsResolver = (toolName, next) => {
    const base = next();
    if (isCompactRenderer(base))
        return base;
    return createCompactRenderers(toolName, base);
};
//# sourceMappingURL=compact.js.map