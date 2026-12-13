#!/usr/bin/env bash
# Builds both intro films: frames (Chromium), sound (Node), then ffmpeg. Output: video/woven/out/raj-intro-{en,fa}.mp4
set -euo pipefail
cd "$(dirname "$0")"
node sound.mjs
for lang in en fa; do
  [ "${SKIP_FRAMES:-}" = 1 ] || node render.mjs "$lang"
  ffmpeg -loglevel error -y -framerate 30 -i "out/$lang/f%04d.png" -i out/sound.wav \
    -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -profile:v high -movflags +faststart \
    -c:a aac -b:a 128k -shortest "out/raj-intro-$lang.mp4"
  cp "out/$lang/f0000.png" "out/raj-intro-cover-$lang.png"
  ffprobe -v error -show_entries stream=codec_type,width,height,r_frame_rate:format=duration,size -of compact "out/raj-intro-$lang.mp4"
done
