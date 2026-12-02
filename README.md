# זרוקלי · ZROKLI

**אין לך מושג? זרוק מספר.**

▶ **Play: https://zrokli.vercel.app**

A Hebrew-first, mobile-first numerical estimation game. A question appears, you throw a number,
and an animated logarithmic bar shows exactly how far off you were — ×2 too high, ÷37 too low, or בול!

- **זרוק חופשי** – unlimited survival: stay within ×10 of the answer to keep your streak. Difficulty ramps (3 easy → 5 medium → hard).
- **הזריקה היומית** – 5 identical questions for everyone, scored 0–100 each on a log scale (max 500). Resets at midnight Asia/Jerusalem.
- **זרוק על חבר** – asynchronous friend challenges: same 5 questions, server-signed scores in the link.
- **ללא רחמים** (×2 tolerance), **זרוק הזוי** (absurd only), **זרוק ישראלי** (Israel only), **זרוק במסיבה** (local pass-and-play).
- Spoiler-free sharing (WhatsApp, native share sheet, clipboard), local stats, 18 achievements, light/dark, sound (off by default), reduced-motion support.
- Fully playable with number keys + Enter. No accounts, no tracking, no paid services.

## Scoring

```
ratio  = guess / answer
factor = max(ratio, 1/ratio)
marker position on the bar = log10(ratio)   (left = too low, right = too high; the bar is always LTR)
```

| factor | verdict | survives | daily points |
|---|---|---|---|
| ≤ 1.02 | בול! | ✓ | 100 |
| ≤ 1.1 | פגיעה ישירה! | ✓ | 98–99 |
| ≤ 2 | כמעט בול! | ✓ (hardcore limit) | 85–97 |
| ≤ 10 | עדיין במשחק! | ✓ | 50–84 |
| > 10 | עפת מהמשחק! | ✗ | 0–49 (0 at ×100) |

Daily score = `round(100 × (1 − log10(factor) / 2))`, clamped to 0–100; ≤ ×1.02 is always 100.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Vitest. Vercel-compatible, no database.

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # unit tests (parser, scoring boundaries, timezone, storage, tokens, bank)
npm run build        # builds the question bank, then next build
```

Environment variables:

| name | purpose |
|---|---|
| `ZROKLI_SECRET` | **Required in production.** HMAC key (≥16 chars) for run/result tokens. Without it a public dev key is used and scores in challenge links could be forged. |
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for metadata/sitemap (defaults to the Vercel production URL or `https://zrokli.vercel.app`). |
| `NEXT_PUBLIC_REPO_URL` | Where "הצע שאלה" opens a pre-filled GitHub issue. |

## Architecture

```
content/questions/<category>.json   authored questions (source of truth)
content/batches/*.txt               compact authoring batches (imported into the JSON files)
content/verification.json           per-question source-verification results (generated)
content/daily-schedule.json         frozen daily schedule (past days never change)
content/COVERAGE.md                 coverage report (generated)
src/generated/bank.json             published + verified questions only (generated at build)
src/server/                         server-only: bank access, HMAC tokens, run logic
src/app/api/                        free/next, free/reveal, run/start, run/answer
src/lib/                            shared pure logic: parser, scoring, formatting, calendar, storage
src/components/                     UI (LogBar is the flagship reveal)
```

**Answers never reach the client before a guess.** Question payloads contain only id, text, unit,
category and difficulty; the answer, explanation and sources come back from `/api/free/reveal` or
`/api/run/answer` after a valid guess.

**Daily & challenge integrity.** Runs use stateless HMAC-signed tokens that record the guesses made so far.
Each answer advances the token; the final score is computed on the server from the token and signed.
A challenge link carries the set of question ids plus the challenger's signed result, so the score can't be
edited. Limitation: with no database, a determined player can open a second browser to peek at answers
before playing "for real". Scores are for fun between friends, not prizes.

**Local storage** is versioned (`zrokli:v1`), validated on every load, and backed up if corrupt.
A revealed-but-unacknowledged free-mode question survives reloads, so refreshing can't skip a loss.

## Question pipeline

Every question has an id, Hebrew text, numeric answer, unit, category, difficulty (1–3), a short explanation,
`kind` (`fact` = documented figure, `estimate` = calculated, with explicit `calculation` and `assumptions`),
optional reference `year`, and one or more sources with **evidence snippets**.

```bash
npm run questions:batch content/batches/foo.txt   # compact format → import as "reviewed"
npm run questions:validate                        # schema, Hebrew quality, numeric sanity, duplicate/similarity detection
npm run questions:verify [ids|category|pending]   # fetch every source, require each evidence snippet to appear in it
npm run questions:report                          # writes content/COVERAGE.md
npm run questions:import file.json                # batch/community import as drafts
npm run questions:peek <url> <regex>              # authoring helper: find the exact wording in a source
```

Statuses: `draft` → `reviewed` → `published` (automatic, only when every source loads and every evidence
snippet is found) → back to `reviewed` if a later check fails. Editing an answer or source invalidates the
previous verification. The build ships only published + verified questions.

**What "verified" means here:** a script downloaded each cited page and confirmed that the quoted figure the
answer is based on appears in it. It confirms the number came from the source. It is not an independent
fact-check of the source itself. Most sources are Wikipedia articles, which cite primary data (statistics
offices, scientific papers, official records). Questions are AI-assisted drafts and enter the game only after
that check passes.

Community submissions: `/submit` builds a pre-filled GitHub issue (label `question-submission`) with
importable JSON. Moderators import it as a draft, add evidence, and verify it like any other question.

## Question bank status

See [`content/COVERAGE.md`](content/COVERAGE.md) for live counts, the editorial mix and verification depth.

- **v1.0.0:** 507 live questions.
- **v1.1 (in review):** every existing question went through a Hebrew editorial review (rewritten in short,
  natural Israeli Hebrew; boring, textbook and template-clone questions retired). The bank now leans on
  absurd hypotheticals: real, sourced inputs, written assumptions and a reproducible calculation
  (schnitzels to the Moon, a snail crawling Route 90, the world's gold in Olympic pools).
- Each question carries an internal editorial `style` (`absurd` / `surprising` / `everyday` / `other`).
  The target mix is 50/25/15/10. Categories stay internal: players never pick them.
- **v1.1 (in review): 1,009 live questions** — absurd 41%, surprising 35%, everyday 14%, other 10%.
  Long-term goal: 2,000, moving the mix toward 50% absurd.
- Free play favours absurd questions, always opens a run with one, and keeps recurring comparison
  objects (Moon, Kinneret, pools…) apart (`src/lib/anchors.ts`, `pickNext` in `src/server/bank.ts`).

Batch authoring tags (see `scripts/batch.ts`): `s <style>` sets the editorial style, `m <note>` records a
`manualCheck` for values a human confirmed in the source (for example a unit conversion), and `h` / `c` hold
the assumptions and calculation steps that the reveal screen shows.

## Testing

```bash
npm test                       # 89 unit tests
npm run build && npm start &   # then:
npm run test:e2e               # Playwright: gameplay, every scoring boundary, daily restore, challenges,
                               # tamper rejection, spoiler-free sharing, mobile overflow, axe WCAG 2 AA,
                               # randomness/streak rules, absurd openers, anchor spacing, toast overlap,
                               # audio (gesture-only context, music, mute) and accuracy-bar direction
BASE_URL=https://zrokli.vercel.app npm run test:e2e   # same suite against production
```

## Brand assets

`node scripts/generate-assets.mjs` re-renders the Open Graph images and PNG icons with headless Chromium.

## Deploy

Vercel: import the repo, set `ZROKLI_SECRET` (and optionally `NEXT_PUBLIC_SITE_URL`), deploy.
The build runs `questions:build` (no network needed) and then `next build`.
