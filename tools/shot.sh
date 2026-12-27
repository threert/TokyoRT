#!/bin/zsh
# tools/shot.sh name x,z,height x,z,height ['{"more":"VIEW"}'] [host flags]: a picture from a height above the ground to another.
set -e; cd ${0:a:h}/..; n=$1; view=$(node tools/view.mjs "$2" "$3" "${4:-{\}}"); shift 4 2>/dev/null || shift $#
PRELUDE="${GLOBALS:-}globalThis.VIEW=$view;" TILES= tools/run.sh ${ENTRY:-src/still.ts} $n --frames ${FRAMES:-150} --size ${SIZE:-1600x900} --shot $PWD/out/$n.png "$@"
