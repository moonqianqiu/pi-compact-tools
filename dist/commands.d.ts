import type { ExtensionUIContext } from "@earendil-works/pi-coding-agent";
export type CommandUi = Pick<ExtensionUIContext, "notify" | "custom">;
export interface CommandContext {
    ui: CommandUi;
}
export interface CommandHost {
    registerCommand(name: string, options: {
        description?: string;
        getArgumentCompletions?: (prefix: string) => {
            value: string;
            label: string;
        }[] | null;
        handler: (args: string, ctx: CommandContext) => Promise<void> | void;
    }): void;
}
export declare function handleCompactCommand(args: string, ctx: CommandContext): Promise<void>;
export declare function registerCommands(pi: CommandHost): void;
//# sourceMappingURL=commands.d.ts.map