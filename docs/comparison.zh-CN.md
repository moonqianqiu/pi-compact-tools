# Pi 工具行插件：九个包的对比与实现剖析

> 目的：搞清楚 `pi-compact-tools` 这一类插件各自在改什么、怎么改、代价是什么，为自建插件做取舍。
> 事实来源：各包 npm 实际代码（解包阅读）+ Pi 1.10.0 宿主源码 + 本地无头渲染实测，而非只看 README。
> 时间基准：2026-12-11。

---

## 1. 结论先行

这九个包不是九个同类竞品，而是四条技术路线 + 三个同源分支：

| 路线 | 代表 | 改的是什么 | 侵入度 |
|---|---|---|---|
| A. 渲染器包装 | `@nicknisi/pi-compact-tools` | 用 `pi.registerToolRenderer` 包住原渲染器，只换外观 | 低 |
| B. 自带渲染器 + 重新注册内置工具 | `pi-tool-display` 及其 fork | 复制内置工具定义再 `registerTool`，替换 `renderCall/renderResult` | 中 |
| C. 转录/组件补丁 | `@saifymatteo/…`、`@schovest/…`、`pi-compact-tools`(nedleeds) | 分组、按工具配置、隐藏 thinking，需要 patch 宿主组件或遍历组件树 | 高 |
| D. 全量 UI 接管 | `pi-tidy-ui` | 劫持 `Container`/`TruncatedText` 原型，重写 transcript、输入框、footer | 极高 |

三个同源分支：`@estebanforge/pi-tool-display`、`@xzzpig/pi-tool-display`、`@zhcsyncer/pi-tool-display-intent` 都源自 MasuRii 的 `pi-tool-display` 0.5.0。上游 peer 只声明到 Pi `^0.80`，在 Pi 1.x 上基本属于停更状态，fork 才是活的那一支。

**给你的直接结论**：你现在用的 nicknisi 是"200 行拿到 90% 收益"的克制方案；要"取长补短"，正确姿势是保留它的 renderer 包装骨架，按需吸收 nedleeds 的状态/耗时/摘要、saifymatteo 的 head-only 分组、estebanforge 的 tidy 卡片交互、schovest 的按工具配置模型；**不要**学 schovest 往消息里注入文本，**不要**学 zhcsyncer 默认给所有工具 schema 加字段，**不要**在第一版碰 `Container.prototype`。

---

## 2. 九个包速览

下载量为包页显示的月下载量（截至 2026-12-11）。代码量为包内 `.ts` 行数（含测试/示例，不含 node_modules），用于量级比较。

| 包 | 版本 / 发布 | 月下载 | TS 行数 | 许可证 | 要求 |
|---|---|---|---|---|---|
| `@nicknisi/pi-compact-tools` | 0.3.6 / 12-10 | 1,619 | 199 | MIT | Pi ≥1.5.0 |
| `pi-compact-tools`（nedleeds） | 0.18.0 / 11-12 | 3,290 | 7,152 | MIT | Pi ≥0.85.1，Node ≥22.19 |
| `@saifymatteo/pi-compact-tools` | 0.1.10 / 12-09 | 1,097 | 1,154 | **AGPL-3.0** | Node ≥24 |
| `@zhcsyncer/pi-tool-display-intent` | 0.10.2 / 11-21 | 457 | 16,040 | MIT | peer 写 `<1`，README 写 Pi ≥1.1（矛盾，见 §8） |
| `pi-tidy-ui` | 0.3.2 / 11-29 | 830 | 22,192 | MIT | Pi ≥1.0.1，Node ≥22.19 |
| `@schovest/pi-compact-display` | 0.2.3 / 11-09 | 394 | 1,277 | **GPL-3.0** | Pi ≥1.0.1 |
| `pi-tool-display`（MasuRii） | 0.5.0 / 07-03 | 2,057 | 8,763 | MIT | peer 仅 `^0.74`–`^0.80` |
| `@estebanforge/pi-tool-display` | 1.3.4 / 11-20 | 626 | 8,393 | MIT | Pi `^1.5.1` |
| `@xzzpig/pi-tool-display` | 0.3.4 / 11-20 | 1,020 | 16,639 | MIT | Pi `>=1.0 <2` |

许可证先划重点：**saifymatteo 是 AGPL-3.0，schovest 是 GPL-3.0**。思路可以学，代码不能直接抄进本项目（MPL-2.0）或 MIT/Apache 项目，否则会带来许可证兼容问题。

---

## 3. 宿主机制：所有插件的地基

不看宿主源码，就无法理解这些插件为什么长成这样。Pi 1.x 的工具行生命周期（`dist/modes/interactive/components/tool-execution.js`）：

1. 每个工具调用创建一个 `ToolExecutionComponent`，构造时先 `addChild(new Spacer(1))`——**每行工具前必有一个空行**，这是所有"紧凑"插件要对抗的第一件事。
2. `updateDisplay()` 依次调用 `renderCall(args, theme, ctx)`、`renderResult(result, {expanded,isPartial}, theme, ctx)`，各自包一层 `MouseRegion`（左键点击切换展开）。
3. `renderShell` 决定外壳：
   - `"default"`：宿主用 `Box` 画背景（pending/success/error 三色）和内边距，并应用 `outputPad`。
   - `"self"`：宿主把 `selfRenderContainer` 交给渲染器自己负责；**背景、缩进都要自己画**。`render()` 仍会在内容前推一个 `""`。
4. `renderShell:"self"` 下，渲染器返回 0 行 → 整行（含空行）消失。这是"分组折叠"能成立的关键。
5. `ctx` 提供：`state`（同一 call/result 共享的可变对象）、`toolCallId`、`expanded`、`isPartial`、`executionStarted`、`argsComplete`、`durationMs`、`isError`、`outputPad`、`keyText/keyHint`、`lastComponent`、`invalidate`。
6. `pi.registerToolRenderer((name, next) => ToolRenderers)` 是 1.0.1 起公开的包装钩子：`next()` 返回后续 resolver 或工具自身定义的渲染器。**不重新注册工具，不动 execute，不动模型上下文。**

> 注意：`renderCall` 先于 `renderResult` 执行；同一个 `state` 对象可用于标记"已经有结果了"，否则会在 call 阶段多画一条底部空行——nicknisi 的 `HAS_RESULT` 就是干这个的。

宿主还提供但不常被用到的面：`ui.setWidget`（拿 TUI 句柄/挂悬浮组件）、`ui.setToolsExpanded`、`ui.setStatus`、`registerCommand/Shortcut/Flag`、`on('message_end'|'context'|'tool_call'|'tool_result'|'turn_end'…)`、`registerMessageRenderer`、`registerEntryRenderer`、`registerMarkdownTransformer`。

**私有面**（深度插件依赖，升级易碎）：`ToolExecutionComponent`、`AssistantMessageComponent`、`Container.prototype`、`TruncatedText.prototype`、`InteractiveMode.prototype`、`CustomMessageComponent`。

---

## 4. 逐包实现剖析

### 4.1 `@nicknisi/pi-compact-tools`：最小侵入的两行方案

**核心文件**：`index.ts`，199 行，单文件。

**机制**：

- `pi.registerToolRenderer((toolName, next) => compactRenderers(toolName, next()))` 一行包住所有工具（内置、扩展、MCP、动态注册）。
- 返回 `renderShell: "self"`：
  - `renderCall` 未展开 → 自绘 `Line` 组件：`▸ ` + 原渲染器首行（`sanitize` 后）+ 背景色。
  - `renderResult` 未展开 → 自绘 `Line`：预览首行 + `…` + 图片计数 + 展开键提示。
  - 展开 → `Frame extends Box` 重建 Pi 默认壳（顶部空行、底部空行、`outputPad`），内部仍是原渲染器。
- `innerContext()` 把 `lastComponent` 换回内部组件：因为内置渲染器（如 bash）会复用并 `setText` 自己的 `lastComponent`，如果拿到的是包装组件就会错乱。
- `state[HAS_RESULT]`：call 先画，result 后到；没有结果时不要画底部空行。
- 预览取"原渲染器渲染出的第一行"，所以天然继承各工具的自定义 header；跳过 Pi 的 `... (N more lines)` 提示；>64KB 只截前 64KB；JSON 结果转成 `N result items` / `M fields`。
- `session_start` 调 `setToolsExpanded(false)` 强制全局折叠，再用 `setStatus` 触发重绘。

**实测**（本地无头渲染，78 列）：

```
running      → 2 行：空行 + "▸ $ pnpm test"
success      → 3 行：空行 + 标题 + "  Test run started …"
40 行输出     → 3 行：尾部 "…"
error        → 3 行：第二行 "Error: boom: exit code 1"
expanded     → 6 行：空行 + 原样标题 + 原样输出 + 底部空行
```

**优点**：极小、零配置、零模型面改动、对所有工具生效、展开即恢复原样。
**代价**：无按工具配置；无分组；无耗时/状态点；running 阶段只有标题没有预览；图片仍由宿主画在行下方；`setToolsExpanded(false)` 会改用户的全局展开状态（而不是只折叠自己的行）。

---

### 4.2 `pi-compact-tools`（nedleeds）：功能最全的"传统"实现

**规模**：29 个文件，7,152 行；`compact-tools.ts` 入口 1,000+ 行。

**核心模块**：

- `compact-tools-core.ts`：状态机（pending/running/success/error）、14 帧呼吸指示器、耗时格式化。
- `compact-tools-layout.ts`：`WithinWidth`、`railComponent`、`renderCodeDiff`、`renderCodeView`、`renderOutput`、`CachedContainer`。
- `compact-tools-invocation.ts`：从参数/结果提炼标题与摘要（命令→"Run tests"、编辑→`+a/-d`、read→行数）。
- `compact-tools-grouping.ts`：Claude/Codex 风格分组，**直接遍历 TUI chat 容器里的 `ToolExecutionComponent` 行**，按行状态聚合。
- `compact-tools-transcript.ts`：用 `ctx.ui.setWidget(key, (tui) => emptyComponent)` 拿到 TUI 句柄，遍历 `chat.children` 找到真实行，重装 `toolDefinition` / 重置渲染器组件 / 刷新外壳。用于启动时恢复历史行。
- `compact-tools-silent.ts`：patch `Container`/`Text` 的 `render`，把标记为 silent 的行高度归零（隐藏 thinking、中间 assistant 文本、通知）。
- `compact-tools-thinking.ts`：折叠/合并 thinking，`Ctrl+T` 接管。
- `compact-tools-runtime.ts`：计时、动画帧、行状态、`invalidate` 调度。

**配置**：`compact-tools.json`（agent 目录），`style: compact|claude|codex|off`，`mode: normal|silent`，`tools` 白名单，`previewLines`，`auto_compact` 按工具开关，`custom_tools` 自动压缩/排除。命令 `/compact-tools`，静默 `Ctrl+'`，自带 `github-dark-pro` 主题。

**实测**（compact 风格）：

```
running  → 空行 + "⦁ bash Run tests"
success  → 三行：标题 + "└ Done in 0.000s (2 lines)"
40 行     → 三行：标题 + "└ Done in 0.001s (40 lines)"
error    → 三行：标题 + "└ Failed in 0.000s · boom: exit code 1"
expanded → 标题 + "│ 输出…" + "└ Done…"
```

**优点**：风格可选、按工具开关、静默模式、分组、耗时、diff、自定义工具、旧 Pi 兼容。
**代价**：代码量巨大；`setWidget` 探针 + 遍历 `chat.children` + 原型 patch，三处都依赖宿主私有实现；和任何同类 patcher 同时装都可能打架；每增加一个特性都要在 7k 行里找位置。

---

### 4.3 `@saifymatteo/pi-compact-tools`：把连续调用折成一张卡

**规模**：单文件 1,154 行。

**最值得学的思路——head-only 分组**：

- 从消息序列推导分组：`buildGroups(messages)` 顺序扫描；user/custom 消息、非空 assistant 文本会切断分组；`toolResult` 和 thinking 不会。组内第一个 `toolCallId` 是 `head`。
- 渲染时：
  - `head` 画**整张卡**（`card()` 自绘 `╭├╰` 边框、sections、鼠标命中区域）；
  - 其他成员返回**零行组件** → 配合 `renderShell:"self"`，整行消失，连空行都不留。
- 卡片内每个子调用保留自己的 `renderCall/renderResult`、状态、展开控制；`Ctrl+O` 仍然全局展开。
- thinking 吸收：patch `AssistantMessageComponent.updateContent`，把"只有工具调用、没有文本"的消息里的 thinking 去掉，避免每个 `Thinking…` 标签把分组切断；运行中在组标题下显示最新一条思考。
- 图片结果提升为顶层独立行（`TOP_LEVEL_RESULTS`），不塞进工具输出里；只读 `<skill>/SKILL.md` 的 read 不算普通文件。
- `opaque()` 组件故意不暴露 `text` 字段，避免 `bg-bash` 之类扩展在渲染后二次加 badge。

**实测**：

```
running  → 空行 + ╭──╮ / │ Ran 1 command ( to expand) / ╰──╯
success  → 同样一张卡（默认折叠，不显示输出）
error    → 卡片多一段 ├─┤ + │ bash: boom: exit code 1
expanded → 卡片内显示每个子调用的状态、命令、输出
```

（`( to expand)` 中间缺键名，是因为无头探针没有 keybinding 上下文。）

**优点**：空间效率最高；分组语义清晰；实现只有 1.1k 行，是"少代码办大事"的典范。
**代价**：AGPL-3.0；依赖 `AssistantMessageComponent` 原型 patch 和 `ToolExecutionComponent.prototype` patch（图片/上下文标记）；卡片边框在窄终端、图片行需要额外适配；组内失败只在 head 下压缩成一行，细节要展开。

---

### 4.4 `@schovest/pi-compact-display`：按工具精细配置 + 摘要注入

**规模**：11 个文件，1,277 行。

**核心思路**：

- 每个工具三种模式：`count_only`（完全隐藏，只在消息顶部计数）、`lines`（限制行数）、`default`（原样）。
- 配置 `~/.pi/agent/extensions/pi-compact-display/config.json`，支持：
  - 按工具名；
  - 子工具级联：参数里有 `tool`/`action` 时用 `mcp:tavily_search`、`read:…` 键；
  - `mcp__server:tool` 命名空间；
  - `user` / `skill` 的 `noPadding`（去掉用户消息和技能调用上下的空行）。
- **count_only 的实现很巧也很险**：
  1. `tool_call` 事件里计数；
  2. `message_end` 时把 `⚡ read(3) …` 摘要**注入 assistant 消息的文本**（`return { message: … }`）；
  3. `context` 事件再把首行摘要剥掉，保证发给模型的上下文干净。
- 分组：patch `Container.prototype.addChild/clear/removeChild` 维护父子镜像，把同一 user turn 的 `lines` 模式调用折叠为一张 `⚡ bash ×3` 卡；可见 assistant 文本会切组；运行中的行先独立显示，结束后并入。
- thinking：patch `AssistantMessageComponent.updateContent` 过滤 thinking；`thinkingGrouping` 把一轮的思考合并成一个可点击条目（`Thinking… ×N`），展开为引用样式。
- 兼容：注册的是 renderer，不替换 executor，所以能和 `pi-code-intel` 之类接管 bash 执行的扩展共存。

**优点**：按工具/子工具/命名空间的配置粒度最细；对"读文件刷屏"最有效；技能/用户消息留白也能压。
**代价**：GPL-3.0；**改的是消息数据而不是显示**（注入摘要再剥离），与其它 message/context 插件天然冲突；`Container` 原型 patch 面广；配置路径硬编码在 home 下，不利于多环境。

---

### 4.5 `pi-tool-display`（MasuRii）：重新注册工具的经典做法

**规模**：31 个文件，8,763 行。

**机制**：

- 因为 Pi 1.0 之前没有 `registerToolRenderer`，它采用的方案是**复制内置工具定义**：从 `getBuiltInTools(cwd)` 取 `description/parameters/prepareArguments`，`execute` 委托给真正的内置工具，然后 `pi.registerTool({...base, renderCall, renderResult})`。
- 因此必须有"所有权"机制：
  - `registerToolOverrides` 按工具开关；
  - `isExternallyOwnedBuiltInTool()` 用 `pi.getAllTools()` + `sourceInfo.source !== "builtin"` 判断是否已被别的扩展接管；
  - 在 `before_agent_start` 做延迟所有权发现，避免和其他也注册 `bash` 的扩展互相覆盖。
- 输出模式：read `hidden|summary|preview`；search `hidden|count|preview`；MCP `hidden|summary|preview`；bash `opencode|summary|preview`；三套 preset（opencode/balanced/verbose）。
- `diff-renderer.ts`（75KB）：split/unified 自适应、语法高亮、窄窗裁剪、hashline gutter、**pending edit/write 预览**（参数还在流式输出时，读取当前文件做投影 diff，限定 workspace 内）、写入大小摘要。
- thinking 标签 + `context` 清洗（避免展示标签进入后续 prompt）。
- 用户消息框：patch `UserMessageComponent.prototype.render`。
- Adapter API：`decorateToolForDisplay(tool, {kind})` 挂在 `globalThis[Symbol]`，让别的扩展 opt-in。

**优点**：功能最完整、配置最成熟、有生态接口。
**代价**：**重新注册工具**本身就是侵入——会和任何也接管同名工具的扩展冲突；所有权判断复杂；peer 只到 `^0.80`，在 Pi 1.x 上已过时；用户消息 patch 也是私有面。

---

### 4.6 `@estebanforge/pi-tool-display`：上游停更后的维护分支

- 代码同构（8,393 行），peer 升到 Pi `^1.5.1`，依赖自己的 `@estebanforge/pi-tui-dialogs`。
- 新增 `tidyCards`（默认开）：两行卡片
  ```
  📖 read src/auth.ts
   → 8 lines • Ctrl+O to expand
  ```
  bash 保留原生 `$` 头 + 实时 spinner，只把结果行变卡片；错误折叠成 `→ failed: <首行>`。
- 子 agent 会话修复：子 session 会重新包装工具定义导致渲染器丢失，它在渲染时按工具名重建。
- `allowExternalDiffPreviews`：允许 workspace 外的 pending diff 预览（默认关，安全考虑）。
- 定位：想要"现代 tidy 卡片 + 完整 diff/配置"时，这是当前最合适的一支。

---

### 4.7 `@xzzpig/pi-tool-display`：把 bash 体验打磨到极致

- 16,639 行，当前分支里代码量最大。
- 新增：
  - `bashOutputMode: auto`：运行中显示**最后 N 行**（tail），结束后自动折叠成行数摘要；
  - `bashLivePreviewMode: tail|head`；
  - `bashCommandDisplay: full|collapsed|auto`：多行命令折叠成一行、按渲染宽度截断，展开仍还原原文；
  - `getToolPresentation()` provider：让 BTW overlay 等复用主会话的渲染结果。
- 适合：长命令多、常看构建/测试日志的人。

---

### 4.8 `@zhcsyncer/pi-tool-display-intent`：意图摘要 + Run 账本

**规模**：56 个文件，16,040 行；基于 MasuRii 0.5.0 fork。

**两个真正的新东西**：

1. **`displaySummary` 意图字段**
   - 给工具 schema 注入一个必填字符串参数，描述"这次调用想干什么"（`Checking the Colorado tax code`）；
   - `prepareArguments` 先取出摘要、再剥掉后交给 `execute`，所以工具本身看不到这个字段；
   - `renderCall` 用剥掉后的 args，避免把字段当普通参数显示；
   - **不需要第二次推理**，摘要由当前模型在正常工具调用里顺便写出。
   - 代价：模型输入多一个必填参数（每次几十 token），严格 schema/参数校验的工具有冲突风险；`withDisplaySummary` 包装必须在 `registerTool` 之前。
2. **`aggregate` Run 账本**
   - 把同一个 user request 的所有调用折叠成一条：
     ```
     ● Run (37 calls · 3 turns) · read ×12 · ask_user_question ×1 · edit ×8 · bash ×16
       took 2m14s · tok ↑62k ↓8.4k R120k W4.1k · at 2026-04-08 14:32:14
     ```
   - 实现非常深：patch `CustomMessageComponent.prototype.render`、`InteractiveMode.prototype.addMessageToChat`、`renderSessionEntries`，把账本作为 custom message 注入并重放；点击可展开单个 run，另有 `↑ Run (…) · Collapse` 视口控件。
   - 附带上下文增长收据（`ctx ≈+3.2k`）、`/tools` 配置面板、Result/Args/Metadata/Raw 详情查看器、diff 展示。

**优点**：信息密度和可读性最强；长任务复盘体验最好；意图让"日志"变成"叙事"。
**代价**：schema 注入改变模型面；aggregate 的补丁最深（`InteractiveMode` 内部方法），Pi 升级最容易碎；peer 声明写 `<1` 与 README 的"Pi ≥1.1"矛盾，安装时会被 npm 警告。

---

### 4.9 `pi-tidy-ui`：不是压缩插件，是另一套 TUI

**规模**：161 个文件，22,192 行，3.3MB。

**机制**：

- `registerToolRenderer` 注册自己的 resolver；
- 同时劫持 `Container.prototype.addChild/clear/removeChild/render` 和 `TruncatedText.prototype.render/invalidate`，在宿主把子组件挂进 transcript 时**替换成自己的卡片**；
- `src/host/pi/*` 复刻宿主组件的行为（tool-components、user-components、native-editor、native-session），以保证替换后交互不变；
- **Occipital**：自带 Rust 语法高亮 daemon（syntect + two-face），按平台下载二进制；解析结果缓存，resize/换主题不重复解析；
- 卡片策略：read/search 紧凑；bash 完整命令 + 实时输出；edit/write 全量 diff/源码，`turn_end` 保留最近 10 个写/编辑卡片；
- footer：最近 10 次请求的 prompt-cache 命中率柱状图（**倒置**，越高越差）、上下文占用、`(auto off)`；可选把终端默认色同步成 Pi 主题色。

**优点**：视觉与信息密度天花板；高亮性能好；对 AFT 工具有原生支持。
**代价**：WIP；原型劫持与任何同类插件互斥；需要下载二进制；改终端默认色有副作用；22k 行的维护门槛。

---

## 5. 横向对比

| 维度 | nicknisi | nedleeds | saifymatteo | schovest | MasuRii | estebanforge | xzzpig | zhcsyncer | tidy-ui |
|---|---|---|---|---|---|---|---|---|---|
| 接入方式 | renderer 包装 | renderer + 旧版 registerTool 回退 | renderer 包装 | renderer 包装 | 重新注册工具 | 重新注册工具 | 重新注册工具 | 重新注册工具 | renderer + 原型劫持 |
| 侵入度 | 低 | 高 | 中高 | 高 | 中 | 中 | 中 | 极高 | 极高 |
| 连续调用分组 | ✗ | ✓ | ✓ | ✓ | ✓（Claude/Codex 风格） | ✗（tidy 卡片逐行） | ✗ | ✓（Run 账本） | ✗ |
| 按工具配置 | ✗ | ✓ | ✗ | ✓（最细） | ✓ | ✓ | ✓ | ✓ | 部分 |
| diff 渲染 | 展开继承 | ✓ | 展开继承 | 展开继承 | ✓（最强之一） | ✓ | ✓ | ✓（含详情查看器） | ✓ |
| bash 实时输出 | 继承（tail 5 行） | ✓ | ✗（折叠） | 限制行数 | ✓ | ✓ | ✓（tail/auto） | ✓ | ✓ |
| thinking 处理 | ✗ | ✓ | ✓（吸收） | ✓（隐藏/合并） | 标签化 | 标签化 | 标签化 | ✓ | 由宿主 |
| 模型输入改动 | 无 | 无 | 无 | 有（摘要注入再剥离） | 无 | 无 | 无 | 有（displaySummary 字段） | 无 |
| 配置方式 | 无 | JSON + 命令 | 无 | JSON | JSON + 模态 | JSON + 模态 | JSON + 模态 | JSON + 模态 | 菜单 |
| 主要风险 | 功能少、强制全局折叠 | 私有面多、体量大 | AGPL、原型 patch | GPL、改消息 | 工具所有权冲突、版本过时 | 同左 | 同左、体量大 | schema 变更、补丁最深 | 全面劫持、WIP |

---

## 6. 实测：隔离环境与结果

按你的要求，所有测试都在项目内，**没有碰系统 `~/.pi`**：

```
pi-compact-tools/
├─ .pi-lab/                 # 隔离实验室（勿提交）
│  ├─ agent/                # PI_CODING_AGENT_DIR，空的独立配置目录
│  ├─ node_modules/         # 本地安装的 pi 宿主 1.10.0 + 待测插件
│  └─ plugins/              # 从 node_modules 复制出来的 TS 源码，便于类型剥离
├─ scripts/probe-render.mjs # 无头渲染探针
└─ docs/…
```

关键点：

- 用 `--agent-dir` / `PI_CODING_AGENT_DIR` 指向 `.pi-lab/agent`，`pi list` 显示 `No packages installed`，证明与系统隔离。
- `scripts/probe-render.mjs` 不启动 TUI：它加载扩展、捕获 `registerToolRenderer` 的 resolver，然后用宿主的 `ToolExecutionComponent` 真实渲染出行，直接打印。可复现上面的所有输出。
- TS 插件在 `node_modules` 内无法被 Node 类型剥离，所以复制到 `.pi-lab/plugins/` 后用 `--experimental-transform-types` 运行。

复现命令：

```powershell
cd .pi-lab
node ..\scripts\probe-render.mjs "@nicknisi/pi-compact-tools"
node ..\scripts\probe-render.mjs ".\plugins\saifymatteo\src\index.ts"
node --experimental-transform-types ..\scripts\probe-render.mjs ".\plugins\nedleeds\extensions\compact-tools.ts"
```

这个探针也是后续开发自有插件时最便宜的回归测试：改一行，跑一次，立刻看到行数和内容变化。

---

## 7. 如果我来做：推荐架构

### 7.1 定位

不做"又一个全功能套件"，做**可组合的紧凑渲染层**：

- 默认行为接近 nicknisi（两行、零配置、展开即原生）；
- 通过策略表按工具覆盖（学 schovest，但只改显示）；
- 可选分组（学 saifymatteo 的 head-only，不 patch 宿主）；
- 可选状态/耗时（学 nedleeds，用宿主已有的 `durationMs`）；
- 不碰消息、不碰 `InteractiveMode`、不默认改 schema。

### 7.2 骨架

```ts
pi.registerToolRenderer((name, next) => {
  const base = next();
  const policy = policyFor(name);           // 按工具策略
  return {
    renderShell: "self",
    renderCall(args, theme, ctx) {
      if (policy.hidden?.(args)) return zero();       // 0 行 = 整行消失
      return new CompactLine(/* 标题行 */);
    },
    renderResult(result, opts, theme, ctx) {
      (ctx.state as RowState).hasResult = true;
      if (policy.group && !isGroupHead(ctx.toolCallId)) return zero();
      if (opts.expanded) return frame(base?.renderResult?.(...), ctx); // 展开即原生
      return new CompactLine(/* 预览行 */);
    },
  };
});
```

关键实现约束（都是上面源码踩过的坑）：

1. `renderShell:"self"` 必须自己 `theme.bg(...)`、自己按 `ctx.outputPad` 缩进；宿主不会帮你。
2. `renderCall` 时还没有结果，底部空行要靠 `state.hasResult` 判断。
3. `lastComponent` 要换成内部组件再传给 `base`，否则内置渲染器会复用包装组件。
4. 展开时用 `Box` 复刻默认壳（`outputPad` + 上下空行），不要试图自己画边框——会丢 `MouseRegion` 和图片行。
5. `base` 渲染器可能抛错，必须 `try/catch` 回退到纯文本，否则整行空白且无法展开。
6. 预览只读前 64KB，别对整段输出 `JSON.parse` 或 `split`。
7. 每个 `state` 缓存 `width` + `args` + `result` + `theme` 版本，避免每帧重排。

### 7.3 分组：只学一半

saifymatteo 的分组依赖两块：**消息边界推导** + **head 画全部**。

- 第一块可以从 `sessionManager` 的当前分支 + 流式 assistant 消息推导，不必遍历 `chat.children`；
- 第二块是纯渲染技巧：非 head 返回 0 行即可，不需要 patch 任何原型；
- 但要接受一个限制：**renderer 拿不到"未来"的调用**。组标题里的 `bash ×3` 只能在成员陆续完成后刷新（用 `invalidate` 逐级通知 head）。saifymatteo 用 `invalidators` + `queueMicrotask` 解决，值得照抄思路。
- 如果不想处理这些，第一版可以只做"连续同类调用合并标题"（read×3、grep×2），不画整卡边框，风险低很多。

### 7.4 按工具策略表

```json
{
  "read":  { "collapsed": "one-line", "showDuration": false },
  "bash":  { "collapsed": "preview", "previewLines": 2, "showDuration": true, "group": true },
  "grep":  { "collapsed": "count", "group": true },
  "edit":  { "collapsed": "diff-stat", "showDuration": true },
  "write": { "collapsed": "size", "showDuration": true },
  "*":     { "collapsed": "one-line" }
}
```

`collapsed` 取值建议：`one-line` / `preview` / `count` / `diff-stat` / `size` / `hidden` / `native`。这样每个工具都能找到最合适的形态，而不是一刀切两行。

### 7.5 明确不做的事

- **不改消息内容**：schovest 的"注入摘要 + context 剥离"虽然有效，但把显示逻辑渗进了会话数据，和任何 message/context 插件都可能冲突；一旦 Pi 改变消息持久化时机就会出问题。
- **不改工具定义**：不注入 schema 字段、不重新注册工具、不改 `prepareArguments`。zhcsyncer 的 intent 思路可以理解，但它触碰真实调用，本项目不采用；折叠标题只从已有参数/结果推导。
- **不 patch `Container` / `InteractiveMode`**：第一版完全不碰；如果以后真要做整屏接管，再单独评估，别和紧凑渲染混在一个包里。
- **不强制 `setToolsExpanded(false)`**：nicknisi 会在 session 启动时把全局展开状态改掉；更礼貌的做法是只让自己的行默认折叠，尊重用户的 Ctrl+O 偏好。

### 7.6 里程碑

| 版本 | 内容 | 验收 |
|---|---|---|
| 0.1 | renderer 包装 + 两行 + 策略表 + 展开原生 + 耗时 | 探针对 5 种场景行数正确；不影响其它扩展 |
| 0.2 | 分组（head-only，消息边界推导）+ 错误聚合 | 连续 10 个 read 只占 1 行；展开后逐个可见 |
| 0.3 | diff 统计 / 写入大小 / bash tail 预览 | 长输出不撑屏；窄终端不溢出 |
| 0.4 | preset 主题、图片计数、窄终端与展开态细节 | 不新增任何工具定义改动；视觉与窄窗可用 |

---

## 8. 风险与许可证备忘

- **AGPL-3.0**：`@saifymatteo/pi-compact-tools`。网络分发即触发开源义务，不能抄代码。
- **GPL-3.0**：`@schovest/pi-compact-display`。同上。
- **版本兼容**：
  - `pi-tool-display` 0.5.0 peer 只到 `^0.80`，Pi 1.x 上不要直接用，选 estebanforge / xzzpig；
  - `zhcsyncer` peer 写 `>=0.80 <1`，README 写"需要 Pi 1.1+"，两者矛盾，装之前先在本机验证；
  - `saifymatteo` 要求 Node ≥24，Pi 自带 Node 22 环境会有 `EBADENGINE` 警告（实测仍可运行，但不保证）。
- **升级易碎点排序**（从高到低）：`InteractiveMode.prototype` > `Container.prototype` > `AssistantMessageComponent` > `ToolExecutionComponent` > `registerToolRenderer`。
- **多插件共存**：任何两个都改 `bash` 渲染器的插件不要同时装；`registerToolRenderer` 是链式的，后装的会包住先装的，理论上可叠加，但分组/隐藏类插件会互相把行数算错。

---

## 9. 参考资料

- nicknisi：<https://pi.dev/packages/@nicknisi/pi-compact-tools>
- nedleeds：<https://pi.dev/packages/pi-compact-tools>
- saifymatteo：<https://pi.dev/packages/@saifymatteo/pi-compact-tools>
- zhcsyncer：<https://pi.dev/packages/@zhcsyncer/pi-tool-display-intent>
- pi-tidy-ui：<https://pi.dev/packages/pi-tidy-ui>
- schovest：<https://pi.dev/packages/@schovest/pi-compact-display>
- MasuRii：<https://pi.dev/packages/pi-tool-display>
- estebanforge：<https://pi.dev/packages/@estebanforge/pi-tool-display>
- xzzpig：<https://pi.dev/packages/@xzzpig/pi-tool-display>
- 宿主源码：`@earendil-works/pi-coding-agent@1.10.0` 的 `dist/modes/interactive/components/tool-execution.js`、`dist/core/extensions/types.d.ts`、`dist/core/tools/renderers/*.js`
