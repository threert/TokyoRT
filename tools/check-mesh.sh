#!/bin/zsh
# tools/check-mesh.sh <tiles dir> "x z" "x z" …: check-mesh.ts on several cells at once.
t=$1; shift; r=0; p=(); for c in "$@"; do node ${0:h}/check-mesh.ts $t ${=c} & p+=($!); done; for i in $p; do wait $i || r=1; done; exit $r
