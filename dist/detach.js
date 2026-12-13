export function planImageDetach(members, index) {
    if (index < 0 || index >= members.length)
        return undefined;
    const image = members[index];
    if (!image)
        return undefined;
    const rest = members.slice(index + 1);
    return {
        prefix: members.slice(0, index),
        image,
        rest,
        keepPrefix: index >= 2,
        keepRest: rest.length >= 2,
    };
}
//# sourceMappingURL=detach.js.map