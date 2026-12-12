# 第三方扫描口径记录：Socket 为什么给 75 分

不是质量评价，是**安装面评价**。这个文件记录一次实测快照和逐条归属，避免以后（自己或别人）对着 socket.dev 的分数犯嘀咕，或者误以为代码有问题。

## 快照

`@moonqianqiu/pi-compact-tools@0.3.0`，2026-12-12 观测：

| 维度 | 分 |
|---|---|
| Overall | **75** |
| Supply Chain Security | **76** |
| Vulnerability | 100 |
| Quality | 100 |
| Maintenance | 91 |
| License | **70** |

同页面的包元数据：周下载 0、维护者 1、创建 4 小时、Issues+PRs 0。

总分不是五项平均（平均是 87），Socket 的公式里还有按告警严重度和项目规模的缩放，实测落在最低两项（76、70）附近。

## 分数在量什么：整个安装面，不是本仓库

- 本包 **0 个运行时依赖**，只有 2 个 peer：`@earendil-works/pi-coding-agent`、`@earendil-works/pi-tui`。
- 但 `pi-coding-agent@1.10.0` 自己有 **23 个直接依赖**（`undici`、`jiti`、`quickjs-wasi`、`photon-node`…），展开三十来个包。
- 告警页每条后面都写 `Found N instances in N packages`，实测值是 18、19、26、30 —— 与这棵树的规模吻合，与"本包只有一个 `dist/index.js`"完全不吻合。

也就是说：**一个只改渲染的扩展，继承了整个 coding agent 的网络、shell、文件系统画像。**

## 三处可举证的偏差

1. **Install scripts** —— 本包 `package.json` 只有 `prepublishOnly` 和 `prepack`（发布时跑，安装时不跑），安装阶段不执行任何脚本。
2. **Deprecated** —— 对 `pi-coding-agent` 的 23 个直接依赖逐个查了 npm 元数据，**没有一个是弃用的**；这条落在更下一层，点不开单包明细（需登录）。
3. **New author ×2** —— 首次发布本来就是新作者，信息量为零。

另有一条有意思的对照：`pi-tiny-better-edit`（MIT 许可证）与本文这个包（MPL-2.0）在 socket 上拿到**同一组** 76 / 70。两个完全不同的代码库、不同许可证，Supply Chain 与 License 分毫不差，说明这两项由共享的 peer 树和平台口径决定，与代码质量、许可证选择都没有关系。

## 各告警归属

| 告警 | 页面计数 | 实际归属 | 本包该不该改 |
|---|---|---|---|
| Network access | 18 包 | pi 依赖树 | 否 |
| Filesystem access | 19 包 | pi 依赖树 | 否 |
| Environment variable access | 30 包 | pi 依赖树 | 否 |
| URL strings | 26 包 | pi 依赖树 | 否 |
| Shell access | 7 包 | pi 依赖树（agent 要跑命令） | 否 |
| Debug access / Dynamic require / Uses eval | 5 / 2 / 2 包 | pi 依赖树 | 否 |
| Minified code | 8 包 | 依赖里的打包产物 | 否 |
| High entropy strings | — | 依赖里的哈希/密钥字面量 | 否 |
| AI-detected anomaly / risk | 29 / 2 实例 | 启发式打标，散在多个包 | 否 |
| Unmaintained | 18 包 | 五年未更新的传递依赖 | 否 |
| Low CVE | 1 | 传递依赖，低危 | 否（随 peer 升版消失） |
| Deprecated | 1 | 更下层依赖，无法确指 | 否 |
| Install scripts | — | 非本包（见上） | 否 |
| New author | 2 | 其中一条就是首次发布 | 否 |
| Socket optimized override | — | 建议换更轻的依赖 | 可选 |

## 结论与重审触发

不据此改任何代码。这个分数对个人新包天然偏低，不影响安装、不影响 CI、也不会被 npm 或 pi 当作风险。

什么时候回来看这份记录：

- 周下载量起来后 Maintenance 明显变化 —— 说明人气才是主导项；
- `pi-coding-agent` 升大版本 —— 依赖树一换，18/30 这些数字应当同步变；
- 出现 **Critical / High** 级告警 —— 这才是需要当天处理的级别（本记录里一条都没有）；
- Socket 修改聚合口径 —— 那时整张表要重测。
