# 开发与测试

## 环境

- Node.js `>=22.19.0`
- npm
- Pi `>=1.10.0`
- Windows 可用 PowerShell 5.1 或 7；脚本示例默认在仓库根目录执行

```powershell
npm install
npm test
```

`npm install` 会通过 `prepare` 自动 build；`npm test` 的 `pretest` 也会 build，所以通常不用手动跑 `npm run build`。`npm run check` = `typecheck` + `build` + `node --test`。

## 目录

```text
src/           扩展源码
  policy.ts    按工具的折叠密度与分组 kinds
  state.ts     每个 ToolExecutionComponent 共享的 RowState
  grouping.ts  事件驱动分组注册表与边界
  history.ts   恢复会话时的历史分组计划（只读 session entries）
  render/      CompactLines、Frame、summary、GroupCard、guard（空块回退）、result-text（结果上色）
scripts/       无头渲染探针、mock lab、release notes
tests/         渲染与分组断言（node:test）
docs/          文档与截图
dist/          构建产物，不入库；由 build / prepare / pretest 生成
```

`dist/` 不在版本库里：源码是唯一事实来源，`prepare`、`pretest` 和 CI 各自构建。发布物只包含 `dist`、两个 README、LICENSE，不含 `src` 和 source map。

## 无头探针

```powershell
cd .pi-lab
node ..\scripts\probe-builtins.mjs ..\dist\index.js
node ..\scripts\probe-group.mjs ..\dist\index.js
node ..\scripts\probe-render.mjs ..\dist\index.js
```

- `probe-render.mjs`：bash 成功 / 运行中 / 错误 / 展开；
- `probe-builtins.mjs`：内置工具、40 列、edit 展开、无 renderer 工具；
- `probe-group.mjs`：单行、2/5 成员组、失败组、bash 边界、图片 detach、40 列、关闭后的历史组。

`tests/history.test.mjs` 与 `tests/history-render.test.mjs` 覆盖历史计划、边界、图片 detach、`session_start` seed 和真实 `ToolExecutionComponent` 首帧。`tests/guard.test.mjs`、`tests/result-text.test.mjs` 与 `tests/compact.test.mjs` 覆盖空块回退、重绘时的 `lastComponent` 身份、diff 上色与清洗。

## mock lab

`.pi-lab/` 是隔离实验室：独立 `PI_CODING_AGENT_DIR`，不会读写系统 `~/.pi`；Pi 宿主复用根目录 `node_modules`，`.pi-lab` 只保留隔离配置和 fixtures。启动、场景与截图步骤见 [本地 mock provider](mock-lab.zh-CN.md)。

## 相关文档

- [显示行为](behavior.zh-CN.md)
- [配置与命令](configuration.zh-CN.md)
- [发布流程](release.zh-CN.md)
