import { getConfig, normalizeDisplayMode, } from "./config.js";
const BUILTIN_POLICY = {
    read: { density: "compact" },
    grep: { density: "compact" },
    find: { density: "compact" },
    ls: { density: "compact" },
    write: { density: "compact" },
    edit: { density: "diff" },
    bash: { density: "compact" },
    powershell: { density: "compact" },
};
const DEFAULT_GROUP_KINDS = ["read", "grep", "find", "ls"];
function fromToolConfig(config, toolName) {
    if (!config?.mode)
        return undefined;
    const density = normalizeDisplayMode(config.mode) ?? "compact";
    // diff is an edit-specific preview: one removed line plus one added line.
    // Other tools keep their normal one-line preview if an old/hand-written
    // config assigns diff to them.
    return { density: density === "diff" && toolName !== "edit" ? "preview" : density };
}
export function resolvePolicy(toolName) {
    const config = getConfig();
    const exact = fromToolConfig(config.tools[toolName], toolName);
    if (exact)
        return exact;
    const colon = toolName.indexOf(":");
    if (colon > 0) {
        const subTool = fromToolConfig(config.tools[toolName.slice(0, colon)], toolName);
        if (subTool)
            return subTool;
    }
    const builtin = BUILTIN_POLICY[toolName];
    if (builtin)
        return builtin;
    const density = normalizeDisplayMode(config.default.mode ?? "preview") ?? "preview";
    return { density: density === "diff" ? "preview" : density };
}
export function isCompactKind(toolName) {
    const config = getConfig();
    return toolName in BUILTIN_POLICY || toolName in config.tools;
}
export function isGroupKind(toolName) {
    const config = getConfig();
    return config.grouping.enabled && config.grouping.kinds.includes(toolName);
}
export function groupKindOrder() {
    const kinds = getConfig().grouping.kinds;
    return kinds.length > 0 ? kinds : DEFAULT_GROUP_KINDS;
}
//# sourceMappingURL=policy.js.map