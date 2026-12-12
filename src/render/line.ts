import type { Component } from "@earendil-works/pi-tui";
import { truncateToWidth } from "@earendil-works/pi-tui";

export type LineBuilder = (width: number) => string[];
export type Painter = (text: string) => string;

/**
 * One or more already-themed lines, painted with the row background and indented by outputPad.
 * This component is intentionally uncached: it reads the shared RowState on every render so a
 * result arriving between renderCall and render() is reflected immediately.
 */
export class CompactLines implements Component {
	constructor(
		private readonly build: LineBuilder,
		private readonly paint: Painter,
		private readonly pad = 0,
	) {}

	render(width: number): readonly string[] {
		const innerWidth = Math.max(1, width - this.pad * 2);
		const prefix = " ".repeat(Math.max(0, this.pad));
		const lines: string[] = [];
		for (const line of this.build(innerWidth)) {
			const content = `${prefix}${truncateToWidth(line, innerWidth, "…", true)}`;
			lines.push(this.paint(truncateToWidth(content, width, "…", true)));
		}
		return lines;
	}

	invalidate(): void {}
}
