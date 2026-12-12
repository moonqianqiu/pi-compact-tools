import { getSettingsListTheme, DynamicBorder, } from "@earendil-works/pi-coding-agent";
import { Container, Spacer, SettingsList, Text, } from "@earendil-works/pi-tui";
import { applyPresetConfig, cloneConfig, DISPLAY_MODES, getConfig, getConfigPath, isPresetName, isUiLanguage, normalizeDisplayMode, PRESET_NAMES, saveConfig, setConfig, } from "./config.js";
import { resetGrouping } from "./grouping.js";
const TOOL_PREFIX = "tool:";
const PREVIEW_VALUES = ["16384", "65536", "262144", "1048576"];
const LANGUAGE_VALUES = ["中文", "English"];
const PAGE_TEXT = {
    "zh-CN": {
        title: "pi-compact-tools · 配置",
        hint: "↑/↓ 选择 · Enter 切换 · Esc 关闭 · 修改即时保存",
        languageLabel: "语言 / Language",
        languageDescription: "配置页的显示语言；切换后立即生效并保存",
        presetLabel: "预设",
        presetDescription: "quiet 全部 1 行；balanced 默认密度；verbose 已知工具带 1 行预览",
        groupingLabel: "连续读取/搜索合并",
        groupingDescription: "连续 2 个以上 read/grep/find/ls 合成一张卡；edit/bash/write 会切断",
        defaultLabel: "默认密度",
        defaultDescription: "compact 1 行 · preview 2 行 · generic 首行结果 · native 原生渲染",
        previewLabel: "预览上限",
        previewDescription: "预览文本最多保留的字符数；可选 16K/64K/256K/1M，精确值改 JSON",
        toolLabel: (name) => `工具 · ${name}`,
        toolDescription: (name) => `${name} 的折叠方式；unset 表示使用内置默认`,
        saved: (path) => `已保存 · ${path}`,
        notSaved: (message) => `未保存：${message}`,
        notify: (message) => `pi-compact-tools 配置未保存：${message}`,
    },
    en: {
        title: "pi-compact-tools · Settings",
        hint: "↑/↓ select · Enter change · Esc close · changes save immediately",
        languageLabel: "Language / 语言",
        languageDescription: "Language used by this settings page; applied and saved immediately",
        presetLabel: "Preset",
        presetDescription: "quiet: every tool 1 row; balanced: per-tool defaults; verbose: known tools get 1 preview row",
        groupingLabel: "Merge consecutive reads",
        groupingDescription: "Merge 2+ consecutive read/grep/find/ls calls into one card; edit/bash/write break the run",
        defaultLabel: "Default density",
        defaultDescription: "compact=1 row · preview=2 rows · generic=first result line · native=native renderer",
        previewLabel: "Preview limit",
        previewDescription: "Maximum characters kept for a preview; choose 16K/64K/256K/1M, edit JSON for an exact value",
        toolLabel: (name) => `Tool · ${name}`,
        toolDescription: (name) => `Collapse style for ${name}; unset uses the built-in default`,
        saved: (path) => `Saved · ${path}`,
        notSaved: (message) => `Not saved: ${message}`,
        notify: (message) => `pi-compact-tools settings not saved: ${message}`,
    },
};
function modes() {
    return [...DISPLAY_MODES];
}
function modeOf(config, name) {
    const mode = config.tools[name]?.mode;
    return mode ? (normalizeDisplayMode(mode) ?? "unset") : "unset";
}
function presetOf(config) {
    for (const name of PRESET_NAMES) {
        const preset = applyPresetConfig(config, name);
        if ((config.default.mode ?? "unset") !== (preset.default.mode ?? "unset"))
            continue;
        const names = new Set([...Object.keys(config.tools), ...Object.keys(preset.tools)]);
        const same = [...names].every((tool) => (config.tools[tool]?.mode ?? "unset") === (preset.tools[tool]?.mode ?? "unset"));
        if (same)
            return name;
    }
    return "custom";
}
function currentValue(config, id) {
    if (id === "language")
        return config.language === "en" ? "English" : "中文";
    if (id === "preset")
        return presetOf(config);
    if (id === "grouping")
        return config.grouping.enabled ? "on" : "off";
    if (id === "default") {
        const mode = config.default.mode;
        return mode ? (normalizeDisplayMode(mode) ?? "unset") : "unset";
    }
    if (id === "previewMaxChars")
        return String(config.previewMaxChars);
    if (id.startsWith(TOOL_PREFIX))
        return modeOf(config, id.slice(TOOL_PREFIX.length));
    return "?";
}
function buildItems(config) {
    const text = PAGE_TEXT[config.language];
    const items = [
        {
            id: "language",
            label: text.languageLabel,
            currentValue: currentValue(config, "language"),
            description: text.languageDescription,
            values: LANGUAGE_VALUES,
        },
        {
            id: "preset",
            label: text.presetLabel,
            currentValue: currentValue(config, "preset"),
            description: text.presetDescription,
            values: [...PRESET_NAMES],
        },
        {
            id: "grouping",
            label: text.groupingLabel,
            currentValue: currentValue(config, "grouping"),
            description: text.groupingDescription,
            values: ["on", "off"],
        },
        {
            id: "default",
            label: text.defaultLabel,
            currentValue: currentValue(config, "default"),
            description: text.defaultDescription,
            values: modes(),
        },
        {
            id: "previewMaxChars",
            label: text.previewLabel,
            currentValue: currentValue(config, "previewMaxChars"),
            description: text.previewDescription,
            values: PREVIEW_VALUES,
        },
    ];
    for (const name of Object.keys(config.tools).sort((a, b) => a.localeCompare(b))) {
        items.push({
            id: `${TOOL_PREFIX}${name}`,
            label: text.toolLabel(name),
            currentValue: modeOf(config, name),
            description: text.toolDescription(name),
            values: modes(),
        });
    }
    return items;
}
/**
 * Pure state transition used by the interactive page and covered by unit tests.
 * Throws on invalid values instead of silently writing a malformed config.
 */
export function applyConfigChange(base, id, value) {
    const config = cloneConfig(base);
    if (id === "language") {
        const language = value === "中文" ? "zh-CN" : value === "English" ? "en" : value;
        if (!isUiLanguage(language))
            throw new Error(`未知语言：${value}`);
        config.language = language;
        return { config, resetGrouping: false };
    }
    if (id === "preset") {
        if (!isPresetName(value))
            throw new Error(`未知预设：${value}`);
        return { config: applyPresetConfig(config, value), resetGrouping: false };
    }
    if (id === "grouping") {
        if (value !== "on" && value !== "off")
            throw new Error(`分组只能是 on/off：${value}`);
        config.grouping = { ...config.grouping, enabled: value === "on" };
        return { config, resetGrouping: value === "off" };
    }
    if (id === "default") {
        const mode = normalizeDisplayMode(value);
        if (!mode)
            throw new Error(`未知密度：${value}`);
        config.default = { mode };
        return { config, resetGrouping: false };
    }
    if (id === "previewMaxChars") {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed <= 0)
            throw new Error(`预览上限必须是正整数：${value}`);
        config.previewMaxChars = parsed;
        return { config, resetGrouping: false };
    }
    if (id.startsWith(TOOL_PREFIX)) {
        const name = id.slice(TOOL_PREFIX.length);
        if (!name)
            throw new Error("工具名不能为空");
        const mode = normalizeDisplayMode(value);
        if (!mode)
            throw new Error(`未知密度：${value}`);
        config.tools[name] = { mode };
        return { config, resetGrouping: false };
    }
    throw new Error(`未知配置项：${id}`);
}
class ConfigPage extends Container {
    tui;
    theme;
    ctx;
    done;
    capturesViewportInput = true;
    list;
    items = [];
    status;
    config;
    constructor(tui, theme, ctx, done) {
        super();
        this.tui = tui;
        this.theme = theme;
        this.ctx = ctx;
        this.done = done;
        this.config = getConfig();
        this.status = new Text("", 1, 0);
        this.build("preset");
    }
    text() {
        return PAGE_TEXT[this.config.language];
    }
    build(selectedId, statusLine) {
        const text = this.text();
        this.clear();
        this.items = buildItems(this.config);
        this.list = new SettingsList(this.items, 10, getSettingsListTheme(), (id, value) => this.onChange(id, value), () => this.done(undefined), { enableSearch: true });
        this.addChild(new DynamicBorder((line) => this.theme.fg("borderMuted", line)));
        this.addChild(new Text(this.theme.fg("accent", this.theme.bold(text.title)), 1, 0));
        this.addChild(new Text(this.theme.fg("muted", text.hint), 1, 0));
        this.addChild(new Spacer(1));
        this.addChild(this.list);
        this.addChild(new Spacer(1));
        this.status.setText(statusLine ?? this.theme.fg("dim", `config: ${getConfigPath()}`));
        this.addChild(this.status);
        this.addChild(new DynamicBorder((line) => this.theme.fg("borderMuted", line)));
        this.list.selectItem(selectedId);
    }
    handleInput(data) {
        this.list.handleInput(data);
        this.tui.requestRender();
    }
    onChange(id, value) {
        try {
            const next = applyConfigChange(this.config, id, value);
            // Persist first: a failed write must not leave runtime and disk out of sync.
            const path = saveConfig(next.config);
            this.config = next.config;
            setConfig(next.config);
            if (next.resetGrouping)
                resetGrouping();
            if (id === "language") {
                this.build("language", this.text().saved(path));
            }
            else {
                this.refreshItems();
                this.status.setText(this.text().saved(path));
            }
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.refreshItems();
            this.status.setText(this.text().notSaved(message));
            this.ctx.ui.notify(this.text().notify(message), "error");
        }
        this.invalidate();
        this.tui.requestRender();
    }
    refreshItems() {
        for (const item of this.items) {
            this.list.updateValue(item.id, currentValue(this.config, item.id));
        }
    }
}
export async function openConfigPage(ctx) {
    await ctx.ui.custom((tui, theme, _keybindings, done) => {
        return new ConfigPage(tui, theme, ctx, done);
    });
}
//# sourceMappingURL=config-page.js.map