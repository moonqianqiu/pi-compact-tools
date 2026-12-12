export type Density = "line" | "preview" | "count" | "stat" | "generic";

export interface ToolPolicy {
	/**
	 * line:    title only (1 content line)
	 * preview: title + one preview line (2 content lines)
	 * count:   title + count stats (still 1 content line)
	 * stat:    title + file/line stats (still 1 content line)
	 * generic: title + first result line (2 content lines)
	 */
	density: Density;
	/** Only used by preview/generic. */
	previewLines?: number;
}

const POLICY: Record<string, ToolPolicy> = {
	read: { density: "line" },
	grep: { density: "count" },
	find: { density: "count" },
	ls: { density: "count" },
	write: { density: "stat" },
	edit: { density: "preview", previewLines: 1 },
	bash: { density: "preview", previewLines: 1 },
	powershell: { density: "preview", previewLines: 1 },
};

const DEFAULT_POLICY: ToolPolicy = { density: "generic", previewLines: 1 };

export function resolvePolicy(toolName: string): ToolPolicy {
	return POLICY[toolName] ?? DEFAULT_POLICY;
}

export function isCompactKind(toolName: string): boolean {
	return toolName in POLICY;
}

const GROUP_KINDS = new Set(["read", "grep", "find", "ls"]);

export function isGroupKind(toolName: string): boolean {
	return GROUP_KINDS.has(toolName);
}

export const GROUP_KIND_ORDER = ["read", "grep", "find", "ls"] as const;
