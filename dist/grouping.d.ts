import type { SessionEntry, ToolRenderers } from "@earendil-works/pi-coding-agent";
import type { ToolRenderContext } from "./render/context.js";
import type { RowState } from "./state.js";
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
export declare function resetGrouping(options?: ResetGroupingOptions): void;
/** Public Pi events keep grouping boundaries independent of render order. */
export declare function registerGroupingEvents(pi: GroupingHost): void;
//# sourceMappingURL=grouping.d.ts.map