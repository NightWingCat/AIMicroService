# 링크 공유

링크 공유 puts a URL on the clipboard whose `#r=` fragment holds the whole result. Opening it shows the same card (same title, quote, story, cast, painting composition and background version) with a note that someone shared it, and prefills the names.

## Sub-features

- `share-copy` the link lands on the clipboard (desktop) or the system share sheet (touch devices).
- `share-open` opening the link shows the same card and the shared note.
- `share-prefill` the form rows are filled with the shared names.

## How to get to it (user POV)

- Choose `링크 공유` under a card, then open the copied link.

## Driving it with verify.mjs

Preconditions:

- `doctor` is all ✅. The helper grants clipboard permission to its own Chrome.

- **Run.** `node .claude/skills/verify-past-life/scripts/verify.mjs run share`.
- **Copy.** After the card, the helper clicks `#copyLink` and reads the clipboard; `shared-url.txt` keeps the URL.
- **Open.** It loads that URL in a fresh navigation (same origin as the run) and captures `04-shared.png`.
- **Proof.** `summary.md` checks the `#r=` link, the `공유한` note, and identical title/quote/story/cast.

## Gotchas

- On touch devices the button opens the share sheet instead of copying; the helper runs a desktop viewport.
- A link copied from a local run points at `127.0.0.1:<port>`, which dies with the run; the helper rewrites it to the current run's origin. Links from the live site are permanent.
- The fragment is compressed (`z` prefix) when the browser supports CompressionStream; older browsers get an uncompressed `u` link — both must open.
