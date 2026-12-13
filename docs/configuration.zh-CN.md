# 配置与命令

本文只讲配置结构、模式与命令。每工具的实际显示形态见 [显示行为](behavior.zh-CN.md)。

## 配置文件

路径：`<agentDir>/extensions/pi-compact-tools/config.json`。

`agentDir` 默认是 `~/.pi/agent`，也尊重 `PI_CODING_AGENT_DIR` 和 `--agent-dir`。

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

## 显示模式

- `compact`：标题一行，带工具自带的统计，无预览；
- `preview`：标题 + 1 行预览；
- `diff`：标题 + 最多 2 行改动，先 `-` 后 `+`；只对 `edit` 生效，其他工具等价于 `preview`；
- `native`：该工具完全交回原生 renderer，不做折叠。

旧配置里的 `line` / `count` / `stat` 仍可读取，统一规范化为 `compact`；`generic` 规范化为 `preview`，显示效果不变。配置页只展示新的四个模式。

`bash` / `powershell` 默认是 `compact`：成功只显示命令和状态，失败才追加首行错误。想要旧版的“最后一行输出”预览，把对应工具设为 `preview`。

优先级：**精确工具名 > 子工具前缀（冒号形式，如 `read:sub`）> 内置工具默认 > `default`**。配置写错不会崩：非法 JSON 或非法字段会回退默认值并给出 warning。

注意 MCP 工具名是 `mcp__<server>__<tool>`，冒号前缀对它们不生效，`config.tools` 里只能写全名；本文的 `grouping.kinds` 通配只解决“哪些工具成组”，不改变每个工具的密度。

## 命令

```text
/compact-tools                 打开交互式配置页
/compact-tools config          同上
/compact-tools show            查看当前配置摘要
/compact-tools reload          重新读取 config.json；分组规则变化时立即重排历史组
/compact-tools group on|off    运行时开关分组，并按会话记录重排历史组
/compact-tools preset quiet|balanced|verbose
```

配置页支持：语言（中文 / English）、预设、连续读取/搜索合并开关、默认密度、预览上限，以及每个工具的密度。

- `↑/↓` 选择，`PgUp/PgDn` 翻页，`Enter/空格` 切换，`Esc/Ctrl+C` 关闭。
- 修改会立即写入 `config.json`。
- 单个工具的密度修改对之后新发生的工具调用生效；已经渲染在 transcript 里的旧行不会重建。`native` 切换尤其明显：宿主在创建行时就参数化了 renderer，所以配置页和 `/compact-tools reload` 在检测到 `native` 往返时会提示“需 `/reload` 重建旧行”；其它密度（`compact` / `preview` / `diff`）可以通过重绘立即生效。
- 默认 20 项以内不显示搜索框；缺失的工具 mode 直接显示实际生效值，不出现 `unset`。
- 保存成功不额外占一行，只有失败时显示错误。

## 手动编辑 `grouping.kinds`

`kinds` 只决定“哪些工具能成为组头”，默认 `["read", "grep", "find", "ls"]`。没有单独的 kind 开关界面，要增删就改 `config.json`，因此有三点要留意：

- **写工具真实名。** 内置工具就是 `read` / `grep` / `find` / `ls`；MCP 工具注册名是 `mcp__<server>__<tool>`，写 `search` 或 `mcp:search` 都不会命中，而且不报 warning。
- **MCP 用通配。** `"mcp"` 覆盖所有 MCP 工具，`"mcp__docs__*"` 只覆盖某一个 server；单独的 `"*"` 不算通配（加载时会给出 warning）。通配只支持结尾 `*` 的前缀匹配，`*` 前至少要有一个字符。
- **组头按 kind 计数。** 配了 `mcp` 后组头显示 `mcp 3`，而不是三个长工具名；展开成员仍能看到每一个具体工具。
- **改完要 reload。** 直接改文件不会自动生效，执行 `/compact-tools reload`；检测到 `grouping` 变化时会按会话记录重排已上屏的历史组。配置页和 `/preset` 都不会覆盖 `kinds`，手改是安全的。

密度为 `native` 的工具即使写进 `kinds` 也不会分组：原生行不走扩展的 renderer，无法承担组头。

## 预设

预设只改折叠密度，不改分组开关：

- `quiet`：所有工具 1 行，`edit` 也不显示预览；
- `balanced`：默认按工具密度；`bash` 成功 1 行，`edit` 显示两行 diff；
- `verbose`：除 `edit` 外所有已知工具都带 1 行预览，`edit` 显示两行 diff；`bash` 也显示最后一行输出。

`show`、`group` 和 `preset` 命令仍只改运行时配置；配置页和直接编辑 `config.json` 会持久化。错误行始终可见，不受 preset 影响。
