# 텍스트 복사

텍스트 복사 puts the card as plain text on the clipboard: title and era, quote, story, tag, cast lines, and the service link.

## Sub-features

- `copy-text` clipboard text contains the title and every entered name.

## How to get to it (user POV)

- Choose `텍스트 복사` under a card.

## Driving it with verify.mjs

Preconditions:

- `doctor` is all ✅.

- **Run.** `node .claude/skills/verify-past-life/scripts/verify.mjs run copy-text`.
- **Copy.** After the card, the helper clicks `#copyText` and reads the clipboard into `copied.txt`.
- **Proof.** `summary.md` checks the title and all names in the copied text.

## Gotchas

- If the Clipboard API is refused the page falls back to `execCommand('copy')`; the toast still says it copied, so always read the clipboard back.
