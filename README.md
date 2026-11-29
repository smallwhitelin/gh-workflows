# gh-workflows

给纯前端项目用的 GitHub Actions 可复用工作流。三个文件，按需拼装。

## 包含什么

| 文件 | 作用 |
|---|---|
| `deploy-site.yml` | **一键式**：检查 → 浏览器实测 → 发布到 Pages。一般用这个 |
| `check.yml` | 语法检查（所有 JS 跑 `node --check`）+ 单文件体积 + 仓库体积 |
| `smoke.yml` | 起静态服务，用 Playwright 打开页面，检查报错 / 404 / 关键元素是否存在 |
| `pages.yml` | 只发布到 GitHub Pages |

## 怎么用

在你项目里建 `.github/workflows/deploy.yml`，内容：

```yaml
name: deploy

on:
  push:
    branches: [main]

jobs:
  ci:
    uses: smallwhitelin/gh-workflows/.github/workflows/deploy-site.yml@main
    permissions:          # 必须写，跨仓库调用不会继承模板里的权限
      contents: read
      pages: write
      id-token: write
    with:
      build-dir: "."
```

检查、浏览器实测、发布按顺序跑完。**`permissions` 那三行不能省**，少了会报 `startup_failure`。

第一次用之前，到仓库 **Settings → Pages → Source** 选 **GitHub Actions**。

三个现成的例子在 `examples/`：

- `static-site.yml`：纯静态站点，检查 + 浏览器实测 + 发布
- `vite-build.yml`：需要 `npm run build` 的项目，产物在 `dist/`
- `check-only.yml`：只检查不发布，适合 PR 门禁

## 参数

### check.yml

| 参数 | 默认 | 说明 |
|---|---|---|
| `node-version` | `22` | Node 版本 |
| `check-glob` | `**/*.js` | 要检查的文件 |
| `ignore-glob` | `vendor/**,node_modules/**,**/*.min.js` | 排除路径，逗号分隔 |
| `max-file-mb` | `5` | 单个文件体积上限 |
| `max-repo-mb` | `50` | 仓库体积上限（不含 `.git`） |

### smoke.yml

| 参数 | 默认 | 说明 |
|---|---|---|
| `serve-dir` | `.` | 要服务的目录；有 `server.py` 就用它，否则用 `python3 -m http.server` |
| `serve-port` | `8080` | 端口 |
| `page-path` | `/` | 打开的路径 |
| `wait-ms` | `12000` | 打开后等多久再检查（给 WebGL / 异步加载留时间） |
| `expect-selector` | `canvas` | 必须存在的元素，比如 `#app` 或 `canvas` |
| `fail-on-console-error` | `true` | 控制台 error 是否算失败 |
| `ignore-console` | `Cross-Origin-Opener-Policy` | 允许出现的报错关键词，逗号分隔 |

失败时会自动上传截图到 Actions 的 Artifacts（`smoke-screenshot`，保留 7 天）。

### pages.yml

| 参数 | 默认 | 说明 |
|---|---|---|
| `build-dir` | `.` | 要发布的目录 |
| `build-command` | 空 | 发布前执行的构建命令，留空则不构建 |
| `run-check` | `true` | 发布前是否先跑 check.yml |

## 为什么用可复用工作流

三个项目共用同一套检查逻辑，改一处全部生效，不用每个仓库复制一份 YAML。
项目里那几行只有 `uses:`，不写脚本，改坏不了。

## 踩过的坑（都是实测撞出来的）

| 现象 | 原因 | 解法 |
|---|---|---|
| `startup_failure`，没有 job、没有日志 | 跨仓库调用共享工作流时，调用方没写 `permissions` | 调用 job 里补 `permissions: {contents: read, pages: write, id-token: write}` |
| `startup_failure` | 可复用工作流里用了 `type: boolean` 输入 | 全部改成字符串 |
| `startup_failure` | 三层嵌套：A→B→C，且 B、C 用 `./` 相对引用 | 只嵌套一层；子工作流用 `owner/repo/.github/workflows/x.yml@main` 绝对引用 |
| `Cannot find module .../scripts/smoke.mjs` | 共享工作流只会 checkout 调用方的仓库，拿不到模板里的脚本 | smoke.yml 里额外 `checkout` 一次模板仓库到 `.gh-workflows` |
| 输入全变空串，默认值失效 | 调用方传了 `with: xxx: ${{ inputs.xxx }}`，而 inputs 为空 | 调用方用 `${{ inputs.xxx \|\| '默认值' }}` |
| `LIMIT: unbound variable` | `run:` 里写 `${{ inputs.xxx }}` 被当成 shell 变量展开 | 输入一律走 `env:`，脚本里用 `$VAR` |

## 注意

- `@main` 表示引用本仓库 main 分支的最新版。想锁定版本可以改成 `@<commit-sha>`
- Playwright 首次安装 Chromium 约需 1~2 分钟，smoke 任务整体约 3 分钟
- Pages 的 `environment` 需要仓库开启 Pages 才会自动创建

## 许可

MIT
