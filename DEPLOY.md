# Deploy

Static site, built locally and copied to the VPS by hand. No CI.

- **Host / SSH alias:** `minda-vps` (user `mindaadmin`)
- **Path on server:** `/home/mindaadmin/typpy/public` (served as `/usr/share/nginx/html`)
- **How it's served:** docker nginx container `nginx-server` (`/home/mindaadmin/typpy/docker-compose.yml`, image `nginx:latest`, network `npm_web`), fronted by Nginx Proxy Manager (`~/nginx_proxy_manager`, host config `proxy_host/10.conf` for `typpy.online`). `docker-compose.yml` and the `absolute_redirect off;` conf snippet it mounts are versioned here in `infra/` — if the VPS copy ever needs restoring, `scp infra/* minda-vps:~/typpy/` then `cd ~/typpy && docker compose up -d`. `absolute_redirect off;` exists because the backend only speaks plain HTTP (TLS ends at NPM/Cloudflare); without it, nginx's built-in directory redirect (`/about` → `/about/`) emitted an absolute `http://` Location header, silently downgrading every non-trailing-slash request to HTTP for one hop before NPM forced it back to HTTPS — wasteful and one plausible cause of Search Console's "page with redirect" / "redirect error" flags (fixed 2026-10-18).
- **Build:** `npm run build` (runs `prebuild` sitemap script, then Astro; outputs `dist/`; Node >= 22.12.0).
- **Ship:**
  1. `npm run build`
  2. Back up: `ssh minda-vps 'cp -a ~/typpy/public ~/typpy/public.bak-$(date +%F)'`
  3. `rsync -az --delete dist/ minda-vps:/home/mindaadmin/typpy/public/` — **rsync is not installed on the VPS** (confirmed 2026-10-18) and `mindaadmin` has no passwordless sudo to install it, so this fails with "command not found" on the remote side. Until rsync is installed there, sync in place instead (do **not** replace the `public` directory wholesale — see the warning below):
     ```
     ssh minda-vps 'rm -rf ~/typpy/public.new && mkdir -p ~/typpy/public.new'
     COPYFILE_DISABLE=1 tar czf - -C dist --exclude='.DS_Store' . | ssh minda-vps 'tar xzf - -C ~/typpy/public.new'
     ssh minda-vps '
       cp -a ~/typpy/public.new/. ~/typpy/public/ &&
       comm -23 <(cd ~/typpy/public && find . -type f | sort) <(cd ~/typpy/public.new && find . -type f | sort) |
         while IFS= read -r f; do rm -f "$HOME/typpy/public/$f"; done &&
       rm -rf ~/typpy/public.new
     '
     ```
     `COPYFILE_DISABLE=1` stops macOS tar from embedding AppleDouble `._*` resource-fork files that GNU tar on the remote end would otherwise extract as literal junk files. The remote `tar` prints many harmless "Ignoring unknown extended header keyword LIBARCHIVE.xattr.com.apple.provenance" warnings; ignore them (last shipped 2026-12-27 (/solitaire-alternative/ page, then 14 more "X alternative" pages + /alternatives/ hub); before that 2026-12-24 (homepage: hero removed; page opens on a plain h1 tagline ("the cozy typing games to chill.") over the "Four games to play" section with looping GIF previews for Tidy, Mend, Words and Ladders and Jumble; promo videos in listing-assets/video + capture scripts in scripts/video); before that 2026-12-16 (homepage rebuild, Type Rush + ZenType Reverse demoted, Jumble nav); before that 2026-12-15 (Jumble + TypeFall titles, Jumble typo fix); before that 2026-12-10 (Words and Ladders repeat-word penalty + Race power cards, after rimba_backend 0.2.16); before that 2026-12-08, fifth time (review fixes: Words and Ladders prefill/hint/ladder count/last hop/mobile chips, Tidy prompt timing + max button + localized stats, survey delay); before that 2026-12-08, fourth time (Jumble 5 hints per game); before that 2026-12-08, third time (Tidy size buttons mobile fix); before that 2026-12-08, second time (Tidy daily streak + words typed in localStorage); before that 2026-12-08 (Tidy 12-word start + size buttons, Mend round_start on first keystroke, Words and Ladders 4 moving ladders); before that 2026-12-05 (Jumble game + how-to page + blog post); before that 2026-11-30 (Mend game + how-to page, then the ten-games blog post); before that 2026-11-15 (Words and Ladders); before that 2026-11-06 (twice: Tidy hub + learn-chinese + tidy-zh, then gtag fix + `?notrack=1` + Momotaro + slang pages); before that 2026-10-30, trailing slashes on all internal links to stop GSC "Page with redirect" flags).
- **Do not replace the `public` directory itself** (`mv`, `rm -rf` + recreate, etc.) — `nginx-server`'s Docker bind mount is attached to that directory's inode, so swapping in a new directory at the same path silently breaks the mount (the container keeps serving an empty/stale view) until `docker restart nginx-server`. Sync files *into* the existing directory instead, as above.
- **Restart requirements:** none for a normal in-place sync; nginx serves the new files directly. Only needed if the `public` directory itself was ever replaced (see above) — `docker restart nginx-server`.
- **Env vars / secrets:** none for the site. AdSense and the GA4 ID (gtag only; GTM removed 2026-10-21, it double-fired page_view) are in `src/layouts/Layout.astro`. The standalone Tidy-template pages (`tidy`, `tidy-es`, `tidy-ja`, `tidy-ms`, `tidy-zh`, `folktales/ja/momotaro/play`, `slang/ja/play`, `games/words-and-ladders`, `games/mend`, `games/jumble`) don't use the layout, so each carries its own GA4 tag (`G-FKXKL01WVD`) and sends `round_start` / `round_complete` events with `game`, `language`, `room_size` (and `duration_s`). The other seven games send the same two events (plus `game`, `language`, sometimes `score`) via `src/lib/track.js`. `public/words-and-ladders.txt` (dictionary for Words and Ladders, regenerated by `scripts/build-ladder-words.py <en_US.dic>`) ships with the normal build.
- **Git:** `origin` is `https://github.com/sooonism/typpy-online.git`, branch `main`.

## Multiplayer (Words and Ladders: Race, beta)

Page `/games/words-and-ladders-race/` (unlisted: `noindex`, excluded from the sitemap in `scripts/generate-sitemap.mjs`, linked from nowhere). It is static like everything else but talks to **rimba_backend** (`wss://api.rimbasystem.com/socket/websocket`, channel `ladder:CODE`; `POST https://api.rimbasystem.com/api/typpy/rooms` creates a room; local dev uses `localhost:4001`). The room code in `?room=` is the only credential, no sign-in. Rooms are in memory on the backend, so **a rimba_backend deploy/restart ends every live room** (deploy in a quiet hour). `public/share-prompt.js` (post-game WhatsApp share + 1/3/5 review, posted to `POST /api/typpy/feedback`) ships with the normal build and is loaded next to `poll.js` on every page. The race is **turn based** (one player types, the others watch the word animate; 60 s per turn, then it passes on) and the channel protocol is `v: 2`: a page and a backend of different versions refuse each other with "reload the page", so **ship the backend and the site together** (backend first). Ship order: backend first, then this site. Backend details are in `rimba_backend/DEPLOY.md`. Power cards (Shift 3, Block 3, Letter Bomb, Shield) need the backend's `card` event: deploying the site without that backend leaves those four cards failing with "couldn't be used". Feedback is read with SQL on table `typpy_feedback` in the `rimba` database.

## Bing Webmaster Tools

Verified 2026-10-20 via the `<meta name="msvalidate.01" content="FDCE188679599DD2E14450C8E7AF810B" />` tag in src/layouts/Layout.astro (one token per Bing account, same on all sites). **Do not remove it** or Bing drops verification. Sitemap submitted: https://typpy.online/sitemap.xml.

## IndexNow

Key file `public/b52fe43a7c38c995c3b5ff2a819a95c1.txt` (same key on all four sites) is served at the site root. After any deploy that adds or changes pages, re-ping: `~/gitlab/pi_agents/marketing-agents/scripts/indexnow.sh <host> [sitemap-url]` (sitemap defaults to `/sitemap.xml`; tinymath and tinyform use `/sitemap-index.xml`). Set up 2026-10-20.

Note from the 2026-12-12 deploy (Smol Launch badge in `src/components/footer.astro`): backup `~/typpy/public.bak-2026-12-12-smollaunch`, then extracted `dist/` over `public/` in place (tar, no stale-file removal, since only the footer changed). Verified: `curl -s https://typpy.online/ | grep -c smollaunch` → 1.
