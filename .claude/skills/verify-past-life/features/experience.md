# 전생 체험하기

A user lists 2–8 people as 팀명 + 성명, presses 전생 체험하기, sees a light-vortex animation, and gets one card: a doodle painting in a gold frame with handwritten name labels, a plaque (title · era), a quote, a short story that names every person in yellow, a relationship tag and a cast list with each person's past-life role and team trait.

## Sub-features

- `exp-form` two rows by default, more via ＋ 한 명 더 up to 8.
- `exp-vortex` full-screen light vortex with whisper lines before the reveal.
- `exp-card` painting, plaque, quote, story, tag, cast.
- `exp-names` every entered name appears in the story in yellow and in the cast list.
- `exp-enter` pressing Enter in any field starts it like the button.

## How to get to it (user POV)

- Fill the rows on the main page and choose `전생 체험하기`.
- Press Enter inside any 팀명 / 성명 field.

## Driving it with verify.mjs

Preconditions:

- `doctor` is all ✅.

- **Run.** `node .claude/skills/verify-past-life/scripts/verify.mjs run experience` (add `--names "팀:이름,..."` for 3–8 people, `--target live` for production).
- **Form.** The helper types each 팀명/성명 via `input[aria-label="N번째 …"]`, adding rows with `#addRow`. `01-form.png` shows the filled rows.
- **Vortex.** It clicks `#go`; `#vortex` becomes visible. `02-vortex.png` shows the swirl.
- **Card.** After `#vortex` is hidden and `#card` exists (plus the 1.4 s reveal), `03-card.png` captures the card.
- **Proof.** `summary.md` checks: painting present; title and quote present; every name in `.desc .nm`; cast lists everyone; no page errors.

## Gotchas

- The reveal fades in from blur for ~1.4 s; a screenshot taken right when `#card` appears looks blurred.
- Team names are optional; a missing team shows as `소속 미정`.
- Story and painting are random each press; never assert a sentence, pose or background.
- Fonts come from Google Fonts; offline runs fall back to system fonts (looks different, still valid).
