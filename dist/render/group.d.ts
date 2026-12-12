import type { Theme } from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import type { ToolGroup } from "../grouping.js";
export declare class GroupCard implements Component {
    private readonly group;
    private readonly theme;
    private readonly expanded;
    private readonly pad;
    constructor(group: ToolGroup, theme: Theme, expanded: boolean, pad?: number);
    render(width: number): readonly string[];
    invalidate(): void;
}
//# sourceMappingURL=group.d.ts.map