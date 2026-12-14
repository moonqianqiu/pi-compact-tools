import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { PREVIEW_MAX_CHARS } from "./util.js";
export const DISPLAY_MODES = ["compact", "preview", "diff", "native"];
export const LEGACY_DISPLAY_MODES = ["line", "count", "stat"];
export const PRESET_NAMES = ["balanced", "quiet", "verbose"];
export const UI_LANGUAGES = ["zh-CN", "en"];
const DISPLAY_MODE_SET = new Set(DISPLAY_MODES);
const LEGACY_DISPLAY_MODE_SET = new Set(LEGACY_DISPLAY_MODES);
const UI_LANGUAGE_SET = new Set(UI_LANGUAGES);
export const DEFAULT_GROUP_KINDS = ["read", "grep", "find", "ls"];
export function isDisplayMode(value) {
    return DISPLAY_MODE_SET.has(value);
}
export function isLegacyDisplayMode(value) {
    return LEGACY_DISPLAY_MODE_SET.has(value);
}
/** Canonicalize old config values without changing their rendered behavior. */
export function normalizeDisplayMode(value) {
    if (isDisplayMode(value))
        return value;
    // 0.4 used "generic" as the unknown-tool fallback; preview has the same
    // effective output for those tools and removes a duplicate mode.
    if (value === "generic")
        return "preview";
    if (isLegacyDisplayMode(value))
        return "compact";
    return undefined;
}
export function isUiLanguage(value) {
    return UI_LANGUAGE_SET.has(value);
}
export function isPresetName(value) {
    return PRESET_NAMES.includes(value);
}
export function createDefaultConfig() {
    return {
        language: "zh-CN",
        default: { mode: "preview" },
        tools: {
            read: { mode: "compact" },
            grep: { mode: "compact" },
            find: { mode: "compact" },
            ls: { mode: "compact" },
            write: { mode: "compact" },
            edit: { mode: "diff" },
            bash: { mode: "compact" },
            powershell: { mode: "compact" },
        },
        grouping: { enabled: true, kinds: [...DEFAULT_GROUP_KINDS] },
        previewMaxChars: PREVIEW_MAX_CHARS,
    };
}
export function cloneConfig(config) {
    return structuredClone(config);
}
let current = createDefaultConfig();
export function getConfig() {
    return current;
}
export function setConfig(config) {
    current = cloneConfig(config);
}
export function getConfigPath(agentDir = getAgentDir()) {
    return join(agentDir, "extensions", "pi-compact-tools", "config.json");
}
function isRecord(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function parseConfig(raw) {
    const config = createDefaultConfig();
    const warnings = [];
    if (!isRecord(raw)) {
        return { config, warnings: ["config 顶层必须是对象，已回退默认值"] };
    }
    const language = raw.language;
    if (language !== undefined) {
        if (typeof language === "string" && isUiLanguage(language))
            config.language = language;
        else
            warnings.push(`language 无效：${String(language)}`);
    }
    const defaultConfig = raw.default;
    if (isRecord(defaultConfig)) {
        const mode = defaultConfig.mode;
        if (typeof mode === "string") {
            const normalized = normalizeDisplayMode(mode);
            if (normalized)
                config.default.mode = normalized;
            else
                warnings.push(`default.mode 无效：${mode}`);
        }
    }
    else if (defaultConfig !== undefined) {
        warnings.push("default 必须是对象");
    }
    const tools = raw.tools;
    if (tools !== undefined && !isRecord(tools)) {
        warnings.push("tools 必须是对象");
    }
    else if (isRecord(tools)) {
        for (const [name, value] of Object.entries(tools)) {
            if (!name.trim()) {
                warnings.push("tools 中存在空工具名");
                continue;
            }
            // JSON.parse can carry an own "__proto__" key; assigning it onto a
            // normal object would replace the prototype instead of adding a tool.
            if (name === "__proto__" || name === "constructor" || name === "prototype") {
                warnings.push(`tools.${name} 不是有效工具名`);
                continue;
            }
            if (!isRecord(value)) {
                warnings.push(`tools.${name} 必须是对象`);
                continue;
            }
            const mode = value.mode;
            if (typeof mode !== "string") {
                warnings.push(`tools.${name}.mode 必须是字符串`);
                continue;
            }
            const normalized = normalizeDisplayMode(mode);
            if (!normalized) {
                warnings.push(`tools.${name}.mode 无效：${mode}`);
                continue;
            }
            config.tools[name] = { mode: normalized };
        }
    }
    const grouping = raw.grouping;
    if (grouping !== undefined && !isRecord(grouping)) {
        warnings.push("grouping 必须是对象");
    }
    else if (isRecord(grouping)) {
        if (typeof grouping.enabled === "boolean")
            config.grouping.enabled = grouping.enabled;
        else if (grouping.enabled !== undefined)
            warnings.push("grouping.enabled 必须是布尔值");
        if (grouping.kinds !== undefined) {
            if (!Array.isArray(grouping.kinds)) {
                warnings.push("grouping.kinds 必须是字符串数组");
            }
            else {
                const kinds = grouping.kinds
                    .filter((kind) => typeof kind === "string")
                    .map((kind) => kind.trim());
                if (kinds.length !== grouping.kinds.length)
                    warnings.push("grouping.kinds 中存在非字符串项");
                // `mcp ` would silently match nothing, so trim before matching and say so.
                const usable = kinds.filter((kind) => kind.length > 0);
                if (usable.length !== kinds.length)
                    warnings.push("grouping.kinds 中存在空白项");
                if (usable.includes("*"))
                    warnings.push('grouping.kinds 中的 "*" 不是通配，请写具体前缀');
                if (usable.length > 0)
                    config.grouping.kinds = [...new Set(usable)];
                else
                    warnings.push("grouping.kinds 不能为空");
            }
        }
    }
    const previewMaxChars = raw.previewMaxChars;
    if (previewMaxChars !== undefined) {
        if (typeof previewMaxChars === "number" &&
            Number.isInteger(previewMaxChars) &&
            previewMaxChars > 0) {
            config.previewMaxChars = previewMaxChars;
        }
        else {
            warnings.push("previewMaxChars 必须是正整数");
        }
    }
    return { config, warnings };
}
export function loadConfig(agentDir = getAgentDir()) {
    const path = getConfigPath(agentDir);
    let rawText;
    try {
        rawText = readFileSync(path, "utf8");
    }
    catch (error) {
        const code = error.code;
        if (code === "ENOENT") {
            current = createDefaultConfig();
            return { config: current, path };
        }
        current = createDefaultConfig();
        return { config: current, path, warning: `读取配置失败：${String(error)}` };
    }
    try {
        const parsed = JSON.parse(rawText);
        const { config, warnings } = parseConfig(parsed);
        current = config;
        return { config, path, warning: warnings.length > 0 ? warnings.join("；") : undefined };
    }
    catch (error) {
        current = createDefaultConfig();
        return { config: current, path, warning: `配置 JSON 解析失败：${String(error)}` };
    }
}
export function presetConfig(name) {
    const config = createDefaultConfig();
    if (name === "quiet") {
        config.default = { mode: "compact" };
        for (const key of Object.keys(config.tools))
            config.tools[key] = { mode: "compact" };
        return config;
    }
    if (name === "verbose") {
        config.default = { mode: "preview" };
        for (const key of Object.keys(config.tools)) {
            config.tools[key] = { mode: key === "edit" ? "diff" : "preview" };
        }
        return config;
    }
    return config;
}
/**
 * Apply a preset without touching grouping or preview limits. Used by both the
 * command path and the interactive config page so their semantics stay identical.
 */
export function applyPresetConfig(config, name) {
    const next = presetConfig(name);
    next.language = config.language;
    next.grouping = { ...config.grouping };
    next.previewMaxChars = config.previewMaxChars;
    // Presets only define the known built-in tools; do not discard custom entries.
    for (const [toolName, toolConfig] of Object.entries(config.tools)) {
        if (!(toolName in next.tools))
            next.tools[toolName] = { ...toolConfig };
    }
    return next;
}
export function saveConfig(config = current, agentDir = getAgentDir()) {
    const path = getConfigPath(agentDir);
    mkdirSync(dirname(path), { recursive: true });
    // Write-then-rename: a crash mid-write must not leave a truncated config that
    // the next load would discard in favour of defaults.
    const temp = `${path}.tmp`;
    try {
        writeFileSync(temp, `${JSON.stringify(config, null, 2)}\n`, "utf8");
        renameSync(temp, path);
    }
    catch (error) {
        try {
            unlinkSync(temp);
        }
        catch {
            // The write/rename failure is the useful error; cleanup is best effort.
        }
        throw error;
    }
    return path;
}
export function setGroupingEnabled(enabled) {
    current = {
        ...current,
        grouping: { ...current.grouping, enabled },
    };
    return current;
}
export function describeConfig(config = current, path = getConfigPath()) {
    const tools = Object.entries(config.tools)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, tool]) => `${name}=${tool.mode ?? "unset"}`)
        .join(" · ");
    return [
        `pi-compact-tools · grouping ${config.grouping.enabled ? "on" : "off"} (${config.grouping.kinds.join(", ")})`,
        `default=${config.default.mode ?? "unset"} · ${tools}`,
        `config: ${path}`,
    ];
}
//# sourceMappingURL=config.js.map