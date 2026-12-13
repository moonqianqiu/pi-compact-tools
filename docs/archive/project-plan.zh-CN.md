> **归档（2026-12-13）**：这是 v0.1–v0.7 阶段的早期项目规划，不再维护。当前规范见 [design.zh-CN.md](../design.zh-CN.md)，取舍见 [decisions.zh-CN.md](../decisions.zh-CN.md)，待办见 [backlog.zh-CN.md](../backlog.zh-CN.md)。保留用于追溯。

# pi-compact-tools 项目规划

> 版本：v0.7.0（2026-12-12）；v0.7.0 增加 `grep` / `find` 搜索范围、limit / truncation 标记和组头 running 状态。v0.6.0 只兼容 Pi `>=1.10.0`，CI 默认安装最新版 Pi，并增加 Windows runner、组头唯一目标摘要、shell 中间截断、测试、CHANGELOG 与 README 演示；v0.6.1 修复路径目标中的 ANSI/控制字符污染。v0.5.1 修复 live 分组在 `turn_end` 处提前关闭的问题，v0.5.2 在组从 1 个成员增长时重绘整组，避免第一个 `read` 留在组外；`edit` 默认显示最多两行 diff，显示模式收敛为 compact/preview/diff/native；历史会话恢复（resume / fork / `/tree` / `/reload`）的分组重建已实现。
> 关联文档：[九个插件的对比与实现剖析](../comparison.zh-CN.md)
> 结论先行：做一个 **1k～2k 行、只读公开 API、按工具策略、探索类默认分组** 的中间方案，填补"nicknisi 太素 / nedleeds 太重 / saifymatteo 许可证不友好"之间的空位。

---

## 1. 项目定义

**一句话**：Pi 的工具行渲染扩展——默认两行、按工具策略、探索类默认分组、展开即原生。

**要解决的问题**：

1. Pi 默认工具行太高：一次 read 占 8～15 行，一个任务翻几屏。
2. 现有紧凑插件要么太素（只有两行，不能按工具区分），要么太重（7k～22k 行，patch 宿主内部，升级易碎）。
3. 大多数方案没有把"显示"和"数据"分开：有的往消息里注入摘要，有的改工具 schema，有的重新注册内置工具。

**目标用户**：每天用 Pi 写代码、希望 transcript 可读但不牺牲展开细节的人；首先是我自己。

**成功标准**：

- 默认安装、零配置，屏幕占用比 Pi 原生下降 60% 以上；
- 展开后与原生渲染逐字符一致（不丢语法高亮、diff、图片）；
- 不改变模型输入、会话记录、工具执行；
- 与常用扩展（MCP、subagent、codemode）共存，不抢工具所有权；
- 无头探针能在 1 秒内验证渲染结果。

---

## 2. 设计原则

| # | 原则 | 含义 | 反例（不学） |
|---|---|---|---|
| 1 | **Render-only** | 只实现 `renderCall/renderResult`，不碰 execute、消息、context | schovest 注入摘要；zhcsyncer 改 schema |
| 2 | **工具定义零改动** | 不重新注册工具、不加 schema 字段、不重写参数 | zhcsyncer 的 `displaySummary`；MasuRii 的重注册 |
| 3 | **Public API only** | 只用 `registerToolRenderer`、`registerCommand`、`on(...)` | tidy-ui / nedleeds patch `Container.prototype` |
| 4 | **渐进披露** | 折叠时一行信息，展开时成员摘要 + 按需全文 | 一上来就画大卡片 |
| 5 | **按工具策略** | read / bash / grep / edit 各有最合适的形态 | nicknisi 一刀切两行 |
| 6 | **默认有序** | 探索类连续调用默认成组，bash/edit 永远独立 | zhcsyncer 默认 aggregate |
| 7 | **错误永远可见** | 失败至少显示一行，且不被分组吞掉 | 纯 `hidden` 模式 |
| 8 | **失败可回退** | 自带渲染器抛错时回退纯文本，展开仍可用 | 直接让异常冒泡 |
| 9 | **可测试** | 渲染逻辑与 TUI 解耦，无头可跑 | 只能靠肉眼在终端里看 |

---

## 3. 与九个插件的对比

### 3.1 总表

代码量为包内 `.ts` 行数（含测试/示例），用于量级判断。

| 方案 | 接入方式 | 代码量 | 分组 | 按工具配置 | 实时输出 | 模型面改动 | 许可证 | 我们的取舍 |
|---|---|---|---|---|---|---|---|---|
| `@nicknisi/pi-compact-tools` | renderer 包装 | 199 | ✗ | ✗ | 继承 | 无 | MIT | **骨架**：Line/Frame、两行、展开原生 |
| `pi-compact-tools`（nedleeds） | renderer + 旧版回退 | 7,152 | ✓ | ✓ | ✓ | 无 | MIT | **状态/耗时/摘要/缓存**，不学组件树遍历 |
| `@saifymatteo/pi-compact-tools` | renderer + 原型 patch | 1,154 | ✓ | ✗ | ✗ | 无 | **AGPL** | **head-only 分组思路**，不抄代码 |
| `@schovest/pi-compact-display` | renderer + 原型 patch | 1,277 | ✓ | ✓（最细） | 限制行数 | 有（摘要注入） | **GPL** | **配置模型**，不学消息注入 |
| `pi-tool-display`（MasuRii） | 重新注册工具 | 8,763 | ✓ | ✓ | ✓ | 无 | MIT | **diff/pending 预览/preset**，不学重注册 |
| `@estebanforge/pi-tool-display` | 重新注册工具 | 8,393 | ✗ | ✓ | ✓ | 无 | MIT | **tidy 卡片交互/子会话修复** |
| `@xzzpig/pi-tool-display` | 重新注册工具 | 16,639 | ✗ | ✓ | ✓（tail） | 无 | MIT | **bash tail / auto 模式** |
| `@zhcsyncer/pi-tool-display-intent` | 重新注册工具 + 深 patch | 16,040 | ✓（账本） | ✓ | ✓ | 有（schema） | MIT | **只参考信息密度**；不采用 intent |
| `pi-tidy-ui` | renderer + 全面劫持 | 22,192 | ✗ | 部分 | ✓ | 无 | MIT | **信息层级/缓存图**只做参考 |

### 3.2 逐项：学什么、不学什么

**nicknisi —— 骨架**

- 学：`renderShell:"self"` + 自绘 `Line` + 展开时 `Frame` 复刻默认壳；`state.hasResult`；`innerContext` 替换 `lastComponent`；预览取原渲染器首行。
- 不学：`session_start` 强制 `setToolsExpanded(false)`（会改用户全局偏好）；无配置、无分组。
- 代码可借鉴（MIT），保留版权声明。

**nedleeds —— 状态与信息密度**

- 学：`classifyCallStatus` 四态、`durationMs`、结果缓存键（content/details/partial/theme/outputPad/expandKey）、`previewLines`、按工具 `auto_compact`。
- 不学：`setWidget` 拿 TUI 句柄遍历 `chat.children`；patch `Container` 做 silent；7k 行的模块耦合。
- 它的分组是从"真实行组件"聚合的，我们改为"事件 + 会话消息"推导，避免依赖 TUI 树。

**saifymatteo —— 分组**

- 学：**head-only**——组内第一行画整张卡，其他行返回 0 行；`renderShell:"self"` 下 0 行 = 整行消失；组内成员保留自己的渲染器与展开状态。
- 不学：AGPL 代码；`AssistantMessageComponent.updateContent` patch 吸收 thinking；`ToolExecutionComponent.prototype.render` 改图片。
- 分组边界用"用户消息 / custom 消息 / 非空 assistant 文本"，不用 turn 计数（一个 user turn 内可能有多次工具循环）。

**schovest —— 配置模型**

- 学：`count_only | lines | default` 三态；子工具级联（参数里的 `tool`/`action` → `mcp:search`）；`mcp__server:tool` 键；按工具开关。
- 不学：把 `⚡ read(3)` 注入 assistant 文本再在 `context` 里剥离；patch `Container.prototype` 做分组；GPL 代码。
- 配置改为"策略表 + 精确工具名 > kind > default"的优先级。

**MasuRii —— 预览与 diff**

- 学：输出模式分级（hidden/summary/count/preview）；preset 思路；diff 的 split/unified 自适应、窄窗裁剪、pending edit/write 投影（v0.4 再评估）。
- 不学：重新注册内置工具（所有权冲突的根源）；用户消息原型 patch；peer 只到 0.80 的老架构。

**estebanforge —— 卡片交互**

- 学：两行卡片的第二行格式（`→ 8 lines • Ctrl+O to expand`）；bash 保留原生 `$` 头 + spinner；错误折叠成 `→ failed: <首行>`；子会话按名字重建渲染器。
- 不学：依附加载的 dialogs 依赖（第一版不引入 UI 依赖）。

**xzzpig —— bash 体验**

- 学：运行中显示**最后 N 行**（tail），结束后折叠为行数；多行命令折叠为一行（展开还原）。
- 不学：16k 行的复杂度；`getToolPresentation` 这类对外 provider（不是第一版需求）。

**zhcsyncer —— 只参考信息密度，不采用 intent**

- 参考：Run 账本把"同一 request 的多次调用"聚合成一条的叙事方式；展开后 Args/Result/Metadata 的分层。
- 不采用：`displaySummary` 意图字段——它要改工具 schema、重新注册工具，**触碰真实调用定义**，和本项目的 render-only 原则冲突。
- 不采用：`aggregate` 账本（要 patch `InteractiveMode`，v1 之前不碰）。
- 我们的折叠标题只从**已有参数和结果**里推导（命令 → "Run tests"、路径 → "Read auth.ts"），不向模型要任何新字段。

**pi-tidy-ui —— 只做参考**

- 学：信息层级（read 紧、bash 中、edit/write 重）；"只保留最近 N 个写/编辑卡"的注意力策略；cache 图的可视化表达。
- 不学：劫持 `Container`/`TruncatedText`、下载 Rust 二进制、改终端默认色。

---

## 4. 能力矩阵与版本

优先级：P0 = 第一个对外版本（v0.2）必须；P1 = v0.3 前；P2 = v0.5 之后再评估。

| 能力 | 优先级 | 版本 | 说明 |
|---|---|---|---|
| 两行折叠（标题 + 预览） | P0 | 0.1 | 所有工具默认 |
| 展开恢复原生渲染 | P0 | 0.1 | 语法高亮/diff/图片不丢 |
| 错误行始终可见 | P0 | 0.1 | `Error:` / `failed:` |
| 耗时显示 | P0 | 0.1 | 用宿主 `durationMs`，运行中本地计时 |
| `outputPad` / 背景色 | P0 | 0.1 | self shell 自己负责 |
| 自定义工具兜底 | P0 | 0.1 | 无 renderer 时用参数摘要；含 pi-tiny-better-edit 的 read/edit |
| 按工具策略配置 | P1 | 0.3 | JSON + `/compact-tools`（v0.3.0 已实现） |
| 配置热重载 | P1 | 0.3 | 命令触发，不重启（v0.3.0 已实现） |
| 连续调用分组（head-only） | P0 | 0.2 | 默认开启；read/grep/find/ls，≥2 个才成组（已实现） |
| read/grep/find/ls 计数摘要 | P1 | 0.3 | `read 3 files` 类 |
| bash 状态行 / 可选 tail 预览 | P1 | 0.4 | 成功 1 行；失败 2 行；tail 需显式 preview |
| edit 增删行数 / write 大小 | P1 | 0.4 | 从参数/结果计算 |
| 窄终端裁剪 | P1 | 0.4 | 40 列不溢出 |
| 主题/preset | P2 | 0.5 | quiet/balanced/verbose |

### 4.1 明确不做：任何触碰真实调用的能力

本项目的边界只有一条：**只改工具行怎么画，不改工具怎么被调用。**

以下能力全部不做，即使它们能提升可读性：

| 不做的事 | 为什么 |
|---|---|
| 给工具 `parameters` 加字段（如 `displaySummary`） | 会改模型看到的工具定义，每个请求都多 token，还会和严格 schema/其它扩展冲突 |
| 重新注册内置工具以挂渲染器 | 会和真正接管该工具的扩展抢所有权，也是 MasuRii 系所有冲突的根源 |
| 在 `prepareArguments` 里改写/剥离参数 | 已经越过渲染层，进入调用链 |
| 往 assistant 消息里注入展示文本 | 改的是会话数据，不是显示；还要在 `context` 里二次剥离 |
| 改工具执行结果、图片、文件预览内容 | 结果必须原样；折叠只决定"显示多少"，不决定"是什么" |

替代方案：**推断式摘要**。只从已有参数和结果里推导标题，例如：

- `bash pnpm test` → `Run tests`
- `read src/auth.ts` → `Read auth.ts`
- `edit` 的 `+12 -3` → 从参数里的 oldText/newText 算
- `grep` 的命中行数 → 从结果文本数

零 schema 改动、零额外 token、不依赖模型配合；代价是偶尔猜得不准，但展开就能看到原始调用，信息不会丢。

### 4.2 第三方工具兼容：以 pi-tiny-better-edit 为验收样本

`pi-tiny-better-edit` 用 `pi.registerTool` 接管了 `read` / `edit` 两个名字，但**没有提供 `renderCall/renderResult`**。这是最典型的"第三方工具接管内置名"场景，必须支持，否则折叠层只能拿到 Pi 的通用兜底。

实测（Pi 1.10.0，78 列，探针 `scripts/probe-tool.mjs`）：

| 场景 | 原生（无 renderer） | nicknisi 包装后 | 期望 |
|---|---|---|---|
| edit 运行中 | 5 行，原始 JSON 参数 | 2 行，只有 `▸ edit src/auth.ts` | 标题带 `1 edit`，知道在改什么 |
| edit 成功 | 9 行，全文 diff | 3 行，预览是 `edited … (-1 +1)`，变更行被藏 | 标题 `+1 -1`，最多两行 `-` / `+` |
| edit 展开 | 9 行，无颜色 | 8 行，无颜色 | 彩色 diff，保留原始文本 |
| read 成功 | 8 行，原始 JSON + 内容 | 3 行，预览 `lines 1-40 of 120` | 可接受，标题可补 `1-40/120` |

**根因**：nicknisi 的预览取"原渲染器输出的第一行"。工具没有 renderer 时，第一行是 `edited …` 这种回执头，真正有用的 `+/-` 行在第二行之后；标题也只有工具名和路径。

**支持方式（仍然是 render-only）**：

1. **标题从参数推导**：`path` 取 basename；`edits` 是数组就显示 `N edits`；`offset`/`limit` 显示行范围。
2. **统计优先读 `details`**：`details.added` / `details.removed` 直接可用（tiny-edit 和内置 edit 都给），不要只依赖 `oldText/newText`。
3. **预览跳过回执头**：如果结果首行与标题重复（`edited <path> (...)`、`<path> · lines ...`），跳到下一条有意义的内容；edit 类优先取第一条 `+` / `-` 行。
4. **展开时没有 base renderer**：用轻量 diff 着色（`+` 绿、`-` 红、`@@` muted）渲染原始文本，不伪造内容。
5. **不按包名写死**：用 schema 签名识别同类工具（`edits[].from` 且没有 `oldText` → anchor edit；`anchors` 参数 → hashline read），这样 `pi-hashline-edit` 等同类工具也能受益。
6. 如果 tiny-edit 以后自己加了 renderer，包装层会自动用上（`innerContext` 已处理 `lastComponent`），不需要改 compact。

**v0.1 验收**：把 tiny-edit 的 `edit` / `read` 加入探针 fixture，折叠行数 ≤3、标题含 `+N -M` 或行范围、预览含实际变更行、展开可见完整 diff。

---

## 5. 架构

### 5.1 数据流

```
pi.registerToolRenderer
        │
        ├─ resolvePolicy(toolName, args)  ← config + 内置 kind
        │
        ├─ renderCall(args, theme, ctx)
        │     ├─ hidden?  → 0 行
        │     ├─ group 非 head? → 0 行
        │     └─ TitleLine（▸ 标题 + 状态点 + 耗时）
        │
        └─ renderResult(result, opts, theme, ctx)
              ├─ expanded → NativeFrame(base)   // 原生壳 + 原渲染器
              ├─ 运行中   → RunningLine（状态 / 耗时）
              ├─ 失败     → ErrorLine（首行错误）
              └─ 完成     → PreviewLine（摘要 + 展开提示）
```

### 5.2 模块划分

| 文件 | 职责 | 约行数 |
|---|---|---|
| `src/index.ts` | 注册 resolver、生命周期、命令 | 120 |
| `src/policy.ts` | 策略类型、默认值、优先级解析 | 120 |
| `src/config.ts` | 读取/校验/保存配置，`/compact-tools` | 180 |
| `src/history.ts` | 历史 session entry → 分组计划 | 120 |
| `src/state.ts` | 行状态、计时器、invalidate 注册表 | 140 |
| `src/render/line.ts` | `TitleLine` / `PreviewLine` / 宽度缓存 | 160 |
| `src/render/frame.ts` | 展开时复刻 Pi 默认壳 | 90 |
| `src/render/summarize.ts` | 按工具类型的摘要函数 | 220 |
| `src/render/group.ts` | 分组注册表、head 判定、卡片 | 260 |
| `src/render/diff.ts` | diff 统计（v0.4） | 150 |

总计约 1.2k～1.5k 行，控制在 saifymatteo 与 nedleeds 之间。

### 5.3 目录结构（目标）

```
pi-compact-tools/
├─ src/
│  ├─ index.ts
│  ├─ policy.ts
│  ├─ config.ts
│  ├─ config-page.ts
│  ├─ history.ts
│  ├─ state.ts
│  └─ render/
│     ├─ line.ts
│     ├─ frame.ts
│     ├─ summarize.ts
│     ├─ group.ts
│     └─ diff.ts
├─ tests/
│  ├─ render.test.mjs
│  ├─ policy.test.mjs
│  └─ fixtures/
├─ scripts/
│  ├─ setup-lab.ps1
│  └─ probe-render.mjs
├─ docs/
│  ├─ project-plan.zh-CN.md
│  └─ pi-compact-tools-comparison.zh-CN.md
├─ package.json
├─ tsconfig.json
└─ README.md
```

---

## 6. 关键实现约束（源码踩坑清单）

1. **self shell 自己负责背景和缩进**：宿主只对 `Box` 设置 `bgFn/paddingX`，`selfRenderContainer` 是 `Container`，不会帮你；每行要 `theme.bg(pending/success/error, text)` 并补满宽度。
2. **每行前有一个宿主空行**：`ToolExecutionComponent` 构造时 `addChild(new Spacer(1))`，`render()` 又推一个 `""`；折叠行的"两行"实际是"空行 + 2 行"，不要试图再省。
3. **`state.hasResult`**：`renderCall` 先执行，没有结果时不要画底部空行，否则展开态会多一行。
4. **`lastComponent` 必须解包**：把内部组件传给 base renderer，不能把包装组件传回去（内置 bash 会 `setText` 复用）。
5. **0 行 = 整行消失**：只在 `renderShell:"self"` 成立；用于分组隐藏和 `hidden` 模式。
6. **base renderer 必须 try/catch**：第三方 renderer 可能抛错；失败时回退纯文本，保留展开。
7. **预览限幅**：只读结果前 64KB；不要对整段 `JSON.parse`；多行结果只取第一行 + `…`。
8. **缓存键**：`width + args 引用 + result.content 引用 + isPartial + expanded + outputPad + theme 版本`；否则每帧重排。
9. **`keyText("app.tools.expand")`**：Pi 1.5+ 提供，旧版回退 `ctrl+o`；不要硬编码。
10. **不碰全局展开状态**：不要调 `setToolsExpanded(false)`；只让自己的行默认折叠。

---

## 7. 配置设计

路径：`getAgentDir()/extensions/pi-compact-tools/config.json`（自动尊重 `PI_CODING_AGENT_DIR`）。

```json
{
  "language": "zh-CN",
  "default": { "mode": "preview", "showDuration": false },
  "tools": {
    "read":  { "mode": "compact" },
    "bash":  { "mode": "compact" },
    "powershell": { "mode": "compact" },
    "grep":  { "mode": "compact" },
    "find":  { "mode": "compact" },
    "ls":    { "mode": "compact" },
    "edit":  { "mode": "diff" },
    "write": { "mode": "compact" }
  },
  "grouping": { "enabled": true, "kinds": ["read", "grep", "find", "ls"] },
  "previewMaxChars": 65536
}
```

`mode` 取值：

- `compact`：标题一行，带工具自带的统计，无结果预览；
- `preview`：标题 + 1 行预览；
- `diff`：标题 + 最多 2 行改动（第一个变更块的 `-` / `+`）；仅 edit 生效，其他工具等价于 preview；
- `native`：完全交给原渲染器。

旧配置的 `line` / `count` / `stat` 仍兼容，解析时规范化为 `compact`；`generic` 规范化为 `preview`。

优先级：**精确工具名 > 子工具键（`mcp:search`）> 内置 kind > `default`**。

命令：

```
/compact-tools            打开交互式配置页
/compact-tools config     同上
/compact-tools show       显示当前策略摘要
/compact-tools reload     重新读取配置并重绘
/compact-tools preset quiet|balanced|verbose
/compact-tools group on|off
```

v0.3.0 实现 `show / reload / group / preset` 和 `ctx.ui.custom` 配置页；配置页修改会写入 `config.json`。`set` 放后续版本。

---

## 8. 分组设计（v0.3）

**目标**：同一段连续读取/搜索（read/grep/find/ls）折叠成一行，例如：

```
▸ Explored 3 files, searched 2 patterns        (click to expand)
```

展开后：

```
▾ Explored 3 files, searched 2 patterns
  ✓ read src/index.ts
  ✓ read src/policy.ts
  ✓ grep "registerToolRenderer" src/
```

**实现**：

1. **分组注册表**（事件驱动，不遍历 TUI）：
   - `session_start` / `session_tree`：从 `ctx.sessionManager.buildContextEntries()` 生成历史计划并 seed；`/reload` 重绑已渲染成员；
   - `message_update`：跟踪流式 assistant 文本，遇到非空文本就封口；
   - `tool_execution_start`：把 `toolCallId` 加入当前组，第一个为 head；
   - `tool_execution_end`：标记完成，`invalidate` head（`queueMicrotask` 合并多次刷新）。
2. **边界**：用户消息、custom 消息、非空 assistant 文本、`turn_start` 之外的显式分隔。toolResult 和 thinking 不切组。
3. **渲染**：head 画整张卡（标题 + 成员行）；非 head 返回 0 行。成员行保留自己的状态和展开按钮。
4. **展开**：卡片本地 `open` 状态 + `handleMouse`；`Ctrl+O` 仍然全局展开（宿主行为）。
5. **失败**：任何成员失败，head 标题显示 `1 failed`，并强制显示该成员一行错误；不因折叠而隐藏。
6. **限制**：成员数是"已发生"的，标题计数会随后续调用增长；用 `invalidate` 增量刷新，不预知未来。

**不做的**：不画大边框（省两列），不做嵌套组，不做跨 user turn 合并。

---

## 9. 性能预算

| 指标 | 目标 | 验证方式 |
|---|---|---|
| 单行折叠渲染 | < 0.5 ms（78 列，普通结果） | `probe` 循环 1000 次计时 |
| 64KB 结果首帧 | < 2 ms | 探针 fixture |
| 每帧分配 | 不重复 split 全文 | 代码审查 + `--prof` |
| 内存 | 每行状态 < 1KB，不保留完整 result 副本 | 检查 state 字段 |
| 分组刷新 | 每个 tool_end 最多一次 head invalidate | 计数器 |

---

## 10. 测试策略

1. **无头渲染探针**（已有）：`scripts/probe-render.mjs` 加载扩展、捕获 resolver、用宿主 `ToolExecutionComponent` 真渲染；`scripts/probe-tool.mjs` 针对 `registerTool` 注册的工具，可对比原生与包装后的行。
2. **快照测试**：`tests/compact.test.mjs` 用 `node:test` 断言每种场景的行数组（running/success/error/multiline/image/custom/expanded/narrow），并用 `tests/util.test.mjs`、`tests/summarize.test.mjs` 覆盖底层边界。
3. **策略测试**：`resolvePolicy` 的优先级、非法配置回退、子工具键。
4. **分组测试**：0/1/2/5 个成员的组头行数、失败聚合、用户消息/assistant 文本/bash 切组、恢复会话重建、Ctrl+O 展开全部成员标题、超长成员截断与点击展开、图片结果不进组。
5. **兼容矩阵**：Pi `>=1.10.0`（CI 安装 npm `@latest`）；Node 22.19+。
6. **隔离**：所有测试在 `.pi-lab`，`PI_CODING_AGENT_DIR` 指向 `.pi-lab/agent`，不读写 `~/.pi`。
7. **回归门槛**：任何改动必须让 `probe` 的 6 个场景行数不变或快照更新有说明。

---

## 11. 路线图

| 阶段 | 内容 | 验收 |
|---|---|---|
| **M0（本次）** | git 仓库、README、规划、对比文档、隔离实验室、探针 | `git log` 有一次初始提交；`pi list` 在实验室内为空；探针可跑 |
| **v0.1 两行** | resolver 包装、Line/Frame、错误/耗时、无 renderer 工具兜底、快照测试 | 6 个场景通过；tiny-edit 的 edit/read 折叠 ≤3 行；展开输出与 base 一致；不改会话/上下文 |
| **v0.2 分组** | 事件驱动分组（默认开启）、head-only 组卡、失败/图片/边界处理、无头探针与分组测试 | 连续 5 个成员占 1 行；展开后 5 个成员标题可见；超长成员可点击展开全文；用户消息/文本/bash 切组；图片 detach；40 列可用 |
| **v0.3 配置与历史** | v0.3.0 配置加载、策略优先级、`/compact-tools show/reload/group/preset`；历史会话恢复的分组重建已实现 | 改配置后 `reload` 立即生效；非法 JSON 有警告并回退；恢复会话分组正确 |
| **v0.3 摘要** | read/grep/find/ls 计数摘要、失败聚合、组头文案打磨 | 组头能看出读了多少文件、搜了多少模式、是否有失败 |
| **v0.4 预览** | bash 成功 1 行 / 失败 2 行、edit/write 统计、窄终端、图片计数 | 40 列不溢出；bash 不再被末行输出撑高 |
| **v0.5 打磨** | preset 主题、图片计数、窄终端与展开态细节；v0.5.1/0.5.2 修复 live 分组与整组重绘 | 不新增任何工具定义改动；视觉一致性与窄窗可用性 |
| **v0.6 工程加固** | 只兼容最新 Pi（`>=1.10.0`）、CI 安装 npm `@latest`、Ubuntu + Windows、补齐 powershell/write/路径/CJK/light theme 测试、组头目标摘要、shell 中间截断、CHANGELOG、README 演示；v0.6.1 修复路径 ANSI/控制字符污染 | `npm run check` 通过；CI 两个 runner 均绿；README 有 before/after 图 |
| **v0.7 信息完整性** | `grep` / `find` 搜索范围、`grep` / `find` / `ls` 的 limit / truncation 标记、组头 running 状态与宽度分档 | 截断不再伪装成完整结果；live 组能看出剩余成员；历史 closed 组不误报 running |
| **v1.0 发布** | 已提前完成 npm 发布链路、GitHub Releases、CHANGELOG 和 CI；剩余是稳定 API 与 1.0 语义 | `pi install npm:@moonqianqiu/pi-compact-tools` 可用；发布流程可重复 |

---

## 12. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| Pi 升级改 `ToolRenderContext` 字段 | 渲染异常 | 只读文档化字段；对 `durationMs/keyText/outputPad` 做可选回退 |
| 与其它 renderer 扩展叠加 | 行数错乱 | 不抢所有权；只包装 `next()`；文档注明"不要与分组类插件同装" |
| 分组依赖私有行为（0 行隐藏） | 升级失效 | 0 行隐藏是 `renderShell:"self"` 的公开语义；加集成测试 |
| 性能退化 | 每帧卡顿 | 缓存 + 64KB 限幅 + 基准测试 |
| 许可证污染 | 项目被迫开源 | 不复制 AGPL/GPL 代码；只学思路；MIT 代码保留声明 |
| 功能越界（intent / 重注册 / 改参数） | 从渲染插件变成调用链插件，冲突与升级风险陡增 | 写进非目标与 §4.1；代码评审时以此为一票否决 |
| npm 名称冲突 | 无法发布 | 使用 scope：`@moonqianqiu/pi-compact-tools`（可改） |

---

## 13. 发布与命名

- 仓库名：`pi-compact-tools`。
- npm 包名：`@moonqianqiu/pi-compact-tools`（`pi-compact-tools` 已被 nedleeds 占用，必须加 scope；scope 可在发布前调整）。
- `package.json` 关键字段：

```json
{
  "name": "@moonqianqiu/pi-compact-tools",
  "version": "0.7.0",
  "type": "module",
  "license": "MPL-2.0",
  "peerDependencies": {
    "@earendil-works/pi-coding-agent": ">=1.10.0",
    "@earendil-works/pi-tui": ">=1.10.0"
  },
  "pi": { "extensions": ["./dist/index.js"] }
}
```

- 版本策略：0.x 期间 minor 可破坏；1.0 后遵循 semver。
- CHANGELOG 按 Keep a Changelog。

---

## 14. 下一步（按顺序）

1. 保持 `main` 的 CI 双 runner（Ubuntu + Windows）全绿；每次测试前安装 npm 上最新的 Pi。
2. 维护 `CHANGELOG.md` 与 GitHub Release notes，发布前确认 tag、版本号、peer `>=1.10.0` 一致。
3. Pi 上游出现新版本时先跑 CI 最新版；若 API 变化，只修最新版兼容，不为旧版本加回退。
4. 真实 TUI 验收清单已通过；后续改动仍至少手动覆盖连续 5 个 read、`/reload`、图片 detach、40 列和 PowerShell。
5. 只有出现明确需求时再扩展功能；默认不重开 bash 分组、todo 合并、二级全员折叠等已拒绝方案。
