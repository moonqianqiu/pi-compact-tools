import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerGroupingEvents, type GroupingHost } from "./grouping.js";
import { compactToolsResolver } from "./render/compact.js";

/**
 * Render-only extension: every tool keeps its real execution, schema, arguments and result.
 * This only supplies compact display components for collapsed rows.
 */
export default function registerCompactTools(pi: ExtensionAPI): void {
	pi.registerToolRenderer(compactToolsResolver);
	registerGroupingEvents(pi as unknown as GroupingHost);
}
