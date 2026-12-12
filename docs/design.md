# pi-compact-tools · 设计稿

> 状态：**已确认（2026-12-12）**。v0.1 渲染内核、v0.2 连续读取/搜索合并、v0.3 配置/预设/组开关与交互式配置页、v0.4 模式收敛、v0.5 edit 两行 diff，以及恢复历史会话时的分组重建均已实现；v0.5.1 修复 `turn_end` 提前切组，v0.5.2 在组首次增长时重绘整组，确保第一个成员不会留在组外。v0.6.0 只兼容 Pi `>=1.10.0`，增加组头唯一目标摘要、shell 中间截断、Windows CI 与最新版 Pi 测试；v0.6.1 修复路径目标中的 ANSI/控制字符污染；v0.7.0 增加 `grep` / `find` 搜索范围、limit / truncation 标记和组头 running 状态。
> 目的：先把"长什么样、什么时候显示什么、哪些不做"定死，避免实现完才发现方向不对。
> 行数说明：下文说"1 行 / 2 行"均指**内容行**，不含 Pi 在每个工具前固定加的那一个空行。

---

## 0. 一页摘要

| 项目 | 默认 |
|---|---|
| read / grep / find / ls / write | 折叠 **1 行**（标题 + 统计），无预览 |
| edit | 折叠 **3 行**（标题 + 最多两行 diff；纯增/纯删 2 行） |
| bash / powershell | 成功 / 运行中 **1 行**（命令 + 状态 + 耗时）；失败 **2 行**（退出码 + 首行错误） |
| 错误 | 永远 **2 行**（标题 + 首行错误），任何模式下都不隐藏 |
| 展开 | 点击 / `Ctrl+O`，恢复原渲染器；无 renderer 时用轻量兜底 |
| 分组 | v0.2 提供，**默认开启**：read/grep/find/ls，连续 ≥2 个才成组；bash/edit 永不分组 |
| 配置 | v0.3.0 已实现：`getAgentDir()/extensions/pi-compact-tools/config.json`；`/compact-tools` 配置页 + show/reload/group/preset |
| 工具定义 | 零改动：不重注册、不加 schema 字段、不改参数 |
| 主题 | 沿用 Pi 的 `toolPendingBg/toolSuccessBg/toolErrorBg` 与 `toolTitle/toolOutput/muted/error` |

**我理解的前提**（如果不对，请直接纠正）：

1. 这是日常自己用的插件，优先"读得清、不占屏"，不追求功能全家桶。
2. 折叠是默认态，展开必须无损——语法高亮、diff、图片、错误细节都不能丢。
3. 只改显示，不碰工具调用、不改模型输入；要能良好支持 `pi-tiny-better-edit` 这类"接管内置名但没有 renderer"的工具。

---

## 1. 目标与非目标

### 目标

- 默认安装、零配置，屏幕占用比原生明显下降。
- 每个工具有符合自己语义的折叠形态，而不是一律两行。
- 展开后与原生渲染一致；没有原生 renderer 的工具也有可读的兜底。
- 与其它扩展共存：只包装 `next()`，不抢工具所有权。
- 无头可测：不启动 TUI 也能验证每一行的输出。

### 非目标（v1 之前）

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

| 宽度 | 行为 |
|---|---|
| ≥ 80 | 完整标题 + stats |
| 50–79 | 保留 stats，target 截断到剩余宽度 |
| < 50 | 丢 stats；target 截断；预览最多 1 行 |
| 任意 | 永不换行；用 `…` 截断；按显示宽度计算，不按字符数 |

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

```
▸ read src/auth.ts · 120 lines
```

- 统计优先取 `details.lines`；没有就取结果首行 `... of N` / 数内容行。
- 运行中：`▸ read src/auth.ts · reading…`
- 失败：
  ```
  ▸ read src/auth.ts
    ✗ E_NOENT: src/auth.ts does not exist
  ```
- 展开：标题 + 原生内容（行号/锚点原样）。
- 图片：`▸ read shot.png · 1 image`；展开显示图片。

### 3.2 edit（3 行；纯增/纯删 2 行）

成功：

```
▸ edit src/auth.ts · +1 -1
  - const oldToken = read();
  + const token = await refresh();
```

- 统计优先 `details.added/removed`；没有则从 `oldText/newText` 或结果首行 `(-N +M)` 解析。
- 默认 `diff` 模式：取第一个变更块的首个 `-` 和首个 `+`，最多两行；只有一边时只显示一边。
- `preview` 模式仍只取一行：优先 `+`，没有则 `-`；`compact` 只留标题。
- 运行中：

  ```
  ▸ edit src/auth.ts · 1 edit
    k3f → 1 line
  ```

  `1 edit` 来自 `args.edits.length`；`k3f` 是第一个 `from` 锚点。没有 `edits` 时退回 `editing…`。
- 失败：

  ```
  ▸ edit src/auth.ts
    ✗ E_STALE: k3f no longer matches any line
  ```

- 展开：标题 + 完整 diff；`+` 绿、`-` 红、`@@` muted、锚点 `│` 前部分 dim。Pi 内置 diff 用终端反色强调变更词，在部分终端会变成饱和红绿背景块；这里只把反色替换成加粗，保留红绿前景，不改 diff 内容。

### 3.3 bash / powershell（成功 1 行，失败 2 行）

成功：

```
▸ bash pnpm test · ✓ 1.2s
```

- 成功和运行中都只占 1 行：命令 + 状态 + 耗时。
- 不再默认显示最后一行输出；输出可能很长、也可能是 `(no output)` 或半截路径，参考价值不稳定。要看全文就点开这一行。
- 失败：

  ```
  ✗ bash pnpm test · exit 1
    ✗ FAIL src/auth.test.ts: AssertionError
  ```

  失败多给一行首行错误；退出码放在标题里，红色背景和 `✗` 同时保留。
- 预览模式：把 `tools.bash.mode` / `tools.powershell.mode` 设为 `preview` 可恢复旧的“最后一行输出”预览；`verbose` preset 也会这样。
- 展开：原生 bash 渲染（完整命令、完整输出、truncation 提示、full output path）。
- 超长命令在折叠标题里从中间截断，保留开头命令名与结尾路径/参数；普通 `truncateToWidth` 的末尾截断会把最有辨识度的目标丢掉。

### 3.4 grep / find / ls（1 行）

```
▸ grep "registerToolRenderer" in src · 7 matches · 3 files
▸ grep "foo" in src · 7+ matches · 3 files · lines truncated
▸ find "**/*.ts" in packages · 23+ files
▸ ls src/ · 12 entries
```

- `grep` / `find` 的 `path` 不是默认 cwd、不是空值且不是 `.` 时，标题显示 `in <相对路径>`；默认 cwd 不额外变长。`glob` 第一版不进入标题，展开仍能看到原始参数。
- 统计从结果文本数（`path:` 行数 / 路径行数 / 条目行数），上限 999+。
- 结果被 `matchLimitReached` / `resultLimitReached` / `entryLimitReached` 或 `truncation.truncated` 截断时，在可见计数后加 `+`，表示这是下界而不是精确总数；`grep` 的 `linesTruncated` 追加 `· lines truncated`。
- 0 结果：`0 matches` / `0 files` / `0 entries`。
- 失败：标题 + 错误行（2 行）。

### 3.5 write（1 行）

```
▸ write src/new.ts · +42 lines · 1.2 KB
```

- `+N lines` 从 `args.content` 数；大小按 UTF-8 字节。
- 运行中：`▸ write src/new.ts · writing…`
- 失败：2 行。

### 3.6 MCP / 自定义工具（2 行）

```
▸ mcp tavily_search · 4 results
  … first snippet line
```

- 标题：工具名原样（必要时截断），target 取第一个字符串参数（`query`/`path`/`url`）。
- 统计：能识别 `results/items/files` 数量就显示，否则不显示。
- 无 renderer 的通用兜底同上；**绝不把原始 JSON 参数直接铺在折叠行里**。

### 3.7 分组（默认开启）

默认合并"探索类"调用：read / grep / find / ls。bash / edit / write 永远各自成行，不会被吞进组里。

默认开启的实际体验：单独一次 read 仍然是普通的 1 行；连续两次以上探索调用才会合并成一张组卡。比如连续读 3 个文件再搜 2 个模式，5 行变成 1 行；如果中间夹了一句 assistant 文本或一次 bash/edit，组会断开，不会把不相关的动作吞进去。

折叠：

```
▸ 5 calls · read 3 · grep 2 · src/a.ts +4 · 1.4s
▸ 3 calls · read 3 · running…
▸ 4 calls · read 4 · 1 failed · 2 passed · 1 running · src/a.ts +3
```

- 组头 parts 顺序固定为：工具计数 → 失败数 → 通过数 → running → 唯一目标 → 耗时。
- 宽度 ≥70 列时，组头在状态之后追加唯一目标摘要：第一个唯一目标 + 其余唯一目标数；只有一个唯一目标时直接显示目标。40 列下只保留 `▸ 5 calls`。
- 组头宽度按信息优先级分档：工具计数 `≥60`，失败/通过/running `≥50`，唯一目标 `≥70`，耗时 `≥50`。running 期间不显示耗时，组结束后再显示最终耗时。
- running 只在 live 且组未关闭时显示：全部成员 pending 用 `running…`，部分 pending 用 `N running`；恢复历史会话时，已关闭的组即使没有结果也不显示 running。
- 唯一目标从每个成员的 `targetOf()` 结果去重；`src/a.ts +4` 表示还有 4 个不同的目标，不是还有 4 个调用。

有失败时（强制 2 行）：

```
▸ 5 calls · read 4 · grep 1 · 1 failed · 4 passed · src/a.ts +4 · 1.4s
  ✗ grep "foo" · E_REGEX: invalid pattern
```

展开（每个成员默认给标题 + 最多 4 行原生输出；超长成员可按需展开全文）：

```
▾ 5 calls · read 3 · grep 2 · src/a.ts +4 · 1.4s
  ▸ ✓ read src/a.ts · 120 lines
    src/a.ts · lines 1-120 of 120
    1|...
    2|...
    3|...
    … 117 more lines · click to expand
  ✓ read src/b.ts · 42 lines
    ...42 行以内，直接显示...
  ✓ read src/c.ts · 18 lines
    ...18 行以内，直接显示...
  ✓ grep "foo" · 7 matches
    src/a.ts:12: ...
    ...
  ✓ grep "bar" · 0 matches
    No matches found
```

规则：

- 只合并 `grouping.kinds` 里的工具（默认 read/grep/find/ls），连续 ≥2 个才成组；单个调用保持普通行。
- 组内第一个调用是 head，只有 head 画卡片；其他成员渲染 0 行，整行消失。
- 边界：用户消息、`custom` / `custom_message`、cache-warming 通知、非空 assistant 文本、compaction/branch summary；toolResult 与 thinking 不切组。bash/edit/write 不在 kinds 里，天然切组。
- head 的标题计数随成员完成递增；每次 `tool_execution_end` 只刷新一次 head。
- 组内失败不被隐藏：标题带 `N failed`，折叠态就显示错误行。
- 展开由宿主 `ctx.expanded` 驱动：Ctrl+O 把 head 设为展开后，head 负责按当前宽度画全部成员；成员自己仍然是 0 行，避免嵌套组件导致 Ctrl+O 管不到。
- 不做全员二级折叠：组头展开先保证每个成员至少标题可见；成员正文超过 4 行时默认截断，只有超长成员提供按需全文。点击成员标题或 `… N more lines` 展开该成员，再点标题收起；点组头仍是整体展开/收起。
- 带图片结果的调用不进组：图片由宿主在 renderer 外追加，0 行成员仍会漏出图片，破坏分组。遇到图片结果时，图片成员单独一行；前面的有效前缀继续成组，后面的连续成员 ≥2 个时重新成组。
- 组头展开时按当前宽度调用成员的 renderer，不把成员组件嵌套进 TUI 树；避免双重挂载、Ctrl+O 管不到和组件状态互相污染。
- 实现上组头用一个 `GroupCard` 统一画折叠/展开两态；成员的 `renderCall/renderResult` 把 base 组件存进 state 并返回 `Zero`，`GroupCard.render(width)` 再按当前宽度调用它们。成员超长时只渲染前 4 行；`GroupCard` 记录可点击行，点击后把该成员的 `bodyExpanded` 置为 true 并请求重绘。`renderResult` 只更新 state，不重复画组头。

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

- 每个 `toolCallId` 一份 `RowState`：
  ```ts
  type RowState = {
    hasResult: boolean;
    startedAt?: number;
    finishedAt?: number;
    lastWidth?: number;
    cacheKey?: string;
    cache?: RenderedRow;
    invalidate?: () => void;
    groupId?: string;
    isGroupHead?: boolean;
  };
  ```
- `renderCall` 必须标记 `hasResult = false`；`renderResult` 置 true。展开壳的底部空行依赖它。
- `expanded` 由宿主传入，不用自己维护；点击与 `Ctrl+O` 都走宿主。
- 失败时 `isError` 决定背景与 `✗`；错误文本只取首行，展开看全部。

---

## 5. 展开行为

先澄清一个容易记混的点：宿主工具展开只有 **boolean 两态**（collapsed / expanded），不存在“完全折叠 / 半展开 / 完全展开”的三态循环。`Ctrl+O` 在主界面是 `app.tools.expand`；在 `/tree` 里同一个默认键位是 `app.tree.filter.cycleForward`，循环的是 5 种树过滤模式，和工具输出无关。

- `renderShell: "self"`，展开时自己复刻 Pi 默认壳：
  - 顶部空行（仅展开时）、`outputPad` 缩进、状态背景色、宽度补满；
  - 底部空行（仅 `hasResult` 时）。
- 有 base renderer：调用 `base.renderCall/renderResult`，`lastComponent` 换成内部组件，避免内置渲染器复用包装组件。
- 无 base renderer（如 tiny-edit）：
  - 标题行 + 原始结果文本；
  - 看起来像 diff 的（`@@`、`+`、`-`）按行着色；
  - 不做语法高亮，不伪造行号。
- base renderer 抛错：回退为纯文本 + 错误提示，展开仍可用。
- 图片：折叠行只显示 `N images`；展开交给 base renderer（没有 base 时显示一行 `[image]`，不吞掉）。

---

## 6. 配置与命令

### 6.1 配置

路径：`getAgentDir()/extensions/pi-compact-tools/config.json`（尊重 `PI_CODING_AGENT_DIR`）。

```json
{
  "version": 1,
  "language": "zh-CN",
  "default": { "mode": "preview", "showDuration": false },
  "tools": {
    "read":  { "mode": "compact" },
    "edit":  { "mode": "diff", "showDuration": true },
    "write": { "mode": "compact", "showDuration": true },
    "bash":  { "mode": "compact", "showDuration": true },
    "powershell": { "mode": "compact", "showDuration": true },
    "grep":  { "mode": "compact" },
    "find":  { "mode": "compact" },
    "ls":    { "mode": "compact" }
  },
  "grouping": { "enabled": true, "kinds": ["read", "grep", "find", "ls"], "min": 2 },
  "previewMaxChars": 65536
}
```

`mode`：`compact` / `preview` / `diff` / `native`。`diff` 是 edit 专用：标题 + 第一变更块的首个 `-` 和 `+`；其他工具拿到 `diff` 时按 `preview` 处理。旧配置的 `generic` 规范化为 `preview`，`line` / `count` / `stat` 规范化为 `compact`，渲染行为不变。
优先级：精确工具名 > 子工具键（`mcp:search`）> 内置 kind > `default`。

### 6.2 命令

```
/compact-tools              打开交互式配置页
/compact-tools config       同上
/compact-tools show         显示当前模式与分组状态
/compact-tools reload       重新读配置并重绘
/compact-tools preset quiet|balanced|verbose
/compact-tools group on|off
```

配置页使用 Pi 的 `ctx.ui.custom` + `SettingsList`：语言（中文 / English）、预设、分组开关、默认密度、预览上限和每个工具的密度；`diff` 只出现在 `edit` 的模式循环里，其他工具不提供。`↑/↓` 选择，`PgUp/PgDn` 翻页，`Enter/空格` 切换，`Esc/Ctrl+C` 关闭。页面改动会立即写入 `config.json`；`show/group/preset` 命令仍只改运行时配置。配置页只保留顶部一条提示，隐藏 `SettingsList` 自带的重复 footer；默认 20 项以内不启用搜索，工具很多时才出现搜索框。工具缺省 mode 显示实际生效值，不显示内部字符串 `unset`；保存成功不占一行，失败才显示错误。

预设：

- `quiet`：read/grep/find/ls 1 行，bash 1 行无预览，edit 1 行。
- `balanced`：本文默认；edit 使用两行 diff。
- `verbose`：已知工具 1 行预览；edit 使用两行 diff，bash 也显示最后一行输出。

---

## 7. 架构

### 7.1 模块

| 文件 | 职责 | 预估 |
|---|---|---|
| `src/index.ts` | 注册 resolver、生命周期、命令 | 130 |
| `src/policy.ts` | 模式类型、默认表、优先级解析 | 120 |
| `src/config.ts` | 读取/校验/保存、config 路径、preset | 220 |
| `src/config-page.ts` | `ctx.ui.custom` 交互式配置页、配置变更与持久化 | 240 |
| `src/commands.ts` | `/compact-tools` 配置页入口 + show/reload/group/preset | 140 |
| `src/registry.ts` | `getAllTools()` 元数据缓存、schema profile（anchor edit / hashline read） | 100 |
| `src/state.ts` | RowState、计时器、invalidate 注册表 | 140 |
| `src/render/line.ts` | 画背景、截断、补宽、缓存 | 160 |
| `src/render/frame.ts` | 展开壳（Box + outputPad + 空行） | 90 |
| `src/render/summarize.ts` | 每类工具的标题/统计/预览 | 540 |
| `src/render/diff.ts` | diff 解析与着色（v0.4） | 150 |
| `src/render/no-inverse.ts` | 把宿主 diff 的终端反色改成加粗，保留红绿前景 | 30 |
| `src/history.ts` | 从 `buildContextEntries()` 生成历史分组计划 | 120 |
| `src/render/group.ts` | 分组注册表、head 判定、卡片 | 240 |

约 1.4k～1.6k 行。

### 7.2 数据流

```
pi.registerToolRenderer(name, next)
  │
  ├─ registry.profile(name)        // 内置 or schema 识别
  ├─ policy.resolve(name, args)    // config + 默认表
  │
  ├─ renderCall(args, theme, ctx)
  │    ├─ hidden 且无结果 → 0 行
  │    ├─ group 非 head → 0 行
  │    └─ Line(title, stats, state)
  │
  └─ renderResult(result, opts, theme, ctx)
       ├─ expanded → Frame(base or fallback)
       ├─ error → Line(title, error)  (2 行)
       ├─ running → Line(title, status)
       └─ settled → Line(title, preview)  (1 到 3 行；bash 成功 1 行、失败 2 行，edit diff 最多 3 行)
```

### 7.3 生命周期

- `session_start`：加载配置；从 `sessionManager.buildContextEntries()` 生成历史分组计划并 seed；`/reload` 时把计划重新绑定到 Pi 已经画出的成员，避免重置。
- `session_tree`：分支切换后、Pi 重新渲染聊天前，按新分支重新 seed。
- `tool_execution_start`：登记 toolCallId → 组；标记开始时间；历史成员直接复用，不重复建组。
- `tool_execution_end`：标记完成；`invalidate` head（microtask 合并）。
- `message_update`：跟踪 assistant 文本，非空则封口当前组。
- `session_shutdown`：清分组状态与定时器。

### 7.4 历史恢复

Pi 恢复旧会话时走 `renderInitialMessages()`，不会重放 `tool_execution_start`，因此不能只靠 live 事件建组。实现拆成两层：

1. `src/history.ts` 的纯函数扫描 `buildContextEntries()`，产出 `HistoricalPlan`：所有可见 toolCallId，以及成员数 ≥2 的完整组。边界与 live 规则对齐：用户消息、`custom` / `custom_message`、cache-warming 通知、`compaction`、`branch_summary`、非空 assistant 文本、非分组工具都断组；`toolResult` 与 thinking 不断组。
2. `src/grouping.ts` 的 `seedHistoricalGroups()` 预建组和成员，并用 `historicalToolCalls` 标记所有历史调用。`beginTool()` 对已预建成员直接返回；对历史 standalone 调用只封口、不折叠；遇到第一个未知调用才清掉历史标记，交回 live 逻辑。

图片按 Pi 的 `detachFrom()` 语义处理：图片成员单独一行；前面的有效前缀若仍有 ≥2 个则继续成组；后面的成员若仍有 ≥2 个则重新成组。组的时间戳用 session entry 的 `startedAt/endedAt`，避免恢复后组头耗时变成“旧时间到现在”。

---

## 8. 关键实现约束

1. `renderShell:"self"` 下宿主不画背景/缩进；每行自己 `theme.bg(...)`、按 `outputPad` 缩进、补满宽度。
2. 宿主在每行工具前固定加一个空行；不要试图再省，也不要重复加。
3. `renderCall` 先于 `renderResult`；用 `state.hasResult` 决定展开壳的底部空行。
4. `lastComponent` 必须解包成内部组件再交给 base renderer（内置 bash 会 `setText` 复用）。
5. 0 行 = 整行消失，只在 `renderShell:"self"` 成立；分组隐藏依赖这一点。隐藏时返回一个 `render()` 为 `[]` 的 `Zero` 组件，**不要返回 `undefined`**（宿主会 `addChild(undefined)`）。
6. base renderer 必须 `try/catch`；失败回退纯文本，不能让整行空白。
7. 预览只读前 64KB；不要对整段结果 `JSON.parse` 或全文 `split`。
8. 缓存键：`width + args 引用 + result.content 引用 + isPartial + expanded + outputPad + theme 版本`。
9. `keyText("app.tools.expand")` 取键名，旧版回退 `ctrl+o`。
10. 不调 `setToolsExpanded(false)`；只让自己的行默认折叠。
11. 不注册 `app.tools.expand` / `ctrl+o`：Pi 把 `app.tools.expand` 列为扩展不可覆盖的保留键（`runner.js` 的 `RESERVED_KEYBINDINGS_FOR_EXTENSION_CONFLICTS`），注册会被跳过并告警。折叠/展开交给宿主。

---

## 9. 兼容性与测试矩阵

### 9.1 兼容

| 对象 | 策略 |
|---|---|
| Pi 版本 | 只承诺最新版本：peer `>=1.10.0`；CI 每次安装 npm `@latest` 后跑全套测试，不为旧版本做回退 |
| 内置 read/edit/bash/write/grep/find/ls | 一等公民，专门摘要 |
| `pi-tiny-better-edit` | schema profile：`edits[].from` / `anchors`；details 优先 |
| 其它接管内置名的扩展 | 不抢所有权，只包装渲染；按 schema 识别，不按包名 |
| MCP / 自定义工具 | 通用兜底：target + 首行，不铺 JSON |
| 与其它 compact 插件同装 | 不保证叠加；文档注明二选一 |
| 图片 | 折叠计数，展开交原生 |

### 9.2 测试

- 探针：`probe-render.mjs`（renderer 包装）、`probe-tool.mjs`（registerTool 工具）、`probe-group.mjs`（分组/图片/窄宽度）。
- 快照：`tests/compact.test.mjs`，每个场景断言行数组；`tests/util.test.mjs` 和 `tests/summarize.test.mjs` 覆盖工具函数与摘要边界。
- 历史：`tests/history.test.mjs` 覆盖计划/边界/图片 detach/seeded live 交接/`preserveMembers`；`tests/history-render.test.mjs` 用真实 `ToolExecutionComponent` 断言 `session_start` seed 后首帧组卡。
- 场景：pending / running / success / error / expanded / 40/52/62/72/78/120 列 / 64KB 输出 / 0 结果 / 图片 / 分组 0/1/2/5 / 历史恢复 / tiny-edit / powershell / write / Windows 路径 / CJK+emoji / light theme / 搜索范围 / limit+truncation / 历史 closed 组不显示 running。
- CI：Ubuntu + Windows，Node 24.x；测试前安装 npm `@latest` 的 Pi，保持对最新版兼容。
- 性能：单行渲染 < 0.5ms（78 列普通结果），64KB 首帧 < 2ms。
- 隔离：全部在 `.pi-lab`，`PI_CODING_AGENT_DIR` 指向 `.pi-lab/agent`。

---

## 10. v0.1 验收清单

- [x] 内置 bash 成功：1 行（命令 + `✓` + 耗时），展开与 base 输出一致。
- [x] 内置 bash 失败：2 行（退出码 + 首行错误）。
- [x] 内置 read：1 行，含路径与行数。
- [x] 内置 edit：最多 3 行，含 `+N -M`、首个 `-` 和 `+`；纯增/纯删 2 行。
- [x] 错误：2 行，首行错误可见，任何模式都不隐藏。
- [x] tiny-edit `edit`：最多 3 行，`+1 -1` + 首个 `-` / `+`。
- [x] tiny-edit `read`：1 行，`src/auth.ts · 1-40/120`。
- [x] 无 renderer 的自定义工具：不出现原始 JSON 参数；标题 + 首行可读。
- [x] 40 列不溢出、不换行。
- [ ] 不改变会话记录与模型上下文（对比 session JSONL 前后一致）。**尚未做独立会话对比。**
- [x] 探针场景全部通过；渲染性能尚未单独基准。

分组（v0.2，默认开启）：

- [x] 连续 3 个 read + 2 个 grep：折叠 1 行，展开后 5 个成员的标题都可见；超长成员可点击展开全文。
- [x] 分组展开不是"只多 5 行摘要"：每个成员的原生 read/grep 输出都能看到。
- [x] 单个 read 不成组，仍是普通 1 行。
- [x] read → bash → read：不跨 bash 成组，显示 2 个独立 read 行。
- [x] 组内 1 个失败：折叠 2 行，首行 `1 failed`，第二行错误可见。
- [ ] Ctrl+O 后组头展开，全部成员标题可见；超长成员默认截断，点击成员标题/省略行展开该成员全文，再点收起。**无头探针覆盖截断和点击；真实 TUI 尚未人工验收。**
- [x] 恢复历史会话后分组重建，展开状态回到折叠。**模块级 + 真实组件首帧测试通过；真实 TUI 的 resume / `/tree` / `/reload` 尚未人工验收。**

---

## 11. 已确认的 4 件事

1. **默认密度**：按工具区分——read/grep/find/ls/write 1 行，edit 最多 3 行（两行 diff），bash/powershell 成功 1 行、失败 2 行。已确认。
2. **分组默认**：默认开启，仅对 read/grep/find/ls，连续 ≥2 个才成组。已确认；`group off` 已在 v0.3.0 实现。
3. **视觉**：保留 Pi 的状态背景色块（pending/success/error）。已确认。
4. **包名**：`@moonqianqiu/pi-compact-tools`，仓库名保持 `pi-compact-tools`。已确认。

另外两个默认（不反对就按此执行）：

- 配置路径 `extensions/pi-compact-tools/config.json`；
- peer 只支持 Pi `>=1.10.0`，不为旧版本做回退；CI 永远测最新 npm 版本。
