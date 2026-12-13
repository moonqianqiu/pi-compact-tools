import { messageBreaksGroup, planHistoricalGroups } from "./history.js";
import { isGroupKind } from "./policy.js";
const members = new Map();
const scheduledGroups = new Set();
let currentGroup;
let nextGroupId = 1;
let historicalToolCalls;
function makeMember(id, toolName, args, startedAt = Date.now()) {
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
/**
 * Seed the registry from the compacted history Pi is about to render. Only
 * complete runs are materialized; all other historical calls stay standalone
 * through historicalToolCalls, so beginTool() cannot fold them into a new run.
 */
export function seedHistoricalGroups(entries, options = {}) {
    const plan = planHistoricalGroups(entries);
    let existing;
    if (options.preserveMembers) {
        existing = new Map(members);
        historicalToolCalls = undefined;
        currentGroup = undefined;
        scheduledGroups.clear();
        for (const member of members.values()) {
            member.group = undefined;
            member.detached = false;
        }
    }
    else {
        resetGrouping();
    }
    for (const seed of plan.groups) {
        const group = {
            id: nextGroupId++,
            members: [],
            startedAt: seed.startedAt,
            endedAt: seed.endedAt,
            closed: true,
        };
        for (const seedMember of seed.members) {
            const member = existing?.get(seedMember.id) ??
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
        for (const member of existing.values())
            member.invalidate?.();
    }
}
function scheduleInvalidate(member) {
    if (!member?.invalidate)
        return;
    const group = member.group;
    if (group && scheduledGroups.has(group))
        return;
    if (group)
        scheduledGroups.add(group);
    queueMicrotask(() => {
        if (group)
            scheduledGroups.delete(group);
        if (group && member.group !== group)
            return;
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
function requestGroupRender(group) {
    if (!group || group.members.length < 2)
        return;
    scheduleGroupInvalidate(group);
}
function scheduleGroupInvalidate(group) {
    if (scheduledGroups.has(group))
        return;
    scheduledGroups.add(group);
    queueMicrotask(() => {
        scheduledGroups.delete(group);
        for (const member of group.members) {
            if (member.group === group)
                member.invalidate?.();
        }
    });
}
/**
 * Register a tool call at start or first render. Groupable tools join the current
 * run; any other tool closes it. Idempotent for renderers called more than once.
 */
export function beginTool(toolCallId, toolName, args) {
    const existing = members.get(toolCallId);
    if (existing) {
        if (args !== undefined)
            existing.args = args;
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
export function memberOf(toolCallId) {
    return members.get(toolCallId);
}
export function attachMember(member, base, state, context) {
    if (!member)
        return;
    member.base = base;
    member.state = state;
    member.context = context;
    member.invalidate = context.invalidate;
}
export function activeGroup(member) {
    if (!member || member.detached)
        return undefined;
    const group = member.group;
    if (!group || group.members.length < 2)
        return undefined;
    return group;
}
export function isGroupHead(member) {
    const group = activeGroup(member);
    return Boolean(group && group.members[0] === member);
}
export function isHiddenMember(member) {
    const group = activeGroup(member);
    return Boolean(group && group.members[0] !== member);
}
export function noteResult(member, hasImage) {
    if (!member)
        return;
    if (hasImage) {
        member.hasImage = true;
        detachFrom(member);
        return;
    }
    const group = member.group;
    if (!group)
        return;
    if (group.endedAt === undefined && group.members.every((candidate) => candidate.state.hasResult)) {
        group.endedAt = Date.now();
    }
    requestGroupRender(group);
}
export function closeGroup() {
    if (!currentGroup)
        return;
    currentGroup.closed = true;
    currentGroup = undefined;
}
/**
 * Images are appended by the host outside renderers, so a zero-row member could
 * still leak an image. Detach the image member itself, keep a valid prefix, and
 * let later members form a fresh group when there are at least two of them.
 */
export function detachFrom(member) {
    const group = member.group;
    if (!group)
        return;
    const index = group.members.indexOf(member);
    if (index < 0)
        return;
    const wasCurrent = currentGroup === group;
    const tail = group.members.splice(index);
    const image = tail.shift();
    if (image) {
        image.group = undefined;
        image.detached = true;
        scheduleInvalidate(image);
    }
    if (group.members.length < 2) {
        for (const candidate of group.members) {
            candidate.group = undefined;
            candidate.detached = true;
            scheduleInvalidate(candidate);
        }
    }
    if (group.endedAt === undefined && group.members.every((candidate) => candidate.state.hasResult)) {
        group.endedAt = Date.now();
    }
    group.closed = true;
    let next;
    if (tail.length >= 2) {
        next = {
            id: nextGroupId++,
            members: tail,
            startedAt: tail[0]?.startedAt ?? group.startedAt,
            endedAt: tail.every((candidate) => candidate.state.hasResult) ? Date.now() : undefined,
            closed: !wasCurrent,
        };
        for (const candidate of tail) {
            candidate.group = next;
            candidate.detached = false;
            scheduleInvalidate(candidate);
        }
    }
    else {
        for (const candidate of tail) {
            candidate.group = undefined;
            candidate.detached = true;
            scheduleInvalidate(candidate);
        }
    }
    requestGroupRender(group);
    requestGroupRender(next);
    if (wasCurrent)
        currentGroup = next;
}
export function resetGrouping() {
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
export function registerGroupingEvents(pi) {
    pi.on("tool_execution_start", (event) => {
        if (event.toolCallId && event.toolName)
            beginTool(event.toolCallId, event.toolName, event.args);
    });
    pi.on("tool_execution_update", (event) => {
        if (event.toolCallId)
            requestGroupRender(memberOf(event.toolCallId)?.group);
    });
    pi.on("tool_execution_end", (event) => {
        if (event.toolCallId)
            requestGroupRender(memberOf(event.toolCallId)?.group);
    });
    pi.on("message_start", (event) => {
        if (messageBreaksGroup(event.message))
            closeGroup();
    });
    pi.on("message_update", (event) => {
        if (messageBreaksGroup(event.message))
            closeGroup();
    });
    // turn_end is deliberately not a boundary. Consecutive exploration calls can
    // span several assistant turns; only visible user/assistant text, custom
    // messages, and non-group tools close the run. Closing here made the first
    // read render alone while the following reads formed a new group.
    pi.on("session_shutdown", () => resetGrouping());
}
//# sourceMappingURL=grouping.js.map