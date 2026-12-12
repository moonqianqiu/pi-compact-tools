import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import type { ToolRenderContext } from "./render/context.js";

export interface RowState {
	hasResult: boolean;
	isError: boolean;
	startedAt?: number;
	result?: AgentToolResult<unknown>;
	callBase?: Component;
	resultBase?: Component;
}

const STATE_KEY = "__piCompactTools";

type StateCarrier = Record<string, unknown>;

export function rowState(context: ToolRenderContext): RowState {
	const carrier = context.state as StateCarrier;
	let state = carrier[STATE_KEY] as RowState | undefined;
	if (!state) {
		state = { hasResult: false, isError: false };
		carrier[STATE_KEY] = state;
	}
	return state;
}
