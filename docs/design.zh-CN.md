# pi-compact-tools · 设计稿

> 状态：**已实现**，当前版本 `0.7.8`。版本历史见 [CHANGELOG](https://github.com/moonqianqiu/pi-compact-tools/blob/main/CHANGELOG.md)。
> 用户向行为摘要见 [behavior.zh-CN.md](behavior.zh-CN.md)，配置与命令见 [configuration.zh-CN.md](configuration.zh-CN.md)，取舍记录见 [decisions.zh-CN.md](decisions.zh-CN.md)。

---

## 0. 范围与阅读顺序

本文只定义**视觉规格与实现架构**：长什么样、状态怎么流转、模块怎么拆、哪些宿主行为不能碰。

不在这里重复维护：

- 用户可见的折叠形态、分组规则、历史恢复和边界 → [behavior.zh-CN.md](behavior.zh-CN.md)
- `config.json`、模式、预设、配置页 → [configuration.zh-CN.md](configuration.zh-CN.md)
- 本地开发、探针、测试步骤 → [development.zh-CN.md](development.zh-CN.md)
- 版本、tag、npm、GitHub Release → [release.zh-CN.md](release.zh-CN.md)
- 取舍与替代方案 → [decisions.zh-CN.md](decisions.zh-CN.md)
- 未排期事项与明确不做 → [backlog.zh-CN.md](backlog.zh-CN.md)

设计约束沿用 Pi 的状态背景色和工具标题色；具体主题键不在本文展开。

---

## 1. 目标与非目标

### 目标

- 默认安装、零配置，屏幕占用比原生明显下降。
- 每个工具有符合自己语义的折叠形态，而不是一律两行。
- 展开后与原生渲染一致；没有原生 renderer 的工具也有可读的兜底。
- 与其它扩展共存：只包装 `next()`，不抢工具所有权。
- 无头可测：不启动 TUI 也能验证每一行的输出。

### 非目标

- 不接管输入框、footer、主题、整个 transcript。
- 不 patch `Container` / `InteractiveMode` / `AssistantMessageComponent`。
- 不重新注册工具、不注入 schema 字段、不改 `prepareArguments`。
- 不往 assistant 消息里写展示文本，不在 `context` 里剥离。
- 不做 Run 账本、不做 token/耗时收据、不做缓存命中率图。
- 不做跨 user turn 的大分组、不做嵌套分组。

---

## 2. 视觉语法

### 2.1 组成

```
▸ <tool> <target> · <stats>
  <preview>
```

- `▸`：折叠态；`✗`：失败；`▾`：展开态（仅标题行）。`bash` / `powershell` 成功时 `▸` 用 success 色，并在 stats 前加绿色 `✓`。
- `<tool>`：工具名，`toolTitle` 加粗（`read` / `edit` / `bash` / `grep` / …）。
- `<target>`：第一主体，`accent` 色。优先取 `path`，其次 `command`、`pattern`、`query`、`url`。
- `· <stats>`：次要信息，`muted` 色。宽度不够时**先丢 stats**，再截断 target。
- `<preview>`：缩进 2 格，`toolOutput` 色；错误用 `error` 色；diff 行按 `+/-` 着色。

### 2.2 宽度规则

分档（≥80 / 50–79 / <50，以及组头各段的 50 / 60 / 70 阈值）与“永不换行”的行为统一见 [显示行为](behavior.zh-CN.md#折叠形态)。设计侧只约束：宽度按显示列计算，不按字符数；用 `…` 截断，不换行。

### 2.3 状态

| 状态 | 标题 | 预览 | 背景 |
|---|---|---|---|
| 参数未完整 | `▸ read …` | 无 | pending |
| 运行中 | 正常标题 + 运行状态；`bash` 显示 `running <duration>`；组头显示 `running…` 或 `N running`，不显示耗时 | `bash` 不展开 tail；其它显示 `…` | pending |
| 成功 | 正常标题 + 统计；bash 带绿色 `✓` | 按工具 | success |
| 失败 | 标题 + `✗` + 退出码 | 首行错误 | error |
| 展开 | `▾` + 正常标题 | 原生内容 | 同状态 |

> 运行中不强制每秒重绘：只有 bash 有输出或超过 1s 时刷新一次；避免每行一个定时器。默认 `compact` 下 bash 运行中只有 1 行，想看实时输出请展开。

---

## 3. 每工具规格

### 3.1 read（1 行）

- 统计取精确范围：`offset` + 尾部 `[Showing lines a-b of T]` / `[N more lines … offset=M]` / `details.truncation.totalLines`；尾部 `[...]` 通知块不计入内容行。完整文件显示 `120 lines`，局部显示 `41-80/120`；旧版 `path · lines a-b of T` 头仍兼容。
- 空文件显示 `0 lines`；只有空行的文件不计数。
- 参数流式未完成（`ctx.argsComplete === false` 且未开跑）只画 `▸ read …` 占位；`isHistoricalCall()` 排除恢复的历史行（宿主恢复 transcript 时不会调用 `setArgsComplete()`），历史孤立调用只显示目标，不显示 `reading…`。
- 图片只标注数量；`Read image file [image/png]`、`[Image converted from …]` 等是图片说明，不参与行数统计。

### 3.2 edit（3 行；纯增/纯删 2 行）

- 统计优先 `details.added/removed`；没有则数 `details.diff`（或结果正文）里的 `+` / `-` 行，再退回参数里的 `oldText/newText` 或 `N edits`。
- `diff` 模式取第一个变更块的首个 `-` 和首个 `+`，最多两行；只有一边时只显示一边。`preview` 只取一行（优先 `+`）；`compact` 只留标题。
- 运行中显示 `1 edit`（来自 `args.edits.length`）和第一个 `from` 锚点；没有 `edits` 时退回 `editing…`。
- 展开复用原生 diff：`+` 绿、`-` 红、`@@` muted、锚点 `│` 前部分 dim。只把终端反色替换成加粗，保留红绿前景，不改 diff 内容。展开与空块回退见 §5。

### 3.3 bash / powershell（成功 1 行，失败 2 行）

- 成功与运行中都只占 1 行：命令 + 状态 + 耗时。默认不显示最后一行输出；失败才多给一行首行错误，退出码放在标题里，红色背景与 `✗` 同时保留。
- `tools.bash.mode` / `tools.powershell.mode` 设为 `preview`（或 `verbose` preset）可恢复旧版“最后一行输出”预览；展开交给原生 bash。
- 超长命令在折叠标题里从中间截断，保留开头命令名与结尾路径/参数；普通末尾截断会丢掉最有辨识度的目标。

### 3.4 grep / find / ls（1 行）

- `grep` / `find` 的 `path` 不是默认 cwd、不是空值且不是 `.` 时，标题显示 `in <相对路径>`；`glob` 不进标题，展开仍能看到原始参数。
- 统计从结果文本数（`path:` 行数 / 路径行数 / 条目行数），上限 `999+`；0 结果显示 `0 matches` / `0 files` / `0 entries`。
- 结果被 `matchLimitReached` / `resultLimitReached` / `entryLimitReached` 或 `truncation.truncated` 截断时，可见计数后加 `+`（下界），`grep` 的 `linesTruncated` 追加 `· lines truncated`。

### 3.5 write（1 行）

- `+N lines` 从 `args.content` 数；大小按 UTF-8 字节；运行中显示 `writing…`。

### 3.6 MCP / 自定义工具（2 行）

- 标题：工具名原样（必要时截断），target 取第一个字符串参数（`query` / `path` / `url`）。
- 统计：能识别 `results/items/files` 数量就显示，否则不显示。**绝不把原始 JSON 参数直接铺在折叠行里**。

### 3.7 分组实现契约（默认开启）

用户可见规则（成组条件、边界、失败、图片 detach、宽度分档、running）统一见 [显示行为](behavior.zh-CN.md#连续读取--搜索合并)；这里只记实现约束：

- 组内第一个调用是 head，只有 head 画卡片；其他成员的 `renderCall/renderResult` 把 base 组件存进 state 并返回 `Zero`，整行消失。
- 展开由宿主 `ctx.expanded` 驱动：head 按当前宽度调用成员 renderer，不把成员组件嵌进 TUI 树，避免双重挂载和 `Ctrl+O` 管不到。
- head 标题计数随成员完成递增；每次 `tool_execution_end` 只刷新一次 head。
- 图片成员不进组：宿主在 renderer 外追加图片，0 行成员仍会漏图；检测到图片就单独成行，前后连续 ≥2 个的片段各自成组。
- `GroupCard` 统一画折叠/展开两态；成员正文默认最多 4 行，点击标题或 `… N more lines` 展开该成员。
- 成员行按 `member.viewCache` 缓存，签名覆盖 theme / width / pad / 背景 / 工具 / args / cwd / base / result / 状态 / bodyExpanded / config；流式分片每帧换新的 `content` 数组，签名必然失效，不会画出旧正文。`npm run bench` 是可重复基准（见 [backlog](backlog.zh-CN.md)）。
- 折叠态 `targetOf` 按 `member.derived`（args 引用 + cwd）缓存；组头计数仍是 O(n)，常数只有几次比较。

---

## 4. 行模型与状态机

```
args 流式到达 ──► renderCall（pending）
                      │
                      ▼
              executionStarted ──► running（计时 / status）
                      │
                      ▼
              result 到达 ──► settled（success | error）
                      │
                      └──► expanded（正交开关，随时可切）
```

- 每个 `toolCallId` 一份 `RowState`，挂在宿主 `context.state` 的符号键下：
  ```ts
  type RowState = {
    hasResult: boolean;
    isError: boolean;
    /** 最后一个结果是流式分片，尚未 settle。 */
    isPartial?: boolean;
    startedAt?: number;
    result?: AgentToolResult<unknown>;
    callBase?: Component;
    resultBase?: Component;
  };
  ```
- `renderCall` 首次执行时写入 `hasResult = false`、`startedAt`；`renderResult` 置 `hasResult = true` 并记录 `isError`、`isPartial`。展开壳的底部空行依赖 `hasResult`。
- “有结果”不等于“已完成”：流式工具会先送分片。组头 running、组耗时和成员状态一律用 `isSettled(state)`（`hasResult && !isPartial`），不要只看 `hasResult`。
- `expanded` 由宿主传入，不用自己维护；点击与 `Ctrl+O` 都走宿主。
- `callBase` / `resultBase` 缓存原生组件，展开时直接复用；`result` 用来避免同一结果重复计算统计。`state.resultBase` 始终保存宿主自己的组件，给宿主下一次渲染复用；展示用的空块回退包装只存在于返回给 TUI 的组件里。
- 失败时 `isError` 决定背景与 `✗`；错误文本只取首行，展开看全部。

---

## 5. 展开行为

先澄清一个容易记混的点：宿主工具展开只有 **boolean 两态**（collapsed / expanded），不存在“完全折叠 / 半展开 / 完全展开”的三态循环。`Ctrl+O` 在主界面是 `app.tools.expand`；在 `/tree` 里同一个默认键位是 `app.tree.filter.cycleForward`，循环的是 5 种树过滤模式，和工具输出无关。

- `renderShell: "self"`，展开时自己复刻 Pi 默认壳：顶部空行（仅展开时）、`outputPad` 缩进、状态背景色、宽度补满，底部空行仅 `hasResult` 时。
- 有 base renderer：调用 `base.renderCall/renderResult`，`lastComponent` 换成内部组件，避免内置渲染器复用包装组件。
- 无 base renderer（如未提供 renderer 的第三方工具）：标题 + 原始结果文本，diff 行按 `@@` / `+` / `-` 着色，不做语法高亮，不伪造行号。
- 有 base renderer 但画空（如非原生形状的 `edit` 结果：`from` / `text` / `at` 不是内置 edit 渲染器认识的 `edits[].oldText/newText`）：
  - 先渲染 base 组件，再用 `stripTerminalSequences` 去 ANSI 后判空；0 行时换成结果文本兜底：`content` 全文按行着色（`@@` / `+++` / `---` 用 context 色，`+` / `-` 用 added / removed 色），self 壳补 1 列缩进；
  - `details.diff` 存在、正文却没有 `+` / `-` 行时，说明摘要已经在调用区预览里，结果区保持为空，不包装，与原生的逐像素对照不受影响；
  - 回退包装不把鼠标事件转发给已隐藏的内层组件；`state.resultBase` 仍保存 base 自己的组件，避免宿主下一次 `setText` 打在包装上。
- 组内成员正文单独处理：成员自己渲染为空时，先取 `details.diff`（按 `maxLines + 余量` 切片后上色），没有 diff 再用 `content` 纯文本，避免整段空白。
- base renderer 抛错：回退为纯文本 + 错误提示，展开仍可用。
- 图片：折叠行只显示 `1 image` / `N images`；展开交给 base renderer（没有 base 时显示一行 `[image]`，不吞掉）。

---

## 6. 配置契约

配置结构、默认值、优先级、配置页和命令统一见 [configuration.zh-CN.md](configuration.zh-CN.md)。

设计侧只保留两条约束：

- 渲染器只读取解析后的有效模式，不直接读原始 JSON；
- 配置错误必须回退默认值并给 warning，不能抛到渲染路径。

---

## 7. 架构

### 7.1 模块

| 文件 | 职责 |
|---|---|
| `src/index.ts` | 注册 renderer、事件接线、命令入口 |
| `src/policy.ts` | 模式类型、默认表、优先级解析 |
| `src/config.ts` | 读取、校验、保存、preset |
| `src/config-page.ts` | `ctx.ui.custom` 配置页 |
| `src/commands.ts` | `/compact-tools` 子命令 |
| `src/state.ts` | `RowState`、共享状态、失效通知 |
| `src/util.ts` | 标签清理、路径显示、文本截断与宽度工具 |
| `src/grouping.ts` | live 分组注册表、边界、head 刷新、历史绑定 |
| `src/history.ts` | 从 `buildContextEntries()` 生成历史分组计划 |
| `src/render/compact.ts` | renderer 主入口、折叠/展开/错误/分组分支 |
| `src/render/context.ts` | 局部 `ToolRenderContext` 结构类型 |
| `src/render/frame.ts` | 展开壳（Box + outputPad + 空行） |
| `src/render/line.ts` | 背景、缩进、截断、补宽 |
| `src/render/summarize.ts` | 标题、统计、预览、diff 摘要 |
| `src/render/group.ts` | `GroupCard`、成员展开、点击区域 |
| `src/render/guard.ts` | 宿主渲染器画空时的文本回退包装 |
| `src/render/no-inverse.ts` | 把宿主 diff 反色改成加粗 |
| `src/render/result-text.ts` | 结果文本按行上色、`details.diff` 提取与清理 |
| `src/render/zero.ts` | 0 行组件 |

### 7.2 数据流

```
pi.registerToolRenderer(name, next)
  │
  ├─ resolvePolicy(name)              // config + 默认表；native 直接交回 base
  │
  ├─ renderCall(args, theme, ctx)     // 首绘时才 beginTool(toolCallId, name, args)
  │    ├─ group 非 head → 0 行
  │    └─ CompactLines(title, stats, state)
  │
  └─ renderResult(result, opts, theme, ctx)
       ├─ expanded → Frame(base or fallback)
       ├─ error → Line(title, error)  (2 行)
       ├─ running → Line(title, status)
       └─ settled → Line(title, preview)  (1 到 3 行；bash 成功 1 行、失败 2 行，edit diff 最多 3 行)
```

### 7.3 生命周期

- 扩展工厂（`loadExtensions` 时执行）：先 `loadConfig()` 一次。Pi 在 `/reload` 里先重建聊天、再触发 `session_start`，工厂里不加载的话重建出来的行会用默认密度。
- `session_start`：再加载配置并报告 warning；从 `sessionManager.buildContextEntries()` 生成历史分组计划并 seed。Pi 在 `/reload` 里、以及 resume / switch / fork 的部分路径里会先画出 transcript 再触发本事件；只要已有登记成员就把计划重新绑定到这些行，不能清空后让历史组退化成独立行。
- 分组设置变化（`/compact-tools reload` 检测到 `grouping` 变化、`group on|off`、配置页的分组开关）：调用 `regroupFromTranscript(ctx.sessionManager)` 重新计算并重绑历史组。宿主的命令上下文在 TUI、SDK、RPC 下都带 `sessionManager`（非持久会话是 `SessionManager.inMemory()`），所以这条路径始终可用；`resetGrouping()` 回退只针对没有该字段的旧宿主，会失去历史组。
- `session_tree`：分支切换可能先替换 transcript、再触发事件，也可能反过来；与 `session_start` 一样按已有登记成员决定是否 rebind。
- 密度变化（配置页、`/compact-tools reload`、`preset`）：登记表保存每个仍由本插件绘制的行的 `invalidate`；`compact` / `preview` / `diff` 之间切换时统一重绘旧行。`native` 往返不重绘，因为 Pi 在创建行时已经固定 renderer，只能提示 `/reload` 重建。
- `tool_execution_start`：登记 toolCallId → 组；标记开始时间；历史成员直接复用，不重复建组。带 `parentToolCallId` 的嵌套调用（`ctx.executeTool()`）不建成员。
- `tool_execution_end`：标记完成；`invalidate` head（microtask 合并）。
- `message_update`：跟踪 assistant 文本，非空则封口当前组。
- `closeGroup`：封口时重绘 head，收起 running 并显示最终耗时。
- `session_shutdown`：清分组状态、重绘登记与定时器（`repaint:false`，不重绘即将消失的行）。

### 7.4 历史恢复

Pi 恢复旧会话时走 `renderInitialMessages()`，不会重放 `tool_execution_start`，因此不能只靠 live 事件建组。实现拆成两层：

1. `src/history.ts` 的纯函数扫描 `buildContextEntries()`，产出 `HistoricalPlan`：所有可见 toolCallId，以及成员数 ≥2 的完整组。边界与 live 规则对齐：用户消息、`custom` / `custom_message`、cache-warming 通知、`compaction`、`branch_summary`、非空 assistant 文本、非分组工具都断组；`toolResult` 与 thinking 不断组。
2. `src/grouping.ts` 的 `seedHistoricalGroups()` 预建组和成员，并把计划里的所有 toolCallId 记入常驻的 `historicalIds`。`beginTool()` 对这些 id 永远返回 `undefined`（渲染为独立行），不会把它们并进当前 live 组；`/reload` 时 `preserveMembers` 会把计划重新绑定到已渲染的成员上，并删除已不在 transcript 里的成员，避免重复重载累积幽灵成员。

图片按 Pi 的 `detachFrom()` 语义处理：图片成员单独一行；前面的有效前缀若仍有 ≥2 个则继续成组；后面的成员若仍有 ≥2 个则重新成组。组的时间戳用 session entry 的 `startedAt/endedAt`，避免恢复后组头耗时变成“旧时间到现在”。

---

## 8. 关键实现约束

1. 宿主在每行工具前固定加一个空行；不要试图再省，也不要重复加。
2. `renderCall` 先于 `renderResult`；用 `state.hasResult` 决定展开壳的底部空行。
3. 0 行 = 整行消失。隐藏时返回一个 `render()` 为 `[]` 的 `Zero` 组件，**不要返回 `undefined`**（宿主会 `addChild(undefined)`）。
4. 预览只读 `previewMaxChars`（默认 64KB）；统计另按 256KB 读一份副本；不要对整段结果 `JSON.parse`。
5. 统计缓存按 `result.content` 引用缓存，且只在行 settle 之后写入（流式分片会原地改同一个 result）；组件本身不缓存，每帧读共享 `RowState`。
6. `keyText("app.tools.expand")` 取键名，旧版回退 `ctrl+o`。
7. 不调 `setToolsExpanded(false)`；只让自己的行默认折叠。
8. 不注册 `app.tools.expand` / `ctrl+o`：Pi 把 `app.tools.expand` 列为扩展不可覆盖的保留键（`runner.js` 的 `RESERVED_KEYBINDINGS_FOR_EXTENSION_CONFLICTS`），注册会被跳过并告警。折叠/展开交给宿主。

---

## 9. 兼容性

### 9.1 兼容范围

| 对象 | 策略 |
|---|---|
| Pi 版本 | 只承诺最新版本：peer `>=1.10.0`；CI 每次安装 npm `@latest` 后跑全套测试，不为旧版本做回退 |
| 内置 read/edit/bash/write/grep/find/ls | 一等公民，专门摘要 |
| `pi-tiny-better-edit` | schema profile：`edits[].from` / `anchors`；details 优先 |
| 其它接管内置名的扩展 | 不抢所有权，只包装渲染；按 schema 识别，不按包名 |
| MCP / 自定义工具 | 通用兜底：target + 首行，不铺 JSON |
| 与其它 compact 插件同装 | 不保证叠加；文档注明二选一 |
| 图片 | 折叠计数，展开交原生 |

### 9.2 验证入口

测试范围、探针命令、mock lab 和 CI 安装策略统一见 [development.zh-CN.md](development.zh-CN.md) 与 [release.zh-CN.md](release.zh-CN.md)。

设计侧只要求：新增形态必须覆盖 pending / running / error / expanded / 窄宽度 / 历史恢复。
