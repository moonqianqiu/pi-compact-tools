import { type ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import { type CompactConfig, type UiLanguage } from "./config.js";
import { type TranscriptSource } from "./grouping.js";
export interface ConfigPageContext {
    ui: Pick<ExtensionUIContext, "custom" | "notify">;
    /** Present in real TUI commands; lets a grouping toggle rebuild history at once. */
    sessionManager?: TranscriptSource;
}
export interface ConfigChange {
    config: CompactConfig;
    /** Rows on screen must be regrouped (the grouping setting changed). */
    regroup: boolean;
}
/**
 * A tool's renderer is captured when Pi builds its row, so switching to (or away
 * from) `native` never rewrites rows that are already on screen. Everything else
 * can be repainted in place. Callers use this to say so instead of letting the
 * switch look applied when only new calls change.
 */
export declare function nativeModeChanged(before: CompactConfig, after: CompactConfig): boolean;
export declare function nativeModeHint(language: UiLanguage): string;
/**
 * Pure state transition used by the interactive page and covered by unit tests.
 * Throws on invalid values instead of silently writing a malformed config.
 */
export declare function applyConfigChange(base: CompactConfig, id: string, value: string): ConfigChange;
export declare function openConfigPage(ctx: ConfigPageContext): Promise<void>;
//# sourceMappingURL=config-page.d.ts.map