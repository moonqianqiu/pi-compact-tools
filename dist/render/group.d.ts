import type { Theme } from "@earendil-works/pi-coding-agent";
import type { Component, TuiMouseEvent } from "@earendil-works/pi-tui";
import type { ToolGroup } from "../grouping.js";
export declare class GroupCard implements Component {
    private readonly group;
    private readonly theme;
    private readonly expanded;
    private readonly pad;
    private readonly onInvalidate?;
    private readonly rowTargets;
    constructor(group: ToolGroup, theme: Theme, expanded: boolean, pad?: number, onInvalidate?: (() => void) | undefined);
    render(width: number): readonly string[];
    handleMouse(event: TuiMouseEvent): {
        handled: true;
    } | undefined;
    invalidate(): void;
}
//# sourceMappingURL=group.d.ts.map