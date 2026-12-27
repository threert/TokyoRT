#!/bin/sh
# tools/play.sh [city dir]: builds the city with a window of its own and opens it.
set -e
cd "$(dirname "$0")/.."
T=$PWD
CITY=${1:-city}
[ -e "$CITY/world.json" ] || { echo "$CITY/world.json is missing: bake a city first (README.md)" >&2; exit 1; }
(cd engine && node cli/threert.ts build --renderer hybrid --project "$T" --entry src/main.ts --html main.html --assets "$T/$CITY" --out "$T/out/play")
exec "$T/out/play/threert-hybrid"
