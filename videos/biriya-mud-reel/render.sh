#!/usr/bin/env bash
# usage: render.sh clips_dir stems_dir out.mp4 [-raw]   (PY = python with numpy, fonttools, brotli)
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd); PY=${PY:-python3}; W=$(mktemp -d)
"$PY" - "$D/../../scripts/assets/heebo" "$W" <<'P'
import sys
from fontTools.ttLib import TTFont
for s in ("hebrew", "latin"):
    f = TTFont(f"{sys.argv[1]}/heebo-{s}-900-normal.woff2"); f.flavor = None; f.save(f"{sys.argv[2]}/{s}.ttf")
P
"$PY" "$D/scripts/make-music.py" "$W/music.wav" "$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["total"])' "$D/edl${4:-}.json")" &
"$PY" "$D/scripts/cut.py" "$D/edl${4:-}.json" "$1" "$W/cut.mp4" "$W/ride.wav"; wait $!
"$PY" "$D/scripts/mix.py" "$D/edl${4:-}.json" "$2" "$W/ride.wav" "$W/music.wav" "$D/captions${4:-}.json" "$W/mix.wav" "$1"
"$PY" "$D/scripts/make-captions.py" "$D/captions${4:-}.json" "$W/c.ass"
ffmpeg -v error -y -i "$W/cut.mp4" -i "$W/mix.wav" -map 0:v -map 1:a -vf "ass=$W/c.ass:fontsdir=$W" -shortest \
  -c:v libx264 -preset veryfast -crf 20 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$3"
rm -r "$W"
