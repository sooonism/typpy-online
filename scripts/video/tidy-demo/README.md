# Tidy demo video (22.3 s, 1920x1080, 30 fps)

Output: `listing-assets/video/tidy-demo-16x9.mp4` and `listing-assets/video/tidy-demo-poster.png`.

Built from the real game in `dist/` (serve it locally; the live site is not touched).
A seeded `Math.random`, a virtual `requestAnimationFrame` clock and a hidden rAF stepper make
every frame reproducible. Title, captions, fades and the end card are a DOM overlay on the page.

## Re-render

```bash
# 1. serve the built site (dist/) on 127.0.0.1:4399
(cd dist && python3 -m http.server 4399 --bind 127.0.0.1 &)

# 2. capture frames + timeline to /tmp/tidy-demo (about 2.5 min; use PREVIEW_FRAMES=0,75,180 for spot checks)
BASE=http://127.0.0.1:4399 node scripts/video/tidy-demo/capture.mjs

# 3. synthesize soundtrack from timeline.json
python3 scripts/video/tidy-demo/make_audio.py

# 4. encode
ffmpeg -y -framerate 30 -start_number 1 -i /tmp/tidy-demo/frames/all/frame_%05d.png -i /tmp/tidy-demo/audio.wav \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -profile:v high -level 4.1 \
  -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart listing-assets/video/tidy-demo-16x9.mp4
```

## Timeline (seconds)

| Clip | Starts | What |
|---|---|---|
| main | 0.00 | Title card, 50-word room of seed 22; type `settle`, `climb` (2 copies), `amber` (2 copies) |
| ending | 11.57 | Fast-forward (off camera) to 50 copies of `cloud`; type it; `clarity` appears |
| es / ja / zh / ms | 15.23 / 16.30 / 17.27 / 18.43 | `vivir = to live`, `家具 (kagu) = furniture`, `蛋糕 (dangao) = cake`, `buku = book` |
| endcard | 19.40 | `scripts/video/tidy-demo/endcard.html` |

Files: `capture.mjs` (Playwright, deterministic capture + overlays), `make_audio.py` (numpy synth),
`endcard.html` (end card scene), `probe.mjs` (environment check).
