import { Box } from "@earendil-works/pi-tui";
/**
 * Pi's default self-rendered shell: outputPad horizontal padding, the row background, and one
 * painted blank line above and below when requested. The host still owns the transparent spacer
 * above every tool row; this frame only supplies the colored padding that contentBox would add in
 * the default shell.
 */
export class Frame extends Box {
    paint;
    top;
    bottom;
    inner;
    constructor(inner, paint, top, bottom, outputPad) {
        super(outputPad, 0, paint);
        this.paint = paint;
        this.top = top;
        this.bottom = bottom;
        this.inner = inner;
        this.addChild(inner);
    }
    render(width) {
        const blank = this.paint(" ".repeat(Math.max(0, width)));
        const lines = [];
        if (this.top)
            lines.push(blank);
        lines.push(...super.render(width));
        if (this.bottom())
            lines.push(blank);
        return lines;
    }
    handleMouse(event) {
        if (!this.top)
            return super.handleMouse(event);
        if (event.y < 1)
            return undefined;
        return super.handleMouse({ ...event, y: event.y - 1 });
    }
}
//# sourceMappingURL=frame.js.map