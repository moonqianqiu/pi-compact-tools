import type { Theme, ThemeBg, ToolRenderers } from "@earendil-works/pi-coding-agent";
import type { Component, TuiMouseEvent } from "@earendil-works/pi-tui";
import { stripTerminalSequences, truncateToWidth } from "@earendil-works/pi-tui";
import type { ToolGroup, GroupMember } from "../grouping.js";
import { groupKindOrder, resolvePolicy } from "../policy.js";
import type { ToolRenderContext } from "./context.js";
import {
	buildSummary,
	renderMemberTitle,
	targetOf,
	type MemberStatus,
	type Summary,
} from "./summarize.js";
import { formatDuration, textOf } from "../util.js";

const MAX_VISIBLE_BODY_LINES = 4;

function groupMembers(group: ToolGroup): GroupMember[] {
	return group.members.filter((member) => !member.detached);
}

function memberContext(member: GroupMember): ToolRenderContext {
	return (
		member.context ?? {
			cwd: process.cwd(),
			isPartial: false,
			isError: member.state.isError,
			expanded: true,
			outputPad: 0,
			state: member.state,
			args: member.args,
		}
	);
}

function memberSummary(member: GroupMember, width: number): Summary {
	return buildSummary({
		toolName: member.toolName,
		args: member.args,
		state: member.state,
		context: memberContext(member),
		policy: resolvePolicy(member.toolName),
		width,
	});
}

function memberStatus(member: GroupMember): MemberStatus {
	if (member.state.isError) return "error";
	return member.state.hasResult ? "success" : "pending";
}

function trimBlank(lines: readonly string[]): string[] {
	let start = 0;
	let end = lines.length;
	while (start < end && stripTerminalSequences(lines[start] ?? "").trim().length === 0) start++;
	while (end > start && stripTerminalSequences(lines[end - 1] ?? "").trim().length === 0) end--;
	return lines.slice(start, end);
}

function renderBaseLines(member: GroupMember, theme: Theme, width: number): string[] {
	if (!member.state.result) return [];
	const base: ToolRenderers | undefined = member.base;
	if (base?.renderResult) {
		try {
			const context = {
				...memberContext(member),
				expanded: true,
				outputPad: 0,
				lastComponent: undefined,
			} as never;
			const component = base.renderResult(
				member.state.result as never,
				{ expanded: true, isPartial: false },
				theme,
				context,
			) as Component;
			return trimBlank(component.render(Math.max(1, width)));
		} catch {
			// Fall through to plain result text.
		}
	}
	return trimBlank(textOf(member.state.result).split(/\r?\n/));
}

function hasText(value: string | undefined): value is string {
	return Boolean(value && value.trim());
}

function groupDuration(group: ToolGroup): string | undefined {
	// Only a finished run reports its total; while it is open the header shows
	// running/pending state instead of a number that keeps changing.
	if (!group.closed || group.endedAt === undefined) return undefined;
	const elapsed = group.endedAt - group.startedAt;
	if (!Number.isFinite(elapsed) || elapsed < 1) return undefined;
	return formatDuration(elapsed);
}

function groupCounts(members: readonly GroupMember[]): string {
	const counts = new Map<string, number>();
	for (const member of members) counts.set(member.toolName, (counts.get(member.toolName) ?? 0) + 1);
	return groupKindOrder().filter((kind) => counts.has(kind))
		.map((kind) => `${kind} ${counts.get(kind)}`)
		.join(" · ");
}

function pendingCount(members: readonly GroupMember[]): number {
	return members.filter((member) => !member.state.hasResult).length;
}

function groupTargets(members: readonly GroupMember[]): string[] {
	const seen = new Set<string>();
	const targets: string[] = [];
	for (const member of members) {
		const target = targetOf(member.toolName, member.args, memberContext(member).cwd).trim();
		if (!target || seen.has(target)) continue;
		seen.add(target);
		targets.push(target);
	}
	return targets;
}

function groupTitle(theme: Theme, group: ToolGroup, members: readonly GroupMember[], width: number, expanded: boolean): string {
	const mark = expanded ? theme.fg("accent", "▾") : theme.fg("dim", "▸");
	const count = members.length;
	let failures = 0;
	let passed = 0;
	for (const member of members) {
		if (member.state.isError) failures++;
		else if (member.state.hasResult) passed++;
	}
	const pending = group.closed ? 0 : pendingCount(members);
	const parts: string[] = [];
	if (width >= 60) {
		const counts = groupCounts(members);
		if (counts) parts.push(theme.fg("accent", theme.bold(counts)));
	}
	if (failures > 0) {
		parts.push(theme.fg("error", `${failures} failed`));
		if (passed > 0) parts.push(theme.fg("success", `${passed} passed`));
	}
	if (pending > 0 && width >= 50) {
		parts.push(theme.fg("muted", pending === count ? "running…" : `${pending} running`));
	}
	const targets = groupTargets(members);
	if (targets.length > 0 && width >= 70) {
		const first = truncateToWidth(targets[0] ?? "", 24, "…", false);
		const label = targets.length === 1 ? first : `${first} +${targets.length - 1}`;
		parts.push(theme.fg("muted", label));
	}
	const duration = groupDuration(group);
	if (duration && pending === 0 && width >= 50) parts.push(theme.fg("muted", duration));

	let head = `${mark} ${theme.fg("toolTitle", theme.bold(`${count} calls`))}`;
	if (parts.length > 0) head += ` ${theme.fg("muted", "·")} ${parts.join(theme.fg("muted", " · "))}`;
	return truncateToWidth(head, width, "…", false);
}

function groupErrorLine(theme: Theme, members: readonly GroupMember[], width: number): string | undefined {
	const failed = members.find((member) => member.state.isError);
	if (!failed) return undefined;
	const summary = memberSummary(failed, width);
	const detail = hasText(summary.preview) ? summary.preview : "failed";
	const target = hasText(summary.target) ? `${failed.toolName} ${summary.target}` : failed.toolName;
	return truncateToWidth(theme.fg("error", `✗ ${target} · ${detail}`), width, "…", false);
}

function groupBackground(members: readonly GroupMember[]): ThemeBg {
	if (members.some((member) => member.state.isError)) return "toolErrorBg";
	if (members.some((member) => !member.state.hasResult)) return "toolPendingBg";
	return "toolSuccessBg";
}

function memberBackground(member: GroupMember): ThemeBg {
	if (member.state.isError) return "toolErrorBg";
	if (!member.state.hasResult) return "toolPendingBg";
	return "toolSuccessBg";
}

export class GroupCard implements Component {
	private readonly rowTargets = new Map<number, GroupMember>();

	constructor(
		private readonly group: ToolGroup,
		private readonly theme: Theme,
		private readonly expanded: boolean,
		private readonly pad = 0,
		private readonly onInvalidate?: () => void,
	) {}

	render(width: number): readonly string[] {
		const members = groupMembers(this.group);
		this.rowTargets.clear();
		if (members.length < 2) return [];
		const innerWidth = Math.max(1, width - this.pad * 2);
		const prefix = " ".repeat(Math.max(0, this.pad));
		const groupBg = groupBackground(members);
		const painted = (line: string, background: ThemeBg) => {
			const content = line === "" ? " ".repeat(innerWidth) : truncateToWidth(line, innerWidth, "…", true);
			return this.theme.bg(background, truncateToWidth(`${prefix}${content}`, width, "…", true));
		};
		const transparent = () => truncateToWidth(`${prefix}${" ".repeat(innerWidth)}`, width, "…", true);

		if (!this.expanded) {
			for (const member of members) member.bodyExpanded = false;
			const lines = [painted(groupTitle(this.theme, this.group, members, innerWidth, false), groupBg)];
			const error = groupErrorLine(this.theme, members, innerWidth);
			if (error) lines.push(painted(`  ${error}`, groupBg));
			return lines;
		}

		const lines: string[] = [painted(groupTitle(this.theme, this.group, members, innerWidth, true), groupBg)];
		for (const member of members) {
			const background = memberBackground(member);
			const body = renderBaseLines(member, this.theme, Math.max(1, innerWidth - 4));
			const truncated = body.length > MAX_VISIBLE_BODY_LINES;
			const bodyExpanded = truncated && Boolean(member.bodyExpanded);
			const marker = truncated ? `${this.theme.fg(bodyExpanded ? "accent" : "dim", bodyExpanded ? "▾" : "▸")} ` : "";
			const titleWidth = Math.max(1, innerWidth - 2 - (truncated ? 2 : 0));
			const summary = memberSummary(member, titleWidth);
			const titleIndex = lines.length;
			lines.push(
				painted(
					`  ${marker}${renderMemberTitle(this.theme, summary, titleWidth, memberStatus(member))}`,
					background,
				),
			);
			if (truncated) this.rowTargets.set(titleIndex, member);

			const visibleBody = truncated && !bodyExpanded ? body.slice(0, MAX_VISIBLE_BODY_LINES) : body;
			for (const line of visibleBody) {
				lines.push(painted(`    ${line}`, background));
			}
			if (truncated && !bodyExpanded) {
				const overflowIndex = lines.length;
				const hidden = body.length - MAX_VISIBLE_BODY_LINES;
				lines.push(painted(`    ${this.theme.fg("muted", `… ${hidden} more lines · click to expand`)}`, background));
				this.rowTargets.set(overflowIndex, member);
			}
		}
		// Match the native expanded shell's bottom padding without adding a top blank:
		// Pi already inserts one transparent spacer above every self-rendered row.
		// Keep this spacer transparent; painting it with the group error color reads as an empty failed row.
		lines.push(transparent());
		return lines;
	}

	handleMouse(event: TuiMouseEvent): { handled: true } | undefined {
		if (event.type !== "click" || event.button !== "left") return undefined;
		const member = this.rowTargets.get(event.y);
		if (!member) return undefined;
		member.bodyExpanded = !member.bodyExpanded;
		this.onInvalidate?.();
		return { handled: true };
	}

	invalidate(): void {
		this.rowTargets.clear();
	}
}
