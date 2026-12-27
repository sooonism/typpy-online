// Capture gameplay stills for the Typpy hero / OG images (scripts/heroes/build-heroes.mjs).
//
// Output: scripts/heroes/shots/<game>.png (2400x1350 at 2x, 1200x675 CSS).
// Source is the built site (dist/), never the live site. Serve it first:
//   (cd dist && python3 -m http.server 4399 --bind 127.0.0.1 &)
//   node scripts/heroes/capture-shots.mjs            # all games
//   node scripts/heroes/capture-shots.mjs mend tidy  # only these
//
// The promo-video frames (tidy/mend/jumble/words-and-ladders) come from
// listing-assets/video/*-demo-16x9.mp4 via ffmpeg and are written by this script too.
import { chromium } from '/Users/xuanxi2025/.agents/skills/motion-video/node_modules/playwright-core/index.mjs';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CHROME = '/Users/xuanxi2025/Library/Caches/ms-playwright/chromium-1237/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'scripts/heroes/shots');
const BASE = process.env.BASE || 'http://127.0.0.1:4399';
fs.mkdirSync(OUT, { recursive: true });

const BLOCK = /googletagmanager|google-analytics|doubleclick|poll\.js|share-prompt\.js|adsbygoogle|fonts\.googleapis|fonts\.gstatic/;
const VIEW = { width: 1200, height: 675 };

function videoFrame(video, seconds, out) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(seconds), '-i', path.join(ROOT, 'listing-assets/video', `${video}-demo-16x9.mp4`), '-frames:v', '1', out]);
  console.log('video frame', path.basename(out), '@', seconds);
}

// ------------------------------------------------------------------ Tidy family

const TIDY_FILLTEXT = `(() => {
  window.__words = [];
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, mw) {
    const t = this.getTransform();
    if (Math.abs(t.e) > 0.01 || Math.abs(t.f) > 0.01) window.__words.push(String(text));
    return orig.call(this, text, x, y, mw);
  };
})();`;

async function captureTidy(browser, slug, file) {
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 });
  await ctx.addInitScript(TIDY_FILLTEXT);
  const page = await ctx.newPage();
  await page.route('**/*', (r) => (BLOCK.test(r.request().url()) ? r.abort() : r.continue()));
  await page.goto(`${BASE}/games/${slug}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1300);
  // 30-word room
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '30');
    if (b) b.click();
  });
  await page.waitForTimeout(2400);
  await page.evaluate(() => { window.__words = []; });
  await page.waitForTimeout(350);
  const raw = await page.evaluate(() => [...new Set(window.__words)]);
  const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = [...new Set(raw.map(strip))].filter((w) => /^[a-z]+$/.test(w) && w.length >= 5 && w.length <= 9);
  if (!words.length) throw new Error(`no typable word found for ${slug}: ${JSON.stringify(raw.slice(0, 20))}`);
  const word = words.sort((a, b) => b.length - a.length)[Math.floor(Math.min(3, words.length - 1))] || words[0];
  await page.evaluate(() => document.querySelector('#mi')?.focus());
  for (const ch of word) { await page.keyboard.type(ch); await page.waitForTimeout(55); }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: file });
  console.log('tidy', slug, 'typed', word);
  await ctx.close();
}

// ------------------------------------------------------------------ island games

async function openIsland(browser, slug) {
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => (BLOCK.test(r.request().url()) ? r.abort() : r.continue()));
  await page.goto(`${BASE}/games/${slug}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.addStyleTag({ content: 'body > header, body > footer { display:none !important; } html, body { scroll-behavior:auto !important; }' });
  await page.evaluate(() => {
    const i = document.querySelector('astro-island');
    const el = i && (i.firstElementChild || i);
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY);
  });
  await page.waitForTimeout(300);
  return { ctx, page };
}

const textOfChars = (page) => page.evaluate(() => [...document.querySelectorAll('#words .char')].map((c) => c.textContent).join(''));

async function captureZenType(browser) {
  const { ctx, page } = await openIsland(browser, 'zentype');
  const text = await textOfChars(page);
  await page.evaluate(() => document.querySelector('.hidden-input-fix')?.focus());
  await page.keyboard.type(text.slice(0, 26), { delay: 35 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, 'zentype.png') });
  console.log('zentype typed', JSON.stringify(text.slice(0, 26)));
  await ctx.close();
}

async function captureZenTypeReverse(browser) {
  const { ctx, page } = await openIsland(browser, 'zentype-reverse');
  const text = await textOfChars(page);
  await page.evaluate(() => document.querySelector('#hidden-input')?.focus());
  const rev = text.slice(-24).split('').reverse().join('');
  await page.keyboard.type(rev, { delay: 35 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, 'zentype-reverse.png') });
  console.log('zentype-reverse typed', JSON.stringify(rev));
  await ctx.close();
}

async function captureTypeSpace(browser) {
  const { ctx, page } = await openIsland(browser, 'typespace');
  const text = await textOfChars(page);
  await page.evaluate(() => {
    const inp = [...document.querySelectorAll('astro-island input')][0];
    if (inp) inp.focus();
  });
  await page.keyboard.type(text.slice(0, 20), { delay: 35 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, 'typespace.png') });
  console.log('typespace typed', JSON.stringify(text.slice(0, 20)));
  await ctx.close();
}

async function captureTypeFall(browser) {
  const { ctx, page } = await openIsland(browser, 'typefall');
  await page.getByRole('button', { name: /Start Game/i }).click();
  await page.waitForTimeout(5600);
  const words = await page.evaluate(() => [...document.querySelectorAll('.falling-word')].map((w) => w.textContent.trim()).filter(Boolean));
  const input = page.locator('input[placeholder="Type here..."]');
  await input.click();
  // clear one word so the HUD shows a score and combo, then start typing the next
  const first = (words[0] || '').toLowerCase();
  if (first) {
    await page.keyboard.type(first, { delay: 45 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(350);
  }
  const left = await page.evaluate(() => [...document.querySelectorAll('.falling-word')].map((w) => w.textContent.trim()).filter(Boolean));
  const next = (left[0] || '').toLowerCase();
  if (next) await page.keyboard.type(next.slice(0, Math.min(3, next.length)), { delay: 60 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'typefall.png') });
  console.log('typefall words', words, 'cleared', first, 'typing', next.slice(0, 3));
  await ctx.close();
}

async function captureTypeRush(browser) {
  const { ctx, page } = await openIsland(browser, 'typerush');
  await page.locator('astro-island main').click();
  await page.waitForTimeout(250);
  const text = await textOfChars(page);
  await page.keyboard.type(text.slice(0, 16), { delay: 35 });
  await page.waitForTimeout(250);
  // focusing the hidden input can scroll the page to the top; bring the game back
  await page.evaluate(() => {
    const i = document.querySelector('astro-island');
    const el = i && (i.firstElementChild || i);
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'typerush.png') });
  console.log('typerush typed', JSON.stringify(text.slice(0, 16)));
  await ctx.close();
}

function dictionaryWord(letters) {
  // /usr/share/dict/words (web2): find an anagram of the scrambled tiles
  const key = (s) => s.toLowerCase().split('').sort().join('');
  const target = key(letters);
  const dict = fs.readFileSync('/usr/share/dict/words', 'utf8').split('\n');
  const hits = dict.filter((w) => w.length === letters.length && /^[a-z]+$/i.test(w) && key(w) === target);
  return (hits.find((w) => w === w.toLowerCase()) || hits[0] || '').toUpperCase();
}

async function captureScrambleType(browser) {
  const { ctx, page } = await openIsland(browser, 'scrambletype');
  const scrambled = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('astro-island div')].filter((d) => /h-12 w-9|sm:h-16 sm:w-12/.test(d.className || ''));
    return boxes.map((b) => b.textContent.trim()).join('');
  });
  const word = dictionaryWord(scrambled);
  console.log('scrambletype tiles', scrambled, '-> word', word);
  if (word) await page.keyboard.type(word.slice(0, Math.max(2, word.length - 2)), { delay: 70 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, 'scrambletype.png') });
  await ctx.close();
}

async function captureVowerSplit(browser) {
  const { ctx, page } = await openIsland(browser, 'vowelsplit');
  await page.getByRole('button', { name: /Start 10s/i }).click();
  await page.waitForTimeout(400);
  for (const v of ['a', 'e', 'i', 'o', 'u']) {
    await page.keyboard.press(v);
    await page.waitForTimeout(140);
    const score = await page.evaluate(() => Number(document.querySelector('.score-value')?.textContent || 0));
    if (score > 0) { console.log('vowelsplit solved with', v); break; }
  }
  await page.waitForTimeout(850);
  // hide the FAQ page around the game card and centre the card in the 16:9 frame
  await page.addStyleTag({ content: 'body > main { display:none !important; }' });
  await page.evaluate(() => {
    const el = document.querySelector('.vowel-page');
    if (!el) return;
    const r = el.getBoundingClientRect();
    window.scrollTo(0, window.scrollY + r.top - (675 - r.height) / 2);
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'vowelsplit.png') });
  await ctx.close();
}

// ------------------------------------------------------------------ main

const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-gpu'] });

if (want('video')) {
  videoFrame('tidy', 5.5, path.join(OUT, 'tidy.png'));
  videoFrame('mend', 5.6, path.join(OUT, 'mend.png'));
  videoFrame('jumble', 5.6, path.join(OUT, 'jumble.png'));
  videoFrame('words-and-ladders', 8.8, path.join(OUT, 'words-and-ladders.png'));
}
for (const [k, slug] of [['tidy-es', 'tidy-es'], ['tidy-ja', 'tidy-ja'], ['tidy-ms', 'tidy-ms'], ['tidy-zh', 'tidy-zh']]) {
  if (want(k)) await captureTidy(browser, slug, path.join(OUT, `${k}.png`));
}
if (want('zentype')) await captureZenType(browser);
if (want('zentype-reverse')) await captureZenTypeReverse(browser);
if (want('typespace')) await captureTypeSpace(browser);
if (want('typefall')) await captureTypeFall(browser);
if (want('typerush')) await captureTypeRush(browser);
if (want('scrambletype')) await captureScrambleType(browser);
if (want('vowelsplit')) await captureVowerSplit(browser);

await browser.close();

// lossless re-encode keeps the committed shots/ folder small
for (const f of fs.readdirSync(OUT)) {
  if (!f.endsWith('.png')) continue;
  const p = path.join(OUT, f);
  const buf = await sharp(p).png({ compressionLevel: 9, effort: 10 }).toBuffer();
  if (buf.length < fs.statSync(p).size) fs.writeFileSync(p, buf);
}
console.log('done');
