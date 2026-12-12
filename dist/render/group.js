import { stripTerminalSequences, truncateToWidth } from "@earendil-works/pi-tui";
import { GROUP_KIND_ORDER, resolvePolicy } from "../policy.js";
import { buildSummary, renderMemberTitle, } from "./summarize.js";
import { textOf } from "../util.js";
function groupMembers(group) {
    return group.members.filter((member) => !member.detached);
}
function memberContext(member) {
    return (member.context ?? {
        cwd: process.cwd(),
        isPartial: false,
        isError: member.state.isError,
        expanded: true,
        outputPad: 0,
        state: member.state,
        args: member.args,
    });
}
function memberSummary(member, width) {
    return buildSummary({
        toolName: member.toolName,
        args: member.args,
        state: member.state,
        context: memberContext(member),
        policy: resolvePolicy(member.toolName),
        width,
    });
}
function memberStatus(member) {
    if (member.state.isError)
        return "error";
    return member.state.hasResult ? "success" : "pending";
}
function trimBlank(lines) {
    let start = 0;
    let end = lines.length;
    while (start < end && stripTerminalSequences(lines[start] ?? "").trim().length === 0)
        start++;
    while (end > start && stripTerminalSequences(lines[end - 1] ?? "").trim().length === 0)
        end--;
    return lines.slice(start, end);
}
function renderBaseLines(member, theme, width) {
    if (!member.state.result)
        return [];
    const base = member.base;
    if (base?.renderResult) {
        try {
            const context = {
                ...memberContext(member),
                expanded: true,
                outputPad: 0,
                lastComponent: undefined,
            };
            const component = base.renderResult(member.state.result, { expanded: true, isPartial: false }, theme, context);
            return trimBlank(component.render(Math.max(1, width)));
        }
        catch {
            // Fall through to plain result text.
        }
    }
    return trimBlank(textOf(member.state.result).split(/\r?\n/));
}
function hasText(value) {
    return Boolean(value && value.trim());
}
function groupDuration(group, members) {
    const running = members.some((member) => !member.state.hasResult);
    const end = group.endedAt ?? (running ? Date.now() : undefined);
    if (!end)
        return undefined;
    const elapsed = end - group.startedAt;
    if (!Number.isFinite(elapsed) || elapsed < 1)
        return undefined;
    if (elapsed < 1000)
        return `${Math.max(1, Math.round(elapsed))}ms`;
    if (elapsed < 60_000)
        return `${(elapsed / 1000).toFixed(1)}s`;
    return `${Math.round(elapsed / 60_000)}m ${Math.round((elapsed % 60_000) / 1000)}s`;
}
function groupCounts(members) {
    const counts = new Map();
    for (const member of members)
        counts.set(member.toolName, (counts.get(member.toolName) ?? 0) + 1);
    return GROUP_KIND_ORDER.filter((kind) => counts.has(kind))
        .map((kind) => `${kind} ${counts.get(kind)}`)
        .join(" · ");
}
function groupTitle(theme, group, members, width, expanded) {
    const mark = expanded ? theme.fg("accent", "▾") : theme.fg("dim", "▸");
    const count = members.length;
    const failures = members.filter((member) => member.state.isError).length;
    const parts = [];
    if (width >= 60) {
        const counts = groupCounts(members);
        if (counts)
            parts.push(counts);
    }
    if (failures > 0)
        parts.push(`${failures} failed`);
    const duration = groupDuration(group, members);
    if (duration && width >= 50)
        parts.push(duration);
    let head = `${mark} ${theme.fg("toolTitle", theme.bold(`${count} calls`))}`;
    if (parts.length > 0)
        head += ` ${theme.fg("muted", `· ${parts.join(" · ")}`)}`;
    return truncateToWidth(head, width, "…", false);
}
function groupErrorLine(theme, members, width) {
    const failed = members.find((member) => member.state.isError);
    if (!failed)
        return undefined;
    const summary = memberSummary(failed, width);
    const detail = hasText(summary.preview) ? summary.preview : "failed";
    const target = hasText(summary.target) ? `${failed.toolName} ${summary.target}` : failed.toolName;
    return truncateToWidth(theme.fg("error", `✗ ${target} · ${detail}`), width, "…", false);
}
function groupBackground(members) {
    if (members.some((member) => member.state.isError))
        return "toolErrorBg";
    if (members.some((member) => !member.state.hasResult))
        return "toolPendingBg";
    return "toolSuccessBg";
}
export class GroupCard {
    group;
    theme;
    expanded;
    pad;
    constructor(group, theme, expanded, pad = 0) {
        this.group = group;
        this.theme = theme;
        this.expanded = expanded;
        this.pad = pad;
    }
    render(width) {
        const members = groupMembers(this.group);
        if (members.length < 2)
            return [];
        const innerWidth = Math.max(1, width - this.pad * 2);
        const prefix = " ".repeat(Math.max(0, this.pad));
        const painted = (line) => {
            const content = line === "" ? " ".repeat(innerWidth) : truncateToWidth(line, innerWidth, "…", false);
            return this.theme.bg(groupBackground(members), `${prefix}${content}`);
        };
        if (!this.expanded) {
            const lines = [painted(groupTitle(this.theme, this.group, members, innerWidth, false))];
            const error = groupErrorLine(this.theme, members, innerWidth);
            if (error)
                lines.push(painted(`  ${error}`));
            return lines;
        }
        const lines = [painted(groupTitle(this.theme, this.group, members, innerWidth, true))];
        for (const member of members) {
            const summary = memberSummary(member, Math.max(1, innerWidth - 2));
            lines.push(painted(`  ${renderMemberTitle(this.theme, summary, Math.max(1, innerWidth - 2), memberStatus(member))}`));
            const body = renderBaseLines(member, this.theme, Math.max(1, innerWidth - 4));
            for (const line of body) {
                lines.push(painted(`    ${line}`));
            }
        }
        // Match the native expanded shell's bottom padding without adding a top blank:
        // Pi already inserts one transparent spacer above every self-rendered row.
        lines.push(painted(""));
        return lines;
    }
    invalidate() { }
}
//# sourceMappingURL=group.js.map