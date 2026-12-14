# pi-compact-tools

[![npm version](https://img.shields.io/npm/v/@moonqianqiu/pi-compact-tools.svg)](https://www.npmjs.com/package/@moonqianqiu/pi-compact-tools)
[![CI](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/moonqianqiu/pi-compact-tools/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MPL--2.0-blue.svg)](LICENSE)

一个只改显示、不改执行的 [Pi](https://pi.dev) 工具行渲染扩展。

默认把工具调用压成 **1 行标题 + 可选 1 行预览**；连续的读取/搜索类调用（`read` / `grep` / `find` / `ls`）会合并成一张组卡。点击或用宿主 `Ctrl+O` 展开后，恢复各工具原本的渲染器，语法高亮、diff、图片都不丢。

> 当前：v0.7.8 修复 resume / switch 后历史分组丢失、恢复行伪造 bash 耗时、preview 控制字符泄漏、diff hunk 内容误判等问题；配置页与命令修改密度后会重绘旧行（`native` 往返仍需 `/reload`）。v0.7.7 在宿主渲染器画出空展开结果时回退为文本 / diff；v0.7.6 让 `grouping.kinds` 支持 MCP 通配。更早版本见[版本记录](https://github.com/moonqianqiu/pi-compact-tools/blob/main/CHANGELOG.md)。显示模式：`compact` / `preview` / `diff` / `native`。

[English README](README.md) · [文档索引](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/README.md) · [版本记录](https://github.com/moonqianqiu/pi-compact-tools/blob/main/CHANGELOG.md)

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
| 展开 | 原生 | 有 renderer 走 renderer；无 renderer 或渲染为空时用轻量文本 / diff 兜底 |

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

只有**连续**的 `read` / `grep` / `find` / `ls` 会成组，且至少 2 个调用；单个 `read` 仍是普通一行。`bash` / `edit` / `write`、用户消息和非空 assistant 文本会切断当前组。失败组折叠为 2 行，错误不会被吞掉；图片结果单独一行。

```text
▸ 5 calls · read 3 · grep 2 · src/a.ts +4 · 1.4s
▸ 3 calls · read 3 · running…
▸ 4 calls · read 4 · 1 failed · 2 passed · 1 running · src/a.ts +3
```

哪些工具能成为组头由 `grouping.kinds` 决定（默认 `read` / `grep` / `find` / `ls`）；MCP 工具可用 `mcp` 覆盖全部，或用 `mcp__<server>__*` 只覆盖一个 server。改完执行 `/compact-tools reload` 才生效。完整规则与边界见 [显示行为](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/behavior.zh-CN.md)。

## 显示模式

`compact`（只有标题）、`preview`（标题 + 1 行）、`diff`（标题 + 最多 2 行改动，仅 `edit`）、`native`（交回原生 renderer，只影响新调用，旧行需 `/reload`）。`bash` / `powershell` 默认 `compact`；想要旧版的“最后一行输出”预览，设为 `preview`。配置结构、预设与配置页见 [配置与命令](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/configuration.zh-CN.md)。

## 截图

两张 SVG 是按真实 renderer 输出整理的终端示意；PNG 是 Pi 1.10.0 在云主机 Xvfb + xterm 中的真实 TUI 截图，由隔离 mock provider 回放工具调用，不是伪造的会话记录。默认展示浅色；深色折叠在下方。

| 连续读取与搜索的折叠/展开对比 | edit diff 前后对比 |
|---|---|
| ![连续读取与搜索的折叠/展开对比，浅色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/group-before-after.light.svg) | ![edit diff 前后对比，浅色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/edit-diff-before-after.light.svg) |

| 连续 `read` 组展开 | 搜索范围 |
|---|---|
| ![连续读取组展开，浅色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/read-sequential.light.png) | ![搜索范围，浅色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/search-scope.light.png) |
| **limit / truncated 标记** | **`grep` 长行截断** |
| ![limit 与截断标记，浅色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/limits.light.png) | ![grep 长行截断，浅色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/grep-lines.light.png) |

<details>
<summary>深色主题</summary>

| 连续读取与搜索的折叠/展开对比 | edit diff 前后对比 |
|---|---|
| ![连续读取与搜索的折叠/展开对比，深色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/group-before-after.dark.svg) | ![edit diff 前后对比，深色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/edit-diff-before-after.dark.svg) |

| 连续 `read` 组展开 | 搜索范围 |
|---|---|
| ![连续读取组展开，深色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/read-sequential.dark.png) | ![搜索范围，深色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/search-scope.dark.png) |
| **limit / truncated 标记** | **`grep` 长行截断** |
| ![limit 与截断标记，深色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/limits.dark.png) | ![grep 长行截断，深色](https://raw.githubusercontent.com/moonqianqiu/pi-compact-tools/main/docs/assets/tui/grep-lines.dark.png) |

</details>

复现方式见 [mock lab](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/mock-lab.zh-CN.md)。

## 文档

- [显示行为](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/behavior.zh-CN.md)：折叠形态、分组、历史恢复、边界
- [配置与命令](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/configuration.zh-CN.md)：config.json、模式、预设、配置页
- [设计稿](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/design.zh-CN.md)：视觉规格、每工具行为、状态机、架构
- [开发与测试](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/development.zh-CN.md)：本地开发、探针、mock lab
- [发布流程](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/release.zh-CN.md)：版本号、tag、npm、GitHub Release
- [Backlog](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/backlog.zh-CN.md)：观察中的性能项与明确不做
- [决策记录](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/decisions.zh-CN.md)：取舍、替代方案、重审触发
- [第三方声明](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/THIRD_PARTY_NOTICES.md)

完整索引见 [docs/README.md](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/README.md)。

## 开发

```powershell
npm install      # 会通过 prepare 自动 build
npm test
npm run check
```

`dist/` 不入库，由 `prepare`、`pretest` 和 CI 从 `src/` 构建。`.pi-lab/` 与系统 `~/.pi` 隔离；探针、测试和 mock lab 的详细步骤见 [开发与测试](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/development.zh-CN.md)。

## License

MPL-2.0。第三方包只做架构对比，未复制源码；见 [第三方声明](https://github.com/moonqianqiu/pi-compact-tools/blob/main/docs/THIRD_PARTY_NOTICES.md)。
