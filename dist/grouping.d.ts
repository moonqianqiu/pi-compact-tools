import type { SessionEntry, Theme, ThemeBg, ToolRenderers } from "@earendil-works/pi-coding-agent";
import type { ToolRenderContext } from "./render/context.js";
import { type RowState } from "./state.js";
/**
 * A consecutive run of exploration tools. Only the first member (the head) paints;
 * every other member renders zero rows so Pi's self-shell path returns [] and the
 * whole row, including its fixed spacer, disappears.
 */
export interface ToolGroup {
    id: number;
    members: GroupMember[];
    startedAt: number;
    endedAt?: number;
    closed: boolean;
}
export interface GroupMember {
    id: string;
    toolName: string;
    args: unknown;
    startedAt: number;
    base?: ToolRenderers;
    state: RowState;
    context?: ToolRenderContext;
    invalidate?: () => void;
    group?: ToolGroup;
    detached: boolean;
    hasImage: boolean;
    /** Expanded-group-only: the member's long body is expanded on demand. */
    bodyExpanded?: boolean;
    /** Painted rows for one member, reused while nothing they depend on changed. */
    viewCache?: MemberViewCache;
    /** Derived title label, reused by the collapsed header while args/cwd hold. */
    derived?: MemberDerived;
}
/**
 * One member's painted rows. A group head repaints on every result, so without this
 * every frame re-rendered (and re-trimmed) every member body. The signature holds
 * the exact inputs the rows depend on; all of them are compared by identity or
 * value, so a streaming result (new `content` array per frame) always misses.
 */
export interface MemberViewCache {
    theme: Theme;
    width: number;
    pad: number;
    background: ThemeBg;
    toolName: string;
    args: unknown;
    cwd: string;
    base: ToolRenderers | undefined;
    result: RowState["result"];
    hasResult: boolean;
    isPartial: boolean | undefined;
    isError: boolean;
    bodyExpanded: boolean;
    config: unknown;
    lines: string[];
    /** Row offsets inside `lines` that toggle the body. */
    targets: number[];
}
export interface MemberDerived {
    args: unknown;
    cwd: string;
    toolName: string;
    target: string;
}
export interface GroupingEvent {
    toolCallId?: string;
    toolName?: string;
    args?: unknown;
    message?: unknown;
    /** Set when another tool made this call through `ctx.executeTool()`. */
    parentToolCallId?: string;
}
export interface GroupingHost {
    on(event: string, handler: (event: GroupingEvent) => void): unknown;
}
export interface HistoricalSeedOptions {
    /**
     * Reuse already-rendered members instead of clearing the registry. Pi rebuilds
     * the transcript before session_start on /reload, so rebinding those members
     * is the only way to correct groups without asking Pi to redraw the chat.
     */
    preserveMembers?: boolean;
}
/**
 * Seed the registry from the compacted history Pi is about to render. Only
 * complete runs are materialized; every other historical call is recorded in
 * `historicalIds`, so beginTool() renders it standalone instead of folding it
 * into a new run.
 */
export declare function seedHistoricalGroups(entries: readonly SessionEntry[], options?: HistoricalSeedOptions): void;
/**
 * Register a tool call at start or first render. Groupable tools join the current
 * run; any other tool closes it. Idempotent for renderers called more than once.
 */
export declare function beginTool(toolCallId: string, toolName: string, args: unknown): GroupMember | undefined;
export declare function memberOf(toolCallId: string): GroupMember | undefined;
/**
 * Whether any row has already registered. Pi can render the transcript before
 * session_start (resume/switch/session_tree), so seeding must rebind those live
 * members instead of clearing a registry that is still holding on-screen rows.
 */
export declare function hasRegisteredMembers(): boolean;
/** Remember the repaint callback of every row our compact renderers paint. */
export declare function trackRenderedRow(toolCallId: string, invalidate: (() => void) | undefined): void;
/**
 * Repaint all rows that still use our renderers. Density changes inside
 * compact/preview/diff are layout-only and safe to apply immediately; a native
 * round-trip is not, because Pi fixed the renderer when it created the row.
 */
export declare function repaintRenderedRows(): void;
/** Shutdown hook: rows are gone, so their closures must not keep the session alive. */
export declare function clearRenderedRows(): void;
/**
 * True for a row Pi restored from the transcript rather than a live call. Restored
 * rows never get `setArgsComplete()`, so their `argsComplete` stays false forever
 * and must not be mistaken for "arguments still streaming".
 */
export declare function isHistoricalCall(toolCallId: string | undefined): boolean;
export declare function attachMember(member: GroupMember | undefined, base: ToolRenderers | undefined, state: RowState, context: ToolRenderContext): void;
export declare function activeGroup(member: GroupMember | undefined): ToolGroup | undefined;
export declare function isGroupHead(member: GroupMember | undefined): boolean;
export declare function isHiddenMember(member: GroupMember | undefined): boolean;
export declare function noteResult(member: GroupMember | undefined, hasImage: boolean): void;
export declare function closeGroup(): void;
/**
 * Images are appended by the host outside renderers, so a zero-row member could
 * still leak an image. Detach the image member itself, keep a valid prefix, and
 * let later members form a fresh group when there are at least two of them.
 */
export declare function detachFrom(member: GroupMember): void;
export interface ResetGroupingOptions {
    /** Repaint the removed rows so they fall back to standalone display. */
    repaint?: boolean;
}
export interface TranscriptSource {
    buildContextEntries(): readonly SessionEntry[];
}
/**
 * Apply a grouping change to rows that are already on screen. Clearing the
 * registry alone would leave restored groups as standalone rows forever (a
 * repaint never re-registers a member), so prefer rebuilding from the transcript.
 */
export declare function regroupFromTranscript(source?: TranscriptSource): void;
export declare function resetGrouping(options?: ResetGroupingOptions): void;
/** Public Pi events keep grouping boundaries independent of render order. */
export declare function registerGroupingEvents(pi: GroupingHost): void;
//# sourceMappingURL=grouping.d.ts.map