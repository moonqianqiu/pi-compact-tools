import { truncateToWidth } from "@earendil-works/pi-tui";
/**
 * One or more already-themed lines, painted with the row background and indented by outputPad.
 * This component is intentionally uncached: it reads the shared RowState on every render so a
 * result arriving between renderCall and render() is reflected immediately.
 */
export class CompactLines {
    build;
    paint;
    pad;
    constructor(build, paint, pad = 0) {
        this.build = build;
        this.paint = paint;
        this.pad = pad;
    }
    render(width) {
        const innerWidth = Math.max(1, width - this.pad * 2);
        const prefix = " ".repeat(Math.max(0, this.pad));
        const lines = [];
        for (const line of this.build(innerWidth)) {
            const content = `${prefix}${truncateToWidth(line, innerWidth, "…", true)}`;
            lines.push(this.paint(truncateToWidth(content, width, "…", true)));
        }
        return lines;
    }
    invalidate() { }
}
//# sourceMappingURL=line.js.map