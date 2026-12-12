const POLICY = {
    read: { density: "line" },
    grep: { density: "count" },
    find: { density: "count" },
    ls: { density: "count" },
    write: { density: "stat" },
    edit: { density: "preview", previewLines: 1 },
    bash: { density: "preview", previewLines: 1 },
    powershell: { density: "preview", previewLines: 1 },
};
const DEFAULT_POLICY = { density: "generic", previewLines: 1 };
export function resolvePolicy(toolName) {
    return POLICY[toolName] ?? DEFAULT_POLICY;
}
export function isCompactKind(toolName) {
    return toolName in POLICY;
}
const GROUP_KINDS = new Set(["read", "grep", "find", "ls"]);
export function isGroupKind(toolName) {
    return GROUP_KINDS.has(toolName);
}
export const GROUP_KIND_ORDER = ["read", "grep", "find", "ls"];
//# sourceMappingURL=policy.js.map