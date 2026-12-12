import { getConfig, type DisplayMode, type ToolConfig } from "./config.js";

export type Density = DisplayMode;

export interface ToolPolicy {
	/**
	 * line:    title only (1 content line)
	 * preview: title + one preview line (2 content lines)
	 * count:   title + count stats (still 1 content line)
	 * stat:    title + file/line stats (still 1 content line)
	 * generic: title + first result line (2 content lines)
	 * native:  hand the row back to the base renderer
	 */
	density: Density;
}

const BUILTIN_POLICY: Record<string, ToolPolicy> = {
	read: { density: "line" },
	grep: { density: "count" },
	find: { density: "count" },
	ls: { density: "count" },
	write: { density: "stat" },
	edit: { density: "preview" },
	bash: { density: "preview" },
	powershell: { density: "preview" },
};

const DEFAULT_GROUP_KINDS = ["read", "grep", "find", "ls"] as const;

function fromToolConfig(config: ToolConfig | undefined): ToolPolicy | undefined {
	if (!config?.mode) return undefined;
	return { density: config.mode };
}

export function resolvePolicy(toolName: string): ToolPolicy {
	const config = getConfig();
	const exact = fromToolConfig(config.tools[toolName]);
	if (exact) return exact;

	const colon = toolName.indexOf(":");
	if (colon > 0) {
		const subTool = fromToolConfig(config.tools[toolName.slice(0, colon)]);
		if (subTool) return subTool;
	}

	const builtin = BUILTIN_POLICY[toolName];
	if (builtin) return builtin;

	return { density: config.default.mode ?? "generic" };
}

export function isCompactKind(toolName: string): boolean {
	const config = getConfig();
	return toolName in BUILTIN_POLICY || toolName in config.tools;
}

export function isGroupKind(toolName: string): boolean {
	const config = getConfig();
	return config.grouping.enabled && config.grouping.kinds.includes(toolName);
}

export function groupKindOrder(): readonly string[] {
	const kinds = getConfig().grouping.kinds;
	return kinds.length > 0 ? kinds : DEFAULT_GROUP_KINDS;
}
