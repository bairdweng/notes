#!/usr/bin/env bash
# 笔记仓库助手：新建 / 加密 / 还原 / 预览 / 同步
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
cmd="${1:-}"
need_node() { command -v node >/dev/null 2>&1 || { echo "需要 node 20+"; exit 1; }; }

case "$cmd" in
  new)
    title="${2:-}"; [ -z "$title" ] && { echo "用法: ./note.sh new 标题"; exit 1; }
    d=$(date +%F); t=$(date +%H:%M); dir="source/${d%%-*}"; mkdir -p "$dir"
    f="$dir/${d}-${title}.md"; [ -e "$f" ] && { echo "已存在: $f"; exit 1; }
    sed -e "s/{{title}}/${title}/g" -e "s/{{date}}/${d}/g" -e "s/{{time}}/${t}/g" _template.md > "$f"
    echo "已创建: $f"
    ;;
  build)  need_node; node build.mjs ;;
  unpack) need_node; node unpack.mjs ;;
  serve)
    port="${2:-3000}"
    echo "预览地址: http://localhost:${port}  (Ctrl+C 结束)"
    ( cd docs && python3 -m http.server "$port" )
    ;;
  sync)
    need_node
    if git remote get-url origin >/dev/null 2>&1; then
      git pull --rebase --autostash || { echo "拉取失败，先处理冲突"; exit 1; }
    fi
    node unpack.mjs
    node build.mjs
    git add -A
    git diff --cached --quiet || git commit -m "note: $(date '+%F %H:%M')"
    if git remote get-url origin >/dev/null 2>&1; then
      git push && echo "已同步到远端"
    else
      echo "已本地提交（未配置 origin，跳过推送）"
    fi
    ;;
  *) echo "用法: ./note.sh new 标题 | build | unpack | serve [端口] | sync"; exit 1 ;;
esac
