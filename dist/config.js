import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
export const DISPLAY_MODES = ["line", "preview", "count", "stat", "generic", "native"];
export const PRESET_NAMES = ["balanced", "quiet", "verbose"];
export const UI_LANGUAGES = ["zh-CN", "en"];
const DISPLAY_MODE_SET = new Set(DISPLAY_MODES);
const UI_LANGUAGE_SET = new Set(UI_LANGUAGES);
const DEFAULT_GROUP_KINDS = ["read", "grep", "find", "ls"];
const DEFAULT_PREVIEW_MAX_CHARS = 64 * 1024;
export function isDisplayMode(value) {
    return DISPLAY_MODE_SET.has(value);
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
        default: { mode: "generic" },
        tools: {
            read: { mode: "line" },
            grep: { mode: "count" },
            find: { mode: "count" },
            ls: { mode: "count" },
            write: { mode: "stat" },
            edit: { mode: "preview" },
            bash: { mode: "preview" },
            powershell: { mode: "preview" },
        },
        grouping: { enabled: true, kinds: [...DEFAULT_GROUP_KINDS] },
        previewMaxChars: DEFAULT_PREVIEW_MAX_CHARS,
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
            if (isDisplayMode(mode))
                config.default.mode = mode;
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
            if (!isRecord(value)) {
                warnings.push(`tools.${name} 必须是对象`);
                continue;
            }
            const mode = value.mode;
            if (typeof mode !== "string") {
                warnings.push(`tools.${name}.mode 必须是字符串`);
                continue;
            }
            if (!isDisplayMode(mode)) {
                warnings.push(`tools.${name}.mode 无效：${mode}`);
                continue;
            }
            config.tools[name] = { mode };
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
                const kinds = grouping.kinds.filter((kind) => typeof kind === "string" && kind.trim().length > 0);
                if (kinds.length !== grouping.kinds.length)
                    warnings.push("grouping.kinds 中存在非字符串项");
                if (kinds.length > 0)
                    config.grouping.kinds = [...new Set(kinds)];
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
        config.default = { mode: "line" };
        for (const key of Object.keys(config.tools))
            config.tools[key] = { mode: "line" };
        return config;
    }
    if (name === "verbose") {
        config.default = { mode: "preview" };
        for (const key of Object.keys(config.tools))
            config.tools[key] = { mode: "preview" };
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
    writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, "utf8");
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