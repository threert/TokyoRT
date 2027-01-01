#!/bin/zsh
# tools/film.sh shot [size] [more VIEW] [host flags]: plays one shot of the film into out/film/<shot>/, a picture to each frame.
set -e; cd ${0:a:h}/..; n=$1; size=${2:-960x540}; more=${3:-}; shift $(( $# < 3 ? $# : 3 )); d=$PWD/out/film/$n; rm -rf $d; mkdir -p $d
long=$(node -e 'import(process.cwd() + "/film/shots.ts").then(m => process.stdout.write(String(Math.round(m.shotOf(process.argv[1]).bars * 128))))' $n); frames=$(( long + 1 + ${HOLD:-182} ))
PRELUDE="globalThis.VIEW={shot:'$n',base:'/${CITY:-city}'${more:+,$more}};" tools/run.sh src/film.ts film-$n --frames $frames --size $size --sequence $d --timeout 3000 "$@" | tee $d.log | grep -v "AttributeNode\|\] wrote" | cut -c1-300
