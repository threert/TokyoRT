#!/bin/sh
# tools/link.sh: the packages that the city shares with the engine are the engine's own, so that there is one three.js.
# npm takes links away that it did not make: run this after every npm install (tools/setup.sh does).
set -e
cd "$(dirname "$0")/.."
mkdir -p node_modules/.bin
# Each package by itself, never the folder of a scope: npm goes into that and removes the engine's packages.
for p in $(cd engine/node_modules 2>/dev/null && ls -d @threert/* @types/* @webgpu/*) earcut polygon-clipping sharp three typescript; do
  [ -e "engine/node_modules/$p" ] || { echo "engine/node_modules/$p is missing: npm ci --prefix engine" >&2; exit 1; }
  case $p in @*) up=../../; [ ! -L "node_modules/${p%/*}" ] || rm "node_modules/${p%/*}"; mkdir -p "node_modules/${p%/*}" ;; *) up=../ ;; esac
  rm -rf "node_modules/$p"
  ln -s "${up}engine/node_modules/$p" "node_modules/$p"
done
ln -sf ../typescript/bin/tsc node_modules/.bin/tsc
