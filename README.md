# pi-compact-tools

一个只改显示、不改执行的 [Pi](https://pi.dev) 工具行渲染扩展。

默认把工具调用压成 **1 行标题 + 可选 1 行预览**；点击结果区域或按 `Ctrl+O` 展开后，恢复该工具原本的渲染器（语法高亮、diff、图片都不丢）。

> 当前：v0.1 渲染内核已实现（per-tool 密度、展开无损、无 renderer 工具兜底）。分组与配置在 v0.2 / v0.3 规划中。设计稿见 [design.md](docs/design.md)，路线见 [项目规划](docs/project-plan.zh-CN.md)，九个同类插件的源码级对比见 [对比与实现剖析](docs/pi-compact-tools-comparison.zh-CN.md)，取舍记录见 [决策记录](docs/decisions.md)。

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

## 不做什么

- 不重新注册工具，不改 schema、参数、`prepareArguments`。
- 不改工具执行、不往 assistant 消息注入展示文本、不改会话记录。
- 不 patch `Container` / `InteractiveMode` / `AssistantMessageComponent`。
- 不接管 `Ctrl+O`。展开状态只读宿主传入的 `ctx.expanded`，点击仍由 Pi 的 `ToolExecutionComponent` 处理。

## 设计约束

- **Render-only**：只通过公开的 `pi.registerToolRenderer()` 包装 `next()`。
- **单一事实来源**：折叠行不缓存结果，每次 `render(width)` 读取共享的 `RowState`；`renderResult` 先记录状态，宿主随后渲染时标题统计立即更新。
- **展开无损**：内置 `edit` 是 `renderShell: "self"`，展开时直接复用它的原生组件，避免二次包框；默认 shell 的工具用 `Frame` 复刻 Pi 的 `contentBox` 上下留白与背景。
- **无 renderer 兜底**：第三方工具（如 `pi-tiny-better-edit` 的 `read` / `edit`）只显示标题、统计和一行结果，不把参数 JSON 当正文。

## 开发

仓库内的 `.pi-lab/` 是隔离实验室：独立 `PI_CODING_AGENT_DIR`，不会读写系统 `~/.pi`。

```powershell
npm install
npm run build
npm test

# 无头探针：加载构建产物，打印真实行输出
cd .pi-lab
node ..\scripts\probe-builtins.mjs ..\dist\index.js
node ..\scripts\probe-render.mjs ..\dist\index.js

# 对比 pi-tiny-better-edit 的原生/包装行（需要 jiti 加载 TS）
node --import "file:///D:/WindLight/Documents/Code/GitHub/pi-tiny-better-edit/node_modules/jiti/lib/jiti-register.mjs" `
  ..\scripts\probe-tool.mjs .\plugins\tiny-edit\index.ts read ..\dist\index.js
```

`scripts/probe-render.mjs` 只覆盖 bash 的成功 / 运行中 / 错误 / 展开场景；`scripts/probe-builtins.mjs` 覆盖内置工具、40 列、edit 展开和无 renderer 工具。

## 目录

```
src/           扩展源码
  policy.ts    按工具的折叠密度
  state.ts     每个 ToolExecutionComponent 共享的 RowState
  render/      CompactLines、Frame、summary、wrapper
scripts/       无头渲染探针
tests/         渲染断言（node:test）
docs/          设计与对比文档
```

## License

MIT。第三方包只做架构对比，未复制源码；见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
