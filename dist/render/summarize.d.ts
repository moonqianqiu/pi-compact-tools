import type { Theme } from "@earendil-works/pi-coding-agent";
import type { ToolPolicy } from "../policy.js";
import type { RowState } from "../state.js";
import type { ToolRenderContext } from "./context.js";
export type PreviewKind = "normal" | "diff" | "error" | "success" | "muted";
export interface Summary {
    toolName: string;
    target: string;
    stats?: string;
    preview?: string;
    previewLines?: string[];
    previewKind?: PreviewKind;
    status?: "success" | "error" | "pending";
}
interface SummarizeInput {
    toolName: string;
    args: unknown;
    state: RowState;
    context: ToolRenderContext;
    policy: ToolPolicy;
    width: number;
    /** Restored rows never receive `setArgsComplete()`, so their flag cannot mean "streaming". */
    historical?: boolean;
}
export declare function targetOf(toolName: string, args: unknown, cwd: string): string;
export declare function buildSummary(input: SummarizeInput): Summary;
export declare function renderTitleLine(theme: Theme, summary: Summary, width: number, expanded: boolean, error: boolean): string;
export type MemberStatus = "success" | "error" | "pending";
export declare function renderMemberTitle(theme: Theme, summary: Summary, width: number, status: MemberStatus): string;
export declare function renderPreviewLines(theme: Theme, summary: Summary, width: number): string[];
export {};
//# sourceMappingURL=summarize.d.ts.map