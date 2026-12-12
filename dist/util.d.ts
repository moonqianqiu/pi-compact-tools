export declare const PREVIEW_MAX_CHARS: number;
export declare function sanitizeLabel(value: unknown): string;
export declare function textOf(result: {
    content?: readonly {
        type: string;
        text?: string;
    }[];
}, limit?: number): string;
export declare function textLines(result: {
    content?: readonly {
        type: string;
        text?: string;
    }[];
}, limit?: number): string[];
export declare function lineCount(text: string): number;
export declare function formatDuration(ms: number | undefined): string | undefined;
export declare function formatBytes(bytes: number): string;
export declare function displayPath(raw: unknown, cwd: string): string;
export declare function firstStringArg(args: unknown): string | undefined;
export declare function truncatePlain(text: string, width: number): string;
export declare function widthOf(text: string): number;
//# sourceMappingURL=util.d.ts.map