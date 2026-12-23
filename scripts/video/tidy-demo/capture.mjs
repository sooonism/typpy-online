// Deterministic capture of the real Tidy game (built site in ./dist) into PNG frames
// for the Tidy demo video. Uses a seeded Math.random and a virtual rAF clock so every
// frame is reproducible; the live site is not touched.
//
// Usage:
//   BASE=http://127.0.0.1:4399 node scripts/video/tidy-demo/capture.mjs            (full render to /tmp/tidy-demo/frames/all)
//   PREVIEW_FRAMES=0,75,180 node scripts/video/tidy-demo/capture.mjs               (only shoot those absolute frame indices)
import { chromium } from '/Users/xuanxi2025/.agents/skills/motion-video/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureEndcard as captureCommonEndcard } from '../common/lib.mjs';

const CHROME = '/Users/xuanxi2025/Library/Caches/ms-playwright/chromium-1237/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const BASE = process.env.BASE || 'http://127.0.0.1:4399';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORTRAIT = !!process.env.PORTRAIT;
const SHORT = !!process.env.SHORT && !PORTRAIT;
const WORK = process.env.WORK || `/tmp/tidy-demo${PORTRAIT ? '-v' : SHORT ? '-s' : ''}`;
const ALL = path.join(WORK, 'frames', 'all');
const FPS = 30;
const W = PORTRAIT ? 540 : 960, H = PORTRAIT ? 960 : 540, DSF = 2;
const SEED_MAIN = 22;
const FINAL_WORD = PORTRAIT ? 'meadow' : 'cloud';
const PREVIEW = process.env.PREVIEW_FRAMES ? new Set(process.env.PREVIEW_FRAMES.split(',').map(Number)) : null;

if (!PREVIEW) fs.rmSync(ALL, { recursive: true, force: true });
fs.mkdirSync(ALL, { recursive: true });

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOut = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

const now = new Date();
const DAYKEY = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
const STATS = { words: 186, streak: 4 };

const state = {
  frameCounter: 0, // absolute frames emitted (0-based index of next frame)
  clips: [],
  events: [], // {type:'key'|'clear', t, frame, clip, key?, word?, copies?}
};

function initScript(seed) {
  return `(() => {
    let s = ${seed} >>> 0;
    Math.random = function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    window.__vt = 0;
    performance.now = () => window.__vt;
    window.__rafQ = [];
    window.requestAnimationFrame = (cb) => { window.__rafQ.push(cb); return window.__rafQ.length; };
    window.cancelAnimationFrame = () => {};
    window.__drawn = [];
    const origFill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, mw) {
      const t = this.getTransform();
      if (Math.abs(t.e) > 0.01 || Math.abs(t.f) > 0.01) {
        window.__drawn.push({ text: String(text), x, y, e: t.e, f: t.f, a: t.a, b: t.b, font: this.font, fill: String(this.fillStyle), alpha: this.globalAlpha });
      }
      return origFill.call(this, text, x, y, mw);
    };
    window.__step = (n = 1) => {
      for (let i = 0; i < n; i++) {
        window.__drawn = [];
        const q = window.__rafQ; window.__rafQ = [];
        window.__vt += 1000 / 60;
        for (const cb of q) cb(window.__vt);
      }
    };
  })();`;
}

function statsScript() {
  return `(() => { try {
    if (!localStorage.getItem('typpy.tidy')) localStorage.setItem('typpy.tidy', JSON.stringify({ words: ${STATS.words}, streak: ${STATS.streak}, last: '${DAYKEY}' }));
    localStorage.setItem('typpy_poll', 'skipped');
    localStorage.setItem('typpy_share', JSON.stringify({ dismissed: 3 }));
  } catch (e) {} })();`;
}

async function newContext(browser, seed) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
  await ctx.addInitScript(initScript(seed));
  await ctx.addInitScript(statsScript());
  return ctx;
}

async function openGame(browser, slug, seed) {
  const ctx = await newContext(browser, seed);
  const page = await ctx.newPage();
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (/googletagmanager|google-analytics|doubleclick|poll\.js|share-prompt\.js/.test(u)) return route.abort();
    return route.continue();
  });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.goto(`${BASE}/games/${slug}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__rafQ && window.__rafQ.length > 0, null, { timeout: 10000 });
  return { ctx, page };
}

// ---------------------------------------------------------------- overlay

const OVERLAY_BG = `radial-gradient(circle 486px at 50% -15%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 100%), linear-gradient(180deg,#faf6ef 0%,#f1e9dd 60%,#e6dbcb 100%)`;

const OV = PORTRAIT
  ? { logoW: 90, h1Size: 66, h1mt: 18, subSize: 15.5, submt: 12, capTop: 48, capFont: 15, capPad: '8px 16px' }
  : { logoW: 104, h1Size: 92, h1mt: 26, subSize: 19, submt: 20, capTop: 56, capFont: 17, capPad: '9px 20px' };

async function injectOverlay(page) {
  await page.evaluate(async ({ logo, bg, o }) => {
    if (document.getElementById('ov')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800;900&display=swap';
    const loaded = new Promise((res) => { link.onload = res; link.onerror = res; });
    document.head.appendChild(link);
    await Promise.race([loaded, new Promise((r) => setTimeout(r, 5000))]);

    const style = document.createElement('style');
    style.textContent = `#ov{--ov-bg:${bg};}
      #ov, #ov *{box-sizing:border-box;}
      #ov-title, #ov-veil{background:var(--ov-bg);}`;
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.id = 'ov';
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483001;pointer-events:none;font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#2a1615;';
    root.innerHTML = `
      <div id="ov-veil" style="position:absolute;inset:0;opacity:0;"></div>
      <div id="ov-title" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;">
        <img id="ov-logo" src="${logo}" style="width:${o.logoW}px;height:auto;display:block;">
        <div id="ov-h1" style="font-size:${o.h1Size}px;font-weight:900;letter-spacing:-0.05em;line-height:0.95;margin-top:${o.h1mt}px;color:#2a1615;">Tidy<span style="color:#e60023;">.</span></div>
        <div id="ov-sub" style="font-size:${o.subSize}px;font-weight:600;color:#6b5b49;margin-top:${o.submt}px;letter-spacing:-0.01em;">A calm typing game with no timer.</div>
      </div>
      <div id="ov-cap" style="position:absolute;left:50%;top:${o.capTop}px;transform:translate(-50%,0);opacity:0;white-space:nowrap;font-size:${o.capFont}px;font-weight:700;letter-spacing:-0.01em;color:#5c4f3f;background:rgba(255,252,247,0.88);border:1px solid rgba(150,128,100,0.26);border-radius:999px;padding:${o.capPad};box-shadow:0 8px 22px rgba(110,88,62,0.10);"></div>`;
    document.body.appendChild(root);

    const $ = (id) => document.getElementById(id);
    window.__ov = (s) => {
      const T = $('ov-title');
      T.style.opacity = s.titleO ?? 0;
      T.style.transform = `translateY(${s.titleY ?? 0}px) scale(${s.titleS ?? 1})`;
      const logo = $('ov-logo');
      logo.style.opacity = s.logoO ?? 0; logo.style.transform = `translateY(${s.logoY ?? 0}px)`;
      const h1 = $('ov-h1');
      h1.style.opacity = s.h1O ?? 0; h1.style.transform = `translateY(${s.h1Y ?? 0}px) scale(${s.h1S ?? 1})`;
      const sub = $('ov-sub');
      sub.style.opacity = s.subO ?? 0; sub.style.transform = `translateY(${s.subY ?? 0}px)`;
      $('ov-veil').style.opacity = s.veilO ?? 0;
      const cap = $('ov-cap');
      if (s.capText !== undefined && cap.textContent !== s.capText) cap.textContent = s.capText;
      cap.style.opacity = s.capO ?? 0;
      cap.style.transform = `translate(-50%, ${s.capY ?? 0}px)`;
    };
  }, { logo: `${BASE}/logo.svg`, bg: OVERLAY_BG, o: OV });
  await page.evaluate(async (o) => {
    try {
      await Promise.all([
        document.fonts.load(`900 ${o.h1Size}px "Plus Jakarta Sans"`),
        document.fonts.load(`600 ${o.subSize}px "Plus Jakarta Sans"`),
        document.fonts.load(`700 ${o.capFont}px "Plus Jakarta Sans"`),
      ]);
      await document.fonts.ready;
    } catch (e) {}
    const img = document.getElementById('ov-logo');
    if (img && !img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; });
  }, OV);
}

async function applyOverlay(page, s) {
  await page.evaluate((st) => window.__ov(st), s);
}

function titleState(t) {
  const inLogo = easeOut((t - 0.05) / 0.55);
  const inH1 = easeOut((t - 0.15) / 0.60);
  const inSub = easeOut((t - 0.35) / 0.60);
  const out = easeInOut((t - 2.16) / 0.34);
  return {
    titleO: 1 - out,
    titleY: -22 * out,
    titleS: 1 + 0.02 * out,
    logoO: inLogo, logoY: (1 - inLogo) * 10,
    h1O: inH1, h1Y: (1 - inH1) * 24, h1S: 0.96 + 0.04 * inH1,
    subO: inSub, subY: (1 - inSub) * 14,
  };
}

function captionState(t, caps) {
  let best = { text: '', o: 0, y: 0 };
  for (const c of caps) {
    if (c.inT == null || c.outT == null) continue;
    if (t < c.inT || t > c.outT) continue;
    const pi = easeOut((t - c.inT) / 0.25);
    const po = easeInOut((t - (c.outT - 0.25)) / 0.25);
    const o = pi * (1 - po);
    if (o > best.o) best = { text: c.text, o, y: (1 - pi) * 8 - po * 6 };
  }
  return best;
}

// ---------------------------------------------------------------- game helpers

const step = (page, n) => page.evaluate((k) => window.__step(k), n);
const pressKey = (page, ch) => page.evaluate((k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k })), ch);

const readTiles = (page) => page.evaluate(() => window.__drawn
  .filter((d) => /^600 1[2-7](\.\d+)?px/.test(d.font))
  .map((d) => ({ text: d.text, x: +(d.e / 2).toFixed(1), y: +(d.f / 2).toFixed(1), alpha: d.alpha })));

const settled = (tiles) => tiles.length === 50 && tiles.every((t) => t.alpha > 0.999 && t.y > 20);

function chooseTarget(tiles, job) {
  const count = (w) => tiles.filter((t) => t.text === w).length;
  const hasLanded = (w) => tiles.some((t) => t.text === w && t.y > 100 && t.y < H - 30);
  if (job.mode === 'prefer') {
    for (const w of job.prefer) if (hasLanded(w)) return { text: w, copies: count(w) };
  }
  const words = [...new Set(tiles.map((t) => t.text))].filter((w) => w !== FINAL_WORD && /^[a-z]+$/.test(w) && hasLanded(w));
  words.sort((a, b) => count(b) - count(a) || a.length - b.length || a.localeCompare(b));
  return { text: words[0], copies: count(words[0]) };
}

async function shoot(page, absFrame, clipName) {
  if (PREVIEW && !PREVIEW.has(absFrame)) return;
  const file = path.join(ALL, `frame_${String(absFrame + 1).padStart(5, '0')}.png`);
  await page.screenshot({ path: file, type: 'png' });
}

// ---------------------------------------------------------------- clip A: main

async function captureMain(browser) {
  const { ctx, page } = await openGame(browser, 'tidy', SEED_MAIN);
  await injectOverlay(page);
  await page.evaluate(() => { [...document.querySelectorAll('#sizes button')].find((b) => b.textContent.trim() === '50').click(); });

  const clip = { name: 'main', start: state.frameCounter, frames: 0 };
  const clipStart = state.frameCounter;
  const absT = (f) => (clipStart + f) / FPS;

  const caps = [{ text: 'Words drop into a room.', inT: SHORT ? 2.62 : 2.75, outT: SHORT ? 4.26 : 4.92 }];
  const keyAt = new Map();
  const jobs = [
    { id: 'j1', trigger: SHORT ? 132 : 153, mode: 'prefer', prefer: PORTRAIT ? ['whisper', 'summer', 'bonfire'] : ['settle', 'smooth', 'cloud'], gaps: [4, 5, 4, 5, 4, 5, 4] },
    { id: 'j2', trigger: Infinity, mode: 'copies', gaps: [5, 4, 5, 4, 5, 4, 5] },
    { id: 'j3', trigger: Infinity, mode: 'copies', gaps: [4, 5, 4, 5, 4, 5, 4] },
  ];
  let veil = { t0: Infinity, t1: Infinity };
  let stopFrame = Infinity;
  let lastTiles = [];
  let f = 0;

  console.log('[main] start abs frame', clipStart);
  while (f < stopFrame) {
    const t = f / FPS;

    // 1. start any job whose trigger frame has arrived and whose pile is settled
    for (const job of jobs) {
      if (job.started || f < job.trigger) continue;
      if (!settled(lastTiles)) continue;
      const target = chooseTarget(lastTiles, job);
      if (!target.text) throw new Error(`no target for ${job.id}`);
      let lf = f;
      job.letters = [];
      for (let i = 0; i < target.text.length; i++) {
        if (i > 0) lf += job.gaps[(i - 1) % job.gaps.length];
        job.letters.push({ frame: lf, ch: target.text[i] });
        if (!keyAt.has(lf)) keyAt.set(lf, []);
        keyAt.get(lf).push({ ch: target.text[i], job: job.id });
        state.events.push({ type: 'key', clip: 'main', frame: clipStart + lf, t: absT(lf), key: target.text[i] });
      }
      job.started = true;
      job.target = target;
      job.clearFrame = lf;
      state.events.push({ type: 'clear', clip: 'main', frame: clipStart + lf, t: absT(lf), word: target.text, copies: target.copies });
      console.log(`[main] f=${f} t=${t.toFixed(2)} ${job.id} -> "${target.text}" (copies ${target.copies}) keys at ${job.letters.map((l) => l.frame).join(',')}`);

      if (job.id === 'j1' && SHORT) {
        caps.push({ text: 'Type a word to clear it.', inT: t, outT: (lf + 2) / FPS });
        caps.push({ text: 'Every copy leaves together.', inT: (lf + 8) / FPS, outT: null });
        veil = { t0: (lf + 74) / FPS, t1: (lf + 86) / FPS };
        caps[2].outT = veil.t0 + 0.02;
        stopFrame = lf + 87;
      } else if (job.id === 'j1') {
        caps.push({ text: 'Type a word to clear it.', inT: t, outT: (lf + 46) / FPS });
        caps.push({ text: 'Every copy leaves together.', inT: (lf + 46) / FPS, outT: null });
        jobs[1].trigger = lf + 42;
      } else if (job.id === 'j2') {
        const c3 = caps[2]; c3.outT = (lf + 46) / FPS;
        caps.push({ text: 'No timer. No score. No game over.', inT: (lf + 46) / FPS, outT: (lf + 50) / FPS });
        jobs[2].trigger = lf + 42;
      } else if (job.id === 'j3') {
        veil = { t0: (lf + 40) / FPS, t1: (lf + 52) / FPS };
        stopFrame = lf + 52;
      }
    }

    // 2. keys for this frame
    const ks = keyAt.get(f);
    if (ks) for (const k of ks) await pressKey(page, k.ch);

    // 3. advance the game by one captured frame (2 ticks at 60 Hz)
    await step(page, 2);
    lastTiles = await readTiles(page);

    // 4. overlay
    const ts = titleState(t);
    const cs = captionState(t, caps);
    const veilO = isFinite(veil.t0) ? easeInOut((t - veil.t0) / (veil.t1 - veil.t0)) : 0;
    await applyOverlay(page, { ...ts, veilO, capText: cs.text, capO: cs.o, capY: cs.y });

    // 5. shoot
    await shoot(page, clipStart + f, 'main');
    f++;
  }
  clip.frames = f;
  state.frameCounter += f;
  state.clips.push(clip);
  console.log(`[main] done: ${clip.frames} frames, abs ${clip.start}..${clip.start + clip.frames - 1}`);
  return { ctx, page, tiles: lastTiles };
}

// ---------------------------------------------------------------- clip B: ending

async function captureEnding(browser, page) {
  const tiles0 = await readTiles(page);
  const distinct = [...new Set(tiles0.map((t) => t.text))];
  console.log('[ending] fast-forward from', distinct.length, 'distinct words; keep final =', FINAL_WORD);
  if (!distinct.includes(FINAL_WORD)) throw new Error('FINAL_WORD not in room');

  // clear every distinct word except the final one
  const order = distinct.filter((w) => w !== FINAL_WORD);
  let cleared = 0;
  for (const w of order) {
    for (const ch of w) await pressKey(page, ch);
    await step(page, 10);
    cleared++;
  }
  console.log(`[ending] fast-forward cleared ${cleared} words`);

  // wait until the 50 copies of the last word have landed and settled
  let tiles = [];
  for (let i = 0; i < 120; i++) {
    await step(page, 8);
    tiles = await readTiles(page);
    if (settled(tiles) && new Set(tiles.map((t) => t.text)).size === 1) break;
  }
  await step(page, 30);
  tiles = await readTiles(page);
  console.log('[ending] settled pile:', tiles.length, 'tiles, distinct:', [...new Set(tiles.map((t) => t.text))].join(','), 'yMin', Math.min(...tiles.map((t) => t.y)));
  if (tiles.length !== 50 || new Set(tiles.map((t) => t.text)).size !== 1) throw new Error('ending pile not ready');

  const clip = { name: 'ending', start: state.frameCounter, frames: 0 };
  const clipStart = state.frameCounter;
  const absT = (f) => (clipStart + f) / FPS;
  const word = FINAL_WORD;
  const gaps = [4, 5, 4, 5, 4, 5, 4];
  const keyAt = new Map();
  const startF = 30;
  let lf = startF;
  for (let i = 0; i < word.length; i++) {
    if (i > 0) lf += gaps[(i - 1) % gaps.length];
    if (!keyAt.has(lf)) keyAt.set(lf, []);
    keyAt.get(lf).push(word[i]);
    state.events.push({ type: 'key', clip: 'ending', frame: clipStart + lf, t: absT(lf), key: word[i] });
  }
  const clearF = lf;
  state.events.push({ type: 'clear', clip: 'ending', frame: clipStart + clearF, t: absT(clearF), word, copies: 50 });
  const veil = { t0: 0, t1: 10 / FPS, out0: (clearF + 48) / FPS, out1: (clearF + 60) / FPS };
  const caps = [{ text: 'The last word empties the room.', inT: 18 / FPS, outT: (clearF + 44) / FPS }];
  const N = clearF + 62;
  console.log(`[ending] clip ${N} frames; keys at ${[...keyAt.keys()].join(',')}, clear at ${clearF}`);

  for (let f = 0; f < N; f++) {
    const t = f / FPS;
    const ks = keyAt.get(f);
    if (ks) for (const ch of ks) await pressKey(page, ch);
    await step(page, 2);
    let veilO = 0;
    if (t <= veil.t1) veilO = 1 - easeInOut(t / (veil.t1 - veil.t0));
    else if (t >= veil.out0) veilO = easeInOut((t - veil.out0) / (veil.out1 - veil.out0));
    const cs = captionState(t, caps);
    await applyOverlay(page, { titleO: 0, veilO, capText: cs.text, capO: cs.o, capY: cs.y });
    await shoot(page, clipStart + f, 'ending');
  }
  clip.frames = N;
  state.frameCounter += N;
  state.clips.push(clip);
  console.log(`[ending] done: ${N} frames, abs ${clip.start}..${clip.start + N - 1}`);
}

// ---------------------------------------------------------------- clip C: languages

const LANGS = PORTRAIT ? [
  { id: 'es', slug: 'tidy-es', seed: 11, word: 'lento', tileText: 'lento', lead: 3, gap: 3, tail: 16 },
  { id: 'ja', slug: 'tidy-ja', seed: 11, word: 'egao', tileText: '笑顔', lead: 3, gap: 3, tail: 16 },
  { id: 'zh', slug: 'tidy-zh', seed: 11, word: 'kekao', tileText: '可靠', lead: 3, gap: 3, tail: 16 },
  { id: 'ms', slug: 'tidy-ms', seed: 11, word: 'ikan', tileText: 'ikan', lead: 3, gap: 3, tail: 16 },
] : [
  { id: 'es', slug: 'tidy-es', seed: 11, word: 'vivir', tileText: 'vivir', lead: 3, gap: 3, tail: 16 },
  { id: 'ja', slug: 'tidy-ja', seed: 11, word: 'kagu', tileText: '家具', lead: 3, gap: 3, tail: 16 },
  { id: 'zh', slug: 'tidy-zh', seed: 11, word: 'dangao', tileText: '蛋糕', lead: 3, gap: 3, tail: 16 },
  { id: 'ms', slug: 'tidy-ms', seed: 11, word: 'buku', tileText: 'buku', lead: 3, gap: 3, tail: 16 },
];
const LANG_CAPTION = 'Also in Spanish, Japanese, Chinese and Malay.';

async function captureLanguage(browser, lang, idx) {
  const { ctx, page } = await openGame(browser, lang.slug, lang.seed);
  await injectOverlay(page);
  await page.evaluate(() => { const b = [...document.querySelectorAll('#sizes button')].find((x) => x.textContent.trim() === '30'); if (b) b.click(); else window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' })); });
  await step(page, 205);

  const found = await page.evaluate((t) => window.__drawn.some((d) => d.text === t), lang.tileText);
  const foundKey = await page.evaluate((t) => window.__drawn.some((d) => d.text === t), lang.word);
  if (!found || !foundKey) {
    const all = await page.evaluate(() => window.__drawn.map((d) => d.text));
    throw new Error(`[${lang.id}] target "${lang.tileText}" / key "${lang.word}" not found; drawn: ${all.join(' ')}`);
  }

  const clip = { name: lang.id, start: state.frameCounter, frames: 0 };
  const clipStart = state.frameCounter;
  const absT = (f) => (clipStart + f) / FPS;
  const keyAt = new Map();
  let lf = lang.lead;
  for (let i = 0; i < lang.word.length; i++) {
    if (i > 0) lf += lang.gap;
    if (!keyAt.has(lf)) keyAt.set(lf, []);
    keyAt.get(lf).push(lang.word[i]);
    state.events.push({ type: 'key', clip: lang.id, frame: clipStart + lf, t: absT(lf), key: lang.word[i] });
  }
  const clearF = lf;
  state.events.push({ type: 'clear', clip: lang.id, frame: clipStart + clearF, t: absT(clearF), word: lang.tileText, copies: 1 });
  const N = clearF + lang.tail + 1;
  console.log(`[${lang.id}] clip ${N} frames; keys end at ${clearF}; abs start ${clipStart}`);

  const first = idx === 0, last = idx === LANGS.length - 1;
  for (let f = 0; f < N; f++) {
    const ks = keyAt.get(f);
    if (ks) for (const ch of ks) await pressKey(page, ch);
    await step(page, 2);
    let veilO = 0;
    if (first && f < 10) veilO = 1 - easeInOut(f / 9);
    if (last && f > N - 11) veilO = easeInOut((f - (N - 10)) / 9);
    const capO = (first || last) ? 1 - veilO : 1;
    await applyOverlay(page, { titleO: 0, veilO, capText: LANG_CAPTION, capO, capY: 0 });
    await shoot(page, clipStart + f, lang.id);
  }
  clip.frames = N;
  state.frameCounter += N;
  state.clips.push(clip);
  await ctx.close();
  console.log(`[${lang.id}] done: ${N} frames`);
}

// ---------------------------------------------------------------- clip D: end card

async function captureEndcard(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('endcard pageerror:', e.message));
  await page.goto('file://' + path.join(HERE, 'endcard.html'), { waitUntil: 'load' });
  await page.evaluate(async () => {
    try {
      await Promise.all([
        document.fonts.load('900 156px "Plus Jakarta Sans"'),
        document.fonts.load('800 44px "Plus Jakarta Sans"'),
        document.fonts.load('600 42px "Plus Jakarta Sans"'),
        document.fonts.load('500 24px "Plus Jakarta Sans"'),
      ]);
      if (window.__sceneReady) await window.__sceneReady;
      await document.fonts.ready;
    } catch (e) {}
    await Promise.all(Array.from(document.images).map((img) => img.complete ? 1 : new Promise((r) => { img.onload = img.onerror = r; })));
  });
  const duration = await page.evaluate(() => window.__duration);
  const N = Math.round(duration * FPS);
  const clip = { name: 'endcard', start: state.frameCounter, frames: N };
  const clipStart = state.frameCounter;
  for (let f = 0; f < N; f++) {
    await page.evaluate((t) => window.seek(t), f / FPS);
    await shoot(page, clipStart + f, 'endcard');
  }
  state.frameCounter += N;
  state.clips.push(clip);
  await ctx.close();
  console.log(`[endcard] done: ${N} frames`);
}

// ---------------------------------------------------------------- run

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required'],
});

const t0 = Date.now();
const { ctx: mainCtx, page: mainPage } = await captureMain(browser);
await captureEnding(browser, mainPage);
await mainCtx.close();
if (!SHORT) for (let i = 0; i < LANGS.length; i++) await captureLanguage(browser, LANGS[i], i);
if (PORTRAIT) {
  const shim = {
    preview: PREVIEW,
    all: ALL,
    get frameCounter() { return state.frameCounter; },
    endClip(clip) { state.frameCounter = clip.start + clip.frames; state.clips.push(clip); },
  };
  await captureCommonEndcard(browser, {
    title: 'Tidy',
    sub: 'A calm typing game with no timer.',
    url: 'typpy.online/tidy',
    meta: 'Free in your browser \u00b7 No sign-up',
    meta2: 'English \u00b7 Espa\u00f1ol \u00b7 \u65e5\u672c\u8a9e \u00b7 \u7b80\u4f53\u4e2d\u6587 \u00b7 Bahasa Melayu',
    portrait: true,
    h1Size: 126,
    tiles: [
      { text: 'gentle', hue: 188, left: 44, top: 160, size: 36, rot: -5, ph: 0.2 },
      { text: 'quiet', hue: 328, left: 850, top: 180, size: 36, rot: 4, ph: 1.4 },
      { text: 'drift', hue: 24, left: 56, top: 430, size: 34, rot: -2.5, ph: 2.1 },
      { text: 'bloom', hue: 92, left: 850, top: 452, size: 34, rot: 2.5, ph: 2.9 },
      { text: 'calm', hue: 148, left: 66, top: 1510, size: 38, rot: 3, ph: 3.6 },
      { text: 'cloud', hue: 258, left: 866, top: 1524, size: 36, rot: -4, ph: 4.4 },
    ],
  }, shim);
} else {
  await captureEndcard(browser);
}
await browser.close();

const total = state.frameCounter;
const timeline = {
  fps: FPS,
  width: W * DSF, height: H * DSF,
  totalFrames: total,
  duration: total / FPS,
  clips: state.clips,
  events: state.events,
};
fs.writeFileSync(path.join(WORK, PREVIEW ? 'timeline-preview.json' : 'timeline.json'), JSON.stringify(timeline, null, 1));
console.log(`\nDONE: ${total} frames = ${(total / FPS).toFixed(2)}s (${PREVIEW ? 'preview' : 'full'}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log('clips:', state.clips.map((c) => `${c.name}@${c.start}+${c.frames}`).join('  '));
if (PREVIEW) console.log('preview stills in', ALL);
