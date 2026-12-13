# Backlog（待评估）

> 更新时间：2026-12-13
> 当前版本：`0.7.4`
> 原则：只记录有真实触发条件的改进；没有需求就保持现状。

## 已交付

### 0.7.x

- `grep` / `find` 标题显示非默认搜索范围（`in <路径>`）。
- `grep` / `find` / `ls` 的 limit / byte truncation 标记：计数后的 `+`，`grep` 的 `lines truncated`。
- 组头 running / pending：`running…`、`N running`，running 期间抑制耗时。
- Pi 1.10 `read` 无 header 时的行数统计与预览修复。
- 真实 TUI 截图、README badge、隔离 mock lab。
- npm 干净安装验收；publish workflow 从 `CHANGELOG.md` 生成详细 GitHub Release 正文。
- 流式分片不再当作已完成（`isPartial` / `isSettled()`），组 running 与组耗时正确。
- 图片 `read` 统计 `1 image`、空文件 `0 lines`、参数流式期间占位一行。
- 组内成员正文按需裁剪（`clippedResult`），组头不再为长结果重复渲染整段正文。
- 成员行缓存（`member.viewCache`）与目标派生缓存（`member.derived`）；`npm run bench` 可重复测量 10–500 成员的折叠/展开耗时与 retained heap。
- 恢复的历史孤立行（有 toolCall、无 toolResult）不再显示 `▸ read …` 占位，展开参数前就能看到真实目标。
- `native` 往返（配置页 / `/compact-tools reload`）明确提示“只影响新调用，旧行需 `/reload`”。
- 切换分组 / 重载配置时按 `buildContextEntries()` 重建历史组；确认 TUI / SDK / RPC 的命令上下文都提供 `sessionManager`，无来源时才回退全量重置。

### 0.6.x

- 搜索范围、唯一目标摘要、shell 中间截断。
- 只承诺最新 Pi（`>=1.10.0`）；CI 覆盖 Ubuntu + Windows。
- 路径目标的 ANSI / 控制字符清理。

### 0.5.x

- 显示模式收敛为 `compact` / `preview` / `diff` / `native`。
- `edit` 两行 diff；历史会话分组重建；live 分组边界修复。

## 待评估

### 1. 工具行文案 i18n

- 现状：配置页支持中英文，但组头/行内仍是 `calls`、`lines`、`failed`、`passed`。
- 触发条件：中文用户明确反馈组头文案不自然，或需要第三种语言。
- 影响：会牵动大量测试断言和组头宽度；必须保证语言切换只影响显示，不影响配置结构、宽度上限和错误行。

### 2. 配置页按 kind 分组开关

- 现状：`config.json` 已支持 `grouping.kinds`，配置页只保留总开关。
- 触发条件：用户需要单独关闭 `grep` 或 `find` 分组，而不是整体关闭。
- 影响：配置页项数增加；需要设计 kind 列表的交互与窄终端布局。

### 3. 50+ 连续 read 的性能基准

- 现状：已有 `scripts/bench-group.mjs`（`npm run bench`，可重复、带 warm/cold 与 retained heap），0.7.4 起成员行按成员缓存（`member.viewCache`），组头只重画变化的成员。基准（width 100、stub theme、500 成员 / 3002 行）：折叠 ≈0.2ms、展开 ≈0.4ms（缓存前折叠 1.42ms、展开 46.8ms）。组头计数仍是 O(n) 次比较，但不再逐帧解析路径或渲染正文。
- 触发条件：真实长会话出现可感知卡顿，或组重绘导致滚动掉帧。
- 验收：50 / 100 个成员的渲染耗时、内存和展开行为有可重复基准。
- 备注：不设 CI 硬阈值（机器差异大）；需要时手动跑 `npm run bench` 对比。暂不做成员上限清理：缓存后 1000 成员 × 8 行 retained heap ≈3.1 MB，上限会改变可见输出（截断或分页），等真实占用成为问题再设计。

### 4. CI 每周定时跑 latest Pi

- 现状：每次 push / PR 都已安装 npm `@latest` 并跑测试。
- 触发条件：上游出现一次 CI 未提前发现的破坏性变更，或需要无人值守巡检。
- 影响：增加定时任务和失败通知；当前先保持按需运行。

## 明确不做

- 连续 `bash` / `powershell` 分组。
- 把独立 `todo` 插件合并进来。
- 组内全员二级折叠。
- 为 `edit` 单独增加模式（当前用 `diff`）。
- 旧版 Pi 兼容回退。
- `/compact-tools why`、`unset` 文案、配置页“已保存 · 路径”状态。

## 历史文档

早期 v0.1–v0.7 规划已归档到 [archive/project-plan.zh-CN.md](archive/project-plan.zh-CN.md)，不再维护；当前规范以 [design.zh-CN.md](design.zh-CN.md) 和 [decisions.zh-CN.md](decisions.zh-CN.md) 为准。
