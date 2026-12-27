// Build the Typpy hero / OG images (1200x630 PNG in public/og/).
//
// Sources: gameplay stills in scripts/heroes/shots/ (capture-shots.mjs), post titles
// and src/data/alternatives.json. Every image uses the site palette (DESIGN.md):
// rose-cream surfaces, signal red for one accent word, Plus Jakarta Sans.
//
// Usage: node scripts/heroes/build-heroes.mjs [name ...]   (no args = all)
import { chromium } from '/Users/xuanxi2025/.agents/skills/motion-video/node_modules/playwright-core/index.mjs';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = '/Users/xuanxi2025/Library/Caches/ms-playwright/chromium-1237/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'scripts/heroes/shots');
const OUT = path.join(ROOT, 'public/og');
const FONT = fs.readFileSync(path.join(ROOT, 'scripts/video/common/fonts/Jakarta-latin.woff2')).toString('base64');
const LOGO = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ROOT, 'public/logo.svg')).toString('base64');
const alts = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/alternatives.json'), 'utf8'));

const dataUri = (file) => 'data:image/png;base64,' + fs.readFileSync(path.join(SHOTS, file)).toString('base64');

// shot file per Typpy game slug (used by the alternative pages)
const PICK_SHOT = {
  tidy: 'tidy.png',
  mend: 'mend.png',
  jumble: 'jumble.png',
  'words-and-ladders': 'words-and-ladders.png',
  zentype: 'zentype.png',
  typefall: 'typefall.png',
  typerush: 'typerush.png',
};

// ------------------------------------------------------------------ definitions

// Game heroes: used as og:image on the game pages, the guide / learn pages (also shown
// at the top of those pages) and the matching blog posts.
const gameHeroes = [
  { name: 'hero-tidy', eyebrow: 'Typing game · no timer', title: 'Tidy<em>.</em>', size: 96,
    sub: 'Clear a room of words at your own pace.', shot: 'tidy.png' },
  { name: 'hero-tidy-es', eyebrow: 'Tidy en español', title: 'Tidy<em> en español</em>', size: 62,
    sub: '3,000 common Spanish words, no accents needed.', shot: 'tidy-es.png' },
  { name: 'hero-tidy-ja', eyebrow: 'Tidy 日本語', title: 'Tidy<em> 日本語</em>', size: 68,
    sub: '3,000 common Japanese words, typed in romaji.', shot: 'tidy-ja.png' },
  { name: 'hero-tidy-zh', eyebrow: 'Tidy 简体中文', title: 'Tidy<em> 简体中文</em>', size: 68,
    sub: '3,000 common Chinese words, typed in pinyin.', shot: 'tidy-zh.png' },
  { name: 'hero-tidy-ms', eyebrow: 'Tidy Bahasa Melayu', title: 'Tidy<br><em>Bahasa Melayu</em>', size: 58,
    sub: '3,000 everyday Malay words, with meanings.', shot: 'tidy-ms.png' },
  { name: 'hero-mend', eyebrow: 'Word puzzle · no timer', title: 'Mend<em>.</em>', size: 96,
    sub: 'Broken words, pieced back together by typing.', shot: 'mend.png' },
  { name: 'hero-jumble', eyebrow: 'Word game · 6 to 13 letters', title: 'Jumble<em>.</em>', size: 92,
    sub: 'Unscramble words with first and last letters fixed.', shot: 'jumble.png' },
  { name: 'hero-words-and-ladders', eyebrow: 'Word chain · no timer', title: 'Words and<br>Ladders<em>.</em>', size: 70,
    sub: 'A snakes-and-ladders board where you chain words.', shot: 'words-and-ladders.png' },
  { name: 'hero-zentype', eyebrow: 'Zen typing test', title: 'ZenType<em>.</em>', size: 84,
    sub: 'Type a passage at your own pace.', shot: 'zentype.png' },
  { name: 'hero-zentype-reverse', eyebrow: 'ZenType · type backwards', title: 'ZenType<br><em>Reverse</em>', size: 70,
    sub: 'Type from the end of the passage to the start.', shot: 'zentype-reverse.png' },
  { name: 'hero-typespace', eyebrow: 'Quote typing · no timer', title: 'TypeSpace<em>.</em>', size: 76,
    sub: 'Short quotes, typed at your own rhythm.', shot: 'typespace.png' },
  { name: 'hero-typefall', eyebrow: 'Arcade · falling words', title: 'TypeFall<em>.</em>', size: 88,
    sub: 'Catch falling words before they hit the bottom.', shot: 'typefall.png' },
  { name: 'hero-typerush', eyebrow: 'Arcade · 60 seconds', title: 'Type Rush<em>.</em>', size: 84,
    sub: 'Type fast, collect diamonds, beat the clock.', shot: 'typerush.png' },
  { name: 'hero-vowelsplit', eyebrow: '10-second sprint', title: 'VowerSplit<em>.</em>', size: 74,
    sub: 'Spot the missing vowel between two words.', shot: 'vowelsplit.png' },
  { name: 'hero-scrambletype', eyebrow: 'Unscramble · 5 lives', title: 'ScrambleType<em>.</em>', size: 64,
    sub: 'Unscramble words, one letter at a time.', shot: 'scrambletype.png' },
];

// Blog post heroes: named after the post file (same convention as the 2026-05 SVG set).
const blogHeroes = [
  { name: 'Tidy_20261018', eyebrow: 'Typpy blog · Tidy', size: 48,
    title: '<em>Tidy</em>: the game I built while avoiding my dirty room',
    sub: 'A calm, no-timer game about clearing a pile of words.', shot: 'tidy.png' },
  { name: 'Tidy_Spanish_20261020', eyebrow: 'Typpy blog · Tidy en español', size: 62,
    title: 'Tidy learns <em>Spanish</em>',
    sub: '3,000 common words, typed without accents.', shot: 'tidy-es.png' },
  { name: 'Tidy_Japanese_20261020', eyebrow: 'Typpy blog · Tidy 日本語', size: 62,
    title: 'Tidy learns <em>Japanese</em>',
    sub: '3,000 common words, typed in romaji.', shot: 'tidy-ja.png' },
  { name: 'Tidy_Malay_20261020', eyebrow: 'Typpy blog · Tidy Bahasa Melayu', size: 62,
    title: 'Tidy learns <em>Malay</em>',
    sub: '3,000 everyday Malay words, with meanings.', shot: 'tidy-ms.png' },
  { name: 'Duolingo_and_Tidy_20261021', eyebrow: 'Typpy blog · Tidy', size: 48,
    title: 'Duolingo for grammar, <em>Tidy</em> for vocabulary',
    sub: 'Not better, just different.', shot: 'tidy.png' },
  { name: 'Jumble_Scrambled_Letters_20261205', eyebrow: 'Typpy blog · Jumble', size: 44,
    title: 'Where the scrambled-letters trick <em>really</em> comes from',
    sub: 'From a 1976 thesis to the game Jumble.', shot: 'jumble.png' },
  { name: 'VowerSplit_20260804', eyebrow: 'Typpy blog · VowerSplit', size: 52,
    title: 'VowerSplit: the missing <em>space</em> game',
    sub: 'A typo that turned into a 10-second word game.', shot: 'vowelsplit.png' },
  { name: 'Ten_Games_20261130', eyebrow: 'Typpy blog', size: 64,
    title: '<em>Ten</em> typing games later',
    sub: 'How Typpy found its voice.', grid: ['tidy.png', 'mend.png', 'jumble.png', 'words-and-ladders.png'] },
];

const nameList = (names) => names.length < 2 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];

// Alternative pages: one hero per /<slug>-alternative/ page, plus /solitaire-alternative/
// and the /alternatives/ hub. Right side is a 2x2 grid of the Typpy games the page mentions.
const alternativeHeroes = alts.map((a) => {
  const i = a.title.toLowerCase().indexOf(a.accent.toLowerCase());
  const title = a.title.slice(0, i) + '<em>' + a.title.slice(i, i + a.accent.length) + '</em>' + a.title.slice(i + a.accent.length);
  const names = a.picks.map((p) => PICK_SHOT[p.g] === 'tidy.png' ? 'Tidy' : {
    mend: 'Mend', jumble: 'Jumble', 'words-and-ladders': 'Words and Ladders', zentype: 'ZenType', typefall: 'TypeFall', typerush: 'Type Rush',
  }[p.g]);
  return {
    name: `hero-${a.slug}-alternative`,
    eyebrow: `Alternatives · ${a.name}`,
    size: 46,
    title,
    sub: `Play ${nameList(names)} instead.`,
    grid: a.picks.map((p) => PICK_SHOT[p.g]),
  };
});
alternativeHeroes.push(
  { name: 'hero-solitaire-alternative', eyebrow: 'Alternatives · Solitaire', size: 52,
    title: 'A calm Solitaire alternative <em>you type</em>',
    sub: 'Tidy, Mend, Words and Ladders and ZenType. No timer.',
    grid: ['tidy.png', 'mend.png', 'words-and-ladders.png', 'zentype.png'] },
  { name: 'hero-alternatives', eyebrow: 'Alternatives', size: 60,
    title: 'Games like the ones you love, <em>calmer</em>',
    sub: 'Pick a game you already play and find a calmer Typpy game.',
    grid: ['tidy.png', 'mend.png', 'jumble.png', 'words-and-ladders.png'] },
);

const all = [...gameHeroes, ...blogHeroes, ...alternativeHeroes];

// ------------------------------------------------------------------ HTML

const KEY_PATTERN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='78' height='78'%3E%3Crect x='5' y='5' width='58' height='58' rx='13' fill='none' stroke='%23e8bcb8' stroke-width='2'/%3E%3C/svg%3E\")";

function gridHtml(grid) {
  const [first, ...rest] = grid.slice(0, 4);
  const small = rest.map((shot) => `<div class="cell"><img src="${dataUri(shot)}" alt=""></div>`);
  if (grid.length < 3) small.push(`<div class="cell fill logo"><img src="${LOGO}" alt="Typpy"></div>`);
  const top = small.length === 3 ? 86 : 58;
  return `<div class="right" style="top:${top}px">
    <div class="shot"><img src="${dataUri(first)}" alt=""></div>
    <div class="row">${small.join('')}</div>
  </div>`;
}

function html(def) {
  const right = def.grid
    ? gridHtml(def.grid)
    : `<div class="right"><div class="shot"><img src="${dataUri(def.shot)}" alt=""></div></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family:'Jakarta'; src:url(data:font/woff2;base64,${FONT}) format('woff2'); font-weight:200 900; font-style:normal; }
  * { box-sizing:border-box; }
  html, body { margin:0; padding:0; }
  .hero {
    position:relative; width:1200px; height:630px; overflow:hidden;
    font-family:'Jakarta','PingFang SC','Hiragino Sans GB','Hiragino Sans',system-ui,sans-serif;
    color:#2a1615;
    background:
      radial-gradient(760px 540px at 88% 4%, rgba(230,0,35,.13), transparent 62%),
      radial-gradient(620px 520px at 0% 100%, rgba(255,255,255,.9), transparent 60%),
      linear-gradient(135deg,#fff8f7 0%,#fff0ef 52%,#ffe7e3 100%);
  }
  .hero::before {
    content:''; position:absolute; inset:0;
    background-image:${KEY_PATTERN}; background-size:78px 78px;
    -webkit-mask-image:linear-gradient(100deg, transparent 34%, rgba(0,0,0,.85) 100%);
    mask-image:linear-gradient(100deg, transparent 34%, rgba(0,0,0,.85) 100%);
    opacity:.5;
  }
  .left { position:absolute; left:70px; top:62px; bottom:54px; width:440px; display:flex; flex-direction:column; z-index:2; }
  .eyebrow {
    align-self:flex-start; display:inline-flex; align-items:center; gap:8px;
    padding:9px 17px; border-radius:999px;
    background:rgba(255,255,255,.84); border:1px solid #e8bcb8;
    color:#b7001a; font-size:13.5px; font-weight:700; letter-spacing:.2em; text-transform:uppercase; line-height:1;
  }
  .title { margin:24px 0 0; font-size:${def.size || 80}px; font-weight:900; letter-spacing:-.035em; line-height:1.0; }
  .title em { font-style:italic; color:#e60023; }
  .sub { margin:22px 0 0; font-size:23px; line-height:1.34; font-weight:600; color:#5e3f3c; letter-spacing:-.01em; }
  .brand { margin-top:auto; display:flex; align-items:center; gap:13px; }
  .brand img { height:30px; display:block; }
  .brand span { font-size:17px; font-weight:700; color:#62625b; letter-spacing:.01em; }
  .right { position:absolute; right:52px; top:146px; width:600px; height:338px; z-index:2; }
  .shot { width:100%; height:338px; border-radius:26px; overflow:hidden; border:1px solid #e4b3ae; background:#f4ede2;
    box-shadow:0 34px 56px -32px rgba(80,25,20,.48), 0 10px 22px -12px rgba(80,25,20,.16); }
  .shot img { width:100%; height:100%; object-fit:cover; object-position:center; display:block; }
  .row { margin-top:12px; display:grid; grid-template-columns:repeat(${def.grid && def.grid.length >= 4 ? 3 : 2}, 1fr); gap:12px; }
  .row .cell { position:relative; height:${def.grid && def.grid.length >= 4 ? 108 : 165}px; border-radius:18px; overflow:hidden; border:1px solid #e4b3ae; background:#f4ede2;
    box-shadow:0 16px 26px -20px rgba(80,25,20,.42); }
  .cell img { width:100%; height:100%; object-fit:cover; object-position:center; display:block; }
  .cell.fill { display:flex; align-items:center; justify-content:center; background:linear-gradient(135deg,#fff8f7,#ffe7e3); }
  .cell.fill img { width:58%; height:auto; object-fit:contain; }
  </style></head><body>
  <div class="hero">
    <div class="left">
      <div class="eyebrow">${def.eyebrow}</div>
      <h1 class="title">${def.title}</h1>
      <p class="sub">${def.sub}</p>
      <div class="brand"><img src="${LOGO}" alt="Typpy"><span>typpy.online</span></div>
    </div>
    ${right}
  </div>
  </body></html>`;
}

// ------------------------------------------------------------------ render

const only = process.argv.slice(2);
const todo = all.filter((d) => !only.length || only.some((o) => d.name === o || d.name.includes(o)));
if (!todo.length) { console.log('nothing matches', only); process.exit(1); }

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const def of todo) {
  await page.setContent(html(def), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(60);
  const out = path.join(OUT, `${def.name}.png`);
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 630 } });
  // lossless re-encode (roughly halves the file size of Chromium's PNG output)
  await sharp(png).png({ compressionLevel: 9, effort: 10 }).toFile(out);
  console.log('wrote', path.relative(ROOT, out));
}
await browser.close();
