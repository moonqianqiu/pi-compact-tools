import type { Component, TuiMouseEvent } from "@earendil-works/pi-tui";
import { Box } from "@earendil-works/pi-tui";
import type { Painter } from "./line.js";
/**
 * Pi's default self-rendered shell: outputPad horizontal padding, the row background, and one
 * painted blank line above and below when requested. The host still owns the transparent spacer
 * above every tool row; this frame only supplies the colored padding that contentBox would add in
 * the default shell.
 */
export declare class Frame extends Box {
    private readonly paint;
    private readonly top;
    private readonly bottom;
    readonly inner: Component;
    constructor(inner: Component, paint: Painter, top: boolean, bottom: () => boolean, outputPad: number);
    render(width: number): readonly string[];
    handleMouse(event: TuiMouseEvent): import("@earendil-works/pi-tui/dist/tui.js").TuiMouseDispatchResult | undefined;
}
//# sourceMappingURL=frame.d.ts.map