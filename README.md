# 笔记（端到端加密 + GitHub Pages）

仓库里只有 `docs/` 下的**密文**和阅读器；明文和密码留在本机，不进 git。
打开站点输一次密码，之后浏览器记住，不再问。

## 目录

- `source/` 明文笔记（gitignore，只在本机）
- `docs/` 提交的密文站点（`index.html` + `manifest.json` + `*.enc`）
- `.secret` 密码（gitignore，本机独有）
- `.salt` 加密盐（非秘密，随仓库提交，固定不变）
- `build.mjs` 明文 → 密文
- `unpack.mjs` 密文 → 明文（换机后补新笔记）
- `note.sh` 统一入口

## 常用

- `./note.sh new 标题` 按今天新建一篇
- `./note.sh build` 重新加密生成站点
- `./note.sh serve` 本地预览 http://localhost:3000
- `./note.sh sync` 拉最新 + 还原新笔记 + 重新加密 + 提交推送
- 换机第一步永远 `./note.sh sync`

## 首次在两台机器上

1. 各自 `git clone` 私有仓库
2. 各自 `printf '%s' '密码' > .secret`
3. 写笔记 → `./note.sh sync`

## 部署到 GitHub Pages

仓库 Settings → Pages → 选 `main` 分支、根目录 `/`（或把 `docs/` 设为发布目录）。
因为只有密文，仓库设为**公开**也能用；想更稳妥就设私有（Pages 需 Pro）。
