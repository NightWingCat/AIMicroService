# OpenAI 모드

With an OpenAI API key in the collapsed `✦ OpenAI 키로 더 생생하게` panel, stories are written by the OpenAI chat API in the same card format (all names included); without a key, or if the call fails, the built-in story engine is used and a note explains the fallback.

## Sub-features

- `ai-key` key field, model field (default `gpt-4o-mini`), optional `이 브라우저에만 저장`.
- `ai-story` a result marked `AI 이야기 · <model>` under the card.
- `ai-fallback` a failed call shows `AI 연결에 실패해 내장 이야기로 보여 드려요 (…)` and still shows a built-in card.

## How to get to it (user POV)

- Open `✦ OpenAI 키로 더 생생하게`, paste a key, then press `전생 체험하기`.

## Driving it with verify.mjs

Preconditions:

- A real OpenAI key the user agreed to spend. There is no journey for this yet; without a key this feature is reported as **unverified**, not as passed via the built-in path.

- **Fallback (no spend).** Not automated yet: entering a clearly invalid key such as `sk-invalid` and starting should show the fallback note above the card and a built-in card with every name — add a `ai-fallback` journey to `scripts/verify.mjs` when needed.
- **Real key.** Only with the user's explicit OK: type the key into `#apiKey`, start, and require the `AI 이야기 · <model>` note plus every name in `.desc .nm`.

## Gotchas

- The key is sent from the browser straight to api.openai.com; never put a real key in evidence files or screenshots — crop or skip the panel.
- AI output can miss a name; the page appends `…도 그날 그 자리에 함께 있었다.` to cover it, so the name check still applies.
