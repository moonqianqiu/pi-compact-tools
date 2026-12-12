import { isGroupKind } from "./policy.js";
const members = new Map();
const scheduledGroups = new Set();
let currentGroup;
let nextGroupId = 1;
function makeMember(id, toolName, args) {
    return {
        id,
        toolName,
        args,
        state: { hasResult: false, isError: false },
        detached: false,
        hasImage: false,
    };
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
function requestGroupRender(group) {
    if (!group || group.members.length < 2)
        return;
    scheduleInvalidate(group.members[0]);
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
    if (group.members.every((candidate) => candidate.state.hasResult))
        group.endedAt = Date.now();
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
 * still leak an image. Detach that member and every later member back to standalone rows.
 */
export function detachFrom(member) {
    const group = member.group;
    if (!group)
        return;
    const index = group.members.indexOf(member);
    if (index < 0)
        return;
    const detached = group.members.splice(index);
    for (const candidate of detached) {
        candidate.group = undefined;
        candidate.detached = true;
        scheduleInvalidate(candidate);
    }
    group.closed = true;
    if (group.members.length < 2) {
        for (const candidate of group.members) {
            candidate.group = undefined;
            candidate.detached = true;
            scheduleInvalidate(candidate);
        }
    }
    requestGroupRender(group);
    if (currentGroup === group)
        currentGroup = undefined;
}
export function resetGrouping() {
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
function messageHasText(message) {
    if (!message || typeof message !== "object")
        return false;
    const record = message;
    const role = record.role;
    if (role === "user" || role === "custom")
        return true;
    if (role !== "assistant")
        return false;
    const content = record.content;
    if (typeof content === "string")
        return content.trim().length > 0;
    if (!Array.isArray(content))
        return false;
    return content.some((part) => {
        if (!part || typeof part !== "object")
            return false;
        const block = part;
        return block.type === "text" && typeof block.text === "string" && block.text.trim().length > 0;
    });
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
        if (messageHasText(event.message))
            closeGroup();
    });
    pi.on("message_update", (event) => {
        if (messageHasText(event.message))
            closeGroup();
    });
    pi.on("turn_end", () => closeGroup());
    pi.on("session_start", () => resetGrouping());
    pi.on("session_shutdown", () => resetGrouping());
}
//# sourceMappingURL=grouping.js.map