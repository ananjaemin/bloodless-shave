#!/bin/sh
# 규칙 테스트(네이티브). 명령줄 도구 SDK가 Xcode 링커보다 새로우면 링크가 깨져서 Xcode SDK를 지정한다.
set -eu
cd "$(dirname "$0")/../game"
export PATH="$HOME/.blood/bin:$PATH"
SDKROOT="${SDKROOT:-$(DEVELOPER_DIR=$(xcode-select -p) xcrun --sdk macosx --show-sdk-path)}"
export SDKROOT
# Shop 하나가 3MB라 기본 스택(8MB)에 두 개를 올리면 넘친다.
ulimit -s 65520
blood test --release "$@"
