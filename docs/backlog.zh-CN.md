# Backlog（待评估）

> 更新时间：2026-12-13
> 当前版本：`0.7.5`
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
- `grouping.kinds` 支持 MCP 通配：`mcp` 覆盖全部 MCP 工具，`mcp__<server>__*` 覆盖单个 server；组头计数按命中的 kind 聚合（`mcp 3`）。
- CI 每周定时跑一次 npm `@latest` 的 Pi；失败时自动开一个 `latest Pi broke the scheduled CI` issue，已有同标题 open issue 则追加评论，不重复开单；之后的成功运行自动关闭该 issue。

### 0.6.x

- 搜索范围、唯一目标摘要、shell 中间截断。
- 只承诺最新 Pi（`>=1.10.0`）；CI 覆盖 Ubuntu + Windows。
- 路径目标的 ANSI / 控制字符清理。

### 0.5.x

- 显示模式收敛为 `compact` / `preview` / `diff` / `native`。
- `edit` 两行 diff；历史会话分组重建；live 分组边界修复。

## 待评估

### 1. 更长会话的渲染性能

- 现状：已有 `scripts/bench-group.mjs`（`npm run bench`，可重复、带 warm/cold 与 retained heap），0.7.5 起成员行按成员缓存（`member.viewCache`），组头只重画变化的成员。基准（width 100、stub theme、500 成员 / 3002 行）：折叠 ≈0.2ms、展开 ≈0.4ms（缓存前折叠 1.42ms、展开 46.8ms）。组头计数仍是逐成员的 O(n) 扫描（每个成员按 `kinds` 顺序找一次命中，`kinds` 通常 ≤5 项），但不再逐帧解析路径或渲染正文。
- 触发条件：真实长会话出现可感知卡顿，或组重绘导致滚动掉帧。
- 验收：50 / 100 个成员的渲染耗时、内存和展开行为有可重复基准。
- 备注：不设 CI 硬阈值（机器差异大）；需要时手动跑 `npm run bench` 对比。暂不做成员上限清理：缓存后 1000 成员 × 8 行 retained heap ≈3.1 MB，上限会改变可见输出（截断或分页），等真实占用成为问题再设计。

## 明确不做

- 工具行文案 i18n（2026-12-13 决定）。默认语言是 `zh-CN`，文案跟随 language 会牵动现有断言与四档组头截断；另开“行文案语言”并默认英文等于没解决痛点。重估条件：中文用户明确反馈文案不自然，或需要第三种语言，且愿意承担测试迁移。
- 配置页按 kind 分组开关（2026-12-13 决定）。`grouping.kinds` 手改一个数组即可，配置页加列表项会拉长窄终端交互；已改为补文档 + 支持 MCP 通配。重估条件：非技术用户需要频繁切换，或配置页已有可复用的二级列表交互。
- `config.tools` 支持 MCP 前缀（`mcp` / `mcp__<server>__*`）。当前 MCP 密度只能写全名：`resolvePolicy` 的前缀只认冒号，MCP 名是 `mcp__<server>__<tool>`。`grouping.kinds` 通配只解决成组。重估条件：需要批量把 MCP 工具切 `native` / `preview`，或上游统一了工具分类。
- 连续 `bash` / `powershell` 分组。
- 把独立 `todo` 插件合并进来。
- 组内全员二级折叠。
- 为 `edit` 单独增加模式（当前用 `diff`）。
- 旧版 Pi 兼容回退。
- `/compact-tools why`、`unset` 文案、配置页“已保存 · 路径”状态。

## 历史文档

早期 v0.1–v0.7 规划已归档到 [archive/project-plan.zh-CN.md](archive/project-plan.zh-CN.md)，不再维护；当前规范以 [design.zh-CN.md](design.zh-CN.md) 和 [decisions.zh-CN.md](decisions.zh-CN.md) 为准。
