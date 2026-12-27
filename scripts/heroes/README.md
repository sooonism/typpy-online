# Typpy hero / OG images

1200x630 PNG hero images in `public/og/`, one per game page, guide / learn page, blog post
and alternative page. Each image pairs the page's title with a real gameplay still of the
game the page is about (warm cream + signal red, Plus Jakarta Sans, same palette as
`DESIGN.md`).

- `shots/` — raw gameplay stills (2400x1350 at 2x). `tidy`, `mend`, `jumble` and
  `words-and-ladders` are frames from `listing-assets/video/*-demo-16x9.mp4`; the Tidy
  language versions, `zentype`, `zentype-reverse`, `typespace`, `typefall`, `typerush`,
  `scrambletype` and `vowelsplit` are captured from the built site (`dist/`).
- `capture-shots.mjs` — re-captures `shots/`.
- `build-heroes.mjs` — renders the definitions (game heroes, blog heroes, alternative
  heroes from `src/data/alternatives.json`) into `public/og/`.

## Rebuild

```bash
# 1. build + serve the site (only needed for capture-shots.mjs)
npm run build
(cd dist && python3 -m http.server 4399 --bind 127.0.0.1 &)

# 2. recapture the gameplay stills (optional; shots/ is committed)
node scripts/heroes/capture-shots.mjs              # all
node scripts/heroes/capture-shots.mjs mend tidy    # or pick some

# 3. render the hero images (any name or substring filters the list)
node scripts/heroes/build-heroes.mjs
node scripts/heroes/build-heroes.mjs hero-tidy wordle Tidy_20261018
```

Naming: game heroes are `hero-<game>.png` (Tidy versions: `hero-tidy-es.png` etc.),
alternative pages `hero-<slug>-alternative.png`, `/alternatives/` hub `hero-alternatives.png`,
blog heroes `<post-slug>.png` (same convention as the 2026-05 SVG set).
