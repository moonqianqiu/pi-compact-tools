# 发布流程

## 包与权限

- npm 包：[@moonqianqiu/pi-compact-tools](https://www.npmjs.com/package/@moonqianqiu/pi-compact-tools)
- npm 包只包含 `dist/`、README 与 LICENSE；`src/`、source map、`docs/` 与 `CHANGELOG.md` 都不进包，README 中的文档与截图链接使用仓库绝对地址，避免 npm 页面死链。
- `dist/` 不入 git：源码是唯一事实来源，`prepare` / `pretest` / CI 各自构建。从 git 地址安装（`pi install https://github.com/...`）依赖 `prepare` 自动 build，只认源码的安装方式在本仓库不成立。
- GitHub：`moonqianqiu/pi-compact-tools`
- 许可证：MPL-2.0

首次发布（`0.2.0`）使用 npm token。之后在 npm 包设置的 **Settings → Trusted Publisher** 中绑定 GitHub 仓库 `moonqianqiu/pi-compact-tools`、workflow `publish.yml`（Environment 留空，勾选 **Allow npm publish**），由 GitHub Actions 通过 OIDC 发布，不再保存长期 token。

## 发布新版本

版本号必须与 tag 一致：

```powershell
npm version patch   # 或 minor / major
git push origin main --follow-tags
```

手动 `npm publish` 会先跑 `prepublishOnly` 里的 `npm run check`（typecheck + 全部测试），不会再只编译就上传。

推 `v*` tag 会触发 `.github/workflows/publish.yml`：

1. 校验 tag 与 `package.json` 版本；
2. 安装 npm 上最新的 Pi；
3. 执行 `npm run typecheck`、`npm test`、`npm pack --dry-run`；
4. `npm publish --access public`，Trusted Publisher 自动附带 provenance；
5. 从 `CHANGELOG.md` 提取当前 tag 的版本段落，生成 GitHub Release 正文；
6. 同名 Release 已存在时更新正文；CHANGELOG 缺少版本段落时回退到 GitHub 自动生成说明。

手动触发时填写已存在的 tag。`publish` job 会跳过已存在的 npm 版本，`release` job 仍会更新 Release 正文。

## Release 正文

正文来自 `CHANGELOG.md` 的版本段落，例如：

```markdown
### Fixed

- ...

### Documentation

- ...

**Full Changelog**: https://github.com/moonqianqiu/pi-compact-tools/compare/v0.7.1...v0.7.2
```

提取脚本：`scripts/release-notes.mjs`。

## CI

CI 在 Ubuntu 和 Windows 两个 runner 上跑同一套测试，并在测试前安装 npm `@latest` 的 Pi，保证兼容性承诺始终对应当前最新版，而不是锁文件里的旧版本。

```text
.github/workflows/ci.yml       push main / PR / 手动
.github/workflows/publish.yml  v* tag / 手动
```
