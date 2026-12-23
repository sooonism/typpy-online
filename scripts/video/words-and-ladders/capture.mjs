// Words and Ladders promo — deterministic capture of the real game (dist/) with the shared
// fake clock + WAAPI animation driver. Canvas board is rendered at 2x (DPR patch).
// Usage: node scripts/video/words-and-ladders/capture.mjs        (-> /tmp/video/words-and-ladders)
//        PREVIEW_FRAMES=0,75,180 node .../capture.mjs
//        PROBE=1 node .../capture.mjs                              (print board state & plan)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  launch, openGame, injectOverlay, setTitleText, applyOverlay, titleState, captionState, easeInOut,
  Recorder, captureEndcard, FPS, FRAME_MS, sleep,
} from '../common/lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const PORTRAIT = !!process.env.PORTRAIT;
const SHORT = !!process.env.SHORT && !PORTRAIT;
const WORK = `/tmp/video/words-and-ladders${PORTRAIT ? '-v' : SHORT ? '-s' : ''}`;
const SEED = Number(process.env.SEED || 26);
const PREVIEW = process.env.PREVIEW_FRAMES || null;
const PROBE = !!process.env.PROBE;
const VIEW = PORTRAIT ? { width: 540, height: 960 } : undefined;

const HINT_WORDS = ('AT IN ON GO DO UP BY MY SO TO WE HE ME BE NO AM AN AS IS IT OF OR OX AX EX OH HI HA ' +
  'CAT DOG RUN BIG RED SUN MAP JAM KEY FLY BAT CUP HAT TOP EYE BOX CUB GUM ICE JOB ' +
  'GOOD DUCK BIRD FISH WALK JUMP KITE PLAY FROG MOON BARN TREE CAKE FIRE GATE LAKE MASK NEST OVEN ROPE ' +
  'APPLE GRAPE HOUSE MOUSE SNAKE PLANT STONE BRAVE LEMON PEACH BREAD CRANE DREAM EAGLE FLUTE GIANT HONEY IGLOO JELLY KNIFE ' +
  'ORANGE BANANA ROCKET GUITAR SILVER PURPLE YELLOW FLOWER GARDEN MONKEY BRIDGE CASTLE DRAGON ENGINE FALCON GOBLIN HAMMER INSECT JUNGLE KITTEN').split(' ');
const DICT_LIST = fs.readFileSync(path.join(REPO, 'public/words-and-ladders.txt'), 'utf8').split('\n').filter(Boolean);
const DICT = new Set(DICT_LIST);
// quick lookup: does a word exist with (length, first letter, last letter)?
const WFL = new Set();
for (const w of DICT_LIST) if (w.length >= 2 && w.length <= 10) WFL.add(w.length + w[0] + w[w.length - 1]);

const usedWords = new Set();
const HINT_SET = new Set(HINT_WORDS);
function pickHint(len, first) {
  const c = HINT_WORDS.filter((w) => w.length === len && (first == null || w[0] === first) && DICT.has(w.toLowerCase()) && !usedWords.has(w));
  return c.length ? c[(SEED * 7 + len * 3) % c.length] : null;
}
function pickPlain(len, first) {
  const f = String(first).toLowerCase();
  for (const w of DICT_LIST) {
    const W = w.toUpperCase();
    if (w.length === len && w[0] === f && !usedWords.has(W) && !HINT_SET.has(W)) return W;
  }
  return null;
}
function pickDict(len, first) {
  const f = String(first).toLowerCase();
  for (const w of DICT_LIST) if (w.length === len && w[0] === f && !usedWords.has(w.toUpperCase())) return w.toUpperCase();
  return null;
}
function findWord(len, first, preferHint = true) {
  if (first == null) {
    for (const ch of 'ETAOINSHRDLU') { const w = pickHint(len, ch) || pickDict(len, ch); if (w) return w; }
    return null;
  }
  const h = pickHint(len, first);
  if (h) return h;
  return preferHint ? pickDict(len, first) : null;
}

// ------------------------------------------------------------------ page helpers

const CSS = `
  body { padding-top: 76px !important; padding-bottom: 10px !important; gap: 0 !important; overflow: hidden !important; }
  h1, .sub, #rulesBtn { display: none !important; }
  .game { align-items: flex-start !important; gap: 16px !important; }
  canvas { width: 480px !important; height: 480px !important; }
  .panel { padding: 12px 14px !important; gap: 8px !important; }
  .panel .debug { display: none !important; }
  .status { min-height: 54px !important; font-size: 13px !important; }
  #wordInput { caret-color: transparent !important; }
`;

function SNAP() {
  const $ = (id) => document.getElementById(id);
  const progress = $('progressText').textContent;
  const pos = parseInt(progress, 10);
  const reqTxt = $('nextLetter').textContent.trim();
  const dbgMin = $('dbgMin').textContent;
  const m = dbgMin.match(/->\s*(\d+)/);
  const full = dbgMin.match(/^(\d+)\s*->/);
  return {
    pos,
    required: reqTxt === 'ANY' || reqTxt === '-' ? null : reqTxt,
    effMin: m ? +m[1] : null,
    roundMin: full ? +full[1] : null,
    status: $('status').textContent,
    statusClass: $('status').className,
    disabled: $('wordInput').disabled,
    readOnly: $('wordInput').readOnly,
    input: $('wordInput').value,
    progress,
  };
}

function READ_LINKS() {
  const N = 10, CELL = 52, PAD = 36, DPR = 2;
  const ctx = document.getElementById('board').getContext('2d');
  const xy = (r, c) => ({ x: PAD + c * CELL, y: PAD + (N - 1 - r) * CELL });
  const idx = (r, c) => (r % 2 === 0) ? r * N + c : r * N + (N - 1 - c);
  const cells = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const { x, y } = xy(r, c);
    const d = ctx.getImageData((x + 12) * DPR, (y + 10) * DPR, 1, 1).data;
    const isLink = (Math.abs(d[0] - 211) < 18 && Math.abs(d[1] - 230) < 12 && Math.abs(d[2] - 230) < 12) ||
                   (Math.abs(d[0] - 169) < 18 && Math.abs(d[1] - 208) < 14 && Math.abs(d[2] - 209) < 14);
    if (isLink) cells.push({ r, c, idx: idx(r, c), cx: x + CELL / 2, cy: y + CELL / 2 });
  }
  const tealScore = (a, b) => {
    let hit = 0;
    for (let t = 0.2; t <= 0.81; t += 0.015) {
      const x = a.cx + (b.cx - a.cx) * t, y = a.cy + (b.cy - a.cy) * t;
      const d = ctx.getImageData(Math.round(x * DPR), Math.round(y * DPR), 1, 1).data;
      if (d[1] - d[0] > 32 && d[2] - d[0] > 26) hit++;
    }
    return hit;
  };
  const pairs = [];
  const used = new Set();
  for (let i = 0; i < cells.length; i++) {
    if (used.has(i)) continue;
    let best = -1, bestScore = 2;
    for (let j = 0; j < cells.length; j++) {
      if (i === j || used.has(j)) continue;
      const s = tealScore(cells[i], cells[j]);
      if (s > bestScore) { bestScore = s; best = j; }
    }
    if (best >= 0) {
      used.add(i); used.add(best);
      pairs.push({ lo: Math.min(cells[i].idx, cells[best].idx), hi: Math.max(cells[i].idx, cells[best].idx), score: bestScore });
    }
  }
  pairs.sort((a, b) => a.lo - b.lo);
  return { cells: cells.map((c) => c.idx).sort((a, b) => a - b), pairs };
}

const linkMapOf = (pairs) => {
  const m = new Map();
  for (const p of pairs) { m.set(p.lo, p.hi); m.set(p.hi, p.lo); }
  return m;
};

// ------------------------------------------------------------------ open the game

const rec = new Recorder(WORK, PREVIEW);
const absT = (clipStart, f) => (clipStart + f) / FPS;

const browser = await launch();
const CSS_V = `#wordInput { caret-color: transparent !important; }
  .back-link, #rulesBtn { display: none !important; }`;
const g = await openGame(browser, {
  slug: 'words-and-ladders', seed: SEED,
  ready: () => document.getElementById('status').textContent.startsWith('Start here'),
  css: PORTRAIT ? CSS_V : CSS,
  viewport: VIEW,
});
const { page, cdp, advance, close } = g;
await page.waitForLoadState('networkidle').catch(() => {});
await sleep(150);

// dictionary check (invalid word -> message tells us DICT is loaded), then a clean reset
await page.evaluate(() => {
  const i = document.getElementById('wordInput');
  i.value = 'zzzz';
  i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
});
const probeMsg = await page.evaluate(() => document.getElementById('status').textContent);
if (!/isn't in the dictionary/.test(probeMsg)) throw new Error('dictionary not ready: ' + probeMsg);
await page.evaluate(() => document.getElementById('resetBtn').click());

// canvas 2x for crisp output (the game draws in 592x592 CSS units)
await page.evaluate(() => {
  const c = document.getElementById('board');
  c.width = 1184; c.height = 1184;
  c.getContext('2d').scale(2, 2);
});

await injectOverlay(page, PORTRAIT
  ? { portrait: true, h1Size: 44, subSize: 14, logoW: 84, h1MarginTop: 14, subMarginTop: 10, capTop: 10, capFont: 14.5, capPad: '7px 15px' }
  : { h1Size: 72, subSize: 20 });
await setTitleText(page, { h1: 'Words and Ladders<span style="color:#e60023;">.</span>', sub: 'A word chain on a snakes-and-ladders board.' });

// let the rAF loop render the patched canvas
await advance(FRAME_MS);

const snap = () => page.evaluate(SNAP);
const readLinks = () => page.evaluate(READ_LINKS);
const setInput = (v) => page.evaluate((v) => { document.getElementById('wordInput').value = v; }, v);
const pressEnter = () => page.evaluate(() => {
  const i = document.getElementById('wordInput');
  i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
});

const s0 = await snap();
const links0 = await readLinks();
console.log('[init] state:', JSON.stringify(s0));
console.log('[init] link cells:', links0.cells.join(','), '| pairs:', links0.pairs.map((p) => `${p.lo}-${p.hi}(${p.score})`).join(' '));

const sugg = (s0.status.match(/type ([A-Z]+) and press Enter/) || [])[1];
if (!sugg) throw new Error('no suggestion: ' + s0.status);

function chooseFirst() {
  const linkSet = new Set(links0.cells);
  const L = s0.effMin;
  if (sugg && sugg.length === L && !linkSet.has(L - 1)) return sugg;
  const cands = HINT_WORDS.filter((w) => w.length === L && !linkSet.has(L - 1) && DICT.has(w.toLowerCase()));
  return cands[0];
}
function chooseJumpWord(state, links) {
  const remaining = 100 - state.pos;
  const cands = [];
  for (const p of links.pairs) {
    if (p.lo <= state.pos) continue;
    const L = p.lo - state.pos + 1;
    if (L < state.effMin || L > remaining || L > 10) continue;
    const first = state.required;
    let word = null, hint = false;
    if (first) {
      const h = pickHint(L, first);
      if (h) { word = h; hint = true; } else word = pickDict(L, first);
    } else word = findWord(L, null);
    if (word) cands.push({ word, L, landing: p.lo, target: p.hi, jump: p.hi - p.lo, hint, isJump: true });
  }
  cands.sort((a, b) => (b.hint - a.hint) || (a.L - b.L) || (b.jump - a.jump));
  return cands[0] || null;
}

const word1 = chooseFirst();
const plan2 = chooseJumpWord({ ...s0, required: word1[word1.length - 1], pos: word1.length - 1 }, links0);
console.log(`[plan] word1=${word1} (${word1.length}); word2=${plan2 ? plan2.word + ' L' + plan2.L + ' land ' + plan2.landing + ' -> ' + plan2.target + ' hint=' + plan2.hint : 'none'}`);

if (PROBE) {
  await close();
  await browser.close();
  process.exit(0);
}
if (!plan2) throw new Error('no ladder-jump word for this seed');

// ------------------------------------------------------------------ main clip

usedWords.add(word1); usedWords.add(plan2.word);
const mainClip = rec.startClip('main');
const mainStart = mainClip.start;
const caps = [{ text: 'Type a word. Letters fill the path.', inT: SHORT ? 2.62 : 2.70, outT: SHORT ? 4.25 : 4.92 }];
let veil = { t0: Infinity, t1: Infinity };
let stopFrame = Infinity;

const jobs = [
  { id: 'w1', word: word1, trigger: SHORT ? 129 : 150, gaps: [4, 5, 4, 5], started: false, jump: false },
  { id: 'w2', word: plan2.word, trigger: Infinity, gaps: [4, 4, 5, 4, 4, 5, 4], started: false, jump: plan2.isJump },
];
const keyAt = new Map();

function scheduleWord(job, f0) {
  let lf = f0;
  job.letters = [];
  for (let i = 0; i < job.word.length; i++) {
    if (i > 0) lf += job.gaps[(i - 1) % job.gaps.length];
    job.letters.push(lf);
    if (!keyAt.has(lf)) keyAt.set(lf, []);
    keyAt.get(lf).push({ type: 'letter', value: job.word.slice(0, i + 1) });
    rec.event({ type: 'key', t: absT(mainStart, lf), key: job.word[i] });
  }
  const enter = lf + 4;
  job.enterFrame = enter;
  if (!keyAt.has(enter)) keyAt.set(enter, []);
  keyAt.get(enter).push({ type: 'enter' });
  rec.event({ type: 'key', t: absT(mainStart, enter), key: 'Enter' });
  const enterMs = enter * FRAME_MS;
  const placeMs = job.word.length * 140 + 320 + (job.jump ? 420 : 0);
  job.finalFrame = Math.round((enterMs + placeMs) / FRAME_MS) + 1;
  for (let i = 0; i < job.word.length; i++) {
    rec.event({ type: 'blip', t: enterMs / 1000 + i * 0.14, freq: 620 + i * 55, tau: 0.13, amp: 0.032, pan: -0.1 + 0.05 * i });
  }
  if (job.jump) rec.event({ type: 'jump', t: (enterMs + job.word.length * 140 + 320 + 40) / 1000, amp: 0.05 });
  return enter;
}

let f = 0;
let lastSnap = s0;
const CLIP_LIMIT = 460;
console.log(`[main] clip start abs ${mainStart}`);
while (f < stopFrame && f < CLIP_LIMIT) {
  const t = f / FPS;

  for (const job of jobs) {
    if (job.started || f < job.trigger) continue;
    if (lastSnap.readOnly || lastSnap.disabled) continue;
    if (f > 0 && !(lastSnap.status.startsWith('Placed') || lastSnap.status.startsWith('Start here'))) continue;
    const enter = scheduleWord(job, f);
    job.started = true;
    const tFinal = job.finalFrame / FPS;
    console.log(`[main] f=${f} t=${t.toFixed(2)} ${job.id} -> "${job.word}" keys ${job.letters.join(',')} enter ${enter} final ~${job.finalFrame} (${tFinal.toFixed(2)}s)`);
    if (job.id === 'w1') {
      caps[0].outT = (f - 1) / FPS;
      caps.push({ text: 'Only the last letter stays.', inT: f / FPS, outT: (job.finalFrame + 30) / FPS });
      jobs[1].trigger = job.finalFrame + (SHORT ? 8 : 16);
    } else {
      caps[1].outT = (f - 2) / FPS;
      const j = SHORT ? { c3out: 2, c4in: 5, veil: 28, stop: 41 } : { c3out: 12, c4in: 16, veil: 74, stop: 87 };
      caps.push({ text: 'End on a ladder and you climb.', inT: (f - 1) / FPS, outT: (job.finalFrame + j.c3out) / FPS });
      caps.push({ text: 'Reach the crown to win.', inT: (job.finalFrame + j.c4in) / FPS, outT: null });
      veil = { t0: (job.finalFrame + j.veil) / FPS, t1: (job.finalFrame + j.veil + 12) / FPS };
      caps[3].outT = veil.t0 + 0.02;
      stopFrame = job.finalFrame + j.stop;
    }
  }

  const ks = keyAt.get(f);
  if (ks) {
    for (const k of ks) {
      if (k.type === 'letter') await setInput(k.value);
      else await pressEnter();
    }
  }
  await advance(FRAME_MS);
  lastSnap = await snap();
  if (PREVIEW && PREVIEW.includes(mainStart + f)) console.log(`[main] f=${f}`, JSON.stringify(lastSnap));
  else if (f % 60 === 0) console.log(`[main] progress f=${f} pos=${lastSnap.pos} status=${lastSnap.status.slice(0, 40)}`);

  const ts = titleState(t);
  const cs = captionState(t, caps);
  const veilO = isFinite(veil.t0) ? easeInOut((t - veil.t0) / (veil.t1 - veil.t0)) : 0;
  await applyOverlay(page, { ...ts, veilO, capText: cs.text, capO: cs.o, capY: cs.y });
  await rec.shoot(cdp, mainStart + f);
  f++;
}
mainClip.frames = f;
rec.endClip(mainClip);
console.log(`[main] done: ${f} frames; state:`, JSON.stringify(await snap()));
if (!isFinite(stopFrame)) throw new Error('word 2 never started');

// ------------------------------------------------------------------ fast-forward to one word from the crown

async function placeAndWait(word) {
  await setInput(word);
  await pressEnter();
  let s = await snap();
  let guard = 0;
  while (s.readOnly && guard++ < 80) { await advance(100); s = await snap(); }
  if (s.readOnly) throw new Error('placing never finished for ' + word);
  return s;
}
function finaleInfo(state) {
  // only a common (HINT) word of 3..6 letters makes the on-camera final word
  const R = 100 - state.pos;
  if (R < 3 || R > 6) return null;
  const w = state.required ? pickHint(R, state.required) : pickHint(R, null);
  return w ? { word: w, R } : null;
}

let state = await snap();
let links = await readLinks();
const ffLog = [];
let guard = 0;
while (!finaleInfo(state) && guard++ < 150) {
  const map = linkMapOf(links.pairs);
  const remaining = 100 - state.pos;
  let best = null;
  for (let L = state.effMin; L <= Math.min(state.effMin + 4, remaining - 1, 10); L++) {
    const landing = state.pos + L - 1;
    if (landing >= 99) continue;
    const newPos = map.has(landing) ? map.get(landing) : landing; // ladder jump counts
    if (newPos <= state.pos || newPos >= 99) continue;
    const first = state.required;
    let w = null;
    if (first) w = pickPlain(L, first);
    else { for (const ch of 'ETAOINSHRDLU') { w = pickPlain(L, ch); if (w) break; } }
    if (!w) continue;
    const nextReq = w[w.length - 1];
    const R2 = 100 - newPos;
    let score = (newPos - state.pos);
    let directHint = false;
    if (R2 >= 3 && R2 <= 6 && pickHint(R2, nextReq)) { score += 200; directHint = true; }
    // one more word from here to a common (HINT) finale word of 3..6 letters?
    if (!directHint) {
      for (let L2 = 2; L2 <= Math.min(10, R2 - 3); L2++) {
        const pos3 = newPos + L2 - 1;
        if (map.has(pos3)) continue;
        const R3 = 100 - pos3;
        if (R3 < 3 || R3 > 6) continue;
        let ok = false;
        for (const hw of HINT_WORDS) {
          if (hw.length !== R3 || usedWords.has(hw)) continue;
          if (WFL.has(L2 + nextReq.toLowerCase() + hw[0].toLowerCase())) { ok = true; break; }
        }
        if (ok) { score += 95; break; }
      }
    }
    if (score > (best ? best.score : -1)) best = { word: w, L, landing, newPos, score };
  }
  if (!best) {
    const dbg = [];
    for (let L = state.effMin; L <= Math.min(state.effMin + 4, remaining - 1, 10); L++) {
      const landing = state.pos + L - 1;
      dbg.push(`L${L}:land${landing}${map.has(landing) ? '->' + map.get(landing) : ''} word=${pickDict(L, state.required)}`);
    }
    console.log('[ff] stuck debug:', dbg.join(' | '), 'links:', links.pairs.map((p) => `${p.lo}-${p.hi}`).join(' '));
    throw new Error('fast-forward stuck at ' + JSON.stringify(state));
  }
  usedWords.add(best.word);
  const s2 = await placeAndWait(best.word);
  ffLog.push(`${best.word}→${s2.pos}`);
  if (s2.status.includes('crown')) throw new Error('won during fast-forward: ' + best.word);
  state = s2;
  links = await readLinks();
}
const fin = finaleInfo(state);
console.log('[ff] steps:', ffLog.join(' '));
console.log('[ff] state:', JSON.stringify(state), '| links:', links.pairs.map((p) => `${p.lo}-${p.hi}`).join(' '));
console.log('[ff] finale:', JSON.stringify(fin));
if (!fin) throw new Error('fast-forward did not reach a finale state');
await advance(FRAME_MS * 2);

// ------------------------------------------------------------------ finale clip: the word that reaches the crown

const finClip = rec.startClip('finale');
const finStart = finClip.start;
const FW = fin.word;
const gapsF = [4, 4, 5, 4, 4, 5, 4, 4, 5, 4];
const keyAtF = new Map();
let lf = SHORT ? 22 : 28;
for (let i = 0; i < FW.length; i++) {
  if (i > 0) lf += gapsF[(i - 1) % gapsF.length];
  keyAtF.set(lf, { type: 'letter', value: FW.slice(0, i + 1) });
  rec.event({ type: 'key', t: absT(finStart, lf), key: FW[i] });
}
const enterF = lf + 4;
keyAtF.set(enterF, { type: 'enter' });
rec.event({ type: 'key', t: absT(finStart, enterF), key: 'Enter' });
const enterMsF = enterF * FRAME_MS;
for (let i = 0; i < FW.length; i++) rec.event({ type: 'blip', t: enterMsF / 1000 + i * 0.14, freq: 620 + i * 55, tau: 0.13, amp: 0.032, pan: -0.1 + 0.05 * i });
const finalFrameF = Math.round((enterMsF + FW.length * 140 + 320) / FRAME_MS) + 1;
rec.event({ type: 'chime', t: absT(finStart, finalFrameF) + 0.06, freqs: [523.25, 659.25, 783.99, 1046.5], step: 0.11, tau: 0.5, amp: 0.045 });
const veilOut0 = finalFrameF + (SHORT ? 30 : 66);
const N_FIN = veilOut0 + 13;
const capsFin = [{ text: 'One word to the crown.', inT: SHORT ? 0.4 : 0.5, outT: (enterF + (SHORT ? 5 : 6)) / FPS }];
console.log(`[finale] word "${FW}" enter ${enterF} final ~${finalFrameF} frames ${N_FIN}`);

let finLast = state;
for (let ff = 0; ff < N_FIN; ff++) {
  const t = ff / FPS;
  const k = keyAtF.get(ff);
  if (k) { if (k.type === 'letter') await setInput(k.value); else await pressEnter(); }
  await advance(FRAME_MS);
  if (ff === finalFrameF || ff === finalFrameF + 30 || (PREVIEW && PREVIEW.includes(finStart + ff))) finLast = await snap();
  if (PREVIEW && PREVIEW.includes(finStart + ff)) console.log(`[finale] f=${ff}`, JSON.stringify(finLast));
  else if (ff % 60 === 0) console.log(`[finale] progress f=${ff} pos=${(await snap()).pos}`);
  let veilO = 0;
  if (ff <= 10) veilO = 1 - easeInOut(ff / 9);
  if (ff >= veilOut0) veilO = easeInOut((ff - veilOut0) / 12);
  const cs = captionState(t, capsFin);
  await applyOverlay(page, { titleO: 0, veilO, capText: cs.text, capO: cs.o, capY: cs.y });
  await rec.shoot(cdp, finStart + ff);
}
finClip.frames = N_FIN;
rec.endClip(finClip);
const doneSnap = await snap();
console.log('[finale] final state:', JSON.stringify(doneSnap));
if (!/crown/.test(doneSnap.status)) throw new Error('did not win: ' + doneSnap.status);
await close();

// ------------------------------------------------------------------ end card

const TILES_H = [
  { text: 'ladder', hue: 188, left: 104, top: 146, size: 38, rot: -5, ph: 0.2 },
  { text: 'crown', hue: 38, left: 1632, top: 150, size: 38, rot: 4, ph: 1.4 },
  { text: 'chain', hue: 328, left: 84, top: 486, size: 36, rot: -2.5, ph: 2.1 },
  { text: 'climb', hue: 148, left: 1640, top: 492, size: 36, rot: 2.5, ph: 2.9 },
  { text: 'oven', hue: 24, left: 150, top: 802, size: 38, rot: 3, ph: 3.6 },
  { text: 'word', hue: 258, left: 1640, top: 798, size: 38, rot: -4, ph: 4.4 },
];
const TILES_V = [
  { text: 'ladder', hue: 188, left: 56, top: 160, size: 32, rot: -5, ph: 0.2 },
  { text: 'crown', hue: 38, left: 866, top: 180, size: 32, rot: 4, ph: 1.4 },
  { text: 'chain', hue: 328, left: 64, top: 420, size: 31, rot: -2.5, ph: 2.1 },
  { text: 'climb', hue: 148, left: 886, top: 446, size: 31, rot: 2.5, ph: 2.9 },
  { text: 'oven', hue: 24, left: 70, top: 1520, size: 34, rot: 3, ph: 3.6 },
  { text: 'word', hue: 258, left: 900, top: 1540, size: 34, rot: -4, ph: 4.4 },
];
await captureEndcard(browser, {
  title: 'Words and Ladders',
  sub: 'Type words. Climb ladders. Reach the crown.',
  url: 'typpy.online/words-and-ladders',
  meta: 'Free in your browser \u00b7 No sign-up',
  meta2: '10\u00d710 board \u00b7 4 ladders \u00b7 1 crown',
  portrait: PORTRAIT,
  duration: SHORT ? 2.5 : undefined,
  h1Size: PORTRAIT ? 84 : 112,
  subSize: PORTRAIT ? 30 : 42,
  pillSize: PORTRAIT ? 32 : 40,
  tiles: PORTRAIT ? TILES_V : TILES_H,
}, rec);

await browser.close();
const tl = rec.writeTimeline({ seed: SEED });
console.log(`\nDONE words-and-ladders: ${tl.totalFrames} frames = ${tl.duration.toFixed(2)}s (${PREVIEW ? 'preview' : 'full'})`);
console.log('clips:', tl.clips.map((c) => `${c.name}@${c.start}+${c.frames}`).join('  '));
