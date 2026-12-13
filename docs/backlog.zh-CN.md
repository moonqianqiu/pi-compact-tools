# Backlog（待评估）

> 更新时间：2026-12-12
> 原则：只记录有真实使用场景的改进；没有触发条件就不排期。当前 `0.7.0` 已交付。

## 已交付（0.7.0）

- **`grep` / `find` 标题显示搜索范围**：非默认 `path` 显示 `in <相对路径>`；默认 cwd、空 path、`.` 不额外变长。`glob` 第一版不进入标题。
- **组头 running / pending 状态**：live 且组未关闭时，全部 pending 显示 `running…`，部分 pending 显示 `N running`；running 期间抑制耗时，组结束后显示最终耗时。
- **`grep` / `find` / `ls` 的 limit / truncated 标记**：结果被 limit 或 byte truncation 截断时，可见计数后加 `+`；`grep` 的 `linesTruncated` 追加 `· lines truncated`。

## 待评估

### 1. 工具行文案 i18n

- 现状：配置页支持中英文，但组头/行内仍是 `calls`、`lines`、`failed`、`passed`。
- 价值：中文界面彻底统一；对中文用户更自然。
- 注意：会牵动大量测试断言和组头宽度；建议等有明确需求再做。
- 验收：语言切换只影响显示，不影响配置结构、宽度上限和错误行。

### 2. README badge 与真实 TUI 截图

- 现状：README 已有终端示意 SVG，但不是实际终端截图。
- 可选：CI/npm badge、真实 Pi TUI 截图。
- 真实截图需要隔离 lab + 终端窗口抓图，不能凭空生成；应标注真实环境、Pi 版本和列宽。
- 0.7.0 后已加入 `scripts/mock-provider.mjs` 与 `docs/mock-lab.zh-CN.md`，可在隔离 lab 用零 token 的 mock provider 稳定触发工具行；真实终端截图仍待采集。
- 验收：截图与当前 0.7.x 行为一致；不伪装成其他版本；raw 链接可访问。

## 暂不排期

- **配置页按 kind 开关分组**：当前 `config.json` 已支持 `grouping.kinds`，配置页只保留总开关；等真实需求出现再做。
- **CI 每周定时跑 latest Pi**：当前每次 push / PR 都已安装 npm `@latest`；等上游出现一次未提前发现的破坏性变更，或需要无人值守巡检时再加 `schedule`。
- **大组性能基准（50+ 连续 read）**：当前只有 5 个成员的回归测试；等真实长会话出现卡顿再补基准和上限。
- **npm 干净环境安装验收**：本轮未做，但不影响 0.7.x 发布；下次发版前可补。

## 明确不做

- 连续 `bash` / `powershell` 分组
- 把独立 `todo` 插件合并进来
- 组内全员二级折叠
- 为 `edit` 单独增加模式（当前用 `diff`）
- 旧版 Pi 兼容回退
- `/compact-tools why`、`unset` 文案、配置页“已保存 · 路径”状态
