# pi-compact-tools

[![npm version](https://img.shields.io/npm/v/@moonqianqiu/pi-compact-tools.svg)](https://www.npmjs.com/package/@moonqianqiu/pi-compact-tools)
[![CI](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MPL--2.0-blue.svg)](LICENSE)

一个只改显示、不改执行的 [Pi](https://pi.dev) 工具行渲染扩展。

默认把工具调用压成 **1 行标题 + 可选 1 行预览**；连续的读取/搜索类调用（`read` / `grep` / `find` / `ls`）会合并成一张组卡。点击或用宿主 `Ctrl+O` 展开后，恢复各工具原本的渲染器（语法高亮、diff、图片都不丢）。

> 当前：v0.7.1 修复 Pi 1.10 `read` 结果无 header 时统计少 1 行、预览从第二行开始的问题，并加入真实 TUI 截图。v0.7.0 增加 `grep` / `find` 搜索范围、结果截断的 `+` / `lines truncated` 标记，以及组头 running 状态；v0.6.1 修复路径目标中的 ANSI/控制字符污染；v0.6.0 只承诺最新 Pi（`>=1.10.0`），CI 在 Ubuntu + Windows 上安装 npm `@latest` 后跑全套测试，并增加组头唯一目标摘要与 shell 中间截断。显示模式仍为 `compact/preview/diff/native`，`edit` 默认显示最多两行 diff；同时保留按工具折叠、连续读取/搜索合并、配置/预设/组开关、交互式配置页（中英文），以及历史会话分组重建和图片前后的重新成组。设计稿见 [design.md](docs/design.md)，路线见 [项目规划](docs/project-plan.zh-CN.md)，待评估项见 [Backlog](docs/backlog.zh-CN.md)，版本记录见 [CHANGELOG](CHANGELOG.md)，九个同类插件的源码级对比见 [对比与实现剖析](docs/pi-compact-tools-comparison.zh-CN.md)，取舍记录见 [决策记录](docs/decisions.md)。

## 效果

连续 5 个探索调用从 5 行变成 1 行组卡；展开后每个成员仍保留原生内容：

![连续读取与搜索的折叠/展开对比](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/group-before-after.svg)

`edit` 的 diff 默认只保留第一个变更块的一行删除和一行新增；不再出现 Pi 原生反色造成的整块红绿背景：

![edit diff 前后对比](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/edit-diff-before-after.svg)

> 两张图是按真实 renderer 输出整理的终端示意，不是伪装成真实会话的截图。

下面四张是真实 TUI 截图：Pi 1.10.0 在云主机 Xvfb + xterm 中运行，隔离的 OpenAI-compatible mock provider 回放工具调用，`Ctrl+O` 展开组卡。不是渲染器拼图，也不是伪造的会话记录。

| 连续 `read` 组展开 | `grep` / `find` / `ls` 搜索范围 |
|---|---|
| ![连续读取组展开](docs/assets/tui/read-sequential.png) | ![搜索范围](docs/assets/tui/search-scope.png) |
| **limit / truncated 标记** | **`grep` 长行截断** |
| ![limit 与截断标记](docs/assets/tui/limits.png) | ![grep 长行截断](docs/assets/tui/grep-lines.png) |

复现方式见 [mock lab](docs/mock-lab.zh-CN.md)。

## 安装

```powershell
pi install npm:@moonqianqiu/pi-compact-tools
```

需要 Pi `>=1.10.0`。

## 发布

npm 包：[@moonqianqiu/pi-compact-tools](https://www.npmjs.com/package/@moonqianqiu/pi-compact-tools)。

首次发布已完成（`0.2.0`，使用 npm token）。之后在 npm 包设置的 **Settings → Trusted Publisher** 中绑定 GitHub 仓库 `moonqianqiu/pi-compact-tools`、workflow `publish.yml`（Environment 留空，勾选 **Allow npm publish**），由 GitHub Actions 通过 OIDC 发布，不再保存长期 token。

发布新版本（版本号必须与 tag 一致）：

```powershell
npm version patch   # 或 minor / major
git push origin main --follow-tags
```

`.github/workflows/publish.yml` 会在 `v*` tag 或手动触发时校验 tag 与 `package.json` 版本、安装 npm 上最新的 Pi、执行 `npm test` 和 `npm publish --access public`；Trusted Publisher 会自动附带 provenance，无需再显式传 `--provenance`。npm 发布成功后，release job 会从 `CHANGELOG.md` 提取当前 tag 的版本段落生成 GitHub Release 正文；同名 Release 已存在时会用最新段落更新。手动触发时需要填写已存在的 tag。

CI 在 Ubuntu 和 Windows 两个 runner 上跑同一套测试，并在测试前安装 npm `@latest` 的 Pi，保证兼容性承诺始终对应当前最新版，而不是锁文件里的旧版本。

## 折叠形态

| 工具 | 折叠内容行 | 说明 |
|---|---:|---|
| `read` | 1 | 标题 + 行号范围 / 总行数 |
| `grep` | 1 | 标题 + 匹配数、文件数；非默认路径显示 `in <path>`；截断计数带 `+` |
| `find` | 1 | 标题 + 文件数；非默认路径显示 `in <path>`；截断计数带 `+` |
| `ls` | 1 | 标题 + 条目数；截断计数带 `+` |
| `write` | 1 | 标题 + 写入行数、字节数 |
| `edit` | 3（纯增/纯删 2） | 标题 + `+N -M`，最多两行 diff：先 `-` 后 `+` |
| `bash` / `powershell` | 1（失败 2） | 标题 + 成功/耗时；失败带退出码和首行错误；输出点开看 |
| 错误 | 2 | 标题 + 首行错误；任何模式都不隐藏 |
| MCP / 无 renderer 工具 | 2 | 标题 + 首行结果；绝不铺开 JSON 参数 |
| 展开 | 原生 | 有 renderer 走 renderer；无 renderer 用轻量文本 / diff 兜底 |

```text
▸ edit pi-lab/demo/notes.md · +1 -1
  -1 not-a-real-regex-content
  +1 edited-by-compact-tools-test
```

搜索类工具在非默认目录下会把范围放进标题，例如 `grep "foo" in src`；默认 cwd、空 `path` 和 `.` 不会额外显示。结果被工具 limit 或 byte truncation 截断时，计数后缀 `+`，`grep` 还会追加 `lines truncated`：

```text
▸ grep "foo" in src · 7+ matches · 3 files · lines truncated
▸ find "*.ts" in packages · 23+ files
```

普通工具行宽度不足 50 列时，标题里的统计会自动隐藏，避免挤压目标名；40 列下不溢出。组头按信息优先级分档：工具计数 ≥60 列，失败/通过/running ≥50 列，唯一目标 ≥70 列，耗时 ≥50 列；40 列只保留 `▸ N calls`。`bash` / `powershell` 成功时折叠三角本身是绿色，统计隐藏也能看出成功。

`bash` / `powershell` 默认不再用最后一行的输出占位置：成功只留标题和状态，失败才多给一行首行错误。想看完整输出，点开这一行即可。超长命令会从中间截断，保留开头的命令名和结尾的路径/参数，不再只剩半截开头。

```text
▸ bash pnpm test · ✓ 1.2s
✗ bash pnpm test · exit 1
  ✗ FAIL src/auth.test.ts: AssertionError
```

## 连续读取/搜索合并

只有**连续**的 `read` / `grep` / `find` / `ls` 会成组，且至少 2 个调用：

```text
▸ 5 calls · read 3 · grep 2 · src/a.ts +4 · 1.4s
▸ 3 calls · read 3 · running…
▸ 4 calls · read 4 · 1 failed · 2 passed · 1 running · src/a.ts +3
```

组头信息按固定顺序拼接：工具计数 → 失败数 → 通过数 → running → 唯一目标 → 耗时。宽度 ≥70 列时，组头会在状态后补一个唯一目标摘要：第一个目标 + 其余唯一目标数（如 `src/a.ts +4`）；只有 1 个唯一目标时直接显示该目标。40 列下只保留 `▸ 5 calls`，不抢空间。

- 单个 `read` 仍是普通的一行，不会为了分组而单独成组。
- 组头只在 live 且组未关闭时显示 running：全部成员还没结果时是 `running…`，只有部分 pending 时是 `N running`。running 期间不显示耗时，组结束后再显示最终耗时；恢复历史会话时，已关闭的组即使没有结果也不显示 running。
- `bash` / `edit` / `write`、用户消息、`custom` 消息/条目、cache-warming 通知、非空 assistant 文本都会切断当前组；`turn_end`、`toolResult` 和 thinking 不切组。
- 有失败时折叠为 2 行，错误不会被吞掉：

```text
▸ 5 calls · read 4 · grep 1 · 1 failed · 4 passed · src/a.ts +4
  ✗ grep "foo" · E_REGEX: invalid pattern
```

- 展开组头会列出每个成员；成员正文默认最多显示 4 行，超长时折成 `… N more lines · click to expand`。点击成员标题或省略行可展开该成员全文，再点标题收起；成员自己不再画行，点组头仍整体展开/收起。
- 图片结果不进入组：宿主会在 renderer 之外追加图片，0 行成员可能漏出图片。检测到图片后，该图片成员单独一行；前面的有效前缀继续成组，后面的成员若仍有连续 ≥2 个则重新成组。
- 组本身不维护“打开”状态，只读取宿主传入的 `ctx.expanded`；`Ctrl+O` 和点击仍由 Pi 的 `ToolExecutionComponent` 处理。

## 恢复历史会话

打开旧会话、恢复分支或 `/tree` 切分支时，Pi 会重新构建整段聊天，而不是重放 `tool_execution_start`。扩展在 `session_start` / `session_tree` 里读取 Pi 实际要渲染的 `sessionManager.buildContextEntries()`，按当前 `grouping.kinds` 和“至少 2 个”的规则算出历史中哪些连续探索调用应该成组，再让现有渲染注册表复用这些成员。

- `resume` / `fork` / 普通启动：在 Pi 画聊天之前 seed，第一个历史成员的首帧就是组卡。
- `/tree`：事件触发时新分支已经装好，随后 Pi 会 `renderInitialMessages()`，所以同样在渲染前 seed。
- `/reload`：Pi 在 `session_start` 之前就重绘了聊天；扩展不重置已画好的组件，而是把历史计划重新绑定到这些成员上，避免重绘后分组丢失。
- 历史中的 `custom` / `custom_message` / `compaction` / `branch_summary` / cache-warming 通知、用户消息、非空 assistant 文本和非分组工具都会切断组；`toolResult` 与 thinking 不切。
- 图片结果沿用 live 规则：图片成员单独一行；前面的有效前缀继续成组，后面的连续成员 ≥2 个时重新成组。
- 历史计划只读会话条目，不执行工具、不读文件、不访问网络；分组仍只影响 renderer 返回几行，不改消息、结果或工具定义。

## 配置

配置文件：`<agentDir>/extensions/pi-compact-tools/config.json`。`agentDir` 默认是 `~/.pi/agent`，也尊重 `PI_CODING_AGENT_DIR` 和 `--agent-dir`。

```json
{
  "language": "zh-CN",
  "default": { "mode": "preview" },
  "tools": {
    "read": { "mode": "compact" },
    "bash": { "mode": "compact" },
    "powershell": { "mode": "compact" },
    "edit": { "mode": "diff" },
    "grep": { "mode": "compact" }
  },
  "grouping": { "enabled": true, "kinds": ["read", "grep", "find", "ls"] },
  "previewMaxChars": 65536
}
```

`mode` 可选：

- `compact`：标题一行，带工具自带的统计，无预览；
- `preview`：标题 + 1 行预览；
- `diff`：标题 + 最多 2 行改动，先 `-` 后 `+`；只对 `edit` 生效，其他工具等价于 `preview`；
- `native`：该工具完全交回原生 renderer，不做折叠。

旧配置里的 `line` / `count` / `stat` 仍可读取，统一规范化为 `compact`；`generic` 规范化为 `preview`，显示效果不变。配置页只展示新的四个模式。

`bash` / `powershell` 默认是 `compact`：成功只显示命令和状态，失败才追加首行错误。想要旧版的“最后一行输出”预览，把对应工具设为 `preview` 即可。

优先级：**精确工具名 > 子工具前缀（如 `mcp`）> 内置工具默认 > `default`**。配置写错不会崩：非法 JSON 或非法字段会回退默认值并给出 warning。

命令：

```text
/compact-tools                 打开交互式配置页
/compact-tools config          同上
/compact-tools show            查看当前配置摘要
/compact-tools reload          重新读取 config.json
/compact-tools group on|off    运行时开关分组
/compact-tools preset quiet|balanced|verbose
```

配置页支持：语言（中文 / English）、预设、连续读取/搜索合并开关、默认密度、预览上限，以及每个工具的密度。`↑/↓` 选择，`PgUp/PgDn` 翻页，`Enter/空格` 切换，`Esc/Ctrl+C` 关闭；修改会立即写入 `config.json`。默认 20 项以内不显示搜索框；缺失的工具 mode 直接显示实际生效值，不再出现 `unset`。保存成功不额外占一行，只有失败时显示错误。

预设只改折叠密度，不改分组开关：

- `quiet`：所有工具 1 行，`edit` 也不显示预览；
- `balanced`：默认按工具密度；`bash` 成功 1 行，`edit` 显示两行 diff；
- `verbose`：除 `edit` 外所有已知工具都带 1 行预览，`edit` 显示两行 diff；`bash` 也显示最后一行输出。

`show`、`group` 和 `preset` 命令仍只改运行时配置；配置页和直接编辑 `config.json` 会持久化。错误行始终可见，不受 preset 影响。

## 不做什么

- 不重新注册工具，不改 schema、参数、`prepareArguments`。
- 不改工具执行、不往 assistant 消息注入展示文本、不改会话记录。
- 不 patch `Container` / `InteractiveMode` / `AssistantMessageComponent`。
- 不接管 `Ctrl+O`。展开状态只读宿主传入的 `ctx.expanded`，点击仍由 Pi 的 `ToolExecutionComponent` 处理。

## 设计约束

- **Render-only**：只通过公开的 `pi.registerToolRenderer()` 包装 `next()`。
- **单一事实来源**：折叠行不缓存结果，每次 `render(width)` 读取共享的 `RowState`；`renderResult` 先记录状态，宿主随后渲染时标题统计立即更新。
- **展开无损**：内置 `edit` 是 `renderShell: "self"`，展开时直接复用它的原生组件，避免二次包框；只把 diff 变更词的终端反色改成加粗，保留红色/绿色前景，避免红绿背景块影响阅读。默认 shell 的工具用 `Frame` 复刻 Pi 的 `contentBox` 上下留白与背景。
- **无 renderer 兜底**：第三方工具（如 `pi-tiny-better-edit` 的 `read` / `edit`）只显示标题、统计和一行结果，不把参数 JSON 当正文。
- **分组也是 render-only**：分组只决定哪些 `ToolExecutionComponent` 的 renderer 返回 0 行；不改变工具调用、工具定义或消息内容。

## 开发

仓库内的 `.pi-lab/` 是隔离实验室：独立 `PI_CODING_AGENT_DIR`，不会读写系统 `~/.pi`。

```powershell
npm install
npm run build
npm test

# 无头探针：加载构建产物，打印真实行输出
cd .pi-lab
node ..\scripts\probe-builtins.mjs ..\dist\index.js
node ..\scripts\probe-group.mjs ..\dist\index.js
node ..\scripts\probe-render.mjs ..\dist\index.js

# 对比 pi-tiny-better-edit 的原生/包装行（需要 jiti 加载 TS）
node --import "file:///D:/WindLight/Documents/Code/GitHub/pi-tiny-better-edit/node_modules/jiti/lib/jiti-register.mjs" `
  ..\scripts\probe-tool.mjs .\plugins\tiny-edit\index.ts read ..\dist\index.js
```

`scripts/probe-render.mjs` 覆盖 bash 的成功 / 运行中 / 错误 / 展开场景；`scripts/probe-builtins.mjs` 覆盖内置工具、40 列、edit 展开和无 renderer 工具；`scripts/probe-group.mjs` 覆盖单行、2/5 成员组、失败组、bash 边界、图片 detach、40 列和关闭后的历史组。`tests/history.test.mjs` 与 `tests/history-render.test.mjs` 覆盖历史计划、边界、图片 detach、`session_start` seed 和真实 `ToolExecutionComponent` 首帧。

## 目录

```
src/           扩展源码
  policy.ts    按工具的折叠密度与分组 kinds
  state.ts     每个 ToolExecutionComponent 共享的 RowState
  grouping.ts  事件驱动分组注册表与边界
  history.ts   恢复会话时的历史分组计划（只读 session entries）
  render/      CompactLines、Frame、summary、GroupCard、wrapper
scripts/       无头渲染探针
tests/         渲染与分组断言（node:test）
docs/          设计与对比文档
```

## License

MPL-2.0。第三方包只做架构对比，未复制源码；见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
