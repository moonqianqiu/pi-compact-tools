import { registerCommands } from "./commands.js";
import { loadConfig } from "./config.js";
import { registerGroupingEvents } from "./grouping.js";
import { compactToolsResolver } from "./render/compact.js";
/**
 * Render-only extension: every tool keeps its real execution, schema, arguments and result.
 * This only supplies compact display components for collapsed rows.
 */
export default function registerCompactTools(pi) {
    pi.registerToolRenderer(compactToolsResolver);
    registerGroupingEvents(pi);
    registerCommands(pi);
    pi.on("session_start", (_event, ctx) => {
        const result = loadConfig();
        if (result.warning)
            ctx.ui.notify(`pi-compact-tools 配置：${result.warning}`, "warning");
    });
}
//# sourceMappingURL=index.js.map