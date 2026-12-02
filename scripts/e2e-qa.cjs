// End-to-end QA for ZROKLI against a running server (default http://localhost:3000).
// Usage: npm run build && npm start & node scripts/e2e-qa.cjs
// Requires Playwright (Chromium). Accessibility checks run when axe-core is installed.
// Uses the generated bank to know answers (test-only).
const { chromium, devices } = require('playwright');
const fs = require('fs');
const bank = JSON.parse(fs.readFileSync(require('path').resolve(__dirname, '../src/generated/bank.json'), 'utf8'));
const ans = Object.fromEntries(bank.questions.map((q) => [q.id, q.answer]));
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const SHOTS = require('path').resolve(__dirname, '../.cache/e2e');
const out = (n) => `${SHOTS}/${n}.png`;
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

async function currentId(p) {
  // question id comes from the API response we intercept
  return p.evaluate(() => window.__lastQ);
}

async function setup(ctx) {
  await ctx.addInitScript(() => {
    const f = window.fetch;
    window.fetch = async (...a) => {
      const r = await f(...a);
      try {
        const c = r.clone();
        const j = await c.json();
        if (j.question) window.__lastQ = j.question.id;
        if (j.questions) window.__runQs = j.questions.map((q) => q.id);
      } catch {}
      return r;
    };
  });
}

async function toastCheck(p, label) {
  // the first answer unlocks an achievement: its toast must not cover the game card or the header controls
  const t = await p.waitForSelector('[data-toast]', { timeout: 5000 }).catch(() => null);
  if (!t) return ok(`${label}: achievement toast shown`, false);
  await p.screenshot({ path: out(`${label}-toast`) });
  const hit = await p.evaluate(() => {
    const r = document.querySelector('[data-toast]').getBoundingClientRect();
    return [...document.querySelectorAll('[data-no-cover], [data-header-controls], #guess')].filter((n) => {
      const b = n.getBoundingClientRect();
      return b.bottom > r.top && b.top < r.bottom && b.right > r.left && b.left < r.right;
    }).map((n) => n.tagName + (n.id ? '#' + n.id : ''));
  });
  ok(`${label}: toast covers nothing protected`, hit.length === 0, hit.join(','));
}

async function guess(p, text) {
  await p.waitForSelector('#guess:not([disabled])');
  await p.fill('#guess', text);
  await p.keyboard.press('Enter');
}

async function waitReveal(p) {
  await p.waitForSelector('section[aria-label="תוצאה"]');
  await p.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find((x) => /לשאלה הבאה|שחק שוב|לתוצאה הסופית/.test(x.textContent)); return b && !b.disabled; }, null, { timeout: 8000 });
}

(async () => {
  const b = await chromium.launch();
  const errors = [];

  // ---------- FREE MODE boundaries (desktop) ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await setup(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('free: ' + e));
    p.on('console', (m) => m.type() === 'error' && errors.push('free console: ' + m.text()));
    await p.goto(BASE + '/', { waitUntil: 'networkidle' });
    await p.waitForSelector('#guess');
    ok('autofocus on input', (await p.evaluate(() => document.activeElement?.id)) === 'guess');
    const cases = [
      ['bul exact', 1, 'בול!'],
      ['×1.1 boundary', 1.1, 'פגיעה ישירה!'],
      ['÷2 boundary', 0.5, 'כמעט בול!'],
      ['×10 boundary', 10, 'עדיין במשחק!'],
    ];
    for (const [name, mult, verdict] of cases) {
      const id = await currentId(p);
      const a = ans[id];
      await guess(p, String(a * mult));
      await waitReveal(p);
      const h2 = await p.textContent('section[aria-label="תוצאה"] h2');
      ok(`free ${name}`, h2.trim() === verdict, `(${id} answer=${a} got "${h2}")`);
      if (name === 'bul exact') await p.screenshot({ path: out('d-free-bul') });
      // Enter advances (focus on next button)
      await p.keyboard.press('Enter');
      await p.waitForSelector('#guess');
    }
    // extreme miss: ×1e9 too high
    const id = await currentId(p);
    await guess(p, String(ans[id] * 1e9));
    await waitReveal(p);
    const h2 = await p.textContent('section[aria-label="תוצאה"] h2');
    ok('free extreme ×1e9', h2.trim() === 'עפת מהמשחק!', h2);
    const dirText = await p.textContent('section[aria-label="תוצאה"] h2 + span');
    ok('direction text extreme', /גבוה פי /.test(dirText), dirText);
    await p.screenshot({ path: out('d-free-extreme'), fullPage: true });
    // details expand
    await p.click('summary');
    await p.screenshot({ path: out('d-free-details'), fullPage: true });
    // restart with Enter
    await p.keyboard.press('Escape');
    await p.focus('button:has-text("שחק שוב")');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#guess');
    ok('restart after loss resets streak', /רצף 0/.test(await p.textContent('article')));
    // invalid inputs
    for (const bad of ['0', '-5', 'שלום', '2,5']) {
      await p.fill('#guess', bad);
      await p.keyboard.press('Enter');
      await p.waitForTimeout(150);
      const help = await p.textContent('#guess-help');
      ok(`invalid "${bad}" shows error`, /[א-ת]/.test(help) && !(await p.$('section[aria-label="תוצאה"]')), help.trim());
    }
    // Hebrew expression preview
    await p.fill('#guess', '2.5 מיליון');
    ok('hebrew preview', /2,500,000/.test(await p.textContent('#guess-help')));
    // tiny ×÷ extreme low
    const id2 = await currentId(p);
    await guess(p, String(ans[id2] / 1e7));
    await waitReveal(p);
    ok('extreme low', /נמוך פי /.test(await p.textContent('section[aria-label="תוצאה"] h2 + span')));
    await p.screenshot({ path: out('d-free-extreme-low') });
    // reload after a revealed loss: a NEW question, and the loss stays lost (streak 0)
    const lostId = await currentId(p);
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForSelector('#guess');
    await p.waitForTimeout(300);
    ok('reload after loss draws a new question', (await currentId(p)) !== lostId && !(await p.$('section[aria-label="תוצאה"]')));
    ok('reload after loss keeps streak at 0', /רצף 0/.test(await p.textContent('article')));
    // survive one question, then refresh before answering the next: streak is forfeited, not skipped
    const sid = await currentId(p);
    await guess(p, String(ans[sid]));
    await waitReveal(p);
    await p.keyboard.press('Enter');
    await p.waitForSelector('#guess');
    ok('streak 1 after a survival', /רצף 1/.test(await p.textContent('article')));
    const pendingId = await currentId(p);
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForSelector('#guess');
    await p.waitForTimeout(600);
    ok('refresh mid-streak forfeits streak', /רצף 0/.test(await p.textContent('article')));
    ok('refresh mid-streak draws a different question', (await currentId(p)) !== pendingId);
    ok('best streak survives the refresh', /שיא [1-9]/.test(await p.textContent('article')));
    await ctx.close();
  }

  // ---------- RANDOMNESS: independent sessions and refreshes ----------
  {
    const firsts = [];
    for (let i = 0; i < 12; i++) {
      const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
      await setup(ctx);
      const p = await ctx.newPage();
      await p.goto(BASE + '/', { waitUntil: 'networkidle' });
      await p.waitForSelector('#guess');
      firsts.push(await currentId(p));
      await ctx.close();
    }
    const uniq = new Set(firsts).size;
    ok('12 independent sessions start on different questions', uniq >= 10, `(${uniq}/12 unique: ${firsts.join(',')})`);
    const styleOf = Object.fromEntries(bank.questions.map((q) => [q.id, q.style]));
    ok('every fresh session opens with an absurd question', firsts.every((id) => styleOf[id] === 'absurd'), `(${firsts.map((id) => styleOf[id]).join(',')})`);
    const cats = new Set(firsts.map((id) => id.split('-')[0]));
    ok('first questions span several topics', cats.size >= 4, `(${[...cats].join(',')})`);
    const ctx = await b.newContext();
    await setup(ctx);
    const p = await ctx.newPage();
    const seen = [];
    for (let i = 0; i < 10; i++) {
      if (i === 0) await p.goto(BASE + '/', { waitUntil: 'networkidle' });
      else await p.reload({ waitUntil: 'networkidle' });
      await p.waitForSelector('#guess');
      seen.push(await currentId(p));
    }
    ok('10 refreshes give 10 different questions', new Set(seen).size === 10, `(${seen.join(',')})`);
    await ctx.close();
  }

  // ---------- free-play voice via the API: absurd share and no back-to-back anchors ----------
  {
    const styleOf = Object.fromEntries(bank.questions.map((q) => [q.id, q.style]));
    const share = bank.questions.filter((q) => q.style === 'absurd').length / bank.questions.length;
    let absurd = 0;
    const seen = [];
    const N = 200;
    for (let i = 0; i < N; i++) {
      const r = await fetch(BASE + '/api/free/next', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'free', seen, streak: 4 }) });
      const j = await r.json();
      if (styleOf[j.question.id] === 'absurd') absurd++;
      seen.push(j.question.id);
    }
    ok('absurd questions over-represented in a 200-question run', absurd / N > share, `(${Math.round((absurd / N) * 100)}% drawn vs ${Math.round(share * 100)}% of bank)`);
    ok('200-question run has no repeats', new Set(seen).size === N);
    const textOf = Object.fromEntries(bank.questions.map((q) => [q.id, q.question]));
    const kin = seen.map((id) => /כנרת/.test(textOf[id]));
    let close = 0;
    for (let i = 0; i < kin.length; i++) if (kin[i] && kin.slice(Math.max(0, i - 8), i).some(Boolean)) close++;
    ok('Kinneret never appears twice within 8 questions', close === 0, `(${close})`);
  }

  // ---------- AUDIO, accuracy-bar direction and desktop toast ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await setup(ctx);
    await ctx.addInitScript(() => {
      const AC = window.AudioContext;
      window.__audio = { ctx: 0, osc: 0 };
      if (AC) {
        window.AudioContext = class extends AC {
          constructor(...a) { super(...a); window.__audio.ctx++; }
          createOscillator() { window.__audio.osc++; return super.createOscillator(); }
          createBufferSource() { window.__audio.osc++; return super.createBufferSource(); }
        };
      }
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('audio: ' + e));
    await p.goto(BASE + '/', { waitUntil: 'networkidle' });
    await p.waitForSelector('#guess');
    ok('audio: no AudioContext before any gesture', (await p.evaluate(() => window.__audio.ctx)) === 0);
    const sampleBar = async () => {
      await p.waitForSelector('[data-marker="you"]');
      const xs = [];
      const t0 = Date.now();
      while (Date.now() - t0 < 1700) {
        xs.push(await p.evaluate(() => { const g = document.querySelector('[data-marker="you"]'); return g ? Number(g.dataset.x) - Number(g.dataset.center) : null; }));
        await p.waitForTimeout(50);
      }
      return xs.filter((v) => v !== null);
    };
    let id = await currentId(p);
    await p.fill('#guess', String(ans[id] * 3.7));
    await p.keyboard.press('Enter');
    let d = await sampleBar();
    ok('bar: too-high guess travels right from the answer line', d[d.length - 1] > 20 && d.every((v, i) => i === 0 || v >= d[i - 1] - 0.5), `(end ${d[d.length - 1]?.toFixed(0)}px)`);
    ok('bar: marker is animated, not teleported', new Set(d.map((v) => Math.round(v))).size >= 5, `(${new Set(d.map((v) => Math.round(v))).size} positions)`);
    const a1 = await p.evaluate(() => window.__audio);
    ok('audio: exactly one AudioContext, created by the gesture', a1.ctx === 1, `(${a1.ctx})`);
    ok('audio: effects/music produced sound nodes', a1.osc > 3, `(${a1.osc})`);
    await waitReveal(p);
    await toastCheck(p, 'desktop');
    const o1 = await p.evaluate(() => window.__audio.osc);
    await p.waitForTimeout(3000);
    const o2 = await p.evaluate(() => window.__audio.osc);
    ok('audio: background music keeps scheduling notes', o2 > o1, `(${o1}→${o2})`);
    // next question, too-low guess: the marker must travel left
    await p.keyboard.press('Enter');
    await p.waitForSelector('#guess:not([disabled])');
    id = await currentId(p);
    await p.fill('#guess', String(ans[id] / 3.7));
    await p.keyboard.press('Enter');
    d = await sampleBar();
    ok('bar: too-low guess travels left from the answer line', d[d.length - 1] < -20, `(end ${d[d.length - 1]?.toFixed(0)}px)`);
    await waitReveal(p);
    // mute everything: no new sound nodes afterwards
    await p.click('button[aria-label="צלילים ומוזיקה"]');
    await p.click('button[aria-pressed]');
    await p.waitForTimeout(800);
    const m1 = await p.evaluate(() => window.__audio.osc);
    await p.waitForTimeout(3000);
    const m2 = await p.evaluate(() => window.__audio.osc);
    ok('audio: mute silences music and effects', m2 === m1, `(${m1}→${m2})`);
    await ctx.close();
  }

  // ---------- MOBILE free + reveal screenshots ----------
  {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await setup(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('mobile: ' + e));
    await p.goto(BASE + '/', { waitUntil: 'networkidle' });
    await p.waitForSelector('#guess');
    await p.screenshot({ path: out('m-question') });
    const id = await currentId(p);
    await guess(p, String(ans[id] * 3.7));
    await waitReveal(p);
    await p.screenshot({ path: out('m-reveal') });
    await toastCheck(p, 'mobile');
    await p.screenshot({ path: out('m-reveal-full'), fullPage: true });
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok('mobile no horizontal overflow', !overflow);
    // light mode
    await p.click('button[aria-label="מצב בהיר"]');
    await p.waitForTimeout(300);
    await p.screenshot({ path: out('m-reveal-light') });
    await ctx.close();
  }

  // ---------- DAILY with reload restore ----------
  {
    const ctx = await b.newContext({ ...devices['Pixel 7'] });
    await setup(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('daily: ' + e));
    await p.goto(BASE + '/daily', { waitUntil: 'networkidle' });
    await p.waitForSelector('#guess');
    const ids = await p.evaluate(() => window.__runQs);
    ok('daily has 5 questions', ids && ids.length === 5);
    await p.screenshot({ path: out('m-daily-q1') });
    const mults = [1, 1.5, 4, 30, 0.2];
    for (let i = 0; i < 5; i++) {
      if (i === 2) {
        await p.reload({ waitUntil: 'networkidle' });
        await p.waitForSelector('#guess');
        ok('daily restored after reload at q3', /שאלה 3\/5/.test(await p.textContent('article')));
      }
      await guess(p, String(ans[ids[i]] * mults[i]));
      await waitReveal(p);
      if (i === 0) await p.screenshot({ path: out('m-daily-reveal') });
      await p.keyboard.press('Enter');
    }
    await p.waitForSelector('text=/500/');
    await p.waitForTimeout(1500);
    await p.screenshot({ path: out('m-daily-summary'), fullPage: true });
    const expected = [100, 91, 70, 26, 65].reduce((a, c) => a + c, 0);
    const big = await p.textContent('section p.num');
    ok('daily total score', big.includes(String(expected)), `${big} expected ${expected}`);
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForTimeout(1500);
    ok('daily summary persists after reload', (await p.textContent('main')).includes('הזריקה הבאה בעוד'));
    await ctx.close();
  }

  // ---------- FRIEND CHALLENGE ----------
  let link;
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await setup(ctx);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('friend: ' + e));
    await p.goto(BASE + '/friend', { waitUntil: 'networkidle' });
    await p.fill('#nick', 'דני');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#guess');
    await p.waitForURL(/\/c\//);
    const ids = await p.evaluate(() => window.__runQs);
    for (let i = 0; i < 5; i++) {
      await guess(p, String(ans[ids[i]] * 2));
      await waitReveal(p);
      await p.keyboard.press('Enter');
    }
    await p.waitForSelector('text=/500/');
    await p.click('button[aria-label="העתקה"]');
    const clip = await p.evaluate(() => navigator.clipboard.readText());
    link = clip.match(/https?:\/\/\S+/)[0];
    ok('challenge share text spoiler-free', !ids.some((id) => ans[id] >= 1000 && clip.split('http')[0].includes(String(ans[id]))), clip.split('http')[0].replace(/\n/g, ' | '));
    await p.screenshot({ path: out('d-challenge-summary'), fullPage: true });
    await ctx.close();
  }
  {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await setup(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('friend2: ' + e));
    await p.goto(link, { waitUntil: 'networkidle' });
    ok('challenge intro shows opponent', /דני/.test(await p.textContent('main')) && /425\/500/.test(await p.textContent('main')), (await p.textContent('h1')));
    await p.screenshot({ path: out('m-challenge-intro') });
    await p.keyboard.press('Enter');
    await p.waitForSelector('#guess');
    const ids = await p.evaluate(() => window.__runQs);
    for (let i = 0; i < 5; i++) {
      await guess(p, String(ans[ids[i]]));
      await waitReveal(p);
      await p.keyboard.press('Enter');
    }
    await p.waitForSelector('text=ניצחת');
    await p.screenshot({ path: out('m-challenge-result'), fullPage: true });
    ok('challenge comparison shows win', true);
    // tampered link
    const bad = link.replace(/r=([^&]+)/, (m, t) => 'r=' + t.slice(0, -3) + 'AAA');
    await p.goto(bad, { waitUntil: 'networkidle' });
    ok('tampered challenge result ignored', !(await p.textContent('main')).includes('425/500'));
    await ctx.close();
  }

  // ---------- SINGLE QUESTION, PARTY, STATS, ABOUT ----------
  {
    const ctx = await b.newContext({ ...devices['iPhone SE'] });
    await setup(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('misc: ' + e));
    await p.goto(BASE + '/q/body-004', { waitUntil: 'networkidle' });
    ok('shared question opens directly', /תאי עצב/.test(await p.textContent('h1')));
    await p.screenshot({ path: out('se-shared-q') });
    const html = await p.evaluate(async (u) => (await fetch(u)).text(), BASE + '/q/body-004');
    ok('shared question HTML has no answer', !html.includes('86000000000') && !html.includes('86 מיליארד'));
    ok('og:image present', /og:image/.test(html));
    await p.goto(BASE + '/party', { waitUntil: 'networkidle' });
    for (const n of ['נועה', 'איתי', 'מאיה']) { await p.fill('#pname', n); await p.keyboard.press('Enter'); }
    await p.keyboard.press('Enter');
    for (let i = 0; i < 3; i++) {
      await p.waitForSelector('button:has-text("מוכן")');
      await p.keyboard.press('Enter');
      await p.waitForSelector('#guess');
      const id = await currentId(p);
      await guess(p, String(ans[id] * [1.2, 5, 0.01][i]));
    }
    await p.waitForSelector('text=לסיבוב הבא');
    await p.waitForTimeout(1600);
    await p.screenshot({ path: out('se-party-reveal'), fullPage: true });
    await p.goto(BASE + '/stats', { waitUntil: 'networkidle' });
    await p.screenshot({ path: out('se-stats'), fullPage: true });
    await ctx.close();
  }

  // ---------- AXE accessibility ----------
  let axe = null;
  try { axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { results.push('SKIP axe (npm i -D axe-core to enable)'); }
  if (axe) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    for (const path of ['/', '/daily', '/friend', '/about', '/stats', '/party', '/submit']) {
      await p.goto(BASE + path, { waitUntil: 'networkidle' });
      await p.waitForTimeout(500);
      await p.addScriptTag({ content: axe });
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes[0]?.target}`));
      ok(`axe ${path}`, r.length === 0, r.join(' ; '));
    }
    await ctx.close();
  }

  await b.close();
  console.log(results.join('\n'));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  process.exit(results.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0);
})();
