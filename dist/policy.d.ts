export type Density = "line" | "preview" | "count" | "stat" | "generic";
export interface ToolPolicy {
    /**
     * line:    title only (1 content line)
     * preview: title + one preview line (2 content lines)
     * count:   title + count stats (still 1 content line)
     * stat:    title + file/line stats (still 1 content line)
     * generic: title + first result line (2 content lines)
     */
    density: Density;
    /** Only used by preview/generic. */
    previewLines?: number;
}
export declare function resolvePolicy(toolName: string): ToolPolicy;
export declare function isCompactKind(toolName: string): boolean;
export declare function isGroupKind(toolName: string): boolean;
export declare const GROUP_KIND_ORDER: readonly ["read", "grep", "find", "ls"];
//# sourceMappingURL=policy.d.ts.map