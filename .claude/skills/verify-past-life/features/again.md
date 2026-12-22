# 다른 전생도 체험하기

After a card appears, the user can press 다른 전생도 체험하기 to replay the vortex and get a different past life for the same people.

## Sub-features

- `again-reroll` vortex replays and a new card replaces the old one.
- `again-different` the new card's title differs from the previous one.
- `again-names` everyone is still in the story and cast.

## How to get to it (user POV)

- Choose `↻ 다른 전생도 체험하기` under a card.
- Press `전생 체험하기` again with the same names.

## Driving it with verify.mjs

Preconditions:

- `doctor` is all ✅.

- **Run.** `node .claude/skills/verify-past-life/scripts/verify.mjs run again`.
- **First card.** Same steps as `experience` (`01`–`03` screenshots).
- **Reroll.** The helper clicks `#again`, waits for `#vortex` to show and hide, then captures `04-again.png`.
- **Proof.** `summary.md` shows `first title → second title` and the name checks for the second card.

## Gotchas

- Only the immediately previous title is avoided; titles can repeat over many rerolls — that is expected.
- Pressing `전생 체험하기` instead of the button counts as a reroll only when the names are unchanged.
