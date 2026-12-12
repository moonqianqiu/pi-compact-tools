import { getConfig } from "./config.js";
const BUILTIN_POLICY = {
    read: { density: "line" },
    grep: { density: "count" },
    find: { density: "count" },
    ls: { density: "count" },
    write: { density: "stat" },
    edit: { density: "preview" },
    bash: { density: "preview" },
    powershell: { density: "preview" },
};
const DEFAULT_GROUP_KINDS = ["read", "grep", "find", "ls"];
function fromToolConfig(config) {
    if (!config?.mode)
        return undefined;
    return { density: config.mode };
}
export function resolvePolicy(toolName) {
    const config = getConfig();
    const exact = fromToolConfig(config.tools[toolName]);
    if (exact)
        return exact;
    const colon = toolName.indexOf(":");
    if (colon > 0) {
        const subTool = fromToolConfig(config.tools[toolName.slice(0, colon)]);
        if (subTool)
            return subTool;
    }
    const builtin = BUILTIN_POLICY[toolName];
    if (builtin)
        return builtin;
    return { density: config.default.mode ?? "generic" };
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