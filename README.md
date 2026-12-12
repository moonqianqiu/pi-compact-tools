# pi-compact-tools

一个只改显示、不改执行的 [Pi](https://pi.dev) 工具行渲染扩展。

默认把工具调用压成 **1 行标题 + 可选 1 行预览**；连续的读取/搜索类调用（`read` / `grep` / `find` / `ls`）会合并成一张组卡。点击或用宿主 `Ctrl+O` 展开后，恢复各工具原本的渲染器（语法高亮、diff、图片都不丢）。

> 当前：v0.3 实现“按工具折叠 + 连续读取/搜索合并 + 配置/预设/组开关 + 交互式配置页（中英文）”。历史会话重建在后续版本；设计稿见 [design.md](docs/design.md)，路线见 [项目规划](docs/project-plan.zh-CN.md)，九个同类插件的源码级对比见 [对比与实现剖析](docs/pi-compact-tools-comparison.zh-CN.md)，取舍记录见 [决策记录](docs/decisions.md)。

## 安装

```powershell
pi install npm:@moonqianqiu/pi-compact-tools
```

## 发布

npm 包：[@moonqianqiu/pi-compact-tools](https://www.npmjs.com/package/@moonqianqiu/pi-compact-tools)。

首次发布已完成（`0.2.0`，使用 npm token）。之后在 npm 包设置的 **Settings → Trusted Publisher** 中绑定 GitHub 仓库 `moonqianqiu/pi-compact-tools`、workflow `publish.yml`（Environment 留空，勾选 **Allow npm publish**），由 GitHub Actions 通过 OIDC 发布，不再保存长期 token。

发布新版本（版本号必须与 tag 一致）：

```powershell
npm version patch   # 或 minor / major
git push origin main --follow-tags
```

`.github/workflows/publish.yml` 会在 `v*` tag 或手动触发时执行 `npm test` 和 `npm publish --access public`；Trusted Publisher 会自动附带 provenance，无需再显式传 `--provenance`。

## 折叠形态

| 工具 | 折叠内容行 | 说明 |
|---|---:|---|
| `read` | 1 | 标题 + 行号范围 / 总行数 |
| `grep` | 1 | 标题 + 匹配数、文件数 |
| `find` | 1 | 标题 + 文件数 |
| `ls` | 1 | 标题 + 条目数 |
| `write` | 1 | 标题 + 写入行数、字节数 |
| `edit` | 2 | 标题 + `+N -M`，预览一行 diff |
| `bash` / `powershell` | 2 | 标题 + 耗时 / 退出码，预览最后一行输出 |
| 错误 | 2 | 标题 + 首行错误；任何模式都不隐藏 |
| MCP / 无 renderer 工具 | 2 | 标题 + 首行结果；绝不铺开 JSON 参数 |
| 展开 | 原生 | 有 renderer 走 renderer；无 renderer 用轻量文本 / diff 兜底 |

宽度不足 50 列时，标题里的统计会自动隐藏，避免挤压目标名；40 列下不溢出。

## 连续读取/搜索合并

只有**连续**的 `read` / `grep` / `find` / `ls` 会成组，且至少 2 个调用：

```text
▸ 5 calls · read 3 · grep 2 · 1.4s
```

- 单个 `read` 仍是普通的一行，不会为了分组而单独成组。
- `bash` / `edit` / `write`、用户消息、`custom` 消息、非空 assistant 文本都会切断当前组；`toolResult` 和 thinking 不切组。
- 有失败时折叠为 2 行，错误不会被吞掉：

```text
▸ 5 calls · read 4 · grep 1 · 1 failed
  ✗ grep "foo" · E_REGEX: invalid pattern
```

- 展开组头会列出每个成员的完整原生输出；组内成员自己不再画行，点组头整体展开/收起。
- 图片结果不进入组：宿主会在 renderer 之外追加图片，0 行成员可能漏出图片，因此检测到图片后把该成员及后续成员切回独立行。
- 组本身不维护“打开”状态，只读取宿主传入的 `ctx.expanded`；`Ctrl+O` 和点击仍由 Pi 的 `ToolExecutionComponent` 处理。

## 配置

配置文件：`<agentDir>/extensions/pi-compact-tools/config.json`。`agentDir` 默认是 `~/.pi/agent`，也尊重 `PI_CODING_AGENT_DIR` 和 `--agent-dir`。

```json
{
  "language": "zh-CN",
  "default": { "mode": "generic" },
  "tools": {
    "read": { "mode": "line" },
    "bash": { "mode": "preview" },
    "edit": { "mode": "preview" },
    "grep": { "mode": "count" }
  },
  "grouping": { "enabled": true, "kinds": ["read", "grep", "find", "ls"] },
  "previewMaxChars": 65536
}
```

`mode` 可选：

- `line`：标题一行，无结果预览；
- `preview`：标题 + 1 行预览；
- `count`：标题 + 数量统计；
- `stat`：标题 + 变更统计；
- `generic`：标题 + 首行结果；
- `native`：该工具完全交回原生 renderer，不做折叠。

注意：目前 `line` / `count` / `stat` 的渲染结果等价，都是 1 行标题 + 该工具自带的统计；三个名字暂时只是语义标签。真正改变行数的是 `preview` / `generic`（2 行）和 `native`（交回宿主）。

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

配置页支持：语言（中文 / English）、预设、连续读取/搜索合并开关、默认密度、预览上限，以及每个工具的密度。`↑/↓` 选择，`Enter` 切换，`Esc` 关闭；修改会立即写入 `config.json`。

预设只改折叠密度，不改分组开关：

- `quiet`：所有工具 1 行，`bash/edit` 不再显示预览；
- `balanced`：默认按工具密度；
- `verbose`：所有已知工具都带 1 行预览。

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

`scripts/probe-render.mjs` 覆盖 bash 的成功 / 运行中 / 错误 / 展开场景；`scripts/probe-builtins.mjs` 覆盖内置工具、40 列、edit 展开和无 renderer 工具；`scripts/probe-group.mjs` 覆盖单行、2/5 成员组、失败组、bash 边界、图片 detach、40 列和关闭后的历史组。

## 目录

```
src/           扩展源码
  policy.ts    按工具的折叠密度与分组 kinds
  state.ts     每个 ToolExecutionComponent 共享的 RowState
  grouping.ts  事件驱动分组注册表与边界
  render/      CompactLines、Frame、summary、GroupCard、wrapper
scripts/       无头渲染探针
tests/         渲染与分组断言（node:test）
docs/          设计与对比文档
```

## License

MPL-2.0。第三方包只做架构对比，未复制源码；见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
