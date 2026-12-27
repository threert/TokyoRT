#!/bin/sh
# tools/setup.sh: the engine, its packages, the models of cars and the fonts, and the client for this machine.
# The survey data is a step of its own: README.md.
set -e
cd "$(dirname "$0")/.."
NAME=tokyort-assets-1.tar.xz
SHA=c4a465348ad74b38a75025273c117545e3ef2445f9cdfdf38d049888c065b113
URL=https://github.com/threert/TokyoRT/releases/download/assets-1/$NAME

git submodule update --init engine
npm ci --prefix engine --no-audit --no-fund
npm ci --no-audit --no-fund
sh tools/link.sh

if [ ! -d fonts ] || ! ls models/*.glb >/dev/null 2>&1; then
  mkdir -p out
  curl -fL --retry 3 -o "out/$NAME" "$URL"
  GOT=$( (command -v sha256sum >/dev/null && sha256sum "out/$NAME" || shasum -a 256 "out/$NAME") | cut -d' ' -f1)
  [ "$GOT" = "$SHA" ] || { echo "$NAME is not what was published: $GOT" >&2; exit 1; }
  tar xJf "out/$NAME"
  rm "out/$NAME"
fi

npm run build:hybrid --prefix engine
