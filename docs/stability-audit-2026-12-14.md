# 稳定性审计报告（2026-12-14）

审计对象：`@moonqianqiu/pi-compact-tools` 0.7.7（审计完成后升版为 0.7.8）
审计目标：发布前确认不存在明显 bug、设计错误或高概率潜在问题；修复后复测，确认修正有效且未引入新问题。

## 审计范围

- `src/` 全部源码：扩展入口、分组状态机、历史规划、策略解析、配置与配置页、命令、渲染组件、工具函数。
- `tests/` 全部测试，共 15 个测试文件。
- 文档与实现的一致性：README、配置文档、设计/决策/backlog。
- 上游 Pi 1.10 的会话恢复、`session_start`、`session_tree`、`ToolExecutionComponent` 重绘与 renderer 解析时机。

## 已修复问题

| 级别 | 问题 | 修复 |
| --- | --- | --- |
| 高 | 恢复/切换会话时 Pi 可能先渲染 transcript、后触发 `session_start` / `session_tree`；原逻辑只在 `reason === "reload"` 时保留已登记成员，其它路径会把成员清空，历史分组永久退化为独立行 | 新增 `hasRegisteredMembers()`；两个会话事件都按实际登记情况选择 rebind，不再无条件清空 |
| 中 | 历史 `bash` / `powershell` 行把“首次绘制时间”当作真实起始时间，恢复会话后伪造 `1ms/2ms` 耗时 | 历史行或缺失 `startedAt` 时不再计算 elapsed，只认真实 `durationMs` 与 live 起始时间 |
| 中 | `preview` 可能直接绘制 `write` 原始内容、`edit` 的 `details.diff` / `args.oldText`，终端转义、bidi 控制符会进入屏幕 | 统一经 `previewSafe()` 清洗；diff 与预览路径同样先 `sanitizeText` |
| 低 | diff 统计/预览把所有 `+++` / `---` 开头的行都当文件头，hunk 内真实内容被少计或跳过 | 改为按 `@@` 进入 hunk；hunk 内同前缀内容按增删行处理 |
| 中 | 配置页/`/compact-tools reload`/`preset` 修改密度后，已上屏的 `compact` / `preview` / `diff` 行不重绘，文档声称可立即生效 | 新增渲染行登记表与 `repaintRenderedRows()`；密度变更后安全重绘；`native` 往返仍提示需 `/reload` |
| 低 | `tools.__proto__` / `constructor` / `prototype` 会改写配置对象原型而不是新增工具 | 解析时拒绝并给出 warning，配置原型保持 `Object.prototype` |
| 低 | 配置写入或 rename 失败会残留 `.tmp` | 写入与 rename 统一捕获，失败时尽力清理临时文件 |
| 低 | 超过 1 小时的耗时显示为 `60m 0s` | 增加小时分支：`1h 0m` |
| 低 | `textOf` 按 UTF-16 长度截断可能切开代理对 | 截断边界回退一个码元，避免半个 emoji |
| 低 | 展开/兜底正文保留 `\t`，影响宽度和背景填充 | 结果正文与 diff 正文统一展开为 4 个空格 |
| 低 | 组内 bash 长命令使用右截断，standalone 使用中间截断，尾部信息丢失不一致 | 组内标题复用 shell/search 的中间截断规则 |

同时清理了两处代码格式问题，并在配置文档、CHANGELOG 中同步行为说明。

## 回归与验证

- `npm run check`：typecheck 通过，**180 tests / 180 pass / 0 fail**。
- `tests/history-render.test.mjs` 连续运行 3 次，均为 `# fail 0`，确认新增的“先渲染后 session_start”用例稳定。
- `npm run bench`：500 成员折叠 0.265ms、展开 0.85ms；1000 成员 retained heap 3.1MB，未出现明显性能回退。
- `npm pack --dry-run`：发布包只包含 `dist`、`src`、README 与 LICENSE；`docs` 与 `CHANGELOG.md` 按发布策略排除，README 的文档与截图链接已指向 GitHub；构建产物中没有调试日志。
- 逐项复核新增逻辑：历史 rebind、配置重绘、diff hunk 判断、控制字符清洗、截断与耗时格式化均有对应回归测试或现有测试覆盖。

## 发布前结论

- 当前工作树中的修复已通过完整测试与基准，未发现阻断发布的 bug。
- `native` 密度往返仍需 `/reload` 重建旧行，这是 Pi 在创建行时固定 renderer 的宿主行为，不是本次可修复的插件缺陷；配置页与命令已明确提示。
- 审计后已将版本升到 `0.7.8` 并更新 CHANGELOG、README 与设计文档；未执行 `git commit`、打 tag 或 `npm publish`，提交与发布需由维护者确认。
