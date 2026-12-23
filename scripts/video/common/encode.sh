#!/bin/bash
# encode.sh <work_dir> <out_mp4> [WxH]   — audio.wav + frames/all -> H.264/AAC MP4 (default 1920x1080)
set -euo pipefail
WORK="$1"; OUT="$2"; SIZE="${3:-1920x1080}"
mkdir -p "$(dirname "$OUT")"
ffmpeg -y -loglevel error -framerate 30 -start_number 1 -i "$WORK/frames/all/frame_%05d.png" -i "$WORK/audio.wav" \
  -vf "scale=${SIZE}:flags=lanczos" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -profile:v high -level 4.1 \
  -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$OUT"
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate -of default=nw=1 "$OUT" | tr '\n' ' '; echo
