# Backlog（待评估）

> 更新时间：2026-12-12
> 原则：只记录有真实使用场景的改进；没有触发条件就不排期。当前 `0.6.1` 已发布。

## 待评估

### 1. `grep` / `find` 标题显示搜索范围

- 现状：标题只显示 pattern，例如 `grep "foo"`；在子目录搜索时看不出搜索根目录。
- 价值：减少“这个结果是从哪搜出来的”误判。
- 候选格式：`grep "foo" in src` / `find "*.ts" in packages`。
- 验收：默认 cwd 搜索不额外变长；指定 path 时显示相对路径；窄终端仍可截断。

### 2. 组头显示 running / pending 状态

- 现状：运行中的组主要靠 pending 背景色判断，标题只有 `N calls · read N · 1.2s`。
- 价值：长任务或并行读取时，能一眼看出还有成员没结束。
- 候选格式：`▸ 3 calls · read 3 · running…`，或末尾追加 `2 running`。
- 验收：全部成功后不显示；失败组仍优先显示 failed/passed；不挤掉唯一目标摘要。

### 3. `grep` / `find` / `ls` 的 limit / truncated 标记

- 现状：结果被工具截断时，compact 行只显示可见数量，看起来像完整结果。
- 价值：避免把“前 N 条”误认为“全部结果”。
- 数据来源：`details.matchLimitReached`、`details.resultLimitReached`、`details.entryLimitReached`。
- 候选格式：`12+ matches`、`50+ files`、`200+ entries`，或在标题追加 `limit`。
- 验收：未截断时计数完全不变；展开后仍能看到原生截断提示。

### 4. 工具行文案 i18n

- 现状：配置页支持中英文，但组头/行内仍是 `calls`、`lines`、`failed`、`passed`。
- 价值：中文界面彻底统一；对中文用户更自然。
- 注意：会牵动大量测试断言和组头宽度；建议等有明确需求再做。
- 验收：语言切换只影响显示，不影响配置结构、宽度上限和错误行。

### 5. README badge 与真实 TUI 截图

- 现状：README 已有终端示意 SVG，但不是实际终端截图。
- 可选：CI/npm badge、真实 Pi TUI 截图。
- 真实截图需要隔离 lab + 终端窗口抓图，不能凭空生成；应标注真实环境、Pi 版本和列宽。
- 验收：截图与当前 0.6.x 行为一致；不伪装成其他版本；raw 链接可访问。

## 暂不排期

- **配置页按 kind 开关分组**：当前 `config.json` 已支持 `grouping.kinds`，配置页只保留总开关；等真实需求出现再做。
- **CI 每周定时跑 latest Pi**：当前每次 push / PR 都已安装 npm `@latest`；等上游出现一次未提前发现的破坏性变更，或需要无人值守巡检时再加 `schedule`。
- **大组性能基准（50+ 连续 read）**：当前只有 5 个成员的回归测试；等真实长会话出现卡顿再补基准和上限。
- **npm 干净环境安装验收**：本轮未做，但不影响 0.6.x 发布；下次发版前可补。

## 明确不做

- 连续 `bash` / `powershell` 分组
- 把独立 `todo` 插件合并进来
- 组内全员二级折叠
- 为 `edit` 单独增加模式（当前用 `diff`）
- 旧版 Pi 兼容回退
- `/compact-tools why`、`unset` 文案、配置页“已保存 · 路径”状态
