import { type DisplayMode } from "./config.js";
export type Density = DisplayMode;
export interface ToolPolicy {
    /**
     * line:    title only (1 content line)
     * preview: title + one preview line (2 content lines)
     * count:   title + count stats (still 1 content line)
     * stat:    title + file/line stats (still 1 content line)
     * generic: title + first result line (2 content lines)
     * native:  hand the row back to the base renderer
     */
    density: Density;
}
export declare function resolvePolicy(toolName: string): ToolPolicy;
export declare function isCompactKind(toolName: string): boolean;
export declare function isGroupKind(toolName: string): boolean;
export declare function groupKindOrder(): readonly string[];
//# sourceMappingURL=policy.d.ts.map