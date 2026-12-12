export interface CommandUi {
    notify(message: string, type?: "info" | "warning" | "error"): void;
}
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
export declare function handleCompactCommand(args: string, ctx: CommandContext): void;
export declare function registerCommands(pi: CommandHost): void;
//# sourceMappingURL=commands.d.ts.map