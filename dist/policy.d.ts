import { type DisplayMode } from "./config.js";
export type Density = DisplayMode;
export interface ToolPolicy {
    /**
     * compact: title only (1 content line)
     * preview: title + one preview line (2 content lines)
     * diff:    title + up to two changed lines (3 content lines)
     * native:  hand the row back to the base renderer
     */
    density: Density;
}
export declare function resolvePolicy(toolName: string): ToolPolicy;
/**
 * Whether one configured kind covers `toolName`. Exact names match as written;
 * `mcp` is shorthand for every MCP tool (Pi registers them as
 * `mcp__<server>__<tool>`), and a trailing `*` makes a prefix such as
 * `mcp__docs__*` cover one server's tools. A bare `*` is not a wildcard: it
 * would pull every compact tool (bash, write, …) into one group and contradict
 * the documented run boundaries.
 */
export declare function kindMatches(kind: string, toolName: string): boolean;
/** The configured kind that covers `toolName`, or undefined when none does. */
export declare function matchKind(kinds: readonly string[], toolName: string): string | undefined;
export declare function isGroupKind(toolName: string): boolean;
export declare function groupKindOrder(): readonly string[];
//# sourceMappingURL=policy.d.ts.map