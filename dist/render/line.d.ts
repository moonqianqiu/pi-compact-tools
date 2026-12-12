import type { Component } from "@earendil-works/pi-tui";
export type LineBuilder = (width: number) => string[];
export type Painter = (text: string) => string;
/**
 * One or more already-themed lines, painted with the row background and indented by outputPad.
 * This component is intentionally uncached: it reads the shared RowState on every render so a
 * result arriving between renderCall and render() is reflected immediately.
 */
export declare class CompactLines implements Component {
    private readonly build;
    private readonly paint;
    private readonly pad;
    constructor(build: LineBuilder, paint: Painter, pad?: number);
    render(width: number): readonly string[];
    invalidate(): void;
}
//# sourceMappingURL=line.d.ts.map