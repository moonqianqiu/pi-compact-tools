import { getSettingsListTheme, DynamicBorder, } from "@earendil-works/pi-coding-agent";
import { Container, Spacer, SettingsList, Text, } from "@earendil-works/pi-tui";
import { applyPresetConfig, cloneConfig, DISPLAY_MODES, getConfig, getConfigPath, isDisplayMode, isPresetName, PRESET_NAMES, saveConfig, setConfig, } from "./config.js";
import { resetGrouping } from "./grouping.js";
const TOOL_PREFIX = "tool:";
const PREVIEW_VALUES = ["16384", "65536", "262144", "1048576"];
function modes() {
    return [...DISPLAY_MODES];
}
function modeOf(config, name) {
    return config.tools[name]?.mode ?? "unset";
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
    if (id === "preset")
        return presetOf(config);
    if (id === "grouping")
        return config.grouping.enabled ? "on" : "off";
    if (id === "default")
        return config.default.mode ?? "unset";
    if (id === "previewMaxChars")
        return String(config.previewMaxChars);
    if (id.startsWith(TOOL_PREFIX))
        return modeOf(config, id.slice(TOOL_PREFIX.length));
    return "?";
}
function buildItems(config) {
    const items = [
        {
            id: "preset",
            label: "预设",
            currentValue: currentValue(config, "preset"),
            description: "quiet 全部 1 行；balanced 默认密度；verbose 已知工具带 1 行预览",
            values: [...PRESET_NAMES],
        },
        {
            id: "grouping",
            label: "连续探索分组",
            currentValue: currentValue(config, "grouping"),
            description: "连续 read/grep/find/ls 至少 2 个时折叠成组；edit/bash/write 会切断分组",
            values: ["on", "off"],
        },
        {
            id: "default",
            label: "默认密度",
            currentValue: currentValue(config, "default"),
            description: "没有单独配置且没有内置默认的工具使用这个模式",
            values: modes(),
        },
        {
            id: "previewMaxChars",
            label: "预览上限",
            currentValue: currentValue(config, "previewMaxChars"),
            description: "预览文本最多保留的字符数；可选 16K/64K/256K/1M，精确值改 JSON",
            values: PREVIEW_VALUES,
        },
    ];
    for (const name of Object.keys(config.tools).sort((a, b) => a.localeCompare(b))) {
        items.push({
            id: `${TOOL_PREFIX}${name}`,
            label: `工具 · ${name}`,
            currentValue: modeOf(config, name),
            description: `${name} 的折叠方式；unset 表示使用内置默认`,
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
        if (!isDisplayMode(value))
            throw new Error(`未知密度：${value}`);
        config.default = { mode: value };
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
        if (!isDisplayMode(value))
            throw new Error(`未知密度：${value}`);
        config.tools[name] = { mode: value };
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
    status;
    items;
    config;
    constructor(tui, theme, ctx, done) {
        super();
        this.tui = tui;
        this.theme = theme;
        this.ctx = ctx;
        this.done = done;
        this.config = getConfig();
        this.items = buildItems(this.config);
        this.status = new Text(this.theme.fg("dim", `config: ${getConfigPath()}`), 1, 0);
        this.list = new SettingsList(this.items, 10, getSettingsListTheme(), (id, value) => this.onChange(id, value), () => this.done(undefined), { enableSearch: true });
        this.addChild(new DynamicBorder((text) => this.theme.fg("borderMuted", text)));
        this.addChild(new Text(this.theme.fg("accent", this.theme.bold("pi-compact-tools · 配置")), 1, 0));
        this.addChild(new Text(this.theme.fg("muted", "↑/↓ 选择 · Enter 切换 · Esc 关闭 · 修改即时保存"), 1, 0));
        this.addChild(new Spacer(1));
        this.addChild(this.list);
        this.addChild(new Spacer(1));
        this.addChild(this.status);
        this.addChild(new DynamicBorder((text) => this.theme.fg("borderMuted", text)));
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
            this.refreshItems();
            this.status.setText(this.theme.fg("success", `已保存 · ${path}`));
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.refreshItems();
            this.status.setText(this.theme.fg("error", `未保存：${message}`));
            this.ctx.ui.notify(`pi-compact-tools 配置未保存：${message}`, "error");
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