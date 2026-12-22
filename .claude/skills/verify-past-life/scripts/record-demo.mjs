#!/usr/bin/env node
// record-demo.mjs — open 전생 체험관 in a separate visible Chrome window, drive the main journey like a user,
// record it with Chrome's screencast, and edit it into a subtitled 9:16 how-to video (silent mp4).
// Needs Node >= 22, Google Chrome and ffmpeg (no text filters needed: captions are rendered by Chrome).
//
//   node record-demo.mjs [--target live|local] [--names "개발팀:이서진,디자이너팀:김하늘,기획팀:박도윤"]
//   node record-demo.mjs --edit .verify-evidence/demo-<run-id>      # redo only the edit from a saved recording
//
// Output: .verify-evidence/demo-<run-id>/전생체험관_사용법.mp4 (+ raw frames, caption PNGs, segments, shots.json)

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launchChrome, teardownChrome, startServer, sleep, EVIDENCE_ROOT, LIVE_URL } from './verify.mjs';

const W = 1080, VIDEO_H = 1920, APP_H = 1680, STRIP_H = VIDEO_H - APP_H;   // app on top, subtitle strip below
const CSS_W = 432, CSS_H = APP_H / 2.5;                                    // 432×672 css px at 2.5x → 1080×1680
const FPS = 30;
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const NAMES = flag('names', '개발팀:이서진,디자이너팀:김하늘,기획팀:박도윤').split(',').map(s => { const [team, name] = s.split(':'); return { team, name }; });

/* The storyboard: one entry per shot. The video is cut from these, in order. */
const SHOTS = [
  { id: 'form', caption: '팀명과 성명을 적어요', sub: '두 명부터 시작할 수 있어요', speed: 1.6 },
  { id: 'add', caption: '＋ 한 명 더', sub: '최대 여덟 명까지 함께해요', speed: 1.5 },
  { id: 'go', caption: '전생 체험하기를 누르면', sub: '빛이 기억 속으로 빨려 들어가요', speed: 1 },
  { id: 'card', caption: '우리의 전생 한 폭이 나타나요', sub: '모두의 이름이 노란색으로 이야기에 들어가요', speed: 1 },
  { id: 'again', caption: '다른 전생도 체험해 보세요', sub: '누를 때마다 새 이야기와 새 그림이 나와요', speed: 1.35 },
  { id: 'share', caption: '링크 · 이미지 · 텍스트로 나눠요', sub: '링크를 받은 사람도 같은 그림을 그대로 봐요', speed: 1 }
];

const run = new Date().toISOString().replace(/[:.]/g, '-');
const REEDIT = flag('edit', '');                                   // --edit <demo dir>: redo only the edit from a saved recording
const OUT = REEDIT ? path.resolve(REEDIT) : path.join(EVIDENCE_ROOT, `demo-${run}`);
const FRAMES = path.join(OUT, 'frames'), SEG = path.join(OUT, 'segments'), CAPS = path.join(OUT, 'captions');
[FRAMES, SEG, CAPS].forEach(d => fs.mkdirSync(d, { recursive: true }));
const ff = args => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

/* ---------------- a user-like driver with a visible pointer ---------------- */
function driver(page) {
  const evaluate = async expr => { const r = await page.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const waitFor = async (expr, label, timeout = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { if (await evaluate(expr)) return; } catch { } await sleep(80); } throw new Error('timed out: ' + label); };
  // demo-only pointer drawn into the page so viewers can follow the clicks
  const pointer = () => evaluate(`(() => { if (document.getElementById('__p')) return;
    const p = document.createElement('div'); p.id = '__p';
    p.style.cssText = 'position:fixed;left:${CSS_W / 2}px;top:${CSS_H + 40}px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(255,255,255,.9);border:3px solid #a594ff;box-shadow:0 0 16px rgba(165,148,255,.95);z-index:99999;pointer-events:none;transition:left .5s ease,top .5s ease,opacity .3s';
    document.body.appendChild(p);
    const st = document.createElement('style'); st.textContent = '@keyframes __r{from{transform:scale(.3);opacity:.9}to{transform:scale(2.6);opacity:0}}'; document.head.appendChild(st); })()`);
  const showPointer = on => evaluate(`document.getElementById('__p') && (document.getElementById('__p').style.opacity = ${on ? 1 : 0})`);
  const center = sel => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.top, bottom: r.bottom }; })()`);
  const scrollBy = async (dy, ms = 900) => { const steps = Math.max(1, Math.round(ms / 25)); for (let i = 0; i < steps; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: CSS_W / 2, y: CSS_H / 2, deltaX: 0, deltaY: dy / steps }); await sleep(25); } await sleep(150); };
  const reveal = async sel => { const c = await center(sel); if (!c) throw new Error('no element ' + sel); if (c.top < 70 || c.bottom > CSS_H - 40) { await scrollBy(c.y - CSS_H * 0.55, 700); } };
  const click = async sel => {
    await reveal(sel); const c = await center(sel);
    await showPointer(true);
    await evaluate(`(() => { const p = document.getElementById('__p'); p.style.left = '${c.x}px'; p.style.top = '${c.y}px'; })()`); await sleep(560);
    await evaluate(`(() => { const r = document.createElement('div'); r.style.cssText = 'position:fixed;left:${c.x - 18}px;top:${c.y - 18}px;width:36px;height:36px;border-radius:50%;border:3px solid #ffd84a;z-index:99998;pointer-events:none;animation:__r .5s ease-out forwards'; document.body.appendChild(r); setTimeout(() => r.remove(), 600); })()`);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: c.x, y: c.y, button: 'left', clickCount: 1 });
    await sleep(250);
  };
  const type = async (sel, text) => { await click(sel); for (const ch of text) { await page.send('Input.insertText', { text: ch }); await sleep(110); } await sleep(200); };
  const vortexOn = `getComputedStyle(document.querySelector('#vortex')).display !== 'none'`;
  return { evaluate, waitFor, pointer, showPointer, click, type, scrollBy, reveal, vortexOn };
}

/* ---------------- render caption strips and title/end cards with Chrome ---------------- */
const FONT = `<link href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@700&family=Noto+Sans+KR:wght@500;700&display=swap" rel="stylesheet">`;
const captionHtml = (i, s) => `<!DOCTYPE html><html><head><meta charset="utf-8">${FONT}<style>
  html,body{margin:0;width:${W}px;height:${STRIP_H}px;background:#120d22;overflow:hidden}
  .s{height:100%;display:flex;align-items:center;gap:30px;padding:0 56px;border-top:3px solid #a594ff;box-sizing:border-box}
  .n{flex:none;width:84px;height:84px;border-radius:50%;background:#a594ff;color:#120d22;font:700 46px/84px "Noto Sans KR";text-align:center}
  .t{font:700 50px/1.2 "Gowun Batang",serif;color:#fff}.u{font:500 32px/1.35 "Noto Sans KR",sans-serif;color:#c9bcff;margin-top:8px}
</style></head><body><div class="s"><div class="n">${i + 1}</div><div><div class="t">${s.caption}</div><div class="u">${s.sub}</div></div></div></body></html>`;
const cardHtml = (big, small, foot) => `<!DOCTYPE html><html><head><meta charset="utf-8">${FONT}<style>
  html,body{margin:0;width:${W}px;height:${VIDEO_H}px;overflow:hidden;background:radial-gradient(ellipse 90% 60% at 50% 30%,#3a2a78 0%,#120d22 62%,#07060f 100%)}
  .w{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 90px;box-sizing:border-box}
  .o{width:190px;height:190px;border-radius:50%;background:radial-gradient(circle at 50% 45%,#fff6d8 0%,#b9a6ff 40%,rgba(165,148,255,0) 72%);margin-bottom:56px}
  h1{font:700 110px/1.15 "Gowun Batang",serif;color:#fff;margin:0}p{font:500 46px/1.5 "Noto Sans KR",sans-serif;color:#d9ceff;margin:36px 0 0}
  .f{font:700 50px/1.4 "Noto Sans KR",sans-serif;color:#ffd84a;margin-top:80px}
</style></head><body><div class="w"><div class="o"></div><h1>${big}</h1><p>${small}</p>${foot ? `<div class="f">${foot}</div>` : ''}</div></body></html>`;

async function renderPng(page, html, w, h, file) {
  await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const { frameTree } = await page.send('Page.getFrameTree');
  await page.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
  await sleep(300); await page.send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true }); await sleep(200);
  const r = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}

/* ---------------- record ---------------- */
async function record() {
  const target = flag('target', 'live');
  let server, chrome; const frames = [], marks = [];
  try {
    let url = LIVE_URL;
    if (target === 'local') { server = await startServer(); url = `http://127.0.0.1:${server.address().port}/`; }
    chrome = await launchChrome(`demo-${run}`, { headed: true, windowSize: '480,820' });
    const { page, browser } = chrome;
    // keep the demo off the user's machine: the image download lands in the run folder, clipboard writes go nowhere
    await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'if (navigator.clipboard) navigator.clipboard.writeText = async () => {};' });
    await page.send('Page.enable'); await page.send('Runtime.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width: CSS_W, height: CSS_H, deviceScaleFactor: 2.5, mobile: false });
    await page.send('Page.bringToFront');
    await page.send('Page.navigate', { url });
    const d = driver(page);
    await d.waitFor(`document.readyState === 'complete' && !!document.querySelector('#go') && document.fonts.status === 'loaded'`, 'app loaded');
    await sleep(800); await d.pointer();

    page.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const f = path.join(FRAMES, `f${String(frames.length).padStart(5, '0')}.jpg`);
      fs.writeFileSync(f, Buffer.from(data, 'base64')); frames.push({ t: metadata.timestamp, f });
      page.send('Page.screencastFrameAck', { sessionId }).catch(() => { });
    });
    await page.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: APP_H, everyNthFrame: 1 });
    await sleep(600);

    const shot = async (id, body) => { const start = Date.now() / 1000; await body(); marks.push({ id, start, end: Date.now() / 1000 }); };
    await shot('form', async () => {
      await sleep(500);
      for (let i = 0; i < 2; i++) { await d.type(`input[aria-label="${i + 1}번째 팀명"]`, NAMES[i].team); await d.type(`input[aria-label="${i + 1}번째 성명"]`, NAMES[i].name); }
      await sleep(700);
    });
    await shot('add', async () => {
      for (let i = 2; i < NAMES.length; i++) { await d.click('#addRow'); await sleep(300); await d.type(`input[aria-label="${i + 1}번째 팀명"]`, NAMES[i].team); await d.type(`input[aria-label="${i + 1}번째 성명"]`, NAMES[i].name); }
      await sleep(700);
    });
    await shot('go', async () => {
      await d.click('#go'); await d.showPointer(false);
      await d.waitFor(d.vortexOn, 'vortex starts', 4000);
      await d.waitFor(`!(${d.vortexOn}) && !!document.querySelector('#card')`, 'card appears', 25000);
    });
    await shot('card', async () => {
      await sleep(2600);                                         // reveal + look at the painting
      await d.scrollBy(380, 1300); await sleep(3600);            // quote and story
      await d.scrollBy(330, 1100); await sleep(2400);            // cast
    });
    await shot('again', async () => {
      await d.click('#again'); await d.showPointer(false);
      await d.waitFor(d.vortexOn, 'vortex starts again', 4000);
      await d.waitFor(`!(${d.vortexOn})`, 'new card', 25000);
      await sleep(3800);
    });
    await shot('share', async () => {
      await d.reveal('#copyLink'); await sleep(400);
      await d.click('#copyLink'); await sleep(2200);
      await d.click('#saveImg'); await sleep(2200);
      await d.click('#copyText'); await sleep(2400);
    });
    await page.send('Page.stopScreencast'); await sleep(300);

    // title/end cards and caption strips, rendered in the same (now idle) window
    for (const [i, s] of SHOTS.entries()) await renderPng(page, captionHtml(i, s), W, STRIP_H, path.join(CAPS, `${s.id}.png`));
    await renderPng(page, cardHtml('전생 체험관', '함께 일하는 우리,<br>전생에선 어떤 사이였을까요?'), W, VIDEO_H, path.join(CAPS, 'title.png'));
    await renderPng(page, cardHtml('지금 체험해 보세요', '팀명과 성명만 있으면 돼요', 'past-life-coworkers.vercel.app'), W, VIDEO_H, path.join(CAPS, 'end.png'));
  } finally { teardownChrome(chrome); server?.close(); }
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify({ marks, frames: frames.map(f => ({ t: f.t, f: path.basename(f.f) })) }));
  return { frames, marks };
}

/* ---------------- edit ---------------- */
function edit({ frames, marks }) {
  const segs = [];
  const fadeV = d => `fade=t=in:st=0:d=0.3,fade=t=out:st=${(d - 0.3).toFixed(3)}:d=0.3`;
  const still = (png, secs, name) => {
    const out = path.join(SEG, name);
    ff(['-loop', '1', '-t', String(secs), '-i', png, '-vf', `fps=${FPS},format=yuv420p,${fadeV(secs)}`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', out]);
    segs.push(out);
  };
  still(path.join(CAPS, 'title.png'), 3, '00-title.mp4');
  const report = [];
  for (const [k, s] of SHOTS.entries()) {
    const m = marks.find(x => x.id === s.id); if (!m) continue;
    // frames inside the shot, led by the last frame before it (the screencast only sends a frame when something changes)
    const inside = frames.filter(f => f.t >= m.start && f.t <= m.end);
    const before = frames.filter(f => f.t < m.start).pop();
    const list = before ? [{ ...before, t: m.start }, ...inside] : inside;
    if (!list.length) continue;
    // real frame intervals: Chrome sends up to ~100 frames/s and fps= resamples to 30
    let txt = '', total = 0;
    list.forEach((f, i) => { const next = i + 1 < list.length ? list[i + 1].t : m.end; const dur = Math.max(0.001, (next - f.t) / s.speed); total += dur; txt += `file '${f.f}'\nduration ${dur.toFixed(4)}\n`; });
    txt += `file '${list[list.length - 1].f}'\n`;
    const listFile = path.join(SEG, `${s.id}.txt`); fs.writeFileSync(listFile, txt);
    const out = path.join(SEG, `${String(k + 1).padStart(2, '0')}-${s.id}.mp4`);
    ff(['-f', 'concat', '-safe', '0', '-i', listFile, '-loop', '1', '-i', path.join(CAPS, `${s.id}.png`), '-filter_complex',
      `[0:v]fps=${FPS},scale=${W}:${APP_H}:force_original_aspect_ratio=decrease,pad=${W}:${VIDEO_H}:(ow-iw)/2:0:color=0x120d22[a];[a][1:v]overlay=0:${APP_H}:shortest=1,format=yuv420p,${fadeV(total)}[v]`,
      '-map', '[v]', '-t', total.toFixed(3), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', out]);
    segs.push(out);
    report.push({ shot: s.id, seconds: +total.toFixed(2), frames: list.length, speed: s.speed });
  }
  still(path.join(CAPS, 'end.png'), 4, '99-end.mp4');
  const concat = path.join(SEG, 'all.txt'); fs.writeFileSync(concat, segs.map(f => `file '${f}'`).join('\n') + '\n');
  const final = path.join(OUT, '전생체험관_사용법.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', concat, '-c', 'copy', '-movflags', '+faststart', final]);
  return { final, report };
}

const rec = REEDIT
  ? (j => ({ marks: j.marks, frames: j.frames.map(f => ({ t: f.t, f: path.join(FRAMES, f.f) })) }))(JSON.parse(fs.readFileSync(path.join(OUT, 'shots.json'), 'utf8')))
  : await record();
console.log(`recorded ${rec.frames.length} frames over ${rec.marks.length} shots`);
const { final, report } = edit(rec);
const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=width,height,r_frame_rate', '-of', 'json', final]).toString();
const info = JSON.parse(probe);
console.table(report);
console.log(`video: ${final}\n${info.streams[0].width}×${info.streams[0].height} · ${(+info.format.duration).toFixed(1)}s · ${(fs.statSync(final).size / 1e6).toFixed(1)} MB`);
