# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [0.7.12] - 2026-12-19

### Changed

- 组内成员折叠时的 `details.diff` 改为边扫描边计数、只对可见前缀上色，不再先构造完整行数组再裁剪；隐藏行数统计保持精确。

### Fixed

- 重新分组（`/compact-tools group on`、修改 `grouping.kinds`、`preserveMembers`）会重绘此前以历史独立行显示的成员，不再停留在旧布局。
- 展开组内成员的行缓存改用 `theme.colors` 身份并纳入 `historical` 标记：切换深浅主题后不再沿用过期的颜色，恢复历史状态后也不再残留 live 耗时。
- `bash` / `powershell` 错误统计优先读取 Pi 末尾的退出码 footer，不再被命令输出中的 “exit code N” 误导。
- unified diff 解析保留 context 行开头的空格，内容以 `+` / `-` / `@@` 开头的未改动行不再被当成变更行或 hunk 头。
- `read` 图片转换失败（无 image block、仅有 `Read image file` / `[Image omitted: …]`）时统计为 `image omitted` 并保留省略原因作为预览，不再误报 `2 lines`。
- 展开回退不再把 fallback 组件写入 `state.resultBase`，避免宿主渲染器下一次重绘拿到错误的 `lastComponent`。
- 组内正文裁剪会把末尾换行产生的空行排除在隐藏行数之外（文本与 `details.diff` 两条路径），`… N more lines` 不再多算 1。
- `sanitizeText` / `sanitizeLabel` 归一化单独 `\r`；`textOf` 把分隔符计入上限并跳过空文本块；`lineCount` 识别单独的 `\r` 换行。
- `displayPath` 在路径等于 cwd 时显示 `.`，绝对路径指向 cwd 父目录时仍显示归一化绝对路径。
- 工具策略、预设保留与配置页工具名校验改用自有属性检查：名为 `toString` / `constructor` 等原型成员的未配置工具按默认策略解析，自定义工具不再被预设误删，配置页拒绝保留名与空白工具名。
- 配置页 `refreshItems` 同步刷新选项值与描述，离开自定义 `previewMaxChars` 后旧值不再留在循环里；`nativeModeChanged` 按实际生效策略判断 unset/删除条目的 native 变化。

## [0.7.11] - 2026-12-14

### Changed

- 不再产出类型声明：`declaration` 关掉，`dist/` 只剩 20 个 `.js`；`exports` 里的 `types` 条件一并删除，避免指向已不存在的 `dist/index.d.ts`。这个包的对外契约是 Pi 的工具协议，不是 TS 类型，之前发出去的 20 个 `.d.ts` 没有任何入口能用到。dist 从 150.4 kB 降到 122.7 kB，包体积从 53.1 kB 降到 45.5 kB。

## [0.7.10] - 2026-12-14

### Changed

- 发布瘦身：`files` 去掉 `src`，npm 包只含 `dist/`、两个 README 与 LICENSE；关闭 `sourceMap` 与 `declarationMap`，不再产出 `.map`（这些 map 的 `sourcesContent` 为空，`src` 不发后指向的路径在包里并不存在）。包体积从 111.9 kB 降到 53.1 kB，解包体积从 453.3 kB 降到 185.4 kB。
- `dist/` 不再入库：`git rm --cached` 后加入 `.gitignore`，改为由 `prepare`、`pretest` 和 CI 从 `src/` 构建，源码是唯一事实来源。
- 手动 `npm publish` 前的 `prepublishOnly` 从 `npm run build` 改为 `npm run check`（typecheck + 全量测试），坏测试挡在上传之前。

### Added

- `prepare` 钩子：`npm install`、`npm pack` / `npm publish` 之前以及作为 git 依赖被安装时自动 build，`pi install https://github.com/...` 这类源码安装仍然可用。

## [0.7.9] - 2026-12-14

### Changed

- npm 包收敛为干净运行包：发布内容只包含 `dist/`、`src/`、README 与 LICENSE，`docs/` 与 `CHANGELOG.md` 不再入包；README 的文档与截图链接改为 GitHub 绝对地址，避免 npm 页面出现失效的相对链接。包体积从 457.4 kB 降到 111.9 kB。

## [0.7.8] - 2026-12-14

### Fixed

- 恢复/切换会话时 Pi 可能先渲染 transcript 再触发 `session_start` / `session_tree`；扩展现在会复用已登记的成员重新绑定历史计划，不再把它们清空成独立行，历史分组不会在 resume / switch / fork 后丢失。
- 恢复的历史 `bash` / `powershell` 行不再把“首次绘制时间”当作真实耗时，避免每次 resume 都伪造出 `1ms` 之类的耗时；只有 `durationMs` 或真实 live 起始时间才参与计算。
- `preview` 行统一清洗终端转义、bidi 控制符和制表符；`write` 的原始文件内容、`edit` 的 `details.diff` 与 `args.oldText` 不再可能把控制字符画进终端。
- diff 统计与预览改为按 hunk 判断：`@@` 之后以 `+++` / `---` 开头的真实内容行不再被误当作文件头跳过。
- 配置页与 `/compact-tools reload` / `preset` 修改密度后会重绘仍由插件渲染的旧行，`compact` / `preview` / `diff` 之间的切换立即生效；`native` 往返仍按提示需要 `/reload` 重建旧行。
- 拒绝 `tools.__proto__` / `constructor` / `prototype` 这类会污染配置对象的工具名，并给出 warning。
- 配置保存的写入或 rename 失败时会清理 `.tmp`，不再留下半截临时文件。
- 超过一小时的耗时显示为 `1h 0m`，不再显示 `60m 0s`；`textOf` 按预览上限截断时不会切开 UTF-16 代理对。

## [0.7.7] - 2026-12-13

### Fixed

- 展开 `edit` 时，如果宿主渲染器读不懂结果形状（只认 `edits[].oldText/newText` 与 `details.diff`）而画出一个空块，现在改用结果原文渲染：diff 正文、`undone` 提示和帮助文本都能看到。分组内的成员正文走同一条回退，并且会优先把 `details.diff` 画出来，原生 edit 在组内的完整 diff 不再丢失。原生 `edit` 那种“摘要已由调用区预览呈现、结果区本就为空”的情况仍保持逐像素一致。

## [0.7.6] - 2026-12-13

### Added

- `grouping.kinds` 支持 MCP 通配：`mcp` 覆盖全部 `mcp__<server>__<tool>`，`mcp__<server>__*` 只覆盖单个 server；单独的 `*` 不算通配（加载时给出 warning）。组头计数按命中的 kind 聚合（`mcp 3`），不再让长工具名挤掉目标与耗时。
- CI 增加每周定时任务（周一 03:00 UTC）对 npm `@latest` 的 Pi 跑完整检查；失败时自动开一个 `latest Pi broke the scheduled CI` issue，同标题已有 open issue 则追加评论；之后的成功运行会自动关闭该 issue。

### Fixed

- `grouping.kinds` 的条目会去掉首尾空白，空白项单独给出 warning；单独的 `"*"` 会提示“不是通配”。此前 `" mcp "` 之类的写法会静默匹配不到任何工具。

### Documentation

- 配置文档补充手动编辑 `grouping.kinds` 的三个坑（写真实名、通配只支持结尾 `*`、改完必须 reload）；README 双语说明 MCP 通配。

## [0.7.5] - 2026-12-13

### Fixed

- 流式分片不再被当成最终结果：`hasResult` 只表示“有结果到达”，新增 `isPartial` 和 `isSettled()`。运行中的组头继续显示 running，组耗时也不会在第一个分片就被冻结。
- `read` 读取图片时，`Read image file [image/png]`、`[Image converted from …]`、`[Image: original …]` 说明行不再计为内容行；只有图片、没有正文时显示 `1 image`。
- 空文件的 `read` 显示 `0 lines`，不再留一个没有统计的标题；纯空行文件仍不计数，避免误报。
- 宽度小于 50 列时折叠行最多 1 行预览，两行 diff 只在更宽的终端出现。
- 参数还在流式到达时只画一行 `▸ read …` 占位，参数完整后再显示目标、统计和预览，避免半截路径闪现。
- `edit` 统计优先读结果的 `details.added` / `details.removed`，其次 `details.diff`，再退回参数里的 `oldText/newText` 或 `N edits`；运行中的 `edit` 已按块数显示 `1 edit`。
- 组内成员的正文默认只把前 4 行（加裁剪余量）交给原生渲染器，`… N more lines` 的条数由被裁掉的行补回；长结果不再在每次组头重绘时整段渲染。
- 组头的工具计数在 `grouping.kinds` 运行期变化后仍保留配置顺序，并把新出现的种类补在后面，计数之和始终等于调用数。
- `displayPath` 对相对路径也做 `resolve + relative` 归一：`./src/a.ts`、`src/./nested/../a.ts` 显示为 `src/a.ts`；cwd 之外仍显示 `../x`，绝对路径显示归一后的绝对路径。
- `/reload` 时配置在扩展工厂里先加载一次：Pi 在 `session_start` 之前就重建了聊天，旧实现让重建出来的行按默认密度渲染。
- `/compact-tools group on|off`、`/compact-tools reload`（分组规则变化时）和配置页的分组开关改为从 `sessionManager.buildContextEntries()` 重新计算历史组，已经在屏幕上的历史组不再永久退化成独立行。
- `seedHistoricalGroups({ preserveMembers })` 会删掉已不在 transcript 里的成员并清理登记，重复 `/reload` 不再累积幽灵成员。
- 组重绘按成员去重（`scheduledMembers`）而不是按组早退：图片 detach 或历史重绑时，同组第二个及之后的成员也能重绘。
- 恢复的历史孤立行（有 toolCall、无 toolResult）不再显示 `▸ read …`：宿主恢复 transcript 时从不调用 `setArgsComplete()`，新增 `isHistoricalCall()` 把这类行排除在“参数未完整”之外；它只显示真实目标，也不再假装 `reading…`。

### Changed

- 组内成员行按成员缓存（`member.viewCache`，签名含 result 引用 / `isPartial` / `isError` / base / args / cwd / 宽度 / 内边距 / 背景色 / `bodyExpanded` / config / theme）：500 成员的展开重绘从 46.8ms 降到 0.4ms，流式分片仍会正确失效。
- 折叠组头的目标摘要按 `member.derived` 缓存 `targetOf` 的路径解析结果：500 成员折叠重绘 1.4ms → 0.24ms。
- `scripts/probe-group.mjs` 的图片成员改用 Pi 1.10 的真实文案（`Read image file [image/png]`），探针输出与真实会话一致。
- `native` 密度往返（配置页、`/compact-tools reload`）会明确提示只影响新调用、旧行需 `/reload` 重建；此前切换看起来“没生效”。
- 新增 `npm run bench`（`scripts/bench-group.mjs`）：10–500 成员的折叠/展开耗时、行数与 retained heap 可重复测量。
- 渲染层内部去重：折叠行每帧只解析一次策略、只构建一次 summary，组背景改由 `memberBackground` 统一推导；输出与耗时不变。

### Documentation

- 显示行为、设计稿同步本次行为：参数占位、空文件 `0 lines`、图片说明行、50 列预览上限、重新分组来源、`RowState.isPartial`、成员行缓存与 native 切换语义。

## [0.7.3] - 2026-12-13

### Fixed

- 历史行与 live 组不再互相串组：只有一次首绘的调用可以登记，`/reload`、设置开关等整屏重绘只会复用已登记的成员或渲染为独立行。此前一个新建的 live 组会把重绘中的历史行一并吞进组里。
- `density: "native"` 与分组同时启用时，组内 native 工具的行不再整段消失（历史恢复同样）。native 密度工具现在既不加入组，也不进入历史分组计划。
- `read` 折叠统计改用真实范围：`offset=41, limit=40` 显示 `41-80/120`，被 2000 行截断显示 `1-2000/2500`，尾部 `[Showing lines …]` / `[N more lines …]` 提示行不再计为内容行，也不再依赖不存在的 `details.lines` 字段；`offset=0` 按文件开头处理，不再显示 `0-…`。
- `read` 的尾注只认最后一条非空行：文件内容里恰好引用 `[Showing lines 5-6 of 99]` 之类的文本不会被当成真实范围。
- `find` / `ls` 的 `[N results|entries limit reached]` 尾注不再被当成一条结果；`(empty directory)` 计为 `0 entries`。
- `grep` 只有整条结果等于 `No matches found` 时才报告 `0 matches`；搜索字面量 “no matches” 不再被吞掉。
- `edit` 统计与预览改用 Pi 1.10 的 `edits[].oldText/newText` 和结果里的 `details.diff`；旧 transcript 的 `from/text` 仍作兜底。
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
