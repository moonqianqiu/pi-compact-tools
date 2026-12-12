import { compactToolsResolver } from "./render/compact.js";
/**
 * Render-only extension: every tool keeps its real execution, schema, arguments and result.
 * This only supplies compact display components for collapsed rows.
 */
export default function registerCompactTools(pi) {
    pi.registerToolRenderer(compactToolsResolver);
}
//# sourceMappingURL=index.js.map