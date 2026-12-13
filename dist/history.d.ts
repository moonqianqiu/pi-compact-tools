import type { SessionEntry } from "@earendil-works/pi-coding-agent";
export interface HistoricalMemberSeed {
    id: string;
    toolName: string;
    args: unknown;
    startedAt?: number;
}
export interface HistoricalGroupSeed {
    members: HistoricalMemberSeed[];
    startedAt: number;
    endedAt: number;
}
export interface HistoricalPlan {
    /** Every tool call id visible in the history, including standalone calls. */
    toolCallIds: Set<string>;
    /** Only runs of at least two groupable calls; standalone calls are omitted. */
    groups: HistoricalGroupSeed[];
}
/**
 * A visual boundary for grouping. This mirrors the live event rules and also
 * covers the summary/custom message roles that Pi renders while rebuilding chat.
 */
export declare function messageBreaksGroup(message: unknown): boolean;
/**
 * Rebuild grouping from the compacted history Pi actually renders. The caller
 * must pass sessionManager.buildContextEntries(), not the raw branch.
 */
export declare function planHistoricalGroups(entries: readonly SessionEntry[]): HistoricalPlan;
//# sourceMappingURL=history.d.ts.map