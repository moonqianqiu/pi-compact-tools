import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import type { ToolRenderContext } from "./render/context.js";
export interface RowState {
    hasResult: boolean;
    isError: boolean;
    startedAt?: number;
    result?: AgentToolResult<unknown>;
    callBase?: Component;
    resultBase?: Component;
}
export declare function rowState(context: ToolRenderContext): RowState;
//# sourceMappingURL=state.d.ts.map