# 显示行为

本文只回答“用户会看到什么”。视觉规格与内部实现见 [设计稿](design.zh-CN.md)，配置项见 [配置与命令](configuration.zh-CN.md)。

行数均指**内容行**，不含 Pi 在每个工具前固定加的空行。

## 折叠形态

| 工具 | 折叠内容行 | 说明 |
|---|---:|---|
| `read` | 1 | 标题 + 行号范围 / 总行数；图片显示 `1 image`，空文件显示 `0 lines` |
| `grep` | 1 | 标题 + 匹配数、文件数；非默认路径显示 `in <path>`；截断计数带 `+` |
| `find` | 1 | 标题 + 文件数；非默认路径显示 `in <path>`；截断计数带 `+` |
| `ls` | 1 | 标题 + 条目数；截断计数带 `+` |
| `write` | 1 | 标题 + 写入行数、字节数 |
| `edit` | 3（纯增/纯删 2） | 标题 + `+N -M`，最多两行 diff：先 `-` 后 `+` |
| `bash` / `powershell` | 1（失败 2） | 标题 + 成功/耗时；失败带退出码和首行错误 |
| 错误 | 2 | 标题 + 首行错误；任何模式都不隐藏 |
| MCP / 无 renderer 工具 | 2 | 标题 + 首行结果；不铺开 JSON 参数 |
| 展开 | 原生 | 有 renderer 走 renderer；无 renderer 或渲染为空时用轻量文本 / diff 兜底 |
| 参数未完整 | 1 | 只显示 `▸ read …`；参数到齐后再显示目标与统计（恢复的历史行不占位） |
| 历史孤立调用 | 1 | 有 toolCall、无 toolResult：显示 `▸ read <目标>`，不加 `reading…`；展开仍可看到真实参数 |

```text
▸ edit pi-lab/demo/notes.md · +1 -1
  -1 not-a-real-regex-content
  +1 edited-by-compact-tools-test
```

搜索类工具在非默认目录下会把范围放进标题；默认 cwd、空 `path` 和 `.` 不额外显示。结果被 limit 或 byte truncation 截断时，计数后缀 `+`，`grep` 还会追加 `lines truncated`：

```text
▸ grep "foo" in src · 7+ matches · 3 files · lines truncated
▸ find "*.ts" in packages · 23+ files
```

普通工具行宽度不足 50 列时，标题里的统计自动隐藏，折叠行预览也最多 1 行；40 列下不溢出。组头按信息优先级分档：工具计数 ≥60 列，失败/通过/running ≥50 列，唯一目标 ≥70 列，耗时 ≥50 列；40 列只保留 `▸ N calls`。

`bash` / `powershell` 成功时折叠三角本身是绿色，统计隐藏也能看出成功。默认不再显示最后一行输出：成功只留标题和状态，失败才多给一行首行错误；完整输出点开看。超长命令从中间截断，保留开头的命令名和结尾的路径/参数。

```text
▸ bash pnpm test · ✓ 1.2s
✗ bash pnpm test · exit 1
  ✗ FAIL src/auth.test.ts: AssertionError
```

## 连续读取 / 搜索合并

只有**连续**的 `read` / `grep` / `find` / `ls` 会成组，且至少 2 个调用：

```text
▸ 5 calls · read 3 · grep 2 · src/a.ts +4 · 1.4s
▸ 3 calls · read 3 · running…
▸ 4 calls · read 4 · 1 failed · 2 passed · 1 running · src/a.ts +3
```

组头信息按固定顺序拼接：工具计数 → 失败数 → 通过数 → running → 唯一目标 → 耗时。宽度 ≥70 列时，组头在状态后补唯一目标摘要：第一个目标 + 其余唯一目标数（如 `src/a.ts +4`）；只有 1 个唯一目标时直接显示该目标。40 列下只保留 `▸ 5 calls`。

- 单个 `read` 仍是普通一行，不会为了分组而单独成组。
- 组头只在 live 且组未关闭时显示 running：全部成员还没结果时是 `running…`，只有部分 pending 时是 `N running`。running 期间不显示耗时，组结束后显示最终耗时；恢复历史会话时，已关闭的组即使没有结果也不显示 running。
- `bash` / `edit` / `write`、用户消息、`custom` 消息/条目、cache-warming 通知、非空 assistant 文本都会切断当前组；`turn_end`、`toolResult` 和 thinking 不切组。
- 有失败时折叠为 2 行，错误不会被吞掉：

```text
▸ 5 calls · read 4 · grep 1 · 1 failed · 4 passed · src/a.ts +4
  ✗ grep "foo" · E_REGEX: invalid pattern
```

- 展开组头会列出每个成员；成员正文默认最多显示 4 行，超长时折成 `… N more lines · click to expand`。点击成员标题或省略行展开该成员全文，再点标题收起；成员自己不再画行，点组头仍整体展开/收起。
- 图片结果不进入组：宿主会在 renderer 之外追加图片，0 行成员可能漏出图片。检测到图片后，该图片成员单独一行；前面的有效前缀继续成组，后面的成员若仍有连续 ≥2 个则重新成组。
- 组本身不维护“打开”状态，只读取宿主传入的 `ctx.expanded`；`Ctrl+O` 和点击仍由 Pi 的 `ToolExecutionComponent` 处理。
- 切换分组（`/compact-tools group on|off`、配置页的分组项）或重载配置改变了分组规则时，扩展会按当前会话记录重新计算历史组，已经在屏幕上的历史组不会永久退化成独立行。

## 恢复历史会话

打开旧会话、恢复分支或 `/tree` 切分支时，Pi 会重新构建整段聊天，而不是重放 `tool_execution_start`。扩展在 `session_start` / `session_tree` 里读取 `sessionManager.buildContextEntries()`，按当前 `grouping.kinds` 和“至少 2 个”的规则算出历史中哪些连续探索调用应该成组，再让现有渲染注册表复用这些成员。

- `resume` / `fork` / 普通启动：在 Pi 画聊天之前 seed，第一个历史成员的首帧就是组卡。
- `/tree`：事件触发时新分支已经装好，随后 Pi 会 `renderInitialMessages()`，所以同样在渲染前 seed。
- `/reload`：Pi 在 `session_start` 之前就重绘了聊天；扩展不重置已画好的组件，而是把历史计划重新绑定到这些成员上，避免重绘后分组丢失。
- 历史中的 `custom` / `custom_message` / `compaction` / `branch_summary` / cache-warming 通知、用户消息、非空 assistant 文本和非分组工具都会切断组；`toolResult` 与 thinking 不切。
- 图片结果沿用 live 规则：图片成员单独一行；前面的有效前缀继续成组，后面的连续成员 ≥2 个时重新成组。
- 历史计划只读会话条目，不执行工具、不读文件、不访问网络；分组仍只影响 renderer 返回几行，不改消息、结果或工具定义。

## 展开与边界

- 展开状态只读宿主传入的 `ctx.expanded`；`Ctrl+O` 和点击仍由 Pi 处理。扩展不注册快捷键，不替换 editor。
- 内置 `edit` 展开时直接复用原生组件；只把 diff 变更词的终端反色改成加粗，保留红/绿前景，避免红绿背景块。
- 展开兜底分两种情况：第三方工具没有 renderer 时，只显示标题、统计和一行结果，不把参数 JSON 当正文；有 renderer 但结果形状不匹配（例如第三方 `edit` 的参数不是内置渲染器认识的 `edits[].oldText/newText`）时，先让 renderer 画，画成 0 行再换成文本 / diff 兜底，不会留下只有标题的空白块。组内成员正文同理：成员自己画不出来时优先显示 `details.diff`，而不是空白。
- 错误行始终可见，不受 preset 或折叠密度影响。

## 不做什么

- 不重新注册工具，不改 schema、参数、`prepareArguments`。
- 不改工具执行、不往 assistant 消息注入展示文本、不改会话记录。
- 不 patch `Container` / `InteractiveMode` / `AssistantMessageComponent`。
- 不接管 `Ctrl+O`；不强制改变用户全局展开偏好。
- 不做连续 `bash` / `powershell` 分组，不做组内全员二级折叠，不为 `edit` 单独增加模式。

## 终端字符安全

标题、目标、命令、路径和文本预览在渲染前会剥离 ANSI 序列、bidi 控制字符和零宽格式字符（含 ZWJ/ZWNJ），`U+2028` / `U+2029` 会归一为换行。这样工具结果里的不可见字符不能反转、合并或隐藏相邻文本。正常可见的 Unicode 字符保留；依赖 ZWJ/ZWNJ 的组合 emoji 或连字会被拆开。
