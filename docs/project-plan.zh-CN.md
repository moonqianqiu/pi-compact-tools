# pi-compact-tools 项目规划

> 版本：M0（2026-12-11）
> 关联文档：[九个插件的对比与实现剖析](pi-compact-tools-comparison.zh-CN.md)
> 结论先行：做一个 **1k～2k 行、只读公开 API、按工具策略、分组可选** 的中间方案，填补"nicknisi 太素 / nedleeds 太重 / saifymatteo 许可证不友好"之间的空位。

---

## 1. 项目定义

**一句话**：Pi 的工具行渲染扩展——默认两行、按工具策略、按需分组、展开即原生。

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
| 2 | **Public API only** | 只用 `registerToolRenderer`、`registerCommand`、`on(...)` | tidy-ui / nedleeds patch `Container.prototype` |
| 3 | **渐进披露** | 折叠时一行信息，展开时完整原生 | 一上来就画大卡片 |
| 4 | **按工具策略** | read / bash / grep / edit 各有最合适的形态 | nicknisi 一刀切两行 |
| 5 | **默认安静** | 分组、意图、账本都默认关闭，按需开启 | zhcsyncer 默认 aggregate |
| 6 | **错误永远可见** | 失败至少显示一行，且不被分组吞掉 | 纯 `hidden` 模式 |
| 7 | **失败可回退** | 自带渲染器抛错时回退纯文本，展开仍可用 | 直接让异常冒泡 |
| 8 | **可测试** | 渲染逻辑与 TUI 解耦，无头可跑 | 只能靠肉眼在终端里看 |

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
| `@zhcsyncer/pi-tool-display-intent` | 重新注册工具 + 深 patch | 16,040 | ✓（账本） | ✓ | ✓ | 有（schema） | MIT | **可选 intent**，默认关闭 |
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

**zhcsyncer —— 可选意图**

- 学：`displaySummary` 由当前模型在工具调用里顺便写出，不需要第二次推理；`prepareArguments` 剥离后再执行。
- 不学：默认给所有工具加必填字段；`aggregate` 账本（要 patch `InteractiveMode`，v1 之前不碰）。
- 我们的 intent 是 **opt-in + 白名单工具**，文档明确 token 成本。

**pi-tidy-ui —— 只做参考**

- 学：信息层级（read 紧、bash 中、edit/write 重）；"只保留最近 N 个写/编辑卡"的注意力策略；cache 图的可视化表达。
- 不学：劫持 `Container`/`TruncatedText`、下载 Rust 二进制、改终端默认色。

---

## 4. 能力矩阵与版本

优先级：P0 = v0.1 必须；P1 = v0.3 前；P2 = v0.5 之后再评估。

| 能力 | 优先级 | 版本 | 说明 |
|---|---|---|---|
| 两行折叠（标题 + 预览） | P0 | 0.1 | 所有工具默认 |
| 展开恢复原生渲染 | P0 | 0.1 | 语法高亮/diff/图片不丢 |
| 错误行始终可见 | P0 | 0.1 | `Error:` / `failed:` |
| 耗时显示 | P0 | 0.1 | 用宿主 `durationMs`，运行中本地计时 |
| `outputPad` / 背景色 | P0 | 0.1 | self shell 自己负责 |
| 自定义工具兜底 | P0 | 0.1 | 无 renderer 时用参数摘要 |
| 按工具策略配置 | P1 | 0.2 | JSON + `/compact-tools` |
| 配置热重载 | P1 | 0.2 | 命令触发，不重启 |
| 连续调用分组（head-only） | P1 | 0.3 | 默认关闭 |
| read/grep/find/ls 计数摘要 | P1 | 0.3 | `read 3 files` 类 |
| bash 运行中 tail 预览 | P1 | 0.4 | 最后 N 行 |
| edit 增删行数 / write 大小 | P1 | 0.4 | 从参数/结果计算 |
| 窄终端裁剪 | P1 | 0.4 | 40 列不溢出 |
| 可选 intent（displaySummary） | P2 | 0.5 | 默认关闭，白名单 |
| 主题/preset | P2 | 0.5 | quiet/balanced/verbose |
| aggregate 账本 | P2 | 不承诺 | 需要深 patch，单独评估 |

### 4.1 什么是「可选 intent」

指**由模型在工具调用里顺带写一句面向人的意图**，显示在折叠行上，例如：

```
▸ 正在验证 auth 改动：跑 API 测试
   $ pnpm --filter @app/api test -- --runInBand
```

机制（zhcsyncer 的做法）：

1. 给白名单工具的 `parameters` 加一个必填字符串字段（`displaySummary`），描述写成"用一句现在进行时说明这次调用要做什么"；
2. 模型正常发起工具调用时顺便产出这句话，**不需要第二次推理**；
3. `prepareArguments` 先取出该字段、剥离后再交给 `execute`，所以工具本身看不到它；
4. `renderCall` 用剥离后的参数渲染，避免把字段当普通参数显示；展开时仍展示原始命令，保证可核对。

它解决的是"`bash pnpm --filter @app/api test -- --runInBand` 这行字看不出意图"的问题。默认的**推断式摘要**（命令 → "Run tests"、路径 → "Read auth.ts"）零成本但只能猜；intent 是模型自己声明的，准确率高，但有三类代价：

| 代价 | 说明 |
|---|---|
| 模型输入变化 | 工具 schema 每个请求都会带，多一个字段就多一份 token；prompt cache 能缓解、不能消除 |
| 兼容性 | 必填字段会被严格 schema 校验、参数审计、其它重注册工具的扩展挑刺；可选字段又会被模型经常省略 |
| 架构冲突 | `registerToolRenderer` 改不了 schema，**必须重新注册白名单工具**——这违反本项目的"不重新注册工具"原则 |

因此本项目的处理是：

- **默认关闭**，只在 `intent.tools` 白名单里生效；
- 只对 bash/read/grep 这类"意图价值高、schema 简单"的工具开放；
- 实现隔离在 `src/intent.ts`，并在文档里明确它会重新注册工具、与工具所有权检测共用一套逻辑；
- 如果到 v0.5 评估后认为收益不抵复杂度，就**只保留推断式摘要，砍掉 intent**——核心包的 render-only 属性优先级更高。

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
              ├─ 运行中   → RunningLine（tail 预览）
              ├─ 失败     → ErrorLine（首行错误）
              └─ 完成     → PreviewLine（摘要 + 展开提示）
```

### 5.2 模块划分

| 文件 | 职责 | 约行数 |
|---|---|---|
| `src/index.ts` | 注册 resolver、生命周期、命令 | 120 |
| `src/policy.ts` | 策略类型、默认值、优先级解析 | 120 |
| `src/config.ts` | 读取/校验/保存配置，`/compact-tools` | 180 |
| `src/state.ts` | 行状态、计时器、invalidate 注册表 | 140 |
| `src/render/line.ts` | `TitleLine` / `PreviewLine` / 宽度缓存 | 160 |
| `src/render/frame.ts` | 展开时复刻 Pi 默认壳 | 90 |
| `src/render/summarize.ts` | 按工具类型的摘要函数 | 220 |
| `src/render/group.ts` | 分组注册表、head 判定、卡片 | 260 |
| `src/render/diff.ts` | diff 统计（v0.4） | 150 |
| `src/intent.ts` | 可选 displaySummary（v0.5） | 120 |

总计约 1.2k～1.6k 行，控制在 saifymatteo 与 nedleeds 之间。

### 5.3 目录结构（目标）

```
pi-compact-tools/
├─ src/
│  ├─ index.ts
│  ├─ policy.ts
│  ├─ config.ts
│  ├─ state.ts
│  ├─ intent.ts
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
  "default": { "mode": "line", "showDuration": false },
  "tools": {
    "read":  { "mode": "line" },
    "bash":  { "mode": "preview", "previewLines": 2, "showDuration": true },
    "grep":  { "mode": "count" },
    "find":  { "mode": "count" },
    "ls":    { "mode": "count" },
    "edit":  { "mode": "stat" },
    "write": { "mode": "stat" }
  },
  "grouping": { "enabled": false, "kinds": ["read", "grep", "find", "ls"] },
  "previewMaxChars": 65536
}
```

`mode` 取值：

- `line`：标题一行，无结果预览；
- `preview`：标题 + 前 N 行结果；
- `count`：标题 + 数量（`3 files`、`12 matches`）；
- `stat`：标题 + 变更统计（`+12 -3`、`1.2 KB`）;
- `hidden`：完全隐藏（错误时强制显示一行）；
- `native`：完全交给原渲染器。

优先级：**精确工具名 > 子工具键（`mcp:search`）> 内置 kind > `default`**。

命令：

```
/compact-tools            显示当前策略摘要
/compact-tools show       同上
/compact-tools reload     重新读取配置并重绘
/compact-tools preset quiet|balanced|verbose
/compact-tools set bash preview 2
/compact-tools group on|off
```

v0.2 只实现 `show / reload / preset`；`set` 放 v0.3。

---

## 8. 分组设计（v0.3）

**目标**：同一段连续探索（read/grep/find/ls）折叠成一行，例如：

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
   - `session_start`：从 `ctx.sessionManager.getBranch()` 重建历史分组；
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

1. **无头渲染探针**（已有）：`scripts/probe-render.mjs` 加载扩展、捕获 resolver、用宿主 `ToolExecutionComponent` 真渲染。
2. **快照测试**：`tests/render.test.mjs` 用 `node:test` 断言每种场景的行数组（running/success/error/multiline/image/custom/expanded/narrow）。
3. **策略测试**：`resolvePolicy` 的优先级、非法配置回退、子工具键。
4. **兼容矩阵**：Pi 1.5.x（最低）与 1.9.x（当前）；Node 22.19+。
5. **隔离**：所有测试在 `.pi-lab`，`PI_CODING_AGENT_DIR` 指向 `.pi-lab/agent`，不读写 `~/.pi`。
6. **回归门槛**：任何改动必须让 `probe` 的 6 个场景行数不变或快照更新有说明。

---

## 11. 路线图

| 阶段 | 内容 | 验收 |
|---|---|---|
| **M0（本次）** | git 仓库、README、规划、对比文档、隔离实验室、探针 | `git log` 有一次初始提交；`pi list` 在实验室内为空；探针可跑 |
| **v0.1 两行** | resolver 包装、Line/Frame、错误/耗时、兜底、快照测试 | 5 个场景通过；展开输出与 base 一致；不改会话/上下文 |
| **v0.2 可控** | 配置加载、策略优先级、`/compact-tools show/reload/preset` | 改配置后 `reload` 立即生效；非法 JSON 有警告并回退 |
| **v0.3 分组** | 事件驱动分组、head 卡片、计数摘要、失败聚合 | 连续 5 个 read 占 1 行；展开逐个可见；用户消息切组 |
| **v0.4 预览** | bash tail、edit/write 统计、窄终端、图片计数 | 40 列不溢出；长输出不撑屏 |
| **v0.5 可选** | intent 白名单、preset 主题 | 默认关闭；开启后 schema 变化有测试 |
| **v1.0 发布** | package.json、LICENSE、CHANGELOG、CI、npm 发布 | `pi install npm:@scope/pi-compact-tools` 可用 |

---

## 12. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| Pi 升级改 `ToolRenderContext` 字段 | 渲染异常 | 只读文档化字段；对 `durationMs/keyText/outputPad` 做可选回退 |
| 与其它 renderer 扩展叠加 | 行数错乱 | 不抢所有权；只包装 `next()`；文档注明"不要与分组类插件同装" |
| 分组依赖私有行为（0 行隐藏） | 升级失效 | 0 行隐藏是 `renderShell:"self"` 的公开语义；加集成测试 |
| 性能退化 | 每帧卡顿 | 缓存 + 64KB 限幅 + 基准测试 |
| 许可证污染 | 项目被迫开源 | 不复制 AGPL/GPL 代码；只学思路；MIT 代码保留声明 |
| npm 名称冲突 | 无法发布 | 使用 scope：`@moonqianqiu/pi-compact-tools`（可改） |

---

## 13. 发布与命名

- 仓库名：`pi-compact-tools`。
- npm 包名：`@moonqianqiu/pi-compact-tools`（`pi-compact-tools` 已被 nedleeds 占用，必须加 scope；scope 可在发布前调整）。
- `package.json` 关键字段：

```json
{
  "name": "@moonqianqiu/pi-compact-tools",
  "version": "0.1.0",
  "type": "module",
  "license": "MIT",
  "peerDependencies": {
    "@earendil-works/pi-coding-agent": ">=1.5.0",
    "@earendil-works/pi-tui": "*"
  },
  "pi": { "extensions": ["./src/index.ts"] }
}
```

- 版本策略：0.x 期间 minor 可破坏；1.0 后遵循 semver。
- CHANGELOG 按 Keep a Changelog。

---

## 14. 下一步（按顺序）

1. `npm init` + `tsconfig` + 最小 `src/index.ts`（两行渲染，不含配置）。
2. 把探针改成快照测试（`tests/render.test.mjs`）。
3. 实现 `policy.ts` 默认表（先硬编码，不读文件）。
4. v0.1 验收：6 场景 + 展开一致性。
5. 再开 v0.2 配置。

> 原则：每个版本只加一层能力，每一层都能被探针验证；不提前为 v0.5 的 aggregate 设计架构。
