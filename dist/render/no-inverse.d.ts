import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
/**
 * Pi's built-in edit renderer emphasizes changed words with reverse video. Some
 * terminals turn every changed word into a saturated red/green block, which
 * makes the surrounding code hard to read. Keep the emphasis, but move it from
 * the background to the font weight: changed words stay red or green and become
 * bold instead of inverse.
 */
export declare function deInvert(text: string): string;
/**
 * Wraps a host component and rewrites only its rendered ANSI attributes. The
 * component tree, mouse handling and invalidation stay the host's; no tool call,
 * result or message is touched.
 */
export declare class NoInverse implements Component {
    readonly inner: Component;
    constructor(inner: Component);
    render(width: number): readonly string[];
    invalidate(): void;
    handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined;
}
//# sourceMappingURL=no-inverse.d.ts.map