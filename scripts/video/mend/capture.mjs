// Mend promo — deterministic capture of the real game (dist/) with virtual time.
// Usage: node scripts/video/mend/capture.mjs            (full render to /tmp/video/mend)
//        PREVIEW_FRAMES=0,75,180 node scripts/video/mend/capture.mjs
import {
  launch, openGame, injectOverlay, setTitleText, applyOverlay,
  titleState, captionState, easeInOut, Recorder, captureEndcard,
  FPS, FRAME_MS,
} from '../common/lib.mjs';

const PORTRAIT = !!process.env.PORTRAIT;
const SHORT = !!process.env.SHORT && !PORTRAIT;
const WORK = `/tmp/video/mend${PORTRAIT ? '-v' : SHORT ? '-s' : ''}`;
const SEED = 2;
const PREVIEW = process.env.PREVIEW_FRAMES || null;
const VIEW = PORTRAIT ? { width: 540, height: 960 } : undefined;

const rec = new Recorder(WORK, PREVIEW);
const absT = (clipStart, f) => (clipStart + f) / FPS;

const browser = await launch();
const MEND_CSS = 'body, body *{caret-color:transparent !important} .overlay{transition:opacity .5s ease !important}' + (PORTRAIT
  ? ' html{font-size:19px} body{align-items:center !important;padding-top:0 !important;padding-bottom:0 !important}'
  : '');
const g = await openGame(browser, {
  slug: 'mend', seed: SEED,
  ready: () => document.querySelectorAll('.tile').length > 0 && document.readyState !== 'loading',
  css: MEND_CSS,
  viewport: VIEW,
});
const { page, cdp, advance, close } = g;
await injectOverlay(page, PORTRAIT ? { portrait: true } : {});
await setTitleText(page, { h1: 'Mend<span style="color:#e60023;">.</span>', sub: 'A quiet word puzzle with no timer.' });

const snap = () => page.evaluate(() => ({
  meta: document.getElementById('wordsLeft').textContent,
  bar: document.getElementById('bar').style.width,
  tiles: document.querySelectorAll('.tile:not(.clone)').length,
  clones: document.querySelectorAll('.tile.clone').length,
  dim: document.querySelectorAll('.tile.dim').length,
  hi: document.querySelectorAll('.tile.solved-hi').length,
  input: document.getElementById('input').value,
  overlay: document.getElementById('overlay').classList.contains('show'),
}));
const setInput = (v) => page.evaluate((v) => {
  const i = document.getElementById('input');
  i.value = v;
  i.dispatchEvent(new Event('input', { bubbles: true }));
}, v);

const boardWords = () => page.evaluate(() => {
  const m = new Map();
  for (const t of document.querySelectorAll('.tile:not(.clone)')) {
    const id = t.dataset.word, idx = +t.dataset.idx;
    if (!m.has(id)) m.set(id, []);
    m.get(id)[idx] = t.textContent;
  }
  return [...m.values()].map((parts) => ({ word: parts.join(''), parts }));
});

const settled = (s) => s.clones === 0 && s.dim === 0 && s.hi === 0;

// ------------------------------------------------------------------ main clip
const words0 = await boardWords();
console.log('[main] batch:', words0.map((w) => `${w.word}(${w.parts.join('+')})`).join(' '));
const W1 = 'rainbow';
const W2 = 'mountain';
for (const w of [W1, W2]) if (!words0.some((x) => x.word === w)) throw new Error('missing word ' + w);

const mainClip = rec.startClip('main');
const mainStart = mainClip.start;
const actions = new Map();
const addAction = (f, fn) => { if (!actions.has(f)) actions.set(f, []); actions.get(f).push(fn); };
const caps = [{ text: 'Words, broken into pieces.', inT: SHORT ? 2.62 : 2.70, outT: SHORT ? 3.88 : 4.92 }];
let veil = { t0: Infinity, t1: Infinity };
let stopFrame = Infinity;

const jobs = [
  { id: 'w1', word: W1, trigger: SHORT ? 120 : 153, gaps: [4, 4, 5, 4, 4, 5], started: false },
  { id: 'w2', word: W2, trigger: Infinity, gaps: [4, 4, 5, 4, 4, 5, 4], started: false },
];

// schedule typing for a job at frame f0; returns last-key frame
function scheduleWord(job, f0, gaps) {
  let lf = f0;
  job.letters = [];
  for (let i = 0; i < job.word.length; i++) {
    if (i > 0) lf += gaps[(i - 1) % gaps.length];
    const frame = lf, val = job.word.slice(0, i + 1), ch = job.word[i];
    job.letters.push(frame);
    addAction(frame, async () => {
      await setInput(val);
      rec.event({ type: 'key', t: absT(mainStart, frame), key: ch });
    });
  }
  return lf;
}

let lastTiles = 100;
let f = 0;
const CLIP_LIMIT = 430;
while (f < stopFrame && f < CLIP_LIMIT) {
  const t = f / FPS;

  for (const job of jobs) {
    if (job.started || f < job.trigger) continue;
    const s = await snap();
    if (!settled(s)) continue;
    const clearF = scheduleWord(job, f, job.gaps);
    job.started = true;
    job.clearFrame = clearF;
    const tClear = clearF / FPS;
    console.log(`[main] f=${f} t=${t.toFixed(2)} ${job.id} -> "${job.word}" keys ${job.letters.join(',')} (clear at ${tClear.toFixed(2)})`);
    rec.event({ type: 'chime', t: absT(mainStart, clearF) + 0.03, freqs: [523.25, 659.25, 783.99], step: 0.07, tau: 0.45, amp: 0.05 });
    if (job.id === 'w1') {
      caps.push({ text: 'Type a word you can build.', inT: (f - 1) / FPS, outT: tClear + 0.02 });
      caps.push({ text: 'Watch it come together.', inT: tClear + 0.08, outT: tClear + 2.42 });
      if (SHORT) {
        veil = { t0: tClear + 2.42, t1: tClear + 2.82 };
        caps[2].outT = veil.t0 + 0.02;
        stopFrame = Math.ceil(veil.t1 * FPS) + 1;
      } else {
        jobs[1].trigger = clearF + 44;
      }
    } else {
      caps[2].outT = (f - 1) / FPS;
      caps.push({ text: 'No timer. No score. No rush.', inT: (f - 1) / FPS, outT: tClear + 0.02 });
      caps.push({ text: 'Every mended word leaves the board.', inT: tClear + 0.08, outT: null });
      veil = { t0: tClear + 2.72, t1: tClear + 3.12 };
      caps[4].outT = tClear + 2.75;
      stopFrame = Math.ceil(veil.t1 * FPS);
    }
  }

  for (const fn of actions.get(f) || []) await fn();
  await advance(FRAME_MS);
  if (f % 30 === 0) lastTiles = (await snap()).tiles;
  const ts = titleState(t);
  const cs = captionState(t, caps);
  const veilO = isFinite(veil.t0) ? easeInOut((t - veil.t0) / (veil.t1 - veil.t0)) : 0;
  await applyOverlay(page, { ...ts, veilO, capText: cs.text, capO: cs.o, capY: cs.y });
  await rec.shoot(cdp, mainStart + f);
  if (f % 60 === 0) console.log(`[main] progress f=${f}`);
  if (PREVIEW && PREVIEW.includes(mainStart + f)) console.log(`[main] f=${f}`, JSON.stringify(await snap()));
  f++;
}
mainClip.frames = f;
rec.endClip(mainClip);
console.log(`[main] done: ${f} frames;`, JSON.stringify(await snap()));

// ------------------------------------------------------------------ fast-forward: solve 9 more words, keep chocolate
const FINAL_WORD = 'chocolate';
{
  const words = (await boardWords()).map((w) => w.word);
  console.log('[ff] remaining:', words.join(' '));
  if (!words.includes(FINAL_WORD)) throw new Error('final word missing');
  for (const w of words) {
    if (w === FINAL_WORD) continue;
    await setInput(w);
    await advance(3300);
    const s = await snap();
    if (s.clones || s.hi) console.log('[ff] warning after', w, JSON.stringify(s));
  }
  const s = await snap();
  console.log('[ff] after ff:', JSON.stringify(s), 'words:', (await boardWords()).map((w) => w.word + '(' + w.parts.join('+') + ')').join(' '));
  if (s.meta !== '1 word left to mend') throw new Error('expected 1 word left, got ' + s.meta);
}

// ------------------------------------------------------------------ finale clip: mend the last word
const finClip = rec.startClip('finale');
const finStart = finClip.start;
const finActions = new Map();
const addFin = (fr, fn) => { if (!finActions.has(fr)) finActions.set(fr, []); finActions.get(fr).push(fn); };

const lastParts = (await boardWords())[0];
const nParts = lastParts.parts.length;
let fc = 28;
const gapsF = [4, 4, 5, 4, 4, 5, 4, 4, 5, 4];
const keyFrames = [];
for (let i = 0; i < FINAL_WORD.length; i++) {
  if (i > 0) fc += gapsF[(i - 1) % gapsF.length];
  keyFrames.push(fc);
  const frame = fc, val = FINAL_WORD.slice(0, i + 1), ch = FINAL_WORD[i];
  addFin(frame, async () => {
    await setInput(val);
    rec.event({ type: 'key', t: absT(finStart, frame), key: ch });
  });
}
const clearF = fc;
const highlightMs = 70 * nParts + 180;
const tClear = clearF / FPS;
rec.event({ type: 'chime', t: absT(finStart, clearF) + 0.03, freqs: [523.25, 659.25, 783.99], step: 0.07, tau: 0.5, amp: 0.05 });
// showComplete fires ~ highlightMs + 1300 + 850 + 100 + 700 after the last key
const showEst = clearF + Math.ceil((highlightMs + 1300 + 600 + nParts * 50 + 100 + 700) / FRAME_MS) * 1;
console.log(`[finale] keys ${keyFrames.join(',')} clear ${clearF} parts ${nParts} show ~${showEst}`);

const capsFin = [{ text: 'One word left.', inT: 0.5, outT: tClear + 0.25 }];
let finStop = Infinity, veilOutF0 = Infinity;
let overFrames = 0;
let f2 = 0;
while (f2 < finStop && f2 < 420) {
  const t = f2 / FPS;
  for (const fn of finActions.get(f2) || []) await fn();
  await advance(FRAME_MS);
  const s = await snap();
  if (s.overlay && overFrames === 0) {
    overFrames = f2;
    veilOutF0 = f2 + (SHORT ? 34 : 56);
    finStop = f2 + (SHORT ? 47 : 69);
    console.log(`[finale] overlay shown at f=${f2} (t=${t.toFixed(2)}), stop ${finStop}`);
    rec.event({ type: 'chime', t: absT(finStart, f2) + 0.05, freqs: [392.0, 523.25, 659.25, 783.99, 1046.5], step: 0.16, tau: 0.6, amp: 0.045 });
  }
  let veilO = 0;
  if (f2 <= 10) veilO = 1 - easeInOut(f2 / 9);
  if (f2 >= veilOutF0) veilO = easeInOut((f2 - veilOutF0) / 12);
  const cs = captionState(t, capsFin);
  await applyOverlay(page, { titleO: 0, veilO, capText: cs.text, capO: cs.o, capY: cs.y });
  await rec.shoot(cdp, finStart + f2);
  if (f2 % 60 === 0) console.log(`[finale] progress f=${f2}`);
  if (PREVIEW && PREVIEW.includes(finStart + f2)) console.log(`[finale] f=${f2}`, JSON.stringify(s));
  f2++;
}
if (!isFinite(finStop)) throw new Error('finale overlay never appeared');
finClip.frames = f2;
rec.endClip(finClip);
console.log(`[finale] done: ${f2} frames`);
await close();

// ------------------------------------------------------------------ end card
const TILES_H = [
  { text: 'camp', hue: 188, left: 120, top: 150, size: 40, rot: -5, ph: 0.2 },
  { text: 'fire', hue: 24, left: 1620, top: 176, size: 40, rot: 4, ph: 1.4 },
  { text: 'rain', hue: 258, left: 90, top: 480, size: 36, rot: -2.5, ph: 2.1 },
  { text: 'bow', hue: 328, left: 1650, top: 500, size: 38, rot: 3, ph: 2.9 },
  { text: 'mou', hue: 148, left: 170, top: 792, size: 38, rot: 3, ph: 3.6 },
  { text: 'ntain', hue: 148, left: 320, top: 808, size: 38, rot: -2, ph: 4.1 },
  { text: 'chocolate', hue: 92, left: 1460, top: 800, size: 40, rot: -3, ph: 4.4 },
];
const TILES_V = [
  { text: 'camp', hue: 188, left: 48, top: 168, size: 38, rot: -5, ph: 0.2 },
  { text: 'fire', hue: 24, left: 832, top: 200, size: 38, rot: 4, ph: 1.4 },
  { text: 'rain', hue: 258, left: 60, top: 440, size: 36, rot: -2.5, ph: 2.1 },
  { text: 'bow', hue: 328, left: 866, top: 470, size: 38, rot: 3, ph: 2.9 },
  { text: 'mou', hue: 148, left: 70, top: 1480, size: 36, rot: 3, ph: 3.6 },
  { text: 'ntain', hue: 148, left: 120, top: 1560, size: 36, rot: -2, ph: 4.1 },
  { text: 'chocolate', hue: 92, left: 620, top: 1600, size: 36, rot: -3, ph: 4.4 },
];
await captureEndcard(browser, {
  title: 'Mend',
  sub: 'A quiet word puzzle with no timer.',
  url: 'typpy.online/mend',
  meta: 'Free in your browser \u00b7 No sign-up',
  meta2: '12 broken words in every batch \u00b7 No timer',
  portrait: PORTRAIT,
  duration: SHORT ? 2.5 : undefined,
  h1Size: PORTRAIT ? 126 : 156,
  tiles: PORTRAIT ? TILES_V : TILES_H,
}, rec);

await browser.close();
const tl = rec.writeTimeline({ seed: SEED });
console.log(`\nDONE mend: ${tl.totalFrames} frames = ${tl.duration.toFixed(2)}s (${PREVIEW ? 'preview' : 'full'})`);
console.log('clips:', tl.clips.map((c) => `${c.name}@${c.start}+${c.frames}`).join('  '));
