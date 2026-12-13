# 决策记录

只记"选了一条路、放弃了另一条"的决定。每条都要能回答**什么情况下我们会翻案**——没有重审触发的决定，要么是物理事实，要么是习惯。

写法：`决定` 一句话；`替代方案` 是当时真实考虑过的；`重审触发` 必须是可观察的信号（数字、报错、上游变动），不能是"觉得不合适"。

| 日期 | 决定 | 替代方案 | 何时重审 |
|---|---|---|---|
| 2026-12-12 | 图片成员单独一行；前面前缀、后面连续成员各自保留/重建组 | 图片成员及后续成员全部退出当前组 | 真实 TUI 里发现图片在组头时会误伤后面的文本 read；如果后续重新组导致图片串位再回退 |
| 2026-12-12 | 历史恢复用 `buildContextEntries()` 预生成分组计划，再让现有 registry 复用；不重注册工具、不遍历 TUI 组件树 | 只靠 live `renderCall` 顺序动态分组；从 `getBranch()` 重建；patch `Container`/`InteractiveMode` | Pi 的 `renderInitialMessages()` 改用非 `buildContextEntries` 的数据源，或历史恢复出现跨消息误分组 |
| 2026-12-12 | `/reload` 不 reset 已渲染的历史成员，而是把计划重新绑定到现有 member | 跳过 reload；清空重画；让 Pi 再重建一次聊天 | Pi 调整 reload 的 `beforeSessionStart` / `session_start` 时序，或重绑在真实 TUI 中造成闪烁 |
| 2026-12-11 | 只做渲染层：`renderCall/renderResult`，不改工具定义、不重注册、不改参数 | 重注册内置工具以挂渲染器；给 schema 加 `displaySummary` 字段 | Pi 提供公开的"显示元数据"API，且不会增加模型输入；否则不翻案 |
| 2026-12-11 | 不做 intent，折叠标题只从已有参数/结果推导 | 模型在工具调用里写一句 `displaySummary` | 不需要重新注册工具、且字段零 token 成本（目前看不到路径） |
| 2026-12-11 | 分组用 head-only + 0 行隐藏，不画大边框、不遍历 TUI 组件树 | 遍历 `chat.children` 聚合真实行；整卡边框 | `renderShell:"self"` 的 0 行语义被上游改掉，或分组在真实会话里误判超过 1/10 |
| 2026-12-12 | 分组默认开启，只合并连续的 read/grep/find/ls，≥2 个才成组；bash/edit 永不进组 | 默认关闭；对所有工具分组；按 turn 强行合并 | 真实使用中"行消失"造成误判/找不到调用；其他专用工具需要纳入分组 |
| 2026-12-12 | `turn_end` 不切组；只有用户消息、custom 消息/条目、非空 assistant 文本和非分组工具切组。live 与历史重建使用同一套边界 | 在 `turn_end` 关闭当前组；按 assistant turn 计数强行切组 | 出现同一 user turn 内跨多个 assistant 循环误合并，或历史重建与 live 再次不一致 |
| 2026-12-13 | 结果变化只重绘组头；只有成员进出组（图片拆分、历史重绑）才重绘全部成员。组头是唯一绘制者，隐藏成员恒为 0 行 | 每次结果都 invalidate 整组（v0.7.2 及以前）；只重绘 head 且不管成员进出 | 真实 TUI 中出现组头没跟上新结果，或成员进出后残留旧行 |
| 2026-12-13 | 只有一次首绘能登记调用；整屏重绘（设置开关、`/reload`）只查询已有成员，历史 id 永不被 live 组收养 | 任何未登记的 `renderCall` 都当作新调用（v0.7.2 及以前）；靠一次性 `historicalToolCalls` 快照 | Pi 改变 `lastComponent`/`updateDisplay` 的重绘语义，或出现新的"行被重建但不是新调用"路径 |
| 2026-12-13 | `density: "native"` 的工具不参与分组，也不进历史分组计划 | 先建组、渲染时再跳过（导致组头无人绘制，整段行消失） | Pi 提供组卡之外的绘制者，或 native 行需要纳入组计数 |
| 2026-12-13 | 带 `parentToolCallId` 的嵌套调用（`ctx.executeTool()`）在 start/update/end 全部忽略 | 让嵌套调用成为组成员；只在 end 时补结果 | Pi 给嵌套调用单独的事件通道，或交互 UI 开始为它们建行 |
| 2026-12-13 | 统计缓存只在行完成后生效，键用 `result.content` 数组；流式中每帧重读 | 以 `{content, details}` 包装为键缓存（宿主每次重绘都新建包装，永不命中）；完全不缓存 | Pi 开始复用同一个 result 包装对象，或流式输出改为整数组替换而非原地改写 |
| 2026-12-13 | `read` 尾部 notice 只认最后一条非空行 | 向上扫最多 4 行（文件内容引用 notice 文本时会误判范围） | Pi 在 notice 之后还会追加别的输出 |
| 2026-12-13 | `saveConfig()` 先写 `.tmp` 再 `rename` | 直接覆盖写（进程中断会留下半截 JSON，下次启动回退默认值） | Windows 上 rename 覆盖失败，或需要保留配置文件符号链接 |
| 2026-12-12 | `grep` / `find` 在非默认 path 时显示 `in <相对路径>`；默认 cwd、空 path、`.` 省略，`glob` 第一版不进标题 | 始终显示 cwd；把 glob 也拼进标题 | 真实会话中仍无法判断搜索范围，或 glob 成为主要过滤条件 |
| 2026-12-12 | 结果被 limit / byte truncation 截断时，在可见计数后加 `+`，表示下界；`grep` 的 `linesTruncated` 追加 `· lines truncated` | 显示精确总数（当前数据做不到）；只写 `limit` 不标数字 | 上游 details 提供精确 total，或 `+` 被误解成数量本身。2026-12-13 已部分触发：`read` 用 `details.truncation.totalLines` 与尾部 notice 给出精确范围；`find`/`ls`/`grep` 仍只有 limit 标记，继续用 `+` |
| 2026-12-12 | 组头 running 只在 live 且组未关闭时显示；全部 pending 用 `running…`，部分用 `N running`，running 期间抑制耗时 | 历史 closed 组也显示 running；运行中持续显示 elapsed | 历史恢复出现 pending 背景却没有 running 导致误判，或长任务中 running 不够显眼 |
| 2026-12-12 | 组头按信息优先级分档：counts `≥60`、失败/通过/running `≥50`、唯一目标 `≥70`、耗时 `≥50`；40 列只留 `▸ N calls` | 所有宽度统一显示全部 parts；只保留 counts | 真实窄终端中 running 或失败数被挤掉，或宽终端仍显得信息不足 |
| 2026-12-12 | 只承诺最新 Pi：peer `>=1.10.0`；devDependencies 用 `^1.10.0`，CI 和 publish 前都安装 npm `@latest` 再跑测试 | 继续固定 1.9.1 并维护多版本矩阵 | 上游出现破坏性 API 变更时，先修兼容再放宽；不为旧版本回退 |
| 2026-12-12 | 组头在宽度 ≥70 时显示唯一目标摘要（首个目标 + 其余唯一目标数） | 只显示调用/工具计数；显示全部目标 | 目标摘要挤掉失败统计，或真实使用中 `+N` 被误解为调用数 |
| 2026-12-12 | bash/powershell 长命令从中间截断，保留开头命令名和结尾路径/参数 | 继续末尾截断；只保留命令首段 | 中间截断造成命令辨识困难，或短终端下尾部信息仍被挤掉 |
| 2026-12-12 | CI 使用 Ubuntu + Windows 双 runner，并在测试前安装最新 Pi | 只跑 Ubuntu + 锁文件版本 | 最新 Pi 在 CI 中不稳定，或 Windows runner 成本不可接受 |
| 2026-12-12 | 分组展开保留一级到位，但成员正文超过 4 行默认截断；点击成员标题/省略行展开该成员全文，不做全员二级折叠 | 一次展开全部成员全文；每个成员都变成独立折叠面板 | 完整输出高度不可接受，或用户需要按成员钻取；若截断后仍找不到内容再升级 |
| 2026-12-12 | bash/powershell 成功/运行中 1 行（命令 + 状态 + 耗时），失败 2 行（退出码 + 首行错误）；输出默认隐藏，点开看全文 | 保持 2 行末行预览；把连续 bash 也成组 | 真实使用中需要频繁点开才能判断结果，或长命令输出必须默认可见 |
| 2026-12-11 | 按工具策略（line/preview/count/stat/hidden/native），不搞一刀切两行 | 所有工具统一两行 | 默认策略表覆盖 95% 使用场景、无人改配置；连续三个月没有配置 issue |
| 2026-12-12 | 第三方工具走"通用兜底 + schema 签名 profile"，不按包名写死 | 为 `pi-tiny-better-edit` 写特例 | schema 识别误判率 > 5%，或同类工具出现两种互斥的参数形状 |
| 2026-12-12 | 不强制全局折叠，只让自己的行默认折叠 | `session_start` 调 `setToolsExpanded(false)`（nicknisi 的做法） | Pi 提供按行/按扩展的折叠 API；否则尊重用户的 Ctrl+O 状态 |
| 2026-12-12 | 不接管 Ctrl+O，使用宿主 `app.tools.expand`；不注册快捷键、不替换 editor、不 patch InteractiveMode | 自定义 editor 拦截按键；让用户把 `app.tools.expand` 改到别的键后抢 `ctrl+o`；patch `setToolsExpanded` | Pi 开放 per-row 展开 API，或取消 `app.tools.expand` 的 reserved 限制；否则不翻案 |
| 2026-12-12 | edit diff 的变更词强调从终端反色改为加粗，保留红/绿前景，不出现红绿背景块 | 保留 Pi 原生反色；完全去掉变更词强调 | Pi 的 `renderDiff` 提供关闭 intra-line 反色的公开选项，或终端反色不再产生整块背景 |
| 2026-12-12 | v0.3.0 的 `group/preset` 命令只改运行时配置，不写 `config.json` | 命令直接改写用户文件；每条命令都做文件合并 | 用户明确要求命令持久化，或配置文件格式支持无损写回 |
| 2026-12-12 | `/compact-tools` 无参数打开 `ctx.ui.custom` 配置页；页面修改先写盘、再应用运行时，失败则不应用 | 配置页只改运行时；命令统一负责持久化 | 用户希望配置页也能"暂存/取消"，或写盘失败需要在页面内回滚 |
| 2026-12-12 | 配置页语言用 `config.language` 持久化，默认 `zh-CN`；只翻译配置页，工具行保持原生工具名 | 跟随系统 locale；把整份 TUI 输出都本地化 | 用户明确要求组卡/命令输出也跟随语言，或需要第三种语言 |
| 2026-12-12 | 显示模式最终收敛为 `compact/preview/diff/native`；`edit` 默认 `diff`（第一个变更块的首个 `-` 和 `+`，最多两行），旧 `generic` 映射为 `preview` | 保留 `generic` 独立模式；让 `preview` 对 edit 固定两行 | 出现多个需要 diff 预览的工具，再考虑通用 `diff` 语义 |
| 2026-12-11 | 不复制 AGPL/GPL 代码；MIT 代码可借鉴但保留声明 | 直接复用 saifymatteo / schovest 的实现 | 永不翻案（法律约束，不是偏好） |
| 2026-12-12 | 许可证采用 MPL-2.0；保留文件级 copyleft 与 MIT/Apache 代码的兼容空间 | 继续使用本地原 MIT | 出现必须整库 relicensing 的合并或法律要求，或主要贡献者明确要求 MIT/Apache |
| 2026-12-13 | `grouping.kinds` 支持 `mcp` 与 `mcp__<server>__*` 前缀通配（单独的 `*` 不算通配），条目先 trim；组头计数按命中的 kind 聚合，按配置顺序排列 | 只认精确全名（用户必须逐个列出 MCP 工具）；沿用 `config.tools` 的冒号前缀（对 `mcp__x__y` 无效）；按原始工具名逐段计数（组头被长名挤爆） | Pi 改变 MCP 注册名格式，或上游提供统一的工具分类 |
| 2026-12-13 | kind 不做配置页开关；行文案不做 i18n。只补文档、做 MCP 通配，并在 backlog 记录重估条件 | 配置页加 kind 列表；文案跟随 `language` 并迁移全部断言 | 非技术用户需要频繁切 kind，或配置页已有可复用二级列表；中文用户明确反馈组头文案不自然 |

## 文档地图

- [文档索引](README.md) — 当前有效文档与归档入口
- [设计稿](design.zh-CN.md) — 视觉规格、每工具契约、状态机、架构（当前实现规格）
- [行为摘要](behavior.zh-CN.md) — 折叠形态、分组、历史恢复、边界
- [配置与命令](configuration.zh-CN.md) — config.json、模式、预设、配置页
- [开发与测试](development.zh-CN.md) — 本地开发、探针、mock lab
- [发布流程](release.zh-CN.md) — tag、npm、GitHub Release
- [Backlog](backlog.zh-CN.md) — 观察中、明确不做与 0.7.x 已交付
- [版本记录](../CHANGELOG.md) — Keep a Changelog 格式的发布历史
- [九个插件的对比与实现剖析](comparison.zh-CN.md) — 源码级对照
- [Socket 评分口径记录](notes/socket-score.zh-CN.md) — 75 分是怎么来的、哪些告警不属于本包
- [早期项目规划（归档）](archive/project-plan.zh-CN.md) — v0.1–v0.7 阶段历史，不再维护
- 兼容性矩阵：CI 覆盖最新 Pi × Ubuntu/Windows；旧的 1.9.1 事实记录保留在对比文档中
- 测试计划：探针、`node:test` 快照、隔离实验室；真机 TUI 验收清单已通过
