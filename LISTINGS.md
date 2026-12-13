# Typpy directory and launch listings

Process and rules: `~/gitlab/pi_agents/marketing-agents/_shared/backlink-strategy.md`.
Site list: `.../_shared/backlink-directories.md`. Owner approves each submission and presses the final Submit.
Worked example: `~/gitlab/tinyqr/LISTINGS.md`. Prepared 2026-12-12. **Nothing submitted yet** (a Reddit r/WebGames post went up 2026-11-09, see `OUTREACH.md`).

## Fit check (2026-12-12)

Free browser games, ad-funded. This is a game site, not a SaaS tool. The launch directories (DailyLaunch, StartupBase,
PeerPush, Launching Next) list indie products and free tools, but some may reject games; agents must stop and report if a
category or rule excludes games. SaaS, B2B and AI directories do not fit. Better places: game and indie-game sites, typing
and language-learning communities (see `OUTREACH.md`). Games run in the browser, so itch.io-style listings are possible
(owner uploads; not done by agents).

## Facts (typpy.online, 2026-12-12)

- **Name:** Typpy ("Happy Typing"). **URL:** https://typpy.online. **Support email:** none on the site. **Owner to supply** (do not use a personal address).
- **Pricing label:** Free (ad-supported, Google AdSense). No signup.
- **What it is:** cozy typing games with no timer and no score pressure, free in the browser.
- **Games on the site now:** Tidy (flagship: clear a room of words by typing them; no clock; in English, Spanish, Japanese romaji, Malay and Chinese pinyin), Mend (new: rebuild broken words), Words and Ladders.
- **Learn pages:** Spanish, Japanese and Chinese typing practice, a Malay typing game, a type-accents page.
- **Progress:** stored in your browser only.
- **Do not claim:** accounts, leaderboards, a mobile app. `PRODUCT.md` mentions older timed games (TypeFall, Type Rush and others) that are not in the live menu. Say "calm typing games", not that every game is untimed, unless you check each game first.
- **Tagline 40:** Cozy typing games. No timer.
- **Tagline 80:** Relaxing typing games with no timer and no score pressure, free in your browser.
- **Short (~160):** Typpy is a set of cozy typing games with no timer and no score pressure. Clear a room of words, rebuild broken ones, and let your typing settle. Free in your browser, no signup.
- **Features (5):** 1 No timer, no score; 2 Free, no signup; 3 Tidy in five languages; 4 Typing practice for Spanish, Japanese, Chinese and Malay; 5 Plays on desktop and mobile web.
- **Who it is for:** casual players taking a break, writers, language learners who want to type faster.
- **Categories:** Games, Typing, Education, Casual games, Language learning. **Tags:** typing game, relaxing game, no timer, word game, typing practice, browser game, language learning.
- **Platform:** Web.
- **Maker comment:** Hi, I made Typpy because most typing games are speed tests. Tidy is the opposite: a pile of words drops into a room and you clear it by typing them. No clock, no score, no game over. It also comes in Spanish, Japanese (romaji), Malay and Chinese (pinyin), with the meaning shown when you clear a word. It is free, runs in the browser, and is supported by ads. I'd like to know whether "no pressure" is a feature or just boring.

**Long description, 150+ words**

Typpy is a collection of cozy typing games with no timer and no score pressure. Most typing games are speed tests. Typpy is for the opposite mood: you sit down, type, and let the words settle.

Tidy is the flagship. A cluttered pile of words drops into a room and you clear it by typing them. Typing a word removes every copy of it, whatever was resting on it tumbles, and the room slowly empties. There is no clock, no score and no game over. Tidy comes in English, Spanish, Japanese (typed in romaji), Malay and Chinese (typed in pinyin), and shows the meaning of each word when you clear it, so you pick up vocabulary while you type.

Mend is a newer game where every word has been broken into pieces. Type the words you can rebuild and watch each one come together, glow and drift away. Words and Ladders is another word game on the site.

Typpy also has practice pages for typing Spanish, Japanese, Chinese and Malay, and a page for typing accented letters. Everything is free, runs in your browser on desktop and mobile web, and needs no signup. Your progress stays in your own browser. Typpy is supported by ads.

## Assets

| Item | File |
|---|---|
| Logo 512x512 | `listing-assets/logo-512.png` (copy of `public/typpy_logo.png`) |
| Social image | `public/og/default.png` |
| Screenshots 16:9 | **Still to make** (Tidy, Mend, Words and Ladders). `public/games/*.png` are older game shots. |

## Submission log

| Date | Where | Submitted by | Result / URL | Link followed? | Notes |
|---|---|---|---|---|---|
| 2026-11-09 | r/WebGames | owner | posted (Tidy, hook_calm) | n/a | See `OUTREACH.md` |
| 2026-12-12 | (agent prep, nothing submitted) | agent filled, owner submits | Launching Next, StartupBase (draft `/submissions/typpy`; tags Indie Games, Browser Games, Language Learning), PeerPush (Gaming), Smol Launch (tag Education), Share Your Startup (category game), Verified Tools ("Games & Fun", software-only rule: decide) | n/a | DailyLaunch not filled (shared draft collision; has a Games category). LinkCentre signed out. None excluded games. Left for owner: logo/screenshots, consent, email, final buttons. |

- 2026-12-12 | StartupBase | BLOCKED: only one submission can be pending per account, and one is already pending, so this product can't be scheduled yet. RESUBMIT LATER once the pending one is approved/live. Draft is saved at startupbase.io/submissions/typpy; pick the FREE plan, never paid.

- 2026-12-12 | Share Your Startup | Form only works in Safari. In Chrome the "Post it" button stays disabled after the bot check, so the owner must post it in Safari.

- 2026-12-12 | Launching Next | Typpy submitted, listing #199734, in queue about 4 months. Skipped the $99 Fast-Track.

- 2026-12-12 | DailyLaunch | Typpy form filled in Chrome (name, typpy.online, tagline "Cozy typing games. No timer.", long description, Games, Free, Web app). Owner still to do: upload logo + a screenshot (both required), step 2 support a maker, step 3 badge is optional and changes nothing, press Submit for review. TinyForm submitted by owner just before.

-  DailyLaunch in review, launch 2027-02-07. Smol Launch in review, free week Apr 5-11 2027. PeerPush: saved but NOT published, still need "Select Publishing Option" (free queue). StartupBase: draft, not scheduled (blocked by one-pending rule; also needs logo for tinyform/tinymath).

- 2026-12-12 | PeerPush | Typpy in the free launch queue, position #19635 (about 3 months). Verified mark needs the PeerPush badge on typpy.online (not added).

### 2026-12-13 session log (what was done, in order)

- Screenshots made (1280x720, `listing-assets/`, untracked): see the assets list in this repo's kit. Headless Chrome for static pages; Tidy (Typpy) needed a real browser tab.
- Smol Launch badge added to the site footer and deployed in place (backup first, extract over live dir, no clear). Verified with `curl -s <site> | grep -c smollaunch` = 1. Details in `DEPLOY.md`. Not committed.
- Smol Launch: Free Verified plan, confirmed pages show "In review", week 2027-04-05. Paid "Jump the line $19" and the card-required trial were skipped.
- StartupBase blocked (one pending per account; TinyQR is the pending one). Logo still needed for TinyForm and tinymath. Resubmit after TinyQR clears.
- Share Your Startup works only in Safari (Chrome keeps the Post button disabled).
- DailyLaunch: one draft per account; badge step optional and changes nothing; submitted one product at a time. All three in review, launch 2027-02-07.
- Nothing paid was selected anywhere.
- Open: commit footer + DEPLOY.md + LISTINGS.md + listing-assets (nothing is committed).
