#!/usr/bin/env bash
# usage: render.sh source.mp4 stems_dir out.mp4   (PY = python with numpy, fonttools, brotli)
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd); PY=${PY:-python3}; W=$(mktemp -d)
"$PY" - "$D/../../scripts/assets/heebo" "$W" <<'P'
import sys
from fontTools.ttLib import TTFont
for s in ("hebrew", "latin"):
    f = TTFont(f"{sys.argv[1]}/heebo-{s}-900-normal.woff2"); f.flavor = None; f.save(f"{sys.argv[2]}/{s}.ttf")
P
"$PY" "$D/scripts/make-music.py" "$W/music.wav" "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1")"
"$PY" "$D/scripts/mix.py" "$1" "$2/vocals.flac" "$2/no_vocals.flac" "$W/music.wav" "$D/captions.json" "$W/mix.wav"
"$PY" "$D/scripts/make-captions.py" "$D/captions.json" "$W/c.ass"
ffmpeg -v error -y -i "$1" -i "$W/mix.wav" -map 0:v -map 1:a -vf "scale=1080:1920:flags=lanczos,ass=$W/c.ass:fontsdir=$W" \
  -c:v libx264 -preset veryfast -crf 20 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$3"
rm -r "$W"
