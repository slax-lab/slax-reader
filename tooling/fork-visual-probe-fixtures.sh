#!/usr/bin/env bash
# Generate synthetic fixtures for the fork visual-evidence probe. No real data.
# Uses only basic ffmpeg filters (no drawtext/fonts), so it works on minimal builds.
# Before images use a warm palette with narrow blocks; after images a cool palette
# with wide blocks, so the pairs differ visibly. Captions live in the PR body.
set -euo pipefail
out="${1:?usage: fork-visual-probe-fixtures.sh <output-dir>}"
command -v ffmpeg >/dev/null || { echo "ffmpeg is required" >&2; exit 1; }
mkdir -p "$out"
blocks() { # name w h bg fg blockw
  ffmpeg -hide_banner -loglevel error -y -f lavfi -i "color=c=$4:s=$2x$3:d=1" \
    -vf "drawbox=x=24:y=24:w=$6:h=ih-48:color=$5:t=fill,drawbox=x=24+$6+24:y=24:w=$6:h=ih-48:color=$5:t=fill" \
    -frames:v 1 "$out/$1"
}
blocks continue-before.png 932 220 '#efe6da' '#b08968' 287
blocks continue-after.png  932 220 '#e3eef0' '#4f7c8a' 436
blocks calendar-before.png 240 260 '#efe6da' '#b08968' 80
blocks calendar-after.png  240 260 '#e3eef0' '#4f7c8a' 80
# Browsers play H.264 in MP4; other codecs upload fine but do not play inline.
ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libx264 \
  || { echo "ffmpeg lacks libx264; install a full build (macOS: brew install ffmpeg)" >&2; exit 1; }
ffmpeg -hide_banner -loglevel error -y -f lavfi -i "testsrc2=s=640x360:d=3:r=24" -an \
  -c:v libx264 -pix_fmt yuv420p -movflags +faststart "$out/interaction.mp4"
ls -l "$out"
