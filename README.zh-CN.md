# pi-compact-tools

[![npm version](https://img.shields.io/npm/v/@moonqianqiu/pi-compact-tools.svg)](https://www.npmjs.com/package/@moonqianqiu/pi-compact-tools)
[![CI](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MPL--2.0-blue.svg)](LICENSE)

一个只改显示、不改执行的 [Pi](https://pi.dev) 工具行渲染扩展。

默认把工具调用压成 **1 行标题 + 可选 1 行预览**；连续的读取/搜索类调用（`read` / `grep` / `find` / `ls`）会合并成一张组卡。点击或用宿主 `Ctrl+O` 展开后，恢复各工具原本的渲染器，语法高亮、diff、图片都不丢。

> 当前：v0.7.6 让 `grouping.kinds` 支持 MCP 通配（`mcp` / `mcp__<server>__*`），组头按命中的 kind 聚合（`mcp 3`），并新增每周对 npm `@latest` 的 Pi 巡检，失败自动开 issue、恢复后自动关闭。v0.7.5 把流式分片当作运行中而不是已完成，图片读取显示 `1 image`，空文件显示 `0 lines`，组内成员正文按需裁剪，切换分组或重载配置时按会话记录重建历史组，并在 `/reload` 重建聊天之前先加载配置。v0.7.3 修复整屏重绘把历史行吞进 live 组、`native` 行在组内消失、`read` 范围与 `grep`/`find`/`ls` 计数、嵌套 `ctx.executeTool()` 干扰，并把配置写盘改为原子写入。v0.7.2 修复组卡背景和图片结果后的组耗时，校正 `write` 行数统计，并加固终端标签/预览，阻止 bidi 和零宽字符伪装。v0.7.1 修复 Pi 1.10 `read` 结果无 header 时统计少 1 行、预览从第二行开始的问题，并加入真实 TUI 截图。v0.7.0 增加 `grep` / `find` 搜索范围、`+` / `lines truncated` 截断标记和组头 running 状态。显示模式：`compact` / `preview` / `diff` / `native`。

[English README](README.md) · [文档索引](docs/README.md) · [版本记录](CHANGELOG.md)

## 一眼看懂

| 工具 | 折叠内容行 | 说明 |
|---|---:|---|
| `read` | 1 | 标题 + 行号范围 / 总行数 |
| `grep` | 1 | 标题 + 匹配数、文件数；非默认路径显示 `in <path>`；截断计数带 `+` |
| `find` | 1 | 标题 + 文件数；非默认路径显示 `in <path>`；截断计数带 `+` |
| `ls` | 1 | 标题 + 条目数；截断计数带 `+` |
| `write` | 1 | 标题 + 写入行数、字节数 |
| `edit` | 3（纯增/纯删 2） | 标题 + `+N -M`，最多两行 diff：先 `-` 后 `+` |
| `bash` / `powershell` | 1（失败 2） | 标题 + 成功/耗时；失败带退出码和首行错误 |
| 错误 | 2 | 标题 + 首行错误；任何模式都不隐藏 |
| MCP / 无 renderer 工具 | 2 | 标题 + 首行结果；不铺开 JSON 参数 |
| 展开 | 原生 | 有 renderer 走 renderer；无 renderer 用轻量文本 / diff 兜底 |

```text
▸ edit pi-lab/demo/notes.md · +1 -1
  -1 not-a-real-regex-content
  +1 edited-by-compact-tools-test
```

## 安装

```powershell
pi install npm:@moonqianqiu/pi-compact-tools
```

需要 Pi `>=1.10.0`。

## 分组

只有**连续**的 `read` / `grep` / `find` / `ls` 会成组，且至少 2 个调用：

```text
▸ 5 calls · read 3 · grep 2 · src/a.ts +4 · 1.4s
▸ 3 calls · read 3 · running…
▸ 4 calls · read 4 · 1 failed · 2 passed · 1 running · src/a.ts +3
```

单个 `read` 仍是普通一行。`bash` / `edit` / `write`、用户消息、`custom` 条目、cache-warming 通知和非空 assistant 文本会切断当前组；`turn_end`、`toolResult` 和 thinking 不切。失败组折叠为 2 行，错误不会被吞掉。图片结果单独一行；前后成员仍满足“连续 ≥2 个”时继续成组。

哪些工具能成为组头由 `grouping.kinds` 决定（默认 `read` / `grep` / `find` / `ls`）。手动编辑时写工具真实名；MCP 工具可用 `mcp` 覆盖全部，或用 `mcp__<server>__*` 只覆盖一个 server。改完执行 `/compact-tools reload` 才生效。

## 显示模式

- `compact`：标题一行，带工具自带的统计，无预览；
- `preview`：标题 + 1 行预览；
- `diff`：标题 + 最多 2 行改动，先 `-` 后 `+`；只对 `edit` 生效；
- `native`：该工具完全交回原生 renderer。宿主在创建行时就固定了 renderer，所以切到（或切离）`native` 只影响之后的新调用；要重建已经上屏的旧行请 `/reload`。配置页和 `/compact-tools reload` 在发生这种切换时会直接提示。

`bash` / `powershell` 默认 `compact`；想要旧版的“最后一行输出”预览，设为 `preview`。配置写错不会崩，非法 JSON 或字段会回退默认值并给出 warning。

## 截图

两张 SVG 是按真实 renderer 输出整理的终端示意；PNG 是 Pi 1.10.0 在云主机 Xvfb + xterm 中的真实 TUI 截图，由隔离 mock provider 回放工具调用，不是伪造的会话记录。默认展示浅色；深色折叠在下方。

| 连续读取与搜索的折叠/展开对比 | edit diff 前后对比 |
|---|---|
| ![连续读取与搜索的折叠/展开对比，浅色](docs/assets/group-before-after.light.svg) | ![edit diff 前后对比，浅色](docs/assets/edit-diff-before-after.light.svg) |

| 连续 `read` 组展开 | 搜索范围 |
|---|---|
| ![连续读取组展开，浅色](docs/assets/tui/read-sequential.light.png) | ![搜索范围，浅色](docs/assets/tui/search-scope.light.png) |
| **limit / truncated 标记** | **`grep` 长行截断** |
| ![limit 与截断标记，浅色](docs/assets/tui/limits.light.png) | ![grep 长行截断，浅色](docs/assets/tui/grep-lines.light.png) |

<details>
<summary>深色主题</summary>

| 连续读取与搜索的折叠/展开对比 | edit diff 前后对比 |
|---|---|
| ![连续读取与搜索的折叠/展开对比，深色](docs/assets/group-before-after.dark.svg) | ![edit diff 前后对比，深色](docs/assets/edit-diff-before-after.dark.svg) |

| 连续 `read` 组展开 | 搜索范围 |
|---|---|
| ![连续读取组展开，深色](docs/assets/tui/read-sequential.dark.png) | ![搜索范围，深色](docs/assets/tui/search-scope.dark.png) |
| **limit / truncated 标记** | **`grep` 长行截断** |
| ![limit 与截断标记，深色](docs/assets/tui/limits.dark.png) | ![grep 长行截断，深色](docs/assets/tui/grep-lines.dark.png) |

</details>

复现方式见 [mock lab](docs/mock-lab.zh-CN.md)。

## 文档

- [显示行为](docs/behavior.zh-CN.md)：折叠形态、分组、历史恢复、边界
- [配置与命令](docs/configuration.zh-CN.md)：config.json、模式、预设、配置页
- [设计稿](docs/design.zh-CN.md)：视觉规格、每工具行为、状态机、架构
- [开发与测试](docs/development.zh-CN.md)：本地开发、探针、mock lab
- [发布流程](docs/release.zh-CN.md)：版本号、tag、npm、GitHub Release
- [Backlog](docs/backlog.zh-CN.md)：观察中的性能项与明确不做
- [决策记录](docs/decisions.zh-CN.md)：取舍、替代方案、重审触发
- [九个插件的对比与实现剖析](docs/comparison.zh-CN.md)
- [第三方声明](docs/THIRD_PARTY_NOTICES.md)

完整索引见 [docs/README.md](docs/README.md)。

## 开发

```powershell
npm install
npm run build
npm test
npm run check
```

`.pi-lab/` 与系统 `~/.pi` 隔离；探针、测试和 mock lab 的详细步骤见 [开发与测试](docs/development.zh-CN.md)。

## License

MPL-2.0。第三方包只做架构对比，未复制源码；见 [第三方声明](docs/THIRD_PARTY_NOTICES.md)。
