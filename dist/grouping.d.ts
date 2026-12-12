import type { ToolRenderers } from "@earendil-works/pi-coding-agent";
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
    base?: ToolRenderers;
    state: RowState;
    context?: ToolRenderContext;
    invalidate?: () => void;
    group?: ToolGroup;
    detached: boolean;
    hasImage: boolean;
}
export interface GroupingEvent {
    toolCallId?: string;
    toolName?: string;
    args?: unknown;
    message?: unknown;
}
export interface GroupingHost {
    on(event: string, handler: (event: GroupingEvent) => void): unknown;
}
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
 * still leak an image. Detach that member and every later member back to standalone rows.
 */
export declare function detachFrom(member: GroupMember): void;
export declare function resetGrouping(): void;
/** Public Pi events keep grouping boundaries independent of render order. */
export declare function registerGroupingEvents(pi: GroupingHost): void;
//# sourceMappingURL=grouping.d.ts.map