# 이미지 저장

이미지 저장 downloads a single 1080 px-wide PNG of the card: framed painting with name labels, plaque, quote, story with yellow names, tag and cast with portraits.

## Sub-features

- `img-download` a `전생체험_<title>.png` file is downloaded (touch devices may get the share sheet instead).
- `img-content` the PNG is 1080 px wide and taller than 1200 px.

## How to get to it (user POV)

- Choose `이미지 저장` under a card.

## Driving it with verify.mjs

Preconditions:

- `doctor` is all ✅.

- **Run.** `node .claude/skills/verify-past-life/scripts/verify.mjs run save-image`.
- **Download.** After the card, the helper sets Chrome's download folder to the evidence folder and clicks `#saveImg`.
- **Proof.** `summary.md` names the downloaded file and its size from the PNG header (e.g. `1080×1713`); open the PNG to eyeball names, portraits and yellow highlighting.

## Gotchas

- Any SVG in the painting that is not valid XML makes the export fail silently with the toast `이미지를 만들지 못했어요` (seen before with a duplicated `stroke` attribute). If this journey fails, check the toast and validate the painting SVG.
- Handwritten labels need the `Nanum Pen Script` web font; offline the labels fall back to a system font.
