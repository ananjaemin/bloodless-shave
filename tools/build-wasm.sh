#!/bin/sh
# game/ 을 dist/game.wasm 으로 컴파일한다. Apple Clang에는 wasm32가 없어 Homebrew LLVM/LLD를 쓴다.
set -eu
cd "$(dirname "$0")/../game"
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC="${BLOOD_CC:-/opt/homebrew/opt/llvm@20/bin/clang}"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-/opt/homebrew/opt/lld@20/bin/wasm-ld}"
mkdir -p ../dist
blood build shave --emit cdylib --target wasm32-unknown-unknown -o ../dist/game.wasm
