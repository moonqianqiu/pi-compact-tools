import type { AgentToolResult, Theme } from "@earendil-works/pi-coding-agent";
/**
 * Result text as renderable rows: diff rows on the diff palette, everything else
 * on the output palette, plus an image count when the result has no body text.
 * Shared by the expanded-row fallback and the grouped member body.
 */
export declare function resultTextLines(result: AgentToolResult<unknown>, theme: Theme): string[];
/** Diff payload that the tool put in `details` rather than in the text body. */
export declare function diffBodyLines(result: AgentToolResult<unknown>, theme: Theme): string[] | undefined;
//# sourceMappingURL=result-text.d.ts.map