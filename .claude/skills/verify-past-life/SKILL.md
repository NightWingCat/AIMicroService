---
name: verify-past-life
description: Drive 전생 체험관 (this repo's single-page web app, index.html, deployed at past-life-coworkers.vercel.app) in headless Chrome the way a user does and keep screenshot/PNG/clipboard evidence. Use after any change to index.html, before a deploy, or whenever you need proof that entering names → 전생 체험하기 → the painting card, reroll, share link, image save, text copy or input validation still work, locally or on the live site.
---

# verify-past-life

전생 체험관 is one static file, `index.html`, with no build step and no backend. A user types 팀명 + 성명 for 2–8 people, presses **전생 체험하기**, watches a light-vortex animation (~4–5 s), and gets a card: a doodle painting in a gold frame, a plaque (title · era), a quote, a 3–6 sentence story with every name highlighted in yellow, a relationship tag, and a cast list. Buttons under the card: 다른 전생도 체험하기, 이미지 저장, 링크 공유, 텍스트 복사. An optional OpenAI key (collapsed `✦ OpenAI 키로 더 생생하게`) switches story writing to the OpenAI API.

Everything below runs through one helper, `scripts/verify.mjs` (Node ≥ 22, no npm install). It starts its own static server and its own headless Chrome per run, so runs never touch the user's browser and can run side by side.

## Launch

There is nothing to keep alive. Each `run` does the whole lifecycle itself:

1. serves the repo root on `127.0.0.1:<free port>` (no-store), or uses `https://past-life-coworkers.vercel.app/` with `--target live`;
2. launches Chrome `--headless=new` with a fresh temp profile and a debugging port;
3. waits until the page is **usable**: `document.readyState === 'complete'` and the `#go` button exists;
4. drives the journey, writes evidence, then stops the Chrome it started and the server.

```bash
node .claude/skills/verify-past-life/scripts/verify.mjs run experience            # one journey, local file
node .claude/skills/verify-past-life/scripts/verify.mjs run all                   # every mapped journey
node .claude/skills/verify-past-life/scripts/verify.mjs run share --target live   # against production
node .claude/skills/verify-past-life/scripts/verify.mjs run experience --names "인사팀:정예린,QA팀:최민준,마케팅팀:이서진,CS팀:한지우"
```

Run from the repo root (paths above are relative to it; the script itself resolves the repo from its own location, so any cwd works). Exit code 0 = every check passed. Default names: `개발팀:전수용,디자이너팀:김하늘,기획팀:박도윤`. Chrome path override: `CHROME_PATH=...`.

## Doctor

Run first, and whenever anything looks off. Read-only.

```bash
node .claude/skills/verify-past-life/scripts/verify.mjs doctor          # Node, Chrome, index.html identity + git rev, leftover runs
node .claude/skills/verify-past-life/scripts/verify.mjs doctor --live   # + live site: 200, Cache-Control no-store, live index.html == local
```

`live index.html differs from local` means the deploy is behind (or ahead of) the checkout — verify locally, or deploy first, before claiming the live site has a change.

## Drive

The helper drives with real input events, not DOM setters: `Input.dispatchMouseEvent` on the element's on-screen center and `Input.insertText` for typing (Korean included). Stable handles it uses:

| What | Handle |
| --- | --- |
| row N team / name | `input[aria-label="N번째 팀명"]`, `input[aria-label="N번째 성명"]` |
| add a row | `#addRow` (“＋ 한 명 더”, disabled at 8) |
| start | `#go` (“전생 체험하기”) · error text in `#error` |
| animation | `#vortex` — computed `display` is not `none` while it runs |
| result card | `#card`; title `.plaque b`; era `.plaque span`; `.quote`; `.desc`; yellow names `.desc .nm`; `.tag`; cast names `.cast .who b`; painting `#card .canvas-wrap svg`; handwritten labels `#card .scrawl` |
| actions | `#again`, `#saveImg`, `#copyLink`, `#copyText`; shared-link notice `#result .note` |

Journeys (`run <name>`; recipes in `features/`): `experience`, `again`, `share`, `save-image`, `copy-text`, `validation`, or `all`. A new journey goes in the `JOURNEYS` object in `scripts/verify.mjs` plus a feature file.

## Evidence

Every journey writes `.verify-evidence/<run-id>-<feature>/` at the repo root (gitignored, never deployed):

- `01-form.png` filled form → `02-vortex.png` mid-animation → `03-card.png` the card (element screenshot), plus journey files (`04-again.png`, `04-shared.png` + `shared-url.txt`, the downloaded `전생체험_*.png`, `copied.txt`, `0N-validation.png`);
- `summary.md` — PASS/FAIL, target URL, git rev, names, each check with the observed value;
- `observed.json` — the card text as read from the page.

Proof standards:

- Go through the real user path (type, click). Do not call `generateBuiltin`, set `state`, or read internal variables as proof; `observed.json` is read from visible DOM text.
- Capture the action and the result: form before, animation during, card after.
- Check side effects, not only the screen: the share link is read back from the clipboard and reopened; the image is a real downloaded file whose PNG header says 1080 px wide.
- Story content is random. Assert structure (every entered name is in `.desc .nm`, cast lists everyone, a different title after reroll), never a specific story text.
- `page errors` must be empty; any console error or uncaught exception fails the journey.

## Cleanup

`run` cleans up after itself (also on Ctrl-C): it kills only the Chrome PID it spawned and deletes that temp profile. If a run was killed hard, records stay in `.verify-evidence/.pids/`; then:

```bash
node .claude/skills/verify-past-life/scripts/verify.mjs cleanup
```

It kills a recorded PID only if that process's command line still contains the recorded profile path — never by process name — and never deletes evidence. To discard old proof, remove `.verify-evidence/<run-id>-*` folders by hand.

## Helpers

- `scripts/verify.mjs` — executable; usage above, or run it with no arguments for the usage line.
- `scripts/record-demo.mjs` — records the main journey in a separate, visible Chrome window (own profile) and edits it into a silent 9:16 how-to video with a numbered subtitle strip, a title screen and an end screen. Needs ffmpeg. Clipboard writes and the image download stay inside the run, so the user's clipboard and Downloads are untouched.

  ```bash
  node .claude/skills/verify-past-life/scripts/record-demo.mjs                     # live site, ~50 s video
  node .claude/skills/verify-past-life/scripts/record-demo.mjs --target local
  node .claude/skills/verify-past-life/scripts/record-demo.mjs --edit .verify-evidence/demo-<run-id>   # redo only the edit
  ```

  Output: `.verify-evidence/demo-<run-id>/전생체험관_사용법.mp4`, next to the raw frames, caption PNGs, segments and `shots.json` (shot marks and frame times). The storyboard is the `SHOTS` array at the top of the script: caption, subline and playback speed per shot. Chrome's screencast sends up to ~100 frames/s only when something changes; durations come from real frame times, so never clamp them to the output frame rate (that stretched an early render to 3x).
