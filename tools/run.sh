#!/bin/zsh
# tools/run.sh entry.ts name [host flags]: build and run a scene headless. PRELUDE is put before the script.
set -e; T=${0:a:h:h}; cd $T/engine; e=$1; o=$2; shift 2
# Use the same desktop entry root as tools/play.ts. The package manifest
# scopes the downloadable player to web/ and cannot see these local scenes.
[[ "$e" = /* ]] || e="$T/$e"
node cli/threert.ts build --renderer hybrid --entry "$e" --html "$T/main.html" --assets "$T/${CITY:-city}" --js-only --out "$T/out/run/$o" --quality high --denoiser temporal > /tmp/tk-build-$o.log 2>&1 || { tail -30 /tmp/tk-build-$o.log; exit 1; }
[ -n "$PRELUDE" ] && { print -r -- "$PRELUDE" | cat - $T/out/run/$o/sample.js > $T/out/run/$o/s.js; mv $T/out/run/$o/s.js $T/out/run/$o/sample.js; }
# JavaScriptCore compiles nothing in a program without this right, and runs scripts ten times slower.
H=$T/out/run/host; [ -e $H -a ! out/hybrid/threert-hybrid -nt $H ] || { cp out/hybrid/threert-hybrid $H.new; [ $(uname) = Darwin ] && codesign -s - -f --entitlements $T/tools/jit.entitlements $H.new 2>/dev/null; touch $H.new; mv $H.new $H; }
ln -f $H $T/out/run/$o/threert-hybrid
exec $T/out/run/$o/threert-hybrid --script $T/out/run/$o/sample.js "$@" 2>&1 | grep --line-buffered -v "^\[log\] entry"
