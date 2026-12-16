#!/usr/bin/env bash
# Octop Lite Full 一键构建打包：构建前端并生成可上传的主题 ZIP。
set -euo pipefail
cd "$(dirname "$0")"

npm run build

rm -f octop-lite-full.zip
# theme.json 放 ZIP 根目录（官方两种结构都接受：根目录或单顶层目录）
zip -qr octop-lite-full.zip theme.json preview.svg dist

echo "打包完成: $(pwd)/octop-lite-full.zip"
ls -lh octop-lite-full.zip
echo "dist 总大小: $(du -sh dist | cut -f1)"
