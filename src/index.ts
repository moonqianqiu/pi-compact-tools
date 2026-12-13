import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerCommands, type CommandHost } from "./commands.js";
import { loadConfig } from "./config.js";
import { registerGroupingEvents, seedHistoricalGroups, type GroupingHost } from "./grouping.js";
import { compactToolsResolver } from "./render/compact.js";

/**
 * Render-only extension: every tool keeps its real execution, schema, arguments and result.
 * This only supplies compact display components for collapsed rows.
 */
export default function registerCompactTools(pi: ExtensionAPI): void {
	// Pi loads extensions (and this factory) before it rebuilds the transcript on
	// /reload, while session_start runs after that rebuild. Loading the config here
	// makes the rebuilt rows use the real densities instead of the built-in default.
	loadConfig();
	pi.registerToolRenderer(compactToolsResolver);
	registerGroupingEvents(pi as unknown as GroupingHost);
	registerCommands(pi as unknown as CommandHost);

	pi.on("session_start", (event, ctx) => {
		const result = loadConfig();
		if (result.warning) ctx.ui.notify(`pi-compact-tools 配置：${result.warning}`, "warning");

		// Pi rebuilds the chat before session_start on /reload. The renderers have
		// already created live members by then, so rebind those members to the
		// historical plan instead of clearing them.
		seedHistoricalGroups(ctx.sessionManager.buildContextEntries(), {
			preserveMembers: event.reason === "reload",
		});
	});

	pi.on("session_tree", (_event, ctx) => {
		seedHistoricalGroups(ctx.sessionManager.buildContextEntries());
	});
}
