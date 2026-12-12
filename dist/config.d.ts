export type DisplayMode = "line" | "preview" | "count" | "stat" | "generic" | "native";
export interface ToolConfig {
    mode?: DisplayMode;
}
export interface GroupingConfig {
    enabled: boolean;
    kinds: string[];
}
export interface CompactConfig {
    default: ToolConfig;
    tools: Record<string, ToolConfig>;
    grouping: GroupingConfig;
    previewMaxChars: number;
}
export type PresetName = "quiet" | "balanced" | "verbose";
export declare function createDefaultConfig(): CompactConfig;
export declare function cloneConfig(config: CompactConfig): CompactConfig;
export declare function getConfig(): CompactConfig;
export declare function setConfig(config: CompactConfig): void;
export declare function getConfigPath(agentDir?: string): string;
export interface LoadResult {
    config: CompactConfig;
    path: string;
    warning?: string;
}
export declare function loadConfig(agentDir?: string): LoadResult;
export declare function presetConfig(name: PresetName): CompactConfig;
export declare function setGroupingEnabled(enabled: boolean): CompactConfig;
export declare function describeConfig(config?: CompactConfig, path?: string): string[];
//# sourceMappingURL=config.d.ts.map