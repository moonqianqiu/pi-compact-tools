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
//# sourceMappingURL=policy.js.map