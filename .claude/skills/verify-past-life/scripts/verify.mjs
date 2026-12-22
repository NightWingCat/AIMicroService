#!/usr/bin/env node
// verify.mjs — drive 전생 체험관 (index.html) in headless Chrome like a user and keep the evidence.
// Zero dependencies: Node >= 22 (global WebSocket) + a local Chrome. Run from anywhere.
//
//   node verify.mjs doctor [--live]
//   node verify.mjs run <feature...> [--target local|live] [--names "개발팀:전수용,디자이너팀:김하늘,기획팀:박도윤"]
//   node verify.mjs cleanup
//
// Features: experience, again, share, save-image, copy-text, validation   (or: all)

import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, '../../../..');                 // repo root (holds index.html)
const EVIDENCE_ROOT = path.join(APP_DIR, '.verify-evidence');       // proof survives cleanup
const PID_DIR = path.join(EVIDENCE_ROOT, '.pids');                  // what each run started
const LIVE_URL = 'https://past-life-coworkers.vercel.app/';
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);
const DEFAULT_NAMES = '개발팀:전수용,디자이너팀:김하늘,기획팀:박도윤';
const FEATURES = ['experience', 'again', 'share', 'save-image', 'copy-text', 'validation'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------- args ---------------- */
const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (name, def) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true) : def; };
const positional = argv.slice(1).filter((a, i, arr) => !a.startsWith('--') && !(i > 0 && arr[i - 1].startsWith('--') && arr[i - 1] !== '--live'));

function findChrome() { return CHROME_CANDIDATES.find(p => { try { fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; } }); }
function gitRev() { try { const rev = execFileSync('git', ['-C', APP_DIR, 'rev-parse', '--short', 'HEAD']).toString().trim(); const dirty = execFileSync('git', ['-C', APP_DIR, 'status', '--porcelain', '--', 'index.html']).toString().trim(); return rev + (dirty ? '+dirty(index.html)' : ''); } catch { return 'unknown'; } }
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);

/* ---------------- doctor (read-only) ---------------- */
async function doctor() {
  const out = []; let ok = true;
  const check = (pass, label, detail = '') => { out.push(`${pass ? '✅' : '❌'} ${label}${detail ? ' — ' + detail : ''}`); if (!pass) ok = false; };
  const major = +process.versions.node.split('.')[0];
  check(major >= 22 && typeof WebSocket === 'function', 'Node >= 22 with global WebSocket', process.version);
  const chrome = findChrome();
  let ver = ''; if (chrome) { try { ver = execFileSync(chrome, ['--version']).toString().trim(); } catch { } }
  check(!!chrome, 'Chrome found', chrome ? `${chrome} (${ver || 'version unknown'})` : 'set CHROME_PATH');
  const indexPath = path.join(APP_DIR, 'index.html');
  const html = fs.existsSync(indexPath) ? fs.readFileSync(indexPath) : null;
  check(!!html && html.includes('id="go"') && html.includes('composeStory'), 'index.html is 전생 체험관', html ? `sha ${sha(html)}, git ${gitRev()}` : 'missing');
  const pidFiles = fs.existsSync(PID_DIR) ? fs.readdirSync(PID_DIR).filter(f => f.endsWith('.json')) : [];
  const alive = pidFiles.filter(f => { try { process.kill(JSON.parse(fs.readFileSync(path.join(PID_DIR, f))).chromePid, 0); return true; } catch { return false; } });
  check(alive.length === 0, 'no leftover Chrome from earlier runs', alive.length ? `${alive.length} alive → run: node verify.mjs cleanup` : `${pidFiles.length} stale record(s)`);
  if (flag('live', false)) {
    try {
      const res = await fetch(LIVE_URL + '?doctor=' + Date.now(), { cache: 'no-store' });
      const body = Buffer.from(await res.arrayBuffer());
      check(res.ok, 'live site answers', `${res.status} ${LIVE_URL}`);
      check(/no-store/.test(res.headers.get('cache-control') || ''), 'live site sends no-store', res.headers.get('cache-control') || 'none');
      check(body.includes('composeStory'), 'live site is 전생 체험관');
      const same = html && sha(body) === sha(html);
      out.push(`${same ? '✅' : '⚠️'} live index.html ${same ? 'matches' : 'differs from'} local (live ${sha(body)} / local ${html ? sha(html) : '-'})`);
    } catch (e) { check(false, 'live site reachable', e.message); }
  }
  console.log(out.join('\n'));
  console.log(`\nevidence root: ${EVIDENCE_ROOT}`);
  process.exit(ok ? 0 : 1);
}

/* ---------------- static server (local target) ---------------- */
function startServer() {
  const types = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const file = path.join(APP_DIR, rel);
    if (!file.startsWith(APP_DIR) || rel.startsWith('.') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* ---------------- Chrome + CDP ---------------- */
class CDP {
  static async connect(url) {
    const c = new CDP(); c.ws = new WebSocket(url); c.id = 0; c.pending = new Map(); c.handlers = new Map();
    c.ws.addEventListener('message', e => {
      const msg = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString());
      if (msg.id && c.pending.has(msg.id)) { const { resolve, reject } = c.pending.get(msg.id); c.pending.delete(msg.id); msg.error ? reject(new Error(`${msg.error.message}`)) : resolve(msg.result); }
      else if (msg.method) (c.handlers.get(msg.method) || []).forEach(h => h(msg.params));
    });
    await new Promise((res, rej) => { c.ws.addEventListener('open', res, { once: true }); c.ws.addEventListener('error', rej, { once: true }); });
    return c;
  }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject })); }
  on(method, fn) { if (!this.handlers.has(method)) this.handlers.set(method, []); this.handlers.get(method).push(fn); }
  close() { try { this.ws.close(); } catch { } }
}

// opts.headed: a visible, separate Chrome app window (own profile) instead of headless
async function launchChrome(runId, opts = {}) {
  const chrome = findChrome(); if (!chrome) throw new Error('Chrome not found — set CHROME_PATH');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-past-life-'));
  const mode = opts.headed ? ['--app=about:blank', `--window-size=${opts.windowSize || '480,1000'}`, '--window-position=40,40']
                           : ['--headless=new', '--disable-gpu', '--window-size=430,932', 'about:blank'];
  const proc = spawn(chrome, ['--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--mute-audio', ...mode], { stdio: 'ignore' });
  fs.mkdirSync(PID_DIR, { recursive: true });
  const pidFile = path.join(PID_DIR, `${runId}.json`);
  fs.writeFileSync(pidFile, JSON.stringify({ chromePid: proc.pid, profile, started: new Date().toISOString() }));
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  if (!fs.existsSync(portFile)) throw new Error('Chrome did not open a debugging port');
  const [port, browserPath] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
  const browser = await CDP.connect(`ws://127.0.0.1:${port}${browserPath}`);
  let target; for (let i = 0; i < 50 && !target; i++) { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); if (!target) await sleep(100); }
  const page = await CDP.connect(target.webSocketDebuggerUrl);
  return { proc, profile, pidFile, browser, page };
}

function teardownChrome(c) {
  if (!c) return;
  c.page?.close(); c.browser?.close();
  try { process.kill(c.proc.pid); } catch { }
  try { fs.rmSync(c.profile, { recursive: true, force: true }); } catch { }
  try { fs.rmSync(c.pidFile, { force: true }); } catch { }
}

/* ---------------- page helpers (user-path input) ---------------- */
function helpers(page, ctx) {
  const evaluate = async expr => {
    const r = await page.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('page eval failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  const waitFor = async (expr, label, timeout = 15000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) { try { if (await evaluate(expr)) return; } catch { } await sleep(100); }
    throw new Error(`timed out waiting for: ${label}`);
  };
  const center = async sel => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null;
    el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const click = async sel => {
    const p = await center(sel); if (!p) throw new Error(`no element: ${sel}`);
    await sleep(60);
    const q = await center(sel);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: q.x, y: q.y, button: 'left', clickCount: 1 });
  };
  const type = async (sel, text) => { await click(sel); await page.send('Input.insertText', { text }); };
  const shot = async (name, sel) => {
    let clip;
    if (sel) {
      clip = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: 'start' });
        const r = el.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height, scale: 1 }; })()`);
    } else {
      const m = await page.send('Page.getLayoutMetrics');
      clip = { x: 0, y: 0, width: m.cssContentSize.width, height: m.cssContentSize.height, scale: 1 };
    }
    const r = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, ...(clip ? { clip } : {}) });
    const file = path.join(ctx.dir, name); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); ctx.files.push(name); return file;
  };
  const goto = async url => { await page.send('Page.navigate', { url: 'about:blank' }); await sleep(100); await page.send('Page.navigate', { url }); await waitFor(`document.readyState === 'complete' && !!document.querySelector('#go')`, 'app loaded'); await sleep(300); };
  const clipboard = () => evaluate(`navigator.clipboard.readText()`);
  return { evaluate, waitFor, click, type, shot, goto, clipboard };
}

/* ---------------- journeys ---------------- */
const READ_CARD = `(() => {
  const q = s => document.querySelector(s); const all = s => [...document.querySelectorAll(s)];
  return { title: q('.plaque b')?.innerText || '', era: q('.plaque span')?.innerText || '', quote: q('.quote')?.innerText || '',
    desc: q('.desc')?.innerText || '', highlighted: [...new Set(all('.desc .nm').map(e => e.innerText))], tag: q('.tag')?.innerText || '',
    cast: all('.cast .who b').map(e => e.innerText), note: all('#result .note').map(e => e.innerText).join(' | '),
    hasPainting: !!q('#card .canvas-wrap svg'), scrawls: all('#card .scrawl').map(e => e.innerText) }; })()`;

async function fillAndExperience(h, ctx, names) {
  await h.goto(ctx.url);
  for (let i = 2; i < names.length; i++) await h.click('#addRow');
  for (let i = 0; i < names.length; i++) {
    if (names[i].team) await h.type(`input[aria-label="${i + 1}번째 팀명"]`, names[i].team);
    await h.type(`input[aria-label="${i + 1}번째 성명"]`, names[i].name);
  }
  await h.shot('01-form.png');
  await h.click('#go');
  await h.waitFor(`getComputedStyle(document.querySelector('#vortex')).display !== 'none'`, 'vortex animation starts', 3000);
  await sleep(1200); await h.shot('02-vortex.png');
  await h.waitFor(`getComputedStyle(document.querySelector('#vortex')).display === 'none' && !!document.querySelector('#card')`, 'vortex ends and the card appears', 20000);
  await sleep(1700);                                                   // reveal animation
  await h.shot('03-card.png', '#card');
  return h.evaluate(READ_CARD);
}

function cardChecks(check, card, names) {
  check(card.hasPainting, 'card shows the painting');
  check(!!card.title && !!card.quote, 'card has a title and a quote', `${card.title} ${card.quote}`);
  for (const n of names) check(card.highlighted.includes(n.name), `story names ${n.name} in yellow`);
  check(card.cast.length === names.length && names.every(n => card.cast.includes(n.name)), 'cast list lists everyone', card.cast.join(', '));
}

const JOURNEYS = {
  async experience(h, ctx, check, names) {
    const card = await fillAndExperience(h, ctx, names); ctx.data.card = card;
    cardChecks(check, card, names);
  },
  async again(h, ctx, check, names) {
    const first = await fillAndExperience(h, ctx, names); ctx.data.first = first;
    await h.click('#again');
    await h.waitFor(`getComputedStyle(document.querySelector('#vortex')).display !== 'none'`, 'vortex starts again', 3000);
    await h.waitFor(`getComputedStyle(document.querySelector('#vortex')).display === 'none'`, 'vortex ends again', 20000);
    await sleep(1700); await h.shot('04-again.png', '#card');
    const second = await h.evaluate(READ_CARD); ctx.data.second = second;
    check(second.title !== first.title, 'a different past life appears', `${first.title} → ${second.title}`);
    cardChecks(check, second, names);
  },
  async share(h, ctx, check, names) {
    const card = await fillAndExperience(h, ctx, names); ctx.data.card = card;
    await h.click('#copyLink'); await sleep(400);
    const url = await h.clipboard(); ctx.data.sharedUrl = url;
    fs.writeFileSync(path.join(ctx.dir, 'shared-url.txt'), url + '\n'); ctx.files.push('shared-url.txt');
    check(/#r=[\w-]+/.test(url), 'link with the result is on the clipboard', url.slice(0, 80) + '…');
    await h.goto(url.replace(/^https?:\/\/[^/]+\//, ctx.url));     // same origin as this run
    await h.waitFor(`!!document.querySelector('#card')`, 'shared card opens', 8000); await sleep(1700);
    await h.shot('04-shared.png', '#card');
    const reopened = await h.evaluate(READ_CARD); ctx.data.reopened = reopened;
    check(/공유한/.test(reopened.note), 'opened link says it was shared');
    check(reopened.title === card.title && reopened.quote === card.quote && reopened.desc === card.desc, 'opened link shows the same title, quote and story');
    check(names.every(n => reopened.cast.includes(n.name)), 'opened link keeps everyone');
  },
  async 'save-image'(h, ctx, check, names) {
    await fillAndExperience(h, ctx, names);
    await ctx.browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: ctx.dir, eventsEnabled: true });
    const before = new Set(fs.readdirSync(ctx.dir));
    await h.click('#saveImg');
    let png;
    for (let i = 0; i < 150 && !png; i++) { await sleep(100); png = fs.readdirSync(ctx.dir).find(f => !before.has(f) && f.endsWith('.png') && !f.endsWith('.crdownload')); }
    check(!!png, 'clicking 이미지 저장 downloads a PNG', png || 'no file');
    if (png) {
      ctx.files.push(png);
      const buf = fs.readFileSync(path.join(ctx.dir, png));
      const w = buf.readUInt32BE(16), hgt = buf.readUInt32BE(20);
      check(buf.slice(1, 4).toString() === 'PNG' && w === 1080 && hgt > 1200, 'PNG is a 1080px-wide card', `${w}×${hgt}`);
    }
  },
  async 'copy-text'(h, ctx, check, names) {
    const card = await fillAndExperience(h, ctx, names);
    await h.click('#copyText'); await sleep(400);
    const text = await h.clipboard(); fs.writeFileSync(path.join(ctx.dir, 'copied.txt'), text); ctx.files.push('copied.txt');
    check(text.includes(card.title.replace(/[「」]/g, '')), 'copied text has the title');
    check(names.every(n => text.includes(n.name)), 'copied text names everyone');
  },
  async validation(h, ctx, check) {
    const cases = [
      { label: 'one person only', rows: [{ team: '개발팀', name: '전수용' }], expect: /두 명/ },
      { label: 'same name twice', rows: [{ team: '개발팀', name: '전수용' }, { team: '기획팀', name: '전수용' }], expect: /같은 성명/ },
      { label: 'phone number as a name', rows: [{ team: '개발팀', name: '전수용' }, { team: '기획팀', name: '010-1234-5678' }], expect: /개인정보/ }
    ];
    for (const [i, c] of cases.entries()) {
      await h.goto(ctx.url);
      for (const [j, r] of c.rows.entries()) { await h.type(`input[aria-label="${j + 1}번째 팀명"]`, r.team); await h.type(`input[aria-label="${j + 1}번째 성명"]`, r.name); }
      await h.click('#go'); await sleep(300);
      const err = await h.evaluate(`document.querySelector('#error').innerText`);
      const vortex = await h.evaluate(`getComputedStyle(document.querySelector('#vortex')).display`);
      await h.shot(`0${i + 1}-validation.png`);
      check(c.expect.test(err) && vortex === 'none', `blocks ${c.label}`, err || '(no message)');
    }
  }
};

/* ---------------- run ---------------- */
async function run() {
  let feats = positional.length ? positional : ['experience'];
  if (feats.includes('all')) feats = FEATURES;
  const bad = feats.filter(f => !JOURNEYS[f]); if (bad.length) { console.error(`unknown feature(s): ${bad.join(', ')}\nknown: ${FEATURES.join(', ')}`); process.exit(2); }
  const target = flag('target', 'local');
  const names = String(flag('names', DEFAULT_NAMES)).split(',').map(s => { const [team, name] = s.includes(':') ? s.split(':') : ['', s]; return { team: team.trim(), name: name.trim() }; });
  const runId = new Date().toISOString().replace(/[:.]/g, '-') + '-' + process.pid;
  let server, chrome, failed = 0; const summary = [];
  const stop = () => { teardownChrome(chrome); server?.close(); };
  process.on('SIGINT', () => { stop(); process.exit(130); });
  try {
    let base = LIVE_URL;
    if (target !== 'live') { server = await startServer(); base = `http://127.0.0.1:${server.address().port}/`; }
    chrome = await launchChrome(runId);
    const { page, browser } = chrome;
    await page.send('Page.enable'); await page.send('Runtime.enable'); await page.send('Log.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: false });
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const origin = new URL(base).origin;
    await browser.send('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
    const pageErrors = [];
    page.on('Runtime.exceptionThrown', p => pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
    page.on('Runtime.consoleAPICalled', p => { if (p.type === 'error') pageErrors.push(p.args.map(a => a.value ?? a.description).join(' ')); });

    for (const feat of feats) {
      const dir = path.join(EVIDENCE_ROOT, `${runId}-${feat}`); fs.mkdirSync(dir, { recursive: true });
      const ctx = { url: base, dir, files: [], data: {}, browser };
      const checks = []; const check = (pass, label, detail = '') => checks.push({ pass: !!pass, label, detail });
      const h = helpers(page, ctx);
      const errStart = pageErrors.length;
      try { await JOURNEYS[feat](h, ctx, check, names); }
      catch (e) { check(false, 'journey ran to the end', e.message); try { await h.shot('99-failure.png'); } catch { } }
      const errs = pageErrors.slice(errStart);
      check(errs.length === 0, 'no page errors', errs.join(' | ').slice(0, 300));
      const pass = checks.every(c => c.pass); if (!pass) failed++;
      const md = [`# verify-past-life · ${feat} · ${pass ? 'PASS' : 'FAIL'}`, '', `- target: ${target} (${base})`, `- git: ${gitRev()}`, `- names: ${names.map(n => `${n.team}/${n.name}`).join(', ')}`, `- when: ${new Date().toISOString()}`, '',
        '## Checks', ...checks.map(c => `- ${c.pass ? '✅' : '❌'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`), '', '## Files', ...ctx.files.map(f => `- ${f}`)].join('\n');
      fs.writeFileSync(path.join(dir, 'summary.md'), md + '\n');
      fs.writeFileSync(path.join(dir, 'observed.json'), JSON.stringify(ctx.data, null, 2));
      summary.push(`${pass ? '✅ PASS' : '❌ FAIL'}  ${feat}  →  ${path.relative(process.cwd(), dir) || dir}`);
      checks.filter(c => !c.pass).forEach(c => summary.push(`      ❌ ${c.label}${c.detail ? ' — ' + c.detail : ''}`));
    }
  } catch (e) { failed++; summary.push(`❌ setup failed: ${e.message}`); }
  finally { stop(); }
  console.log(summary.join('\n'));
  console.log(`\nevidence kept in: ${EVIDENCE_ROOT}`);
  process.exit(failed ? 1 : 0);
}

/* ---------------- cleanup (only what runs started) ---------------- */
function cleanup() {
  if (!fs.existsSync(PID_DIR)) { console.log('nothing to clean'); return; }
  for (const f of fs.readdirSync(PID_DIR).filter(f => f.endsWith('.json'))) {
    const rec = JSON.parse(fs.readFileSync(path.join(PID_DIR, f)));
    let cmdline = ''; try { cmdline = execFileSync('ps', ['-o', 'command=', '-p', String(rec.chromePid)]).toString(); } catch { }
    if (cmdline.includes(rec.profile)) { try { process.kill(rec.chromePid); console.log(`stopped Chrome ${rec.chromePid}`); } catch { } }
    try { fs.rmSync(rec.profile, { recursive: true, force: true }); } catch { }
    fs.rmSync(path.join(PID_DIR, f), { force: true });
    console.log(`cleared ${f}`);
  }
  console.log(`evidence untouched: ${EVIDENCE_ROOT}`);
}

export { CDP, launchChrome, teardownChrome, startServer, findChrome, sleep, APP_DIR, EVIDENCE_ROOT, LIVE_URL };

const isMain = process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
if (!isMain) { /* imported as a library */ }
else if (cmd === 'doctor') doctor();
else if (cmd === 'run') run();
else if (cmd === 'cleanup') cleanup();
else { console.log(`usage:\n  node verify.mjs doctor [--live]\n  node verify.mjs run <${FEATURES.join('|')}|all> [--target local|live] [--names "팀:이름,팀:이름"]\n  node verify.mjs cleanup`); process.exit(cmd ? 2 : 0); }
