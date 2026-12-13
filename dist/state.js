/** The call reported its final result. */
export function isSettled(state) {
    return state.hasResult && state.isPartial !== true;
}
const STATE_KEY = "__piCompactTools";
export function rowState(context) {
    const carrier = context.state;
    let state = carrier[STATE_KEY];
    if (!state) {
        state = { hasResult: false, isError: false };
        carrier[STATE_KEY] = state;
    }
    return state;
}
//# sourceMappingURL=state.js.map