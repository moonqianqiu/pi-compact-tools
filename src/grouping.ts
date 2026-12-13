import type { SessionEntry, ToolRenderers } from "@earendil-works/pi-coding-agent";
import { planImageDetach } from "./detach.js";
import { messageBreaksGroup, planHistoricalGroups } from "./history.js";
import { isGroupKind } from "./policy.js";
import type { ToolRenderContext } from "./render/context.js";
import type { RowState } from "./state.js";

/**
 * A consecutive run of exploration tools. Only the first member (the head) paints;
 * every other member renders zero rows so Pi's self-shell path returns [] and the
 * whole row, including its fixed spacer, disappears.
 */
export interface ToolGroup {
	id: number;
	members: GroupMember[];
	startedAt: number;
	endedAt?: number;
	closed: boolean;
}

export interface GroupMember {
	id: string;
	toolName: string;
	args: unknown;
	startedAt: number;
	base?: ToolRenderers;
	state: RowState;
	context?: ToolRenderContext;
	invalidate?: () => void;
	group?: ToolGroup;
	detached: boolean;
	hasImage: boolean;
	/** Expanded-group-only: the member's long body is expanded on demand. */
	bodyExpanded?: boolean;
}

export interface GroupingEvent {
	toolCallId?: string;
	toolName?: string;
	args?: unknown;
	message?: unknown;
}

export interface GroupingHost {
	on(event: string, handler: (event: GroupingEvent) => void): unknown;
}

const members = new Map<string, GroupMember>();
const scheduledGroups = new Set<ToolGroup>();
let currentGroup: ToolGroup | undefined;
let nextGroupId = 1;
let historicalToolCalls: Set<string> | undefined;

function makeMember(id: string, toolName: string, args: unknown, startedAt = Date.now()): GroupMember {
	return {
		id,
		toolName,
		args,
		startedAt,
		state: { hasResult: false, isError: false },
		detached: false,
		hasImage: false,
	};
}

export interface HistoricalSeedOptions {
	/**
	 * Reuse already-rendered members instead of clearing the registry. Pi rebuilds
	 * the transcript before session_start on /reload, so rebinding those members
	 * is the only way to correct groups without asking Pi to redraw the chat.
	 */
	preserveMembers?: boolean;
}

/**
 * Seed the registry from the compacted history Pi is about to render. Only
 * complete runs are materialized; all other historical calls stay standalone
 * through historicalToolCalls, so beginTool() cannot fold them into a new run.
 */
export function seedHistoricalGroups(
	entries: readonly SessionEntry[],
	options: HistoricalSeedOptions = {},
): void {
	const plan = planHistoricalGroups(entries);
	let existing: Map<string, GroupMember> | undefined;

	if (options.preserveMembers) {
		existing = new Map(members);
		historicalToolCalls = undefined;
		currentGroup = undefined;
		scheduledGroups.clear();
		for (const member of members.values()) {
			member.group = undefined;
			member.detached = false;
		}
	} else {
		resetGrouping();
	}

	for (const seed of plan.groups) {
		const group: ToolGroup = {
			id: nextGroupId++,
			members: [],
			startedAt: seed.startedAt,
			endedAt: seed.endedAt,
			closed: true,
		};

		for (const seedMember of seed.members) {
			const member =
				existing?.get(seedMember.id) ??
				makeMember(seedMember.id, seedMember.toolName, seedMember.args, seedMember.startedAt ?? seed.startedAt);
			member.toolName = seedMember.toolName;
			member.group = group;
			member.detached = false;
			member.args = seedMember.args;
			member.startedAt = seedMember.startedAt ?? seed.startedAt;
			group.members.push(member);
			members.set(member.id, member);
		}
	}

	historicalToolCalls = plan.toolCallIds.size > 0 ? plan.toolCallIds : undefined;

	if (existing) {
		for (const member of existing.values()) member.invalidate?.();
	}
}

function scheduleInvalidate(member: GroupMember | undefined): void {
	if (!member?.invalidate) return;
	const group = member.group;
	if (group && scheduledGroups.has(group)) return;
	if (group) scheduledGroups.add(group);
	queueMicrotask(() => {
		if (group) scheduledGroups.delete(group);
		if (group && member.group !== group) return;
		member.invalidate?.();
	});
}

/**
 * A group can grow after its head was already painted as a standalone row. Pi
 * keeps one component per tool call, so the head's component must repaint when
 * the first sibling arrives; later members are only hidden by their own zero-row
 * renderers. Invalidate every attached member, not just the head: this also
 * repairs a row whose head component was replaced or whose membership changed
 * after an image detach. Hidden members stay at zero rows.
 */
function requestGroupRender(group: ToolGroup | undefined): void {
	if (!group || group.members.length < 2) return;
	scheduleGroupInvalidate(group);
}

function scheduleGroupInvalidate(group: ToolGroup): void {
	if (scheduledGroups.has(group)) return;
	scheduledGroups.add(group);
	queueMicrotask(() => {
		scheduledGroups.delete(group);
		for (const member of group.members) {
			if (member.group === group) member.invalidate?.();
		}
	});
}

/**
 * Register a tool call at start or first render. Groupable tools join the current
 * run; any other tool closes it. Idempotent for renderers called more than once.
 */
export function beginTool(toolCallId: string, toolName: string, args: unknown): GroupMember | undefined {
	const existing = members.get(toolCallId);
	if (existing) {
		if (args !== undefined) existing.args = args;
		return existing;
	}

	if (historicalToolCalls) {
		if (historicalToolCalls.has(toolCallId)) {
			closeGroup();
			return undefined;
		}
		// The first unknown call means Pi has moved from the restored transcript
		// to live execution. Do not let old history influence the new run.
		historicalToolCalls = undefined;
	}

	if (!isGroupKind(toolName)) {
		closeGroup();
		return undefined;
	}

	if (!currentGroup || currentGroup.closed) {
		currentGroup = {
			id: nextGroupId++,
			members: [],
			startedAt: Date.now(),
			closed: false,
		};
	}

	const group = currentGroup;
	const member = makeMember(toolCallId, toolName, args);
	member.group = group;
	group.members.push(member);
	group.endedAt = undefined;
	members.set(toolCallId, member);
	requestGroupRender(group);
	return member;
}

export function memberOf(toolCallId: string): GroupMember | undefined {
	return members.get(toolCallId);
}

export function attachMember(
	member: GroupMember | undefined,
	base: ToolRenderers | undefined,
	state: RowState,
	context: ToolRenderContext,
): void {
	if (!member) return;
	member.base = base;
	member.state = state;
	member.context = context;
	member.invalidate = context.invalidate;
}

export function activeGroup(member: GroupMember | undefined): ToolGroup | undefined {
	if (!member || member.detached) return undefined;
	const group = member.group;
	if (!group || group.members.length < 2) return undefined;
	return group;
}

export function isGroupHead(member: GroupMember | undefined): boolean {
	const group = activeGroup(member);
	return Boolean(group && group.members[0] === member);
}

export function isHiddenMember(member: GroupMember | undefined): boolean {
	const group = activeGroup(member);
	return Boolean(group && group.members[0] !== member);
}

export function noteResult(member: GroupMember | undefined, hasImage: boolean): void {
	if (!member) return;
	if (hasImage) {
		member.hasImage = true;
		detachFrom(member);
		return;
	}
	const group = member.group;
	if (!group) return;
	if (group.endedAt === undefined && group.members.every((candidate) => candidate.state.hasResult)) {
		group.endedAt = Date.now();
	}
	requestGroupRender(group);
}

export function closeGroup(): void {
	if (!currentGroup) return;
	currentGroup.closed = true;
	currentGroup = undefined;
}

/**
 * Images are appended by the host outside renderers, so a zero-row member could
 * still leak an image. Detach the image member itself, keep a valid prefix, and
 * let later members form a fresh group when there are at least two of them.
 */
export function detachFrom(member: GroupMember): void {
	const group = member.group;
	if (!group) return;
	const detach = planImageDetach(group.members, group.members.indexOf(member));
	if (!detach) return;

	const wasCurrent = currentGroup === group;
	removeMember(detach.image);
	group.members = [...detach.prefix];
	if (!detach.keepPrefix) {
		for (const candidate of group.members) removeMember(candidate);
	}
	if (group.endedAt === undefined && group.members.every((candidate) => candidate.state.hasResult)) {
		group.endedAt = Date.now();
	}
	group.closed = true;

	let next: ToolGroup | undefined;
	if (detach.keepRest) {
		const rest = [...detach.rest];
		next = {
			id: nextGroupId++,
			members: rest,
			startedAt: rest[0]?.startedAt ?? group.startedAt,
			endedAt: rest.every((candidate) => candidate.state.hasResult) ? Date.now() : undefined,
			closed: !wasCurrent,
		};
		for (const candidate of rest) {
			candidate.group = next;
			candidate.detached = false;
			scheduleInvalidate(candidate);
		}
	} else {
		for (const candidate of detach.rest) removeMember(candidate);
	}

	requestGroupRender(group);
	requestGroupRender(next);
	if (wasCurrent) currentGroup = next;
}

/** Turn a member back into a standalone row and repaint it on its own. */
function removeMember(member: GroupMember): void {
	member.group = undefined;
	member.detached = true;
	scheduleInvalidate(member);
}

export function resetGrouping(): void {
	historicalToolCalls = undefined;
	for (const member of members.values()) {
		member.group = undefined;
		member.detached = true;
		member.invalidate?.();
	}
	members.clear();
	scheduledGroups.clear();
	currentGroup = undefined;
	nextGroupId = 1;
}

/** Public Pi events keep grouping boundaries independent of render order. */
export function registerGroupingEvents(pi: GroupingHost): void {
	pi.on("tool_execution_start", (event) => {
		if (event.toolCallId && event.toolName) beginTool(event.toolCallId, event.toolName, event.args);
	});
	pi.on("tool_execution_update", (event) => {
		if (event.toolCallId) requestGroupRender(memberOf(event.toolCallId)?.group);
	});
	pi.on("tool_execution_end", (event) => {
		if (event.toolCallId) requestGroupRender(memberOf(event.toolCallId)?.group);
	});
	pi.on("message_start", (event) => {
		if (messageBreaksGroup(event.message)) closeGroup();
	});
	pi.on("message_update", (event) => {
		if (messageBreaksGroup(event.message)) closeGroup();
	});
	// turn_end is deliberately not a boundary. Consecutive exploration calls can
	// span several assistant turns; only visible user/assistant text, custom
	// messages, and non-group tools close the run. Closing here made the first
	// read render alone while the following reads formed a new group.
	pi.on("session_shutdown", () => resetGrouping());
}
