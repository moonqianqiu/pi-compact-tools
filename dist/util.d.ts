export declare const PREVIEW_MAX_CHARS: number;
export declare function stripUnsafeFormatting(value: string): string;
export declare function sanitizeLabel(value: unknown): string;
/** Strip terminal escapes, bidi controls and raw control characters from any text block. */
export declare function sanitizeText(value: string): string;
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
/**
 * Keep both the beginning and the end of a value. Shell commands are the
 * motivating case: the executable/branch is at the front, while the path or
 * argument that identifies the call is often at the back. A normal end
 * truncation loses exactly the useful half.
 */
export declare function truncateMiddle(text: string, width: number): string;
export declare function widthOf(text: string): number;
//# sourceMappingURL=util.d.ts.map