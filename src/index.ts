import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerCommands, type CommandHost } from "./commands.js";
import { loadConfig } from "./config.js";
import { registerGroupingEvents, type GroupingHost } from "./grouping.js";
import { compactToolsResolver } from "./render/compact.js";

/**
 * Render-only extension: every tool keeps its real execution, schema, arguments and result.
 * This only supplies compact display components for collapsed rows.
 */
export default function registerCompactTools(pi: ExtensionAPI): void {
	pi.registerToolRenderer(compactToolsResolver);
	registerGroupingEvents(pi as unknown as GroupingHost);
	registerCommands(pi as unknown as CommandHost);

	pi.on("session_start", (_event, ctx) => {
		const result = loadConfig();
		if (result.warning) ctx.ui.notify(`pi-compact-tools 配置：${result.warning}`, "warning");
	});
}
