import {
	describeConfig,
	getConfig,
	loadConfig,
	presetConfig,
	setConfig,
	setGroupingEnabled,
	type PresetName,
} from "./config.js";
import { resetGrouping } from "./grouping.js";

export interface CommandUi {
	notify(message: string, type?: "info" | "warning" | "error"): void;
}

export interface CommandContext {
	ui: CommandUi;
}

export interface CommandHost {
	registerCommand(
		name: string,
		options: {
			description?: string;
			getArgumentCompletions?: (prefix: string) => { value: string; label: string }[] | null;
			handler: (args: string, ctx: CommandContext) => Promise<void> | void;
		},
	): void;
}

const COMMAND = "compact-tools";
const PRESETS: PresetName[] = ["quiet", "balanced", "verbose"];

function notify(ctx: CommandContext, message: string, type: "info" | "warning" | "error" = "info"): void {
	ctx.ui?.notify(message, type);
}

function usage(): string {
	return [
		"用法: /compact-tools [show|reload|group on|off|preset quiet|balanced|verbose]",
		"配置: <agentDir>/extensions/pi-compact-tools/config.json",
	].join("\n");
}

function applyPreset(name: PresetName): void {
	const current = getConfig();
	const next = presetConfig(name);
	next.grouping = { ...current.grouping };
	next.previewMaxChars = current.previewMaxChars;
	setConfig(next);
}

export function handleCompactCommand(args: string, ctx: CommandContext): void {
	const tokens = args.trim().split(/\s+/).filter(Boolean);
	const command = tokens[0] ?? "show";

	if (command === "show") {
		notify(ctx, describeConfig().join("\n"));
		return;
	}

	if (command === "reload") {
		const before = getConfig();
		const result = loadConfig();
		if (JSON.stringify(before.grouping) !== JSON.stringify(result.config.grouping)) resetGrouping();
		const suffix = result.warning ? `\n⚠ ${result.warning}` : "";
		notify(ctx, `已重载配置：${result.path}${suffix}`, result.warning ? "warning" : "info");
		return;
	}

	if (command === "group") {
		const value = tokens[1];
		if (value !== "on" && value !== "off") {
			notify(ctx, usage(), "warning");
			return;
		}
		const enabled = value === "on";
		setGroupingEnabled(enabled);
		if (!enabled) resetGrouping();
		notify(ctx, `分组已${enabled ? "开启" : "关闭"}（运行时生效；写盘请改 config.json）`);
		return;
	}

	if (command === "preset") {
		const name = tokens[1] as PresetName | undefined;
		if (!name || !PRESETS.includes(name)) {
			notify(ctx, usage(), "warning");
			return;
		}
		applyPreset(name);
		notify(ctx, `已套用 preset: ${name}（运行时生效）`);
		return;
	}

	notify(ctx, usage(), "warning");
}

export function registerCommands(pi: CommandHost): void {
	pi.registerCommand(COMMAND, {
		description: "查看/重载 pi-compact-tools 配置，切换分组或预设",
		getArgumentCompletions(prefix) {
			const values = ["show", "reload", "group on", "group off", ...PRESETS.map((name) => `preset ${name}`)];
			const filtered = values.filter((value) => value.startsWith(prefix));
			return filtered.length > 0 ? filtered.map((value) => ({ value, label: value })) : null;
		},
		handler: handleCompactCommand,
	});
}
