export type DisplayMode = "compact" | "preview" | "diff" | "native";
export type LegacyDisplayMode = "line" | "count" | "stat";
export type LegacyAliasMode = "generic";
export type ToolMode = DisplayMode | LegacyDisplayMode | LegacyAliasMode;
export type UiLanguage = "zh-CN" | "en";
export interface ToolConfig {
    mode?: ToolMode;
}
export interface GroupingConfig {
    enabled: boolean;
    kinds: string[];
}
export interface CompactConfig {
    language: UiLanguage;
    default: ToolConfig;
    tools: Record<string, ToolConfig>;
    grouping: GroupingConfig;
    previewMaxChars: number;
}
export type PresetName = "quiet" | "balanced" | "verbose";
export declare const DISPLAY_MODES: readonly ["compact", "preview", "diff", "native"];
export declare const LEGACY_DISPLAY_MODES: readonly ["line", "count", "stat"];
export declare const PRESET_NAMES: readonly ["balanced", "quiet", "verbose"];
export declare const UI_LANGUAGES: readonly ["zh-CN", "en"];
export declare const DEFAULT_GROUP_KINDS: string[];
export declare function isDisplayMode(value: string): value is DisplayMode;
export declare function isLegacyDisplayMode(value: string): value is LegacyDisplayMode;
/** Canonicalize old config values without changing their rendered behavior. */
export declare function normalizeDisplayMode(value: string): DisplayMode | undefined;
export declare function isUiLanguage(value: string): value is UiLanguage;
export declare function isPresetName(value: string): value is PresetName;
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
/**
 * Apply a preset without touching grouping or preview limits. Used by both the
 * command path and the interactive config page so their semantics stay identical.
 */
export declare function applyPresetConfig(config: CompactConfig, name: PresetName): CompactConfig;
export declare function saveConfig(config?: CompactConfig, agentDir?: string): string;
export declare function setGroupingEnabled(enabled: boolean): CompactConfig;
export declare function describeConfig(config?: CompactConfig, path?: string): string[];
//# sourceMappingURL=config.d.ts.map