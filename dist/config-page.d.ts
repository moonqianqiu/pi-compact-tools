import { type ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import { type CompactConfig } from "./config.js";
export interface ConfigPageContext {
    ui: Pick<ExtensionUIContext, "custom" | "notify">;
}
export interface ConfigChange {
    config: CompactConfig;
    resetGrouping: boolean;
}
/**
 * Pure state transition used by the interactive page and covered by unit tests.
 * Throws on invalid values instead of silently writing a malformed config.
 */
export declare function applyConfigChange(base: CompactConfig, id: string, value: string): ConfigChange;
export declare function openConfigPage(ctx: ConfigPageContext): Promise<void>;
//# sourceMappingURL=config-page.d.ts.map