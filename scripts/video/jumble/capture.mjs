// Jumble promo — deterministic capture of the real game (dist/) with virtual time.
// Usage: node scripts/video/jumble/capture.mjs            (full render to /tmp/video/jumble)
//        PREVIEW_FRAMES=0,75,180 node scripts/video/jumble/capture.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  launch, openGame, injectOverlay, setTitleText, applyOverlay,
  titleState, captionState, easeInOut, Recorder, captureEndcard,
  FPS, FRAME_MS, BASE,
} from '../common/lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const PORTRAIT = !!process.env.PORTRAIT;
const SHORT = !!process.env.SHORT && !PORTRAIT;
const WORK = `/tmp/video/jumble${PORTRAIT ? '-v' : SHORT ? '-s' : ''}`;
const SEED = 7;
const PREVIEW = process.env.PREVIEW_FRAMES || null;
const VIEW = PORTRAIT ? { width: 540, height: 960 } : undefined;

// word pools from the game source (used to find the answer for a scrambled word)
const src = fs.readFileSync(path.join(REPO, 'src/pages/games/jumble.astro'), 'utf8');
const POOLS = eval('(' + src.match(/var WORDS = (\{[\s\S]*?\});/)[1] + ')');
const sorted = (x) => x.split('').sort().join('');

const rec = new Recorder(WORK, PREVIEW);
const absT = (clipStart, f) => (clipStart + f) / FPS;

const browser = await launch();
const g = await openGame(browser, {
  slug: 'jumble', seed: SEED,
  ready: () => !!document.getElementById('btn-start') && document.readyState !== 'loading',
  viewport: VIEW,
  css: `body, body *{caret-color:transparent !important} #btn-again:focus{outline:none}
    ${PORTRAIT ? 'body{align-items:center !important} html{font-size:18.5px}' : ''}
    .demo-over .hud{display:none}
    .demo-over{padding-top:14px !important;padding-bottom:8px !important}
    .demo-over .card{padding:18px 24px 20px !important}
    .demo-over .over-trophy{font-size:40px !important;margin-bottom:2px !important}
    .demo-over .card h2{font-size:26px !important;margin-bottom:6px !important}
    .demo-over .card .sub{margin-bottom:12px !important;font-size:14px !important}
    .demo-over .stats{margin:4px 0 14px !important;gap:8px !important}
    .demo-over .stats div{padding:7px 12px !important}
    .demo-over .stats .v{font-size:20px !important}
    .demo-over .btn{padding:10px 16px !important}`,   
});
const { page, cdp, advance, close } = g;
await injectOverlay(page, PORTRAIT ? { portrait: true } : {});
await setTitleText(page, { h1: 'Jumble<span style="color:#e60023;">.</span>', sub: 'Unscramble the word. First and last letters stay put.' });

const snap = () => page.evaluate(() => ({
  screen: ['start', 'play', 'over'].find((n) => document.getElementById('screen-' + n).classList.contains('active')),
  sc: document.getElementById('scrambled').textContent,
  len: +document.getElementById('len').textContent,
  score: +document.getElementById('score').textContent,
  fb: document.getElementById('feedback').textContent,
  fbClass: document.getElementById('feedback').className,
}));
const setAnswer = (v) => page.evaluate((v) => { const a = document.getElementById('answer'); a.value = v; a.focus(); }, v);
const pressEnter = () => page.evaluate(() => {
  const a = document.getElementById('answer');
  a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
});
const click = (id) => page.evaluate((i) => document.getElementById(i).click(), id);

function candidates(s) {
  return POOLS[s.len].filter((w) => sorted(w) === sorted(s.sc));
}

// ------------------------------------------------------------------ main clip
const mainClip = rec.startClip('main');
const mainStart = mainClip.start;
const actions = new Map();
const addAction = (f, fn) => { if (!actions.has(f)) actions.set(f, []); actions.get(f).push(fn); };

// click Start while the title card is opaque -> the play screen is ready behind it
addAction(0, async () => {
  await click('btn-start');
  rec.event({ type: 'blip', t: absT(mainStart, 2.62), freq: 880, amp: 0.03 }); // soft cue when play screen is revealed
});

// word 1: 6 letters (anchor)
const WORD1_START = SHORT ? 129 : 150;
const WORD1_GAPS = [4, 4, 5, 4, 4];
const ENTER1 = SHORT ? 153 : 175;
let typed = '';
let fcur = WORD1_START;
const word1 = 'anchor';
for (let i = 0; i < word1.length; i++) {
  if (i > 0) fcur += WORD1_GAPS[i - 1];
  const frame = fcur, val = word1.slice(0, i + 1), ch = word1[i];
  addAction(frame, async () => { await setAnswer(val); rec.event({ type: 'key', t: absT(mainStart, frame), key: ch }); });
}
addAction(ENTER1, async () => {
  await pressEnter();
  rec.event({ type: 'key', t: absT(mainStart, ENTER1), key: 'Enter' });
  rec.event({ type: 'chime', t: absT(mainStart, ENTER1) + 0.04, freqs: [1046.5, 1318.5], step: 0.07, tau: 0.32, amp: 0.05 });
});

if (!SHORT) {
// hint on word 2 (lantern -> feedback "l a _ _ _ _ _ n")
const HINT_F = 214;
addAction(HINT_F, async () => {
  await click('hintBtn');
  rec.event({ type: 'blip', t: absT(mainStart, HINT_F) + 0.02, freq: 880, amp: 0.045 });
});

// word 2: 7 letters (lantern) — frames 225..250, Enter 254
const WORD2_START = 225;
const WORD2_GAPS = [4, 4, 4, 5, 4, 4];
const ENTER2 = 254;
const word2 = 'lantern';
fcur = WORD2_START;
for (let i = 0; i < word2.length; i++) {
  if (i > 0) fcur += WORD2_GAPS[i - 1];
  const frame = fcur, val = word2.slice(0, i + 1), ch = word2[i];
  addAction(frame, async () => { await setAnswer(val); rec.event({ type: 'key', t: absT(mainStart, frame), key: ch }); });
}
addAction(ENTER2, async () => {
  await pressEnter();
  rec.event({ type: 'key', t: absT(mainStart, ENTER2), key: 'Enter' });
  rec.event({ type: 'chime', t: absT(mainStart, ENTER2) + 0.04, freqs: [1174.7, 1568.0], step: 0.07, tau: 0.32, amp: 0.05 });
});
}

const caps = SHORT ? [
  { text: 'First and last letters stay put.', inT: 2.62, outT: 4.25 },
  { text: 'Unscramble it, then press Enter.', inT: 4.30, outT: 5.18 },
  { text: 'Each solve adds one more letter.', inT: 5.25, outT: 6.32 },
] : [
  { text: 'First and last letters stay put.', inT: 2.70, outT: 4.88 },
  { text: 'Unscramble it, then press Enter.', inT: 4.96, outT: 7.04 },
  { text: 'Stuck? Hint reveals a letter.', inT: 7.10, outT: 8.90 },
  { text: 'Each solve adds one more letter.', inT: 9.00, outT: 11.90 },
];
const VEIL_MAIN = SHORT ? { t0: 6.30, t1: 6.70 } : { t0: 11.95, t1: 12.35 };
const MAIN_FRAMES = SHORT ? 202 : 374;

console.log('[main] title -> play; start abs', mainStart);
for (let f = 0; f < MAIN_FRAMES; f++) {
  const t = f / FPS;
  for (const fn of actions.get(f) || []) await fn();
  await advance(FRAME_MS);
  const ts = titleState(t);
  const cs = captionState(t, caps);
  const veilO = easeInOut((t - VEIL_MAIN.t0) / (VEIL_MAIN.t1 - VEIL_MAIN.t0));
  await applyOverlay(page, { ...ts, veilO, capText: cs.text, capO: cs.o, capY: cs.y });
  await rec.shoot(cdp, mainStart + f);
  if (f % 60 === 0) console.log(`[main] progress f=${f}`);
  if (f === 190 || f === 262) console.log(`[main] f=${f}`, JSON.stringify(await snap()));
}
mainClip.frames = MAIN_FRAMES;
rec.endClip(mainClip);
console.log(`[main] done: ${MAIN_FRAMES} frames`);

// ------------------------------------------------------------------ fast-forward to the 13-letter word
for (let expected = SHORT ? 7 : 8; expected <= 12; expected++) {
  const s = await snap();
  if (s.len !== expected) throw new Error(`expected len ${expected}, got ${s.len}`);
  const cands = candidates(s);
  if (!cands.length) throw new Error('no candidate for ' + s.sc);
  await setAnswer(cands[0]);
  await pressEnter();
  await advance(700);
  console.log(`[ff] solved ${cands[0]} (len ${expected})`);
}
// the 13-letter word appears 550ms after solving the 12-letter one; the advance above covers it
{
  const s = await snap();
  console.log('[ff] finale word:', s.sc, 'len', s.len, 'score', s.score);
  if (s.len !== 13) throw new Error('finale not at len 13');
}

// ------------------------------------------------------------------ finale clip: type the 13-letter word
const finClip = rec.startClip('finale');
const finStart = finClip.start;
const finActions = new Map();
const addFin = (f, fn) => { if (!finActions.has(f)) finActions.set(f, []); finActions.get(f).push(fn); };
const s13 = await snap();
const finalWord = candidates(s13)[0];
console.log('[finale] word:', finalWord, 'scrambled:', s13.sc);
if (finalWord !== 'extraordinary') console.warn('note: finale word is', finalWord);
const F_START = SHORT ? 30 : 33;
const gaps13 = [3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2];
let fc = F_START;
for (let i = 0; i < finalWord.length; i++) {
  if (i > 0) fc += gaps13[i - 1];
  const frame = fc, val = finalWord.slice(0, i + 1), ch = finalWord[i];
  addFin(frame, async () => { await setAnswer(val); rec.event({ type: 'key', t: absT(finStart, frame), key: ch }); });
}
const F_ENTER = fc + 4;
addFin(F_ENTER, async () => {
  await pressEnter();
  rec.event({ type: 'key', t: absT(finStart, F_ENTER), key: 'Enter' });
  rec.event({ type: 'chime', t: absT(finStart, F_ENTER) + 0.04, freqs: [1046.5, 1318.5, 1568.0, 2093.0], step: 0.07, tau: 0.42, amp: 0.05 });
});
// finish(true) runs 700ms after Enter; over screen fades in .25s
const F_OVER = F_ENTER + 21;
rec.event({ type: 'chime', t: absT(finStart, F_OVER) + 0.05, freqs: [523.25, 659.25, 783.99, 1046.5], step: 0.11, tau: 0.55, amp: 0.045 });
const FIN_VEIL_OUT = { f0: F_OVER + (SHORT ? 40 : 78), f1: F_OVER + (SHORT ? 52 : 90) };
const FIN_FRAMES = F_OVER + (SHORT ? 54 : 92);
const capsFin = [{ text: 'Reach 13 letters to win.', inT: 0.55, outT: (F_ENTER + 8) / FPS }];
console.log(`[finale] keys ${F_START}..${fc}, enter ${F_ENTER}, over ~${F_OVER}, frames ${FIN_FRAMES}`);

for (let f = 0; f < FIN_FRAMES; f++) {
  const t = f / FPS;
  if (f === F_OVER) await page.evaluate(() => document.body.classList.add('demo-over'));
  for (const fn of finActions.get(f) || []) await fn();
  await advance(FRAME_MS);
  let veilO = 0;
  if (f <= 10) veilO = 1 - easeInOut(f / 9);
  if (f >= FIN_VEIL_OUT.f0) veilO = easeInOut((f - FIN_VEIL_OUT.f0) / (FIN_VEIL_OUT.f1 - FIN_VEIL_OUT.f0));
  const cs = captionState(t, capsFin);
  await applyOverlay(page, { titleO: 0, veilO, capText: cs.text, capO: cs.o, capY: cs.y });
  await rec.shoot(cdp, finStart + f);
  if (f % 60 === 0) console.log(`[finale] progress f=${f}`);
  if (f === F_ENTER + 2 || f === F_OVER + 30) console.log(`[finale] f=${f}`, JSON.stringify(await snap()));
}
finClip.frames = FIN_FRAMES;
rec.endClip(finClip);
console.log(`[finale] done: ${FIN_FRAMES} frames`);
await close();

// ------------------------------------------------------------------ end card
const TILES_H = [
  { text: 'anchor', hue: 188, left: 112, top: 148, size: 40, rot: -5, ph: 0.2 },
  { text: 'lantern', hue: 328, left: 1552, top: 172, size: 38, rot: 4, ph: 1.4 },
  { text: 'tracker', hue: 24, left: 84, top: 474, size: 36, rot: -2.5, ph: 2.1 },
  { text: 'diamond', hue: 92, left: 1596, top: 500, size: 36, rot: 2.5, ph: 2.9 },
  { text: 'bridge', hue: 148, left: 148, top: 800, size: 42, rot: 3, ph: 3.6 },
  { text: 'kitten', hue: 258, left: 1560, top: 790, size: 40, rot: -4, ph: 4.4 },
];
const TILES_V = [
  { text: 'anchor', hue: 188, left: 44, top: 150, size: 36, rot: -5, ph: 0.2 },
  { text: 'lantern', hue: 328, left: 800, top: 170, size: 34, rot: 4, ph: 1.4 },
  { text: 'tracker', hue: 24, left: 56, top: 430, size: 34, rot: -2.5, ph: 2.1 },
  { text: 'diamond', hue: 92, left: 826, top: 452, size: 34, rot: 2.5, ph: 2.9 },
  { text: 'bridge', hue: 148, left: 60, top: 1500, size: 36, rot: 3, ph: 3.6 },
  { text: 'kitten', hue: 258, left: 852, top: 1520, size: 36, rot: -4, ph: 4.4 },
];
await captureEndcard(browser, {
  title: 'Jumble',
  sub: 'Unscramble your way from 6 letters to 13.',
  url: 'typpy.online/jumble',
  meta: 'Free in your browser \u00b7 No sign-up',
  meta2: '6 to 13 letters \u00b7 3 lives \u00b7 5 hints',
  portrait: PORTRAIT,
  duration: SHORT ? 2.5 : undefined,
  h1Size: PORTRAIT ? 128 : 156,
  tiles: PORTRAIT ? TILES_V : TILES_H,
}, rec);

await browser.close();
const tl = rec.writeTimeline({ seed: SEED });
console.log(`\nDONE jumble: ${tl.totalFrames} frames = ${tl.duration.toFixed(2)}s (${PREVIEW ? 'preview' : 'full'})`);
console.log('clips:', tl.clips.map((c) => `${c.name}@${c.start}+${c.frames}`).join('  '));
