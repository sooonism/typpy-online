#!/bin/bash
# Homepage preview GIFs (640x360, 12 fps, looping) cut from the 16:9 full promo videos.
# Usage: bash scripts/video/make_gifs.sh
set -euo pipefail
V=listing-assets/video
OUT=public/games
FILTER="fps=12,scale=640:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=192:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle"
mkgif() { # name start duration
  ffmpeg -y -loglevel error -ss "$2" -t "$3" -i "$V/$1-demo-16x9.mp4" -vf "$FILTER" -loop 0 "$OUT/$1.gif"
  echo "$OUT/$1.gif $(du -h "$OUT/$1.gif" | command cut -f1)"
}
mkgif tidy 4.95 2.25
mkgif mend 4.95 2.90
mkgif jumble 4.85 2.15
mkgif words-and-ladders 6.95 2.80
