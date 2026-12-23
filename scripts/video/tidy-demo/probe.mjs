// Probe: verify deterministic stepping of the built Tidy game for the demo video.
import { chromium } from '/Users/xuanxi2025/.agents/skills/motion-video/node_modules/playwright-core/index.mjs';

const CHROME = '/Users/xuanxi2025/Library/Caches/ms-playwright/chromium-1237/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const BASE = process.env.BASE || 'http://127.0.0.1:4399';

const INIT = `
(() => {
  let s = (window.__seed >>> 0) || 123456789;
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
  window.__recordCanvas = true;
  const origFill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, mw) {
    if (window.__recordCanvas) {
      const t = this.getTransform();
      if (Math.abs(t.e) > 0.01 || Math.abs(t.f) > 0.01) {
        window.__drawn.push({ text: String(text), x, y, e: t.e, f: t.f, a: t.a, b: t.b, c: t.c, d: t.d, font: this.font, fill: String(this.fillStyle), alpha: this.globalAlpha });
      }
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
})();
`;

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.route('**/*', (route) => {
  const u = route.request().url();
  if (/googletagmanager|google-analytics|doubleclick|poll\\.js|share-prompt\\.js/.test(u)) return route.abort();
  return route.continue();
});
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
await page.addInitScript(INIT);
await page.goto(`${BASE}/games/tidy/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__rafQ && window.__rafQ.length > 0, null, { timeout: 10000 });

const tiles = () => page.evaluate(() => window.__drawn
  .filter((d) => /^600 1[2-7](\\.\\d+)?px/.test(d.font))
  .map((d) => ({ text: d.text, x: +(d.e / 2).toFixed(1), y: +(d.f / 2).toFixed(1), font: d.font.slice(0, 12) })));

// sample every second of virtual time
for (let sec = 1; sec <= 6; sec++) {
  await page.evaluate((n) => window.__step(n), 60);
  const t = await tiles();
  const ys = t.map((w) => w.y);
  console.log(`t=${sec}s tiles=${t.length} yMin=${Math.min(...ys).toFixed(0)} yMax=${Math.max(...ys).toFixed(0)}`);
}
const t = await tiles();
console.log('sample tiles:', JSON.stringify(t.slice(0, 12)));
console.log('distinct:', [...new Set(t.map((w) => w.text))].sort().join(', '));

await page.screenshot({ path: '/tmp/tidy-demo/probe-settled.png' });
await browser.close();
