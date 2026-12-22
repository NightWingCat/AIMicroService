# 입력 검사

전생 체험하기 refuses input that cannot make a fair result: fewer than two people, the same name twice, or something that looks like personal information (phone, email, resident number). The error shows under the button and the vortex never starts.

## Sub-features

- `val-min` one person → `전생의 인연은 두 사람부터 이어져요…`.
- `val-dup` duplicate names → `같은 성명이 두 번 적혀 있어요.`
- `val-pii` phone/email-like text → `연락처·이메일 같은 개인정보로 보이는 내용은 적을 수 없어요.`
- `val-empty-name` a team without a name → `성명이 비어 있는 줄이 있어요.` (not driven yet).

## How to get to it (user POV)

- Fill rows that break a rule and choose `전생 체험하기`.

## Driving it with verify.mjs

Preconditions:

- `doctor` is all ✅.

- **Run.** `node .claude/skills/verify-past-life/scripts/verify.mjs run validation`.
- **Cases.** For each case the helper reloads, fills the rows, clicks `#go`, reads `#error`, and confirms `#vortex` stayed hidden; `01`–`03-validation.png` show each message.
- **Proof.** `summary.md` lists each case with the exact error text.

## Gotchas

- The error clears as soon as a field changes; read it right after the click.
- Names shorter than 2 characters are allowed but are not highlighted in yellow (by design).
