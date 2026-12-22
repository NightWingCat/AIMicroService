# 전생 체험관 verification map

The maintained source for verifying what a user can do in 전생 체험관. Read this index, then drive the matching feature file with `scripts/verify.mjs`.

## Baseline preconditions

- Node ≥ 22 and Google Chrome are installed; `node .claude/skills/verify-past-life/scripts/verify.mjs doctor` is all ✅.
- Local target: the repo's `index.html` as checked out (the helper serves it itself). Live target: `https://past-life-coworkers.vercel.app/`; run `doctor --live` first and note whether live matches local.
- No seed data, accounts or storage are needed. The only optional state is an OpenAI key in the browser's localStorage, which the helper's fresh Chrome profile never has.
- Never drive the user's own Chrome or an instance this run did not start.

## Driving conventions

- Every journey starts from a fresh page load with two empty rows.
- Use the aria-labels `N번째 팀명` / `N번째 성명` and the button ids listed in SKILL.md; never coordinates or tab order.
- Type with real key input and click with real mouse events (the helper does this).
- Wait for observable states (vortex visible, vortex gone and `#card` present), not fixed sleeps alone.

## Proof and skip reporting

- Keep the form, mid-animation and card screenshots plus `summary.md` for every journey.
- Stories are random: assert that every entered name appears in yellow and in the cast, never a specific sentence.
- A side-effect feature (share, image, copy) is proven by the artifact it produces, read back from outside the card.
- Report an unverified entry point by name (e.g. AI mode without a key) instead of counting it as covered by another path.

## Feature entry contract

Each feature file: an H1 and one paragraph of user-visible behavior, then exactly `Sub-features`, `How to get to it (user POV)`, `Driving it with verify.mjs`, `Gotchas`.

## Features

- [전생 체험하기](./experience.md) — names in, vortex, painting card with every name highlighted.
- [다른 전생도 체험하기](./again.md) — reroll gives a different past life for the same people.
- [링크 공유](./share-link.md) — link on the clipboard reopens the same card.
- [이미지 저장](./save-image.md) — one-page 1080 px PNG of the card downloads.
- [텍스트 복사](./copy-text.md) — card as plain text on the clipboard.
- [입력 검사](./validation.md) — fewer than two people, duplicate names, personal info are refused.
- [OpenAI 모드](./ai-mode.md) — optional key; needs a real key, so it is reported as unverified by default.
