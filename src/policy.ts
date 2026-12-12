import {
	getConfig,
	normalizeDisplayMode,
	type DisplayMode,
	type ToolConfig,
} from "./config.js";

export type Density = DisplayMode;

export interface ToolPolicy {
	/**
	 * compact: title only (1 content line)
	 * preview: title + one preview line (2 content lines)
	 * diff:    title + up to two changed lines (3 content lines)
	 * native:  hand the row back to the base renderer
	 */
	density: Density;
}

const BUILTIN_POLICY: Record<string, ToolPolicy> = {
	read: { density: "compact" },
	grep: { density: "compact" },
	find: { density: "compact" },
	ls: { density: "compact" },
	write: { density: "compact" },
	edit: { density: "diff" },
	bash: { density: "compact" },
	powershell: { density: "compact" },
};

const DEFAULT_GROUP_KINDS = ["read", "grep", "find", "ls"] as const;

function fromToolConfig(config: ToolConfig | undefined, toolName: string): ToolPolicy | undefined {
	if (!config?.mode) return undefined;
	const density = normalizeDisplayMode(config.mode) ?? "compact";
	// diff is an edit-specific preview: one removed line plus one added line.
	// Other tools keep their normal one-line preview if an old/hand-written
	// config assigns diff to them.
	return { density: density === "diff" && toolName !== "edit" ? "preview" : density };
}

export function resolvePolicy(toolName: string): ToolPolicy {
	const config = getConfig();
	const exact = fromToolConfig(config.tools[toolName], toolName);
	if (exact) return exact;

	const colon = toolName.indexOf(":");
	if (colon > 0) {
		const subTool = fromToolConfig(config.tools[toolName.slice(0, colon)], toolName);
		if (subTool) return subTool;
	}

	const builtin = BUILTIN_POLICY[toolName];
	if (builtin) return builtin;

	const density = normalizeDisplayMode(config.default.mode ?? "preview") ?? "preview";
	return { density: density === "diff" ? "preview" : density };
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
