# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [0.7.3] - 2026-12-13

### Fixed

- 历史行与 live 组不再互相串组：只有一次首绘的调用可以登记，`/reload`、设置开关等整屏重绘只会复用已登记的成员或渲染为独立行。此前一个新建的 live 组会把重绘中的历史行一并吞进组里。
- `density: "native"` 与分组同时启用时，组内 native 工具的行不再整段消失（历史恢复同样）。native 密度工具现在既不加入组，也不进入历史分组计划。
- `read` 折叠统计改用真实范围：`offset=41, limit=40` 显示 `41-80/120`，被 2000 行截断显示 `1-2000/2500`，尾部 `[Showing lines …]` / `[N more lines …]` 提示行不再计为内容行，也不再依赖不存在的 `details.lines` 字段；`offset=0` 按文件开头处理，不再显示 `0-…`。
- `read` 的尾注只认最后一条非空行：文件内容里恰好引用 `[Showing lines 5-6 of 99]` 之类的文本不会被当成真实范围。
- `find` / `ls` 的 `[N results|entries limit reached]` 尾注不再被当成一条结果；`(empty directory)` 计为 `0 entries`。
- `grep` 只有整条结果等于 `No matches found` 时才报告 `0 matches`；搜索字面量 “no matches” 不再被吞掉。
- `edit` 统计与预览改用 Pi 1.10 的 `edits[].oldText/newText`，不再读取旧的 `from/text` 或 `details.added/removed`。
- 通过 `ctx.executeTool()` 发出的嵌套调用（带 `parentToolCallId`）不再产生永远 pending 的组成员，也不会因为嵌套的非分组工具把当前 run 切断。
- `closeGroup()` 会请求重绘组头，收起 running 并显示最终耗时；组耗时只在组关闭后出现。
- `resetGrouping()` 先清空登记再重绘，`/reload` 后整屏重绘不会把多条历史行塌成一张组卡。
- `seedHistoricalGroups({ preserveMembers })` 不再丢弃排队中的重绘，并会重置成员的展开状态。
- `formatDuration()` 先按目标单位取整再选单位：`999.6ms` 显示 `1.0s` 而不是 `1000ms`，`59.95s` 显示 `1m 0s` 而不是 `60.0s`。
- 配置页在窄终端下不再残留半截 `… to change` 提示；`ui.custom` 缺失、RPC 模式或 `custom()` 抛错时给出明确 warning，而不是静默无反应或把异常抛给命令层。
- 组内结果更新只重绘组头，长时间运行的组不再每次结果都重绘全部成员。
- 流式结果不再使用统计缓存，bash/grep 运行中的计数与预览会随输出刷新；只有已完成的行才缓存。
- `read` 读取图片时标题显示 `1 image`，不再是一行空白标题。
- `saveConfig()` 改为先写临时文件再 `rename`，写盘中断不会留下半截 JSON 让下次启动回退默认值。
- 发布包补充 `src`，`dist` 的 source map 与 declaration map 不再指向未随包发布的文件。

### Changed

- `scripts/setup-lab.ps1` 和 `scripts/run-mock-lab.ps1` 默认复用仓库根目录的 Pi 宿主，`.pi-lab` 不再安装第二套 Pi；对比插件改为通过 `-WithComparisonPlugins` 按需安装。

## [0.7.2] - 2026-12-13

### Fixed

- 组卡标题、成员标题和错误行现在按整行宽度绘制背景，不再在右侧露出终端底色。
- 组耗时复用统一的 `formatDuration()`，修复接近两分钟时显示 `2m 60s` 的边界问题。
- `write` 的行数统计不再把结尾换行算成额外一行。
- 图片结果把当前组拆开时，后续组按自己的第一个调用计时；已全部完成的组会补上结束时间，live 与历史重建的耗时保持一致。
- 只有图片、没有文本的 fallback 结果不再多出一个前导空行。
- 标题、目标、命令、路径和文本预览会剥离 bidi 控制字符、零宽格式字符和 ANSI/C0 控制序列，并归一化 `CR/CRLF` 与 `U+2028` / `U+2029`，降低路径或命令被视觉伪装的风险。

### Changed

- 配置页保留用户手写的自定义 `previewMaxChars`，它会留在候选循环中，不再出现当前值不在选项里的状态。
- `scripts/setup-lab.ps1` 默认安装最新 Pi，与“默认测最新版”的契约一致。
- 删除未使用的 `isCompactKind()`。
- `package.json` 的 `keywords` 与 GitHub topics 对齐，补充 `pi-extension` 和 `pi-extensions`。

### Documentation

- 文档拆分为双语 README + `docs/` 专题页；新增显示行为、配置、开发、发布四份职责文档，`THIRD_PARTY_NOTICES.md` 移入 `docs/`，早期项目规划归档。
- README 更新浅色/深色真实 TUI 截图，并补充配置页修改生效范围与终端字符安全说明。
- `publish` workflow 现在从 `CHANGELOG.md` 提取当前 tag 的版本段落生成 GitHub Release 正文，并在 Release 已存在时用同一段落更新；缺少版本段落时回退到 GitHub 自动生成说明。

## [0.7.1] - 2026-12-13

### Fixed

- Pi 1.10 的 `read` 结果不再包含 `path · N lines` 头；修复折叠行与组内成员统计少 1 行、预览从第二行开始的问题。旧版带头部的结果仍能解析总行数。

### Documentation

- README 增加四张真实 TUI 截图：连续 `read` 组、搜索范围、limit/truncated 标记、`grep` 长行截断；截图由隔离 mock provider 回放生成。

## [0.7.0] - 2026-12-12

### Added

- `grep` / `find` 标题在搜索路径不是当前目录时显示 `in <path>`，例如 `grep "foo" in src`；默认 cwd、空 path 和 `.` 不增加长度。
- `grep` / `find` / `ls` 的结果被 limit 或 byte truncation 截断时，在可见计数后显示 `+`；`grep` 的 `linesTruncated` 追加 `· lines truncated`。
- 组头在 live 且组未关闭时显示 running：全部成员 pending 用 `running…`，部分 pending 用 `N running`；running 期间不显示耗时，组结束后再显示最终耗时。

### Changed

- 组头宽度规则按信息优先级分档：工具计数 `≥60`，失败/通过/running `≥50`，唯一目标 `≥70`，耗时 `≥50`；40 列只保留 `▸ N calls`。
- 组头 parts 顺序固定为 counts → failures → passed → running → unique targets → duration。
- 恢复历史会话时，已关闭的组即使没有结果也不显示 running。

### Tests

- 覆盖搜索范围（默认 cwd、`.`、绝对 cwd、子目录）、limit / byte truncation、`linesTruncated`、running（全部/部分/失败+pending/历史 closed）和 40/52/62/72/78/120 列宽度。

## [0.6.1] - 2026-12-12

### Fixed

- `displayPath()` 统一经过 `sanitizeLabel()`：文件路径中的 ANSI 转义、换行和其他控制字符不会再污染工具行或组头。
- 补充 `displayPath` 的控制字符回归测试。

## [0.6.0] - 2026-12-12

### Changed

- 只承诺最新 Pi：`peerDependencies` 收窄到 `>=1.10.0`，`devDependencies` 使用 `^1.10.0`；CI 和 publish 在测试前安装 npm `@latest` 的 Pi。
- CI 增加 `windows-latest` runner，与 `ubuntu-latest` 跑同一套测试；继续保持 Node `24.x`。
- 组头在宽度 ≥70 列时显示唯一目标摘要：`src/a.ts +4` 表示首个目标加 4 个其他唯一目标。
- `bash` / `powershell` 的超长命令改为中间截断，保留开头命令名和结尾路径/参数。
- `.npmrc` 固定使用 `registry.npmjs.org`，避免锁文件再次写入镜像源地址。

### Added

- `CHANGELOG.md`。
- README 的连续读取/搜索折叠、展开对比图，以及 `edit` diff 前后对比图（`docs/assets/`）。
- `tests/util.test.mjs`、`tests/summarize.test.mjs`，以及 `compact.test.mjs` 中的 `powershell`、`write`、Windows 路径、CJK/emoji、light theme 用例。

### Fixed

- 只有图片、没有文本的通用工具结果现在显示 `[1 image]`，不再误显示 `[no output]`。

## [0.5.2] - 2026-12-12

### Fixed

- 组从 1 个成员增长时重绘整组所有已挂载成员，而不只是组头；首个 `read` 已渲染后也不会留在组外。
- `turn_end` 不再切组；只有用户消息、custom 消息/条目、非空 assistant 文本和非分组工具切组。

### Tests

- 新增“首个 `read` 在四次后续 `read` 后仍入组”和“已绘制的首个 `read` 升级为五调用组卡”的回归测试。

## [0.5.1] - 2026-12-12

### Fixed

- 修复 live 会话中连续 `read` 被 `turn_end` 提前拆开、只有 `/reload` 后才成组的问题。

## [0.5.0] - 2026-12-12

### Changed

- 显示模式收敛为 `compact` / `preview` / `diff` / `native`；旧 `generic` 映射为 `preview`。
- `edit` 默认显示第一个变更块的一行删除和一行新增，最多两行 diff；`diff` 只对 `edit` 生效。
- GitHub Actions 加固：CI 使用 Node 24，增加手动触发、并发取消和超时；publish 校验 tag/版本、幂等发布并自动创建 GitHub Release。

## [0.4.0] - 2026-12-12

### Changed

- 预览模式与按工具密度进一步收敛；`bash` 成功保持单行，`edit`/`write` 统计完善，补窄终端和图片计数处理。

## [0.3.2] - 2026-12-12

### Added

- 配置页中英文切换，语言写入 `config.language`。

## [0.3.1] - 2026-12-12

### Added

- `/compact-tools` 交互式配置页：预设、分组开关、默认密度、预览上限和逐工具密度；修改即时写入 `config.json`。

## [0.3.0] - 2026-12-12

### Added

- 配置加载与优先级：精确工具名 > 子工具前缀 > 内置默认 > `default`。
- `/compact-tools show|reload|group|preset`。
- 历史会话恢复时的分组重建（resume / fork / `/tree` / `/reload`）。

## [0.2.2] - 2026-12-12

### Fixed

- `edit` diff 的变化词强调从终端反色改为加粗，保留红/绿前景，避免饱和红绿背景块。

## [0.2.1] - 2026-12-12

### Changed

- 许可证切换为 MPL-2.0，并保留第三方 MIT/Apache 代码的兼容空间。

## [0.2.0] - 2026-12-12

### Added

- 连续 `read` / `grep` / `find` / `ls` 分组：至少 2 个成员成组，bash/edit/write 不分组。
- 组头折叠/展开、失败组错误行、超长成员按需展开、图片成员 detach 和历史分组重建。

## [0.1.0] - 2026-12-12

### Added

- 初版按工具折叠：`read` / `grep` / `find` / `ls` / `write` 单行，`edit` diff 预览，`bash` / `powershell` 状态行。
- 展开时复用原生 renderer；无 renderer 工具使用轻量文本兜底。
