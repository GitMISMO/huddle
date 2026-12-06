// Huddle checks. Run with:  npm test   (or: node tests/run.js)
// Every check opens the pages as a PREVIEW (any address other than resources.mismo.org is one), with the made-up
// polls built into huddle.js, so nothing real is read, saved or sent. The run fails (exit code 1) if any check
// fails; GitHub then emails whoever uploaded the change and the site stays on the version before.
const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
/* Date-proof (CN-288): no check assumes today's date; sample dates are built from the run's own clock. To prove it,
   TEST_NOW=<date> (for example TEST_NOW=2027-01-31T23:30:00Z or 2026-12-31T23:30:00Z) runs every check as if it were
   that moment, in Node and in the test browser alike. */
const TEST_NOW = process.env.TEST_NOW ? Date.parse(process.env.TEST_NOW) : null;
if (process.env.TEST_NOW && isNaN(TEST_NOW)) throw new Error('TEST_NOW is not a date: ' + process.env.TEST_NOW);
const SHIFT = TEST_NOW === null ? 0 : TEST_NOW - Date.now();
const now = () => Date.now() + SHIFT;   /* the test browser's time; anything sent to the page is built from it */
if (TEST_NOW !== null) console.log('  Clock set to ' + new Date(now()).toISOString());
async function setClock(ctx) { if (TEST_NOW !== null) await ctx.clock.install({ time: now() }); }

const results = [];
const only = process.argv.slice(2);
async function check(name, fn) {
  if (only.length && !only.some(o => name.toLowerCase().includes(o.toLowerCase()))) return;
  try { await fn(); results.push({ name, ok: true }); console.log('  PASS  ' + name); }
  catch (e) { results.push({ name, ok: false }); console.log('  FAIL  ' + name + '\n        ' + String(e.message).split('\n').join('\n        ')); }
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }
const files = (dir, out = []) => { for (const f of fs.readdirSync(dir)) { if (f === '.git' || f === 'node_modules') continue; const p = path.join(dir, f); fs.statSync(p).isDirectory() ? files(p, out) : out.push(p); } return out; };

/* a tiny web server for the repository, so the pages load the way GitHub Pages serves them */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0].split('#')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});

/* The shared Back-button helper (resources.mismo.org/assets/back.js), fetched once from the live site. */
let BACK = null;
async function backJs() {
  if (BACK !== null) return BACK;
  try {
    if (process.env.MISMO_BACK) BACK = fs.readFileSync(process.env.MISMO_BACK, 'utf8');
    else { const r = await fetch('https://resources.mismo.org/assets/back.js'); BACK = r.ok ? await r.text() : ''; }
  } catch (e) { BACK = ''; }
  return BACK;
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  async function open(url, { width = 1440, theme = 'light' } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height: 1000 }, acceptDownloads: true });
    await setClock(ctx);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    /* fonts come from Google; offline runs shouldn't fail on them */
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    /* the shared Back helper is tested as it is live (MISMO_BACK can point at a local copy instead), as Summit HQ does */
    await page.route('**/assets/back.js', async r => r.fulfill({ contentType: 'application/javascript', body: await backJs() }));
    await page.addInitScript(t => { try { localStorage.setItem('mismo.portal.theme', t); } catch (e) {} }, theme);
    await page.goto(BASE + url); await page.waitForTimeout(700);
    return { page, errs, close: () => ctx.close() };
  }

  /* 1. Scripts read as valid JavaScript */
  await check('Every script parses', async () => {
    const bad = [];
    for (const f of ['huddle.js', 'rail.js']) { try { new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f }); } catch (e) { bad.push(f + ': ' + e.message); } }
    for (const f of ['index.html', 'poll.html']) {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8'), re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g; let m, i = 0;
      while ((m = re.exec(html))) { i++; try { new vm.Script(m[1], { filename: f + ' script ' + i }); } catch (e) { bad.push(f + ' script ' + i + ': ' + e.message); } }
    }
    expect(!bad.length, bad.join('\n'));
  });

  /* 2. No token, key or password anywhere in this public repository */
  await check('No tokens, keys or passwords in the repository', async () => {
    const pats = [/ghp_[A-Za-z0-9]{36}/, /github_pat_[A-Za-z0-9_]{50,}/, /gho_[A-Za-z0-9]{36}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /xox[bap]-[A-Za-z0-9-]{10,}/, /sk-ant-[A-Za-z0-9_-]{20,}/, /sig=[A-Za-z0-9%]{30,}/];
    const hits = [];
    for (const f of files(ROOT)) { const s = fs.readFileSync(f, 'utf8'); pats.forEach(p => { if (p.test(s)) hits.push(path.relative(ROOT, f) + ' matches ' + p); }); }
    expect(!hits.length, hits.join('\n'));
  });

  /* 3. The platform rules every tool keeps */
  await check('Storage keys are namespaced and nothing clears shared storage', async () => {
    const src = ['huddle.js', 'rail.js', 'poll.html', 'index.html'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');   /* comments may say what never to do */
    expect(!/localStorage\.clear\s*\(/.test(src), 'localStorage.clear() is used: it wipes every other tool’s storage');
    const keys = [...src.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(\s*'([^']+)'/g)].map(m => m[1]);
    const bad = keys.filter(k => !/^tools:huddle:|^mismo\.portal\.theme$|^hq\.rail\.off$/.test(k));
    expect(!bad.length, 'storage keys outside tools:huddle: ' + bad.join(', '));
  });
  await check('The built pages match their sources', async () => {
    const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), src = fs.readFileSync(path.join(ROOT, 'index.src.html'), 'utf8');
    expect(!/__V__|__BUILD__/.test(idx), 'index.html still has build placeholders: run python3 build.py');
    expect(idx.replace(/\?v=[0-9a-f]{8}/g, '?v=__V__').replace(/window\.MP_BUILD = '[^']*'/, "window.MP_BUILD = '__BUILD__'") === src, 'index.html is out of date with index.src.html: run python3 build.py');
    const poll = fs.readFileSync(path.join(ROOT, 'poll.html'), 'utf8'), psrc = fs.readFileSync(path.join(ROOT, 'poll.src.html'), 'utf8');
    expect(!poll.includes('__LOGO__') && poll === psrc.replace('__LOGO__', fs.readFileSync(path.join(ROOT, '_internal/logo-symbol.svg'), 'utf8')), 'poll.html is out of date with poll.src.html: run python3 build.py');
  });
  await check('No pill-shaped buttons or tags in Huddle’s own styles', async () => {
    const css = fs.readFileSync(path.join(ROOT, 'huddle.css'), 'utf8'), mine = css.slice(css.indexOf('HUDDLE\n'));
    const pills = [...mine.matchAll(/border-radius:\s*(\d+)px/g)].map(m => +m[1]).filter(n => n > 12);
    expect(!pills.length, 'radius over 12px (reads as a pill): ' + pills.join(', '));
  });

  /* 4. Every page of the staff tool opens without errors, light and dark */
  for (const theme of ['light', 'dark']) await check('Every page opens without errors (' + theme + ')', async () => {
    const s = await open('index.html', { theme }), broken = [];
    for (const tab of ['mine', 'new', 'admin', 'health', 'help']) {
      const before = s.errs.length;
      await s.page.evaluate(t => window.go(t), tab); await s.page.waitForTimeout(300);
      const h1 = await s.page.textContent('.pagehead h1').catch(() => '');
      if (!h1) broken.push(tab + ': no heading');
      if (s.errs.length > before) broken.push(tab + ': ' + s.errs.slice(before).join(' | '));
    }
    await s.close(); expect(!broken.length, broken.join('\n'));
  });

  /* Storage watch (CN-288): System Health says how full the polls and answers files are, against 70% of 1 MB */
  await check('System Health shows how full the saved files are', async () => {
    const s = await open('index.html'); await s.page.evaluate(() => window.go('health')); await s.page.waitForTimeout(300);
    const t = await s.page.textContent('#app');
    expect(/Storage/.test(t) && /Polls file about .+ answers file about .+700 kB/.test(t), 'no Storage line on System Health: ' + t.slice(0, 300));
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });

  /* 5. An organizer's whole round: make a poll, email it, type in an answer, pick a time, the invite */
  await check('Make a poll, email it, add an answer, pick a time, make the invite', async () => {
    const s = await open('index.html#new'), p = s.page;
    await p.fill('#ed-title', 'Check Poll'); await p.fill('#ed-where', 'Zoom');
    await p.click('[aria-label="Next week"]'); // next week, so the times are never already past
    await p.click('.mp-col:nth-child(2) .mp-slot[data-m="600"]');
    await p.click('.mp-col:nth-child(4) .mp-slot[data-m="780"]');
    expect(await p.locator('.mp-ochip').count() === 2, 'two times should be offered');
    const ins = p.locator('#ed-ppl .mp-prow input'); await ins.nth(0).fill('Pat Check'); await ins.nth(1).fill('pat@example.com');
    await p.click('.mp-savebar .btn'); await p.waitForTimeout(400);
    expect((await p.textContent('#mp-pane-t')) === 'Check Poll', 'the new poll did not open');
    await p.click('text=Email the Poll'); await p.waitForTimeout(200);
    expect(await p.inputValue('#dr-to') === 'pat@example.com', 'the email draft is not addressed to the invited person');
    expect((await p.inputValue('#dr-body')).includes('poll.html#p='), 'the email draft has no poll link');
    await p.click('.dlg .x');
    await p.click('text=Add an Answer by Hand'); await p.fill('#mm-name', 'Lee Check'); await p.click('.mp-mopt .tri button.y'); await p.click('text=Save Answer'); await p.waitForTimeout(300);
    expect(await p.locator('.mp-grid tbody tr').count() === 1, 'the typed-in answer is not in the grid');
    await p.click('[data-pick]'); await p.click('.dlg-f .btn >> nth=0'); await p.waitForTimeout(300);
    expect((await p.textContent('.mp-next-t')).includes('Scheduled For'), 'picking a time did not schedule the poll');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=Download Invite (.ics)')]);
    const ics = fs.readFileSync(await dl.path(), 'utf8');
    expect(/BEGIN:VEVENT[\s\S]*SUMMARY:Check Poll[\s\S]*ATTENDEE[^\n]*pat@example\.com[\s\S]*END:VEVENT/.test(ics), 'the .ics invite is missing the title or the attendee');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });

  /* 6. Archive, never delete; a removed answer can come back */
  await check('Archive and removed answers can be brought back', async () => {
    const s = await open('index.html#p=demo1abcde'), p = s.page; await p.waitForTimeout(300);
    const n = await p.locator('.mp-grid tbody tr').count();
    await p.locator('.mp-rm').first().click({ force: true }); await p.click('.dlg-f .btn >> nth=0'); await p.waitForTimeout(300);
    expect(await p.locator('.mp-grid tbody tr').count() === n - 1, 'Remove did not take the answer off');
    await p.click('text=/Show 1 removed answer/'); await p.click('.mp-removed .btn'); await p.waitForTimeout(300);
    expect(await p.locator('.mp-grid tbody tr').count() === n, 'Bring Back did not return the answer');
    await p.click('#mp-pane .panel-h .btn:has-text("Archive")'); await p.waitForTimeout(300);
    await p.evaluate(() => { window.__polls.STATE.filter = 'archived'; window.go('mine'); }); await p.waitForTimeout(300);
    expect((await p.textContent('.mp-list')).includes('Commercial eNotes'), 'the archived poll is not under Archived');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });

  /* 6b. Delete for good, after a confirmation */
  await check('Delete removes a poll for good after asking', async () => {
    const s = await open('index.html#p=demo2abcde'), p = s.page; await p.waitForTimeout(300);
    await p.click('#mp-pane .panel-h .btn:has-text("Delete")'); await p.waitForTimeout(200);
    expect((await p.textContent('.dlg')).includes('can’t be undone'), 'no warning before deleting');
    await p.click('.dlg-f .btn >> nth=0'); await p.waitForTimeout(300);
    const gone = await p.evaluate(() => !window.__polls.searchable().some(x => x.id === 'demo2abcde'));
    expect(gone, 'the poll is still there after Delete');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });

  /* 7. The page people answer on: their own time zone, three answers, send, and the edit link comes back */
  await check('Answering a poll works on a phone', async () => {
    const s = await open('poll.html', { width: 390 }), p = s.page; await p.waitForTimeout(500);
    expect(await p.locator('.opt').count() >= 3, 'the times did not load');
    await p.fill('#name', 'Sam Check'); await p.fill('#email', 'sam@example.com');
    await p.locator('.opt .tri button.y').first().click();
    await p.locator('.opt .tri button.m').nth(1).click();
    await p.click('#send'); await p.waitForTimeout(600);
    expect((await p.textContent('#state')).includes('Your answers are in'), 'no thank-you after sending');
    const kept = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('tools:huddle:me:')).length);
    expect(kept === 1, 'the person’s own link was not remembered');
    const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(!wide, 'the page scrolls sideways on a phone');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });
  await check('A poll link with a missing code says so plainly', async () => {
    const s = await open('poll.html?preview=1#p=abc'), t = await s.page.textContent('#state');
    expect(/isn.t complete/.test(t), 'expected the incomplete-link message, got: ' + t); await s.close();
  });

  /* 8. Search finds polls and people */
  await check('Search finds polls and people', async () => {
    const s = await open('index.html'), p = s.page;
    await p.fill('#rail-q', 'pat'); await p.waitForTimeout(300);
    const t = await p.textContent('#rail-hits');
    expect(/Pat Lee/.test(t) && /Commercial eNotes/.test(t), 'search for "pat" found: ' + t);
    await s.close();
  });

  /* 8b. Accessibility (CN-242, huddle-a11y): axe-core scans every page, the poll panel, a dialog and the answer page,
     light and dark, for WCAG 2.1 A and AA problems (labels, contrast, keyboard use, names on buttons and links).
     One problem anywhere fails the run, with where it is and what's wrong. */
  await check('Accessibility scan finds no problems (light and dark)', async () => {
    const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'), found = [];
    const scan = async (p, where) => {
      await p.addScriptTag({ content: AXE });
      const r = await p.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] }));
      for (const v of r.violations) found.push(where + ': ' + v.id + ' (' + v.help + ') at ' + v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ') + (v.nodes.length > 3 ? ' and ' + (v.nodes.length - 3) + ' more' : ''));
    };
    for (const theme of ['light', 'dark']) {
      let s = await open('index.html', { theme });
      for (const tab of ['mine', 'new', 'admin', 'health', 'help']) { await s.page.evaluate(t => window.go(t), tab); await s.page.waitForTimeout(300); await scan(s.page, theme + ' staff ' + tab); }
      await s.close();
      s = await open('index.html#p=demo1abcde', { theme }); await s.page.waitForTimeout(300); await scan(s.page, theme + ' poll panel');
      await s.page.click('text=Email the Poll'); await s.page.waitForTimeout(200); await scan(s.page, theme + ' email dialog'); await s.close();
      for (const width of [390, 1440]) {
        s = await open('poll.html', { theme, width }); await s.page.waitForTimeout(400); await scan(s.page, theme + ' answer page ' + width + 'px');
        if (width === 390) {
          await s.page.fill('#name', 'Sam Check'); await s.page.locator('.opt .tri button.y').first().click();
          await s.page.click('#send'); await s.page.waitForTimeout(600); await scan(s.page, theme + ' answer page after sending');
        }
        await s.close();
      }
    }
    expect(!found.length, found.join('\n'));
  });

  /* 9. The browser's Back button (CN-033): pages are steps, an open panel closes first, the X leaves no step behind */
  await check('Back button: closes the panel, then returns to the last page', async () => {
    const s = await open('index.html'), p = s.page;
    const state = () => p.evaluate(() => ({
      tab: (document.querySelector('.hq nav button[data-hq][aria-current], [data-back-page][aria-current]') || {}).dataset?.hq || '',
      pane: !!document.querySelector('#mp-pane.on'), helper: !!window.MismoBack }));
    expect((await state()).helper, 'the shared Back helper (/assets/back.js) did not load');
    await p.waitForTimeout(800);
    const go = async sel => { await p.click(sel); await p.waitForTimeout(700); };
    const back = async () => { await p.evaluate(() => history.back()); await p.waitForTimeout(900); };
    const start = (await state()).tab;
    expect(start === 'mine', 'Huddle should open on My Polls: ' + start);
    await go('.hq nav button[data-hq="health"]'); await go('.hq nav button[data-hq="new"]');
    let st = await state(); expect(st.tab === 'new', 'New Poll did not open: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === 'health', 'Back from New Poll should land on System Health: ' + JSON.stringify(st));
    await p.evaluate(() => history.forward()); await p.waitForTimeout(900);
    st = await state(); expect(st.tab === 'new', 'Forward should go to New Poll again: ' + JSON.stringify(st));
    await back(); await back(); st = await state(); expect(st.tab === 'mine', 'Back to My Polls: ' + JSON.stringify(st));
    /* Help, in the foot of the menu, is a page too */
    await go('#help-btn'); st = await state(); expect(st.tab === 'help', 'Help did not open: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === 'mine', 'Back from Help should land on My Polls: ' + JSON.stringify(st));
    /* a poll's panel: Back closes it and stays on the page */
    await go('.hq nav button[data-hq="health"]'); await go('.hq nav button[data-hq="mine"]');
    await p.locator('.mp-row').first().click(); await p.waitForTimeout(900);
    st = await state(); expect(st.pane, 'a poll did not open in the right-hand panel');
    await back(); st = await state();
    expect(!st.pane && st.tab === 'mine', 'Back should close the panel and stay on My Polls: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === 'health', 'Back after the panel should go to the page before My Polls: ' + JSON.stringify(st));
    /* closing the panel with its X leaves no step behind */
    await go('.hq nav button[data-hq="mine"]');
    await p.locator('.mp-row').first().click(); await p.waitForTimeout(900);
    await p.click('#mp-pane .pane-x'); await p.waitForTimeout(900);
    expect(!(await state()).pane, 'the X did not close the panel');
    await back(); st = await state(); expect(st.tab === 'health', 'after closing the panel with X, Back should go straight to the page before: ' + JSON.stringify(st));
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });

  /* 10. GitHub's hourly limit (CN-117): the staff page as it runs live (resources.mismo.org, a stand-in sign-in and relay).
     A save that gets a 429 is kept on the page, nothing is read during the pause, and the same save goes once it ends. */
  await check('A save that hits GitHub’s hourly limit is kept and saved after', async () => {
    const RELAY = 'https://rgvdi67cg27o5kcmiytcqbqnrm0hmztx.lambda-url.us-east-1.on.aws';
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await setClock(ctx);
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(String(e)));
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const poll = { id: 'live1abcde', members: ['tester@mismo.org'], owner: 'tester@mismo.org', ownerName: 'Test Person', title: 'Limit Check Poll', about: '', where: 'Zoom', duration: 60, tz: 'America/New_York',
      options: [{ id: 'o1', s: now() + 864e5, e: now() + 864e5 + 36e5 }], settings: { ifNeedBe: true, hidden: false, oneVote: false, limit: 0, askEmail: 'required', comments: true, deadline: null, notify: true },
      code: 'LiveShareCode123456789', invitees: [], status: 'open', manual: {}, hiddenVoters: [], archived: false, createdAt: now(), updatedAt: now(), log: [] };
    const log = [], puts = []; let limitOnce = true;
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS' };
    await p.route(RELAY + '/**', async r => {
      const q = r.request(), u = new URL(q.url()), m = q.method();
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      log.push({ at: Date.now(), m, path: u.pathname });
      const json = (status, body) => r.fulfill({ status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors), body: JSON.stringify(body) });
      if (u.pathname === '/huddle/group-poll/ready') return json(200, { ok: true });
      if (u.pathname === '/huddle/group-poll/votes') return json(200, { docs: {} });
      if (u.pathname === '/huddle/data/polls' && m === 'GET') return json(200, { data: { docs: { [poll.id]: poll } }, sha: 'a1' });
      if (u.pathname === '/huddle/data/polls' && m === 'PUT') {
        if (limitOnce) { limitOnce = false; return json(429, { error: 'RATE_LIMITED', message: 'API rate limit exceeded for user ID 1.', resetAt: now() + 3000 }); }
        const b = JSON.parse(q.postData()); puts.push(b); return json(200, { data: b.content, sha: 'a2' });
      }
      return json(404, { error: 'NOT_FOUND' });
    });
    await p.route('https://resources.mismo.org/**', async r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/assets/session.js') return r.fulfill({ contentType: 'application/javascript', body:
        "document.documentElement.removeAttribute('data-rs-gate');window.ResourcesSession={current:function(){return{email:'tester@mismo.org',name:'Test Person'}},canEdit:function(){return true},token:function(){return 't'},signIn:function(){return Promise.resolve()},requireAccess:function(){return Promise.resolve()}};" });
      if (u.pathname === '/assets/back.js') return r.fulfill({ contentType: 'application/javascript', body: await backJs() });
      if (u.pathname.startsWith('/assets/')) return r.fulfill({ status: 404, body: '' });
      const f = path.join(ROOT, u.pathname.replace(/^\/huddle\//, '/').replace(/\/$/, '/index.html'));
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    await p.goto('https://resources.mismo.org/huddle/'); await p.waitForTimeout(1200);
    expect(await p.locator('.mp-row').count() === 1, 'the live-mode page did not load the stand-in poll');
    await p.locator('.mp-row').first().click(); await p.waitForTimeout(500);
    await p.click('#mp-pane .btn:has-text("Archive")'); await p.waitForTimeout(1500);
    const st = await p.textContent('#savestate');
    expect(/Kept here; saves at/.test(st), 'no quiet "kept, saves at" line after the 429: ' + st);
    expect(!/github|relay|limit/i.test(st), 'the save line names a background system (CN-120): ' + st);
    expect(!(await p.locator('#app .notice, #app .mp-flag, .toast:not([hidden])').filter({ hasText: /github|relay|hourly|perry/i }).count()), 'a pop-up or banner about a background problem is on the page (CN-120)');
    await p.click('[data-hq="health"]'); await p.waitForTimeout(300);
    const hl = await p.textContent('#app');
    expect(/Warning\./.test(hl) && /What fixes it/.test(hl) && /Since /.test(hl), 'System Health does not show the pause as a Warning with since when and what fixes it: ' + hl.slice(0, 400));
    await p.click('[data-hq="mine"]'); await p.waitForTimeout(300);
    const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('tools:huddle:unsaved:tester@mismo.org') || 'null'));
    expect(kept && kept.live1abcde && kept.live1abcde.archived === true, 'the change was not kept in the browser after the 429');
    const hitAt = Date.now();
    let waited = 0; while (!puts.length && waited < 20000) { await p.waitForTimeout(500); waited += 500; }
    expect(puts.length === 1 && puts[0].content.docs.live1abcde.archived === true, 'the kept save was not sent after the pause');
    const during = log.filter(x => x.at > hitAt && x.at < hitAt + 2500 && x.m === 'GET');
    expect(!during.length, 'the page read the relay during the pause: ' + JSON.stringify(during));
    await p.waitForTimeout(300);
    expect(/^(Saved)?$/.test((await p.textContent('#savestate')).trim()), 'save line after the pause: ' + await p.textContent('#savestate'));
    expect(!(await p.evaluate(() => localStorage.getItem('tools:huddle:unsaved:tester@mismo.org'))), 'the kept change was not cleared after saving');
    expect(!errs.length, errs.join('\n')); await ctx.close();
  });
  await check('An answer that hits GitHub’s hourly limit is kept and sent after', async () => {
    const s = await open('poll.html?preview=1&force429=1'), p = s.page; await p.waitForTimeout(400);
    await p.fill('#name', 'Sam Check'); await p.fill('#email', 'sam@example.com');
    await p.locator('.opt .tri button.y').first().click();
    await p.click('#send'); await p.waitForTimeout(500);
    const say = await p.textContent('#say');
    expect(/kept here and will send by themselves/.test(say), 'no quiet "will send" line after the 429: ' + say);
    expect(await p.isDisabled('#send'), 'Send should wait while the answer is held');
    await p.waitForTimeout(4500);
    expect((await p.textContent('#state')).includes('Your answers are in'), 'the held answer was not sent after the pause');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });

  await browser.close(); server.close();
  const failed = results.filter(r => !r.ok).length;
  console.log('\n' + (failed ? failed + ' of ' + results.length + ' checks FAILED' : 'All ' + results.length + ' checks passed'));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
