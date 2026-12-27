#!/bin/zsh
# tools/dev.sh [name…]: bakes the cells round the views of tools/views.json into dev/, a city of its own that shares the rest with core/.
set -e -o pipefail; cd ${0:a:h}/..; mkdir -p dev; T=data/city/tiles/centre
for f in core/*; do n=${f:t}; case $n in near.bin|far.bin|side.bin|cells.ndjson|index.bin|world.json) ;; *) [[ -e dev/$n ]] || ln $f dev/$n;; esac; done
[[ -n $KEEP ]] || rm -f dev/{near,far,side}.bin dev/cells.ndjson
ONLY=$(node -e 'const v=JSON.parse(require("fs").readFileSync(process.env.VIEWS??"tools/views.json")),n=process.argv.slice(1);console.log((n.length?n:Object.keys(v)).map(k=>v[k].cells.map((c,i)=>i<2?c-(c&1):c+1-(c&1)).join(",")).join(" "))' $@) REDO=${REDO-1} node --max-old-space-size=8000 bake/city.ts $T dev 2>&1 | tail -${TAIL:-3}
node --max-old-space-size=6000 bake/world.ts $T dev | tail -1
