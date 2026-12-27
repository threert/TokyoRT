#!/bin/zsh
# tools/sheet.sh shot [columns] [rows]: pictures of a shot played by film.sh, evenly spread, on one sheet: out/film/<shot>.jpg
cd ${0:a:h}/../out/film; r=$(grep -a -o "roll [0-9]*" $1.log | grep -o "[0-9]*"); n=$(ls $1 | wc -l); c=${2:-3}; w=${3:-3}; s=$(( (n - r - 1) / (c * w - 1) )); ffmpeg -loglevel error -y -start_number $r -i $1/%05d.png -vf "select='not(mod(n,$s))',scale=${W:-720}:-1,tile=${c}x${w}:padding=4" -frames:v 1 -q:v 3 $1.jpg
