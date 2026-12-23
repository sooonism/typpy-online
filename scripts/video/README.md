# Typpy promo videos

Four 16:9 demo videos (1920×1080, 30 fps, H.264 + AAC), same warm template as the Tidy one:
title card → real gameplay with captions → a payoff clip → end card. No voiceover; music bed +
key ticks and soft chimes, so they work muted.

| Game | 16:9 | 9:16 (vertical) | 16:9 short |
|---|---|---|---|
| Tidy | 22.3 s | 22.3 s | 14.6 s |
| Mend | 23.0 s | 23.0 s | 17.1 s |
| Jumble | 21.4 s | 21.4 s | 13.9 s |
| Words and Ladders | 20.3 s | 20.3 s | 16.0 s |

Files in `listing-assets/video/`:
`<game>-demo-16x9.mp4`, `<game>-demo-9x16.mp4`, `<game>-demo-16x9-short.mp4`
and posters `<game>-demo-poster.png` (16:9) and `<game>-demo-9x16-poster.png` (vertical).

The 9:16 cut is the same script, staged for a 1080×1920 frame (540×960 CSS at 2×):
vertical overlay sizes (smaller title, captions near the top edge; Tidy's captions sit under the
room-size buttons), a portrait end card, and per-game CSS (Mend/Jumble centred and slightly
larger type; Words and Ladders' own mobile layout with the board at 2× canvas resolution).
Tidy's portrait room (seed 22) picks its own words: `whisper`, `flare`, `drip`, ending word
`meadow`; its language clips use `lento`, `笑顔 (egao)`, `可靠 (kekao)`, `ikan`.

The short cut drops to the essential beats: one on-camera solve, straight to the payoff
(Tidy's last word / Mend's mended card / Jumble's 13-letter word / WaL's ladder jump and OVEN
on the crown), then a 2.5 s end card. Tidy's short skips the language cuts.

All four record the real game pages from `dist/` (never the live site) and composite the title,
captions and veil as a DOM overlay. Source: `scripts/video/`.

---

## Shot scripts

### Mend — 22.4 s (`mend/capture.mjs`, seed 2)

| Time | Shot | Caption |
|---|---|---|
| 0.0–2.5 | Title: "Mend. A quiet word puzzle with no timer." Board pops in behind | |
| 2.5–5.0 | Board of 31 broken pieces, "12 words left to mend" | Words, broken into pieces. |
| 5.1–8.3 | Type **rainbow** → pieces glow, others dim, `rain` + `bow` fly together at center, hold, drift away | Type a word you can build. → Watch it come together. |
| 8.4–12.5 | Type **mountain** → its 3 pieces (`mou` `nt` `ain`) gather and leave; progress 10/12 | No timer. No score. No rush. → Every mended word leaves the board. |
| 12.5–19.5 | (fast-forward: 9 words) One word left: **chocolate** → its 3 pieces gather → cream overlay "mended — All 12 words are whole again." | One word left. |
| 19.5–22.4 | End card: typpy.online/mend | |

### Jumble — 21.4 s (`jumble/capture.mjs`, seed 7)

| Time | Shot | Caption |
|---|---|---|
| 0.0–2.5 | Title: "Jumble. Unscramble the word. First and last letters stay put." (Start clicked behind the title) | |
| 2.5–4.9 | Play screen: LENGTH 6, scrambled `aochnr` (a…r in green), progress 6→13, 3 hearts | First and last letters stay put. |
| 5.0–7.0 | Type **anchor** ⏎ → ✓ +60, bar fills a step, LENGTH 7 | Unscramble it, then press Enter. |
| 7.1–8.9 | Hint clicked → `l a _ _ _ _ n`, Hint (4 left); type **lantern** ⏎ → ✓ +75, LENGTH 8 | Stuck? Hint reveals a letter. |
| 9.0–12.5 | LENGTH 8 word (`ptorflam` = platform) on screen; veil | Each solve adds one more letter. |
| 12.5–18.5 | (fast-forward 8–12 letters) LENGTH 13 `eaorrxidntray` with crown lit: type **extraordinary** ⏎ → ✓ +165, then card: 🏆 "You reached 13 letters!" — score 900, 8 solved, 100% | Reach 13 letters to win. |
| 18.5–21.4 | End card: typpy.online/jumble | |

### Words and Ladders — 20.3 s (`words-and-ladders/capture.mjs`, seed 26)

Board enlarged to fill the frame, page header hidden, canvas drawn at 2× (DPR patch).

| Time | Shot | Caption |
|---|---|---|
| 0.0–2.5 | Title: "Words and Ladders. A word chain on a snakes-and-ladders board." | |
| 2.5–5.0 | 10×10 snake board, crown top-left, 4 dashed ladders, panel "Start here: type JUMP…" (START WITH ANY, MIN 4) | Type a word. Letters fill the path. |
| 5.0–6.9 | Type **JUMP** ⏎ → J, U, M, P pop along the path; only P stays; "Next word: min 6 letters, start with 'P'." | Only the last letter stays. |
| 7.0–9.8 | Type **PURPLE** ⏎ → six letters fill row 1; the E jumps the ladder from row 1 col 9 to row 6 col 2! Progress 58/99 | End on a ladder and you climb. |
| 9.8–12.3 | "LADDER!" status, new requirement (E, min 6), veil | Reach the crown to win. |
| 12.3–17.4 | (fast-forward: 5 words) One word to the crown: **OVEN** fills cells 96–99, N lands on the crown, green ring, 99/99 | One word to the crown. |
| 17.4–20.3 | End card: typpy.online/words-and-ladders | |

The fast-forward words are chosen by a small planner in `capture.mjs` (reads the board state from
the DOM, the ladder pairs from canvas pixels, and the word list from `public/words-and-ladders.txt`).
It avoids reusing words (the game halves repeats) and lands on a common 3–6 letter word for the
on-camera finale.

---

## How the capture works

- **Real game**: `dist/` served locally on `127.0.0.1:4399`; analytics/poll/share-prompt requests blocked.
- **Deterministic state**: seeded `Math.random` (same words, same board, same ladders every run).
- **Deterministic time**: `common/lib.mjs` injects a fake clock — `setTimeout`, `setInterval`,
  `requestAnimationFrame`, `performance.now`, `Date` — stepped once per frame from Node
  (`window.__vstep(ms)`). CSS animations and transitions are driven by hand: after each step every
  animation in `document.getAnimations()` is paused and its `currentTime` advanced by one frame.
- **Headless Chromium runs with `--disable-gpu`**: with software compositing, screenshots never
  stall when manually driven animations finish or are removed.
- **Overlay**: Plus Jakarta Sans (local woff2, route-fulfilled) title card + caption pill + cream
  veil, applied per frame from Node (`titleState`, `captionState`).
- **Audio**: `common/make_audio.py` synthesizes the warm pad + plucks bed, key ticks, letter blips,
  clear chimes and the ladder "jump" from `timeline.json` (events written by each capture script).
- **End card**: `common/endcard.html` with per-game copy and floating word tiles.

### Re-render a video

```bash
# serve dist/ on 127.0.0.1:4399
(cd dist && python3 -m http.server 4399 --bind 127.0.0.1 &)

# capture frames + timeline to /tmp/video/<game> (about 1.5 min)
node scripts/video/mend/capture.mjs            # or jumble / words-and-ladders / tidy-demo
PORTRAIT=1 node scripts/video/mend/capture.mjs # 9:16  -> /tmp/video/mend-v
SHORT=1 node scripts/video/mend/capture.mjs    # short -> /tmp/video/mend-s
# spot-check stills: PREVIEW_FRAMES=0,75,180 node ...
# board state only:   PROBE=1 node scripts/video/words-and-ladders/capture.mjs

# soundtrack + encode (third arg is the output size; default 1920x1080)
python3 scripts/video/common/make_audio.py /tmp/video/mend/timeline.json /tmp/video/mend/audio.wav
bash scripts/video/common/encode.sh /tmp/video/mend listing-assets/video/mend-demo-16x9.mp4 1920x1080
bash scripts/video/common/encode.sh /tmp/video/mend-v listing-assets/video/mend-demo-9x16.mp4 1080x1920

# Tidy uses its own audio script (argv: timeline out.wav) and WORK dir:
#   PORTRAIT=1 -> /tmp/tidy-demo-v, SHORT=1 -> /tmp/tidy-demo-s
python3 scripts/video/tidy-demo/make_audio.py /tmp/tidy-demo-v/timeline.json /tmp/tidy-demo-v/audio.wav

# poster frame
ffmpeg -y -ss 7.30 -i listing-assets/video/mend-demo-16x9.mp4 -frames:v 1 listing-assets/video/mend-demo-poster.png
```

Variants share the same seeds and beats as the 16:9 full cut (except Tidy's portrait room and
language words noted above, and WaL's default seed, now 26 everywhere).

Tidy's video lives in `scripts/video/tidy-demo/` (same visual template, its own deterministic
rAF stepper because the game is canvas-only).
