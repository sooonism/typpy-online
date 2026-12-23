// Shared helpers for the Typpy demo videos (Mend, Jumble, Words and Ladders).
//
// Deterministic capture of the real game pages (served from dist/):
//  - a seeded Math.random makes game state repeatable;
//  - a fake JS clock (timers, rAF, performance.now, Date) is stepped once per frame from Node,
//    so JS-driven animation (canvas games) is exact;
//  - every CSS animation/transition is driven by hand through the Web Animations API
//    (pause + currentTime += frame), so CSS motion is exact too;
//  - Chromium runs with --disable-gpu: under software compositing, screenshots never stall when
//    WAAPI-driven animations finish or are removed.
import { chromium } from '/Users/xuanxi2025/.agents/skills/motion-video/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export { chromium };
export const CHROME = '/Users/xuanxi2025/Library/Caches/ms-playwright/chromium-1237/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
export const BASE = process.env.BASE || 'http://127.0.0.1:4399';
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FONT_FILE = path.join(HERE, 'fonts', 'Jakarta-latin.woff2');
export const FPS = 30;
export const FRAME_MS = 1000 / FPS;
export const VIEW = { width: 1024, height: 576 };
export const DSF = 2;
// page background shared by Mend, Jumble, Words and Ladders (also used for the overlay veil/title)
export const BG = 'radial-gradient(circle at top,#faf6ef,#efe7da 60%,#e6dbcb)';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
export const easeInOut = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const lerp = (a, b, p) => a + (b - a) * p;

// ------------------------------------------------------------------ browser / page

export async function launch() {
  return chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
  });
}

function seedScript(seed) {
  return `(() => {
    let s = ${seed >>> 0};
    Math.random = function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    try {
      localStorage.setItem('typpy_poll', 'skipped');
      localStorage.setItem('typpy_share', JSON.stringify({ dismissed: 3 }));
    } catch (e) {}

    // ---- fake JS clock: timers, rAF, performance.now and Date run on window.__vstep(ms)
    let now = 0;
    let nextId = 1;
    const timers = new Map();
    let rafs = [];
    const RealDate = Date;
    const BASE_DATE = RealDate.now();
    const TICK = 1000 / 60;
    window.setTimeout = function (fn, delay, ...args) {
      const id = nextId++;
      timers.set(id, { time: now + Math.max(0, +delay || 0), fn, args });
      return id;
    };
    window.clearTimeout = function (id) { timers.delete(id); };
    window.setInterval = function (fn, delay, ...args) {
      const id = nextId++;
      const d = Math.max(4, +delay || 4);
      timers.set(id, { time: now + d, fn, args, interval: d });
      return id;
    };
    window.clearInterval = function (id) { timers.delete(id); };
    window.requestAnimationFrame = function (cb) { rafs.push({ cb, id: nextId }); return nextId++; };
    window.cancelAnimationFrame = function (id) { rafs = rafs.filter((r) => r.id !== id); };
    performance.now = () => now;
    function FakeDate(...a) {
      if (new.target) return a.length === 0 ? new RealDate(BASE_DATE + now) : new RealDate(...a);
      return new RealDate(BASE_DATE + now).toString();
    }
    FakeDate.now = () => BASE_DATE + now;
    FakeDate.parse = RealDate.parse;
    FakeDate.UTC = RealDate.UTC;
    FakeDate.prototype = RealDate.prototype;
    window.Date = FakeDate;
    window.__vnow = () => now;
    window.__vstep = (dt) => {
      const target = now + dt;
      let guard = 0;
      while (now < target - 1e-6 && guard++ < 200000) {
        const nextTick = Math.min(target, Math.floor((now + 1e-6) / TICK + 1) * TICK);
        for (;;) {
          let bid = null, bt = Infinity;
          for (const [k, t] of timers) if (t.time <= nextTick + 1e-6 && t.time < bt) { bt = t.time; bid = k; }
          if (bid === null) break;
          const t = timers.get(bid);
          if (t.interval) t.time = bt + t.interval; else timers.delete(bid);
          if (bt > now) now = bt;
          try { typeof t.fn === 'function' ? t.fn(...t.args) : (0, eval)(String(t.fn)); } catch (e) { console.error('timer error:', e && e.message); }
        }
        if (nextTick > now) now = nextTick;
        if (rafs.length) {
          const q = rafs; rafs = [];
          for (const r of q) { try { r.cb(now); } catch (e) { console.error('raf error:', e && e.message); } }
        }
      }
    };
  })();`;
}

// CSS animations/transitions: pause and advance every one by dt each frame.
function driveAnimsInPage(dt) {
  window.__demoAnims ??= { seen: new WeakSet(), t: new WeakMap() };
  const { seen, t } = window.__demoAnims;
  for (const a of document.getAnimations()) {
    try {
      a.pause();
      if (!seen.has(a)) { seen.add(a); t.set(a, 0); }
      t.set(a, t.get(a) + dt);
      a.currentTime = t.get(a);
    } catch (e) {}
  }
}

export async function shot(cdp, file) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await Promise.race([cdp.send('Page.captureScreenshot', { format: 'png' }), sleep(20000).then(() => null)]);
    if (r && r.data) {
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
      return;
    }
    console.log('[lib] screenshot timeout, retry', attempt, file);
  }
  throw new Error('screenshot timeout: ' + file);
}

export async function openGame(browser, opts) {
  const { slug, seed, css = '', ready, viewport = VIEW, dsf = DSF } = opts;
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, colorScheme: 'light' });
  await ctx.addInitScript(seedScript(seed));
  const page = await ctx.newPage();
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.includes('/__demo_fonts/')) {
      return route.fulfill({ status: 200, contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(FONT_FILE) });
    }
    if (/googletagmanager|google-analytics|doubleclick|poll\.js|share-prompt\.js/.test(u)) return route.abort();
    return route.continue();
  });
  page.on('pageerror', (e) => console.log(`[${slug}] pageerror:`, e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log(`[${slug}] console:`, m.text()); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Page.enable');
  await page.goto(`${BASE}/games/${slug}/`, { waitUntil: 'load', timeout: 30000 });
  const readyFn = ready || (() => document.readyState === 'complete');
  const t0 = Date.now();
  let ok = false;
  while (Date.now() - t0 < 15000) {
    try { ok = await page.evaluate(readyFn); } catch (e) { ok = false; }
    if (ok) break;
    await sleep(30);
  }
  if (!ok) throw new Error(`[${slug}] page not ready`);
  if (css) await page.evaluate((c) => { const s = document.createElement('style'); s.textContent = c; document.head.appendChild(s); }, css);
  const advance = async (ms) => {
    await page.evaluate((dt) => window.__vstep(dt), ms);
    await page.evaluate(driveAnimsInPage, ms);
  };
  return {
    ctx, page, cdp,
    advance,
    shot: (file) => shot(cdp, file),
    close: () => ctx.close(),
  };
}

// ------------------------------------------------------------------ overlay (title, captions, veil)

export async function injectOverlay(page, opts = {}) {
  const portrait = !!opts.portrait;
  const logoW = opts.logoW ?? (portrait ? 90 : 112);
  const h1Size = opts.h1Size ?? (portrait ? 66 : 98);
  const subSize = opts.subSize ?? (portrait ? 15.5 : 20);
  const h1mt = opts.h1MarginTop ?? (portrait ? 18 : 28);
  const submt = opts.subMarginTop ?? (portrait ? 12 : 22);
  const capTop = opts.capTop ?? (portrait ? 14 : 12);
  const capFont = opts.capFont ?? (portrait ? 15 : 18);
  const capPad = opts.capPad ?? (portrait ? '8px 16px' : '9px 21px');
  const capWrap = opts.capWrap ?? portrait;
  const { bg = BG, logo = `${BASE}/logo.svg` } = opts;
  await page.evaluate(async (o) => {
    if (document.getElementById('ov')) return;
    const style = document.createElement('style');
    style.textContent = `
      @font-face { font-family: 'Plus Jakarta Sans'; src: url('/__demo_fonts/Jakarta-latin.woff2') format('woff2'); font-weight: 200 900; font-style: normal; }
      #ov, #ov * { box-sizing: border-box; }
      #ov { --ov-bg: ${o.bg}; }
      #ov-title, #ov-veil { background: var(--ov-bg); }
    `;
    document.head.appendChild(style);
    const root = document.createElement('div');
    root.id = 'ov';
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483001;pointer-events:none;font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#2a1615;';
    root.innerHTML = `
      <div id="ov-veil" style="position:absolute;inset:0;opacity:0;"></div>
      <div id="ov-title" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;">
        <img id="ov-logo" src="${o.logo}" style="width:${o.logoW}px;height:auto;display:block;">
        <div id="ov-h1" style="font-size:${o.h1Size}px;font-weight:900;letter-spacing:-0.05em;line-height:0.95;margin-top:${o.h1mt}px;color:#2a1615;white-space:nowrap;">Tidy<span style="color:#e60023;">.</span></div>
        <div id="ov-sub" style="font-size:${o.subSize}px;font-weight:600;color:#6b5b49;margin-top:${o.submt}px;letter-spacing:-0.01em;white-space:nowrap;">A calm typing game with no timer.</div>
      </div>
      <div id="ov-cap" style="position:absolute;left:50%;top:${o.capTop}px;transform:translate(-50%,0);opacity:0;${o.capWrap ? 'max-width:92%;white-space:normal;text-align:center;line-height:1.3;' : 'white-space:nowrap;'}font-size:${o.capFont}px;font-weight:700;letter-spacing:-0.01em;color:#5c4f3f;background:rgba(255,252,247,0.9);border:1px solid rgba(150,128,100,0.26);border-radius:999px;padding:${o.capPad};box-shadow:0 8px 22px rgba(110,88,62,0.10);"></div>`;
    document.body.appendChild(root);
    const $ = (id) => document.getElementById(id);
    window.__ov = (s) => {
      const T = $('ov-title');
      T.style.opacity = s.titleO ?? 0;
      T.style.transform = `translateY(${s.titleY ?? 0}px) scale(${s.titleS ?? 1})`;
      const l = $('ov-logo');
      l.style.opacity = s.logoO ?? 0; l.style.transform = `translateY(${s.logoY ?? 0}px)`;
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
  }, { bg, logo, logoW, h1Size, subSize, h1mt, submt, capTop, capFont, capPad, capWrap });
  await page.evaluate((o) => {
    for (const f of [`900 ${o.h1Size}px "Plus Jakarta Sans"`, `600 ${o.subSize}px "Plus Jakarta Sans"`, `700 ${o.capFont}px "Plus Jakarta Sans"`])
      document.fonts.load(f).catch(() => {});
  }, { h1Size, subSize, capFont });
  const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    const done = await page.evaluate((o) => document.fonts.check(`900 ${o.h1Size}px "Plus Jakarta Sans"`) && document.fonts.check(`700 ${o.capFont}px "Plus Jakarta Sans"`) && document.fonts.check(`600 ${o.subSize}px "Plus Jakarta Sans"`) && document.getElementById('ov-logo').complete, { h1Size, subSize, capFont });
    if (done) break;
    await sleep(40);
  }
}

export async function setTitleText(page, { h1, sub }) {
  await page.evaluate(({ h1, sub }) => {
    const a = document.getElementById('ov-h1'), b = document.getElementById('ov-sub');
    if (h1 !== undefined) a.innerHTML = h1;
    if (sub !== undefined) b.textContent = sub;
  }, { h1, sub });
}

export async function applyOverlay(page, s) {
  await page.evaluate((st) => window.__ov(st), s);
}

export function titleState(t) {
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

export function captionState(t, caps) {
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

// ------------------------------------------------------------------ frame sink / timeline

export class Recorder {
  constructor(workDir, previewFrames) {
    this.work = workDir;
    this.all = path.join(workDir, 'frames', 'all');
    this.preview = previewFrames ? new Set(String(previewFrames).split(',').map(Number)) : null;
    if (!this.preview) fs.rmSync(path.join(workDir, 'frames'), { recursive: true, force: true });
    fs.mkdirSync(this.all, { recursive: true });
    this.frameCounter = 0;
    this.clips = [];
    this.events = [];
  }
  async shoot(cdp, absFrame) {
    if (this.preview && !this.preview.has(absFrame)) return;
    const file = path.join(this.all, `frame_${String(absFrame + 1).padStart(5, '0')}.png`);
    await shot(cdp, file);
  }
  startClip(name) {
    return { name, start: this.frameCounter, frames: 0 };
  }
  endClip(clip) {
    this.frameCounter = clip.start + clip.frames;
    this.clips.push(clip);
  }
  event(ev) { this.events.push(ev); }
  writeTimeline(extra = {}) {
    const total = this.frameCounter;
    const tl = {
      fps: FPS, width: 1920, height: 1080, totalFrames: total, duration: total / FPS,
      clips: this.clips, events: this.events, ...extra,
    };
    fs.writeFileSync(path.join(this.work, this.preview ? 'timeline-preview.json' : 'timeline.json'), JSON.stringify(tl, null, 1));
    return tl;
  }
}

// ------------------------------------------------------------------ generic end card

export async function captureEndcard(browser, cfg, rec) {
  const vp = cfg.portrait ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: 'light' });
  const page = await ctx.newPage();
  await page.addInitScript((c) => { window.__ENDCARD = c; }, cfg);
  page.on('pageerror', (e) => console.log('[endcard] pageerror:', e.message));
  await page.goto('file://' + path.join(HERE, 'endcard.html'), { waitUntil: 'load' });
  await page.evaluate(async () => {
    try {
      await Promise.all([
        document.fonts.load('900 156px "Plus Jakarta Sans"'),
        document.fonts.load('800 44px "Plus Jakarta Sans"'),
        document.fonts.load('600 42px "Plus Jakarta Sans"'),
        document.fonts.load('500 24px "Plus Jakarta Sans"'),
        document.fonts.load('600 28px "Plus Jakarta Sans"'),
      ]);
      if (window.__sceneReady) await window.__sceneReady;
      await document.fonts.ready;
    } catch (e) {}
    await Promise.all(Array.from(document.images).map((img) => img.complete ? 1 : new Promise((r) => { img.onload = img.onerror = r; })));
  });
  const duration = await page.evaluate(() => window.__duration);
  const N = Math.round(duration * FPS);
  const clip = { name: 'endcard', start: rec.frameCounter, frames: N };
  for (let f = 0; f < N; f++) {
    await page.evaluate((t) => window.seek(t), f / FPS);
    if (!rec.preview || rec.preview.has(clip.start + f)) {
      await page.screenshot({ path: path.join(rec.all, `frame_${String(clip.start + f + 1).padStart(5, '0')}.png`), type: 'png' });
    }
  }
  clip.frames = N;
  rec.endClip(clip);
  await ctx.close();
  return clip;
}
