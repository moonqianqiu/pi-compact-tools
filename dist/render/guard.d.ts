import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
/**
 * Host renderers only understand the result shape they were written for. Pi's
 * built-in edit renderer needs `edits[].oldText/newText` and `details.diff`, so a
 * tool with its own argument shape (hash anchors, tags) renders an empty block:
 * the row keeps its title and loses every diff line. The text is still in `content`,
 * so draw the host component first and swap in the plain-text fallback only when
 * the host actually produced no visible rows. Keeping the wrapper means tools
 * that do render themselves pass through untouched.
 */
export declare class EmptyFallback implements Component {
    readonly inner: Component;
    readonly fallback: () => Component;
    private showingFallback;
    constructor(inner: Component, fallback: () => Component);
    render(width: number): readonly string[];
    invalidate(): void;
    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined;
}
//# sourceMappingURL=guard.d.ts.map