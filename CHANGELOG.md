# Changelog

## 1.1.0 — unreleased (in review)

Product direction: ZROKLI is a chaotic, funny estimation game, not a trivia quiz.

### Gameplay
- **True randomness.** Free play draws from the whole published pool with a soft difficulty bias, a recent-questions buffer and category down-weighting. Root causes fixed: the first three questions came from the easy-only sub-pool (~25% of the bank), so independent sessions collided; and a refresh restored the pending question. API routes are now `force-dynamic`.
- **Refresh rules.** Every visit/refresh draws a new question. A revealed loss stays lost; an unanswered question abandoned mid-streak forfeits the streak (best streak is kept). Daily and friend challenges stay deterministic.
- **No category navigation.** Category tabs, labels and the absurd/Israel modes are gone from the UI (old URLs redirect home). Daily, friend, party and hardcore live in one small menu.
- **Directional accuracy bar** (fill only between answer and guess, centre celebration for exact hits, multi-marker support).
- **Faster flow:** reveal sweep 0.7–1.25 s (was up to 2 s); toasts queue one at a time over the header.

### Audio
- Original generative background music (seamless loop, varied sections, reveal tension, ducking under effects), expanded synthesized effects, separate persisted music/effects volumes and mute.

### Content
- Full Hebrew editorial review of every question, explanation, reaction and UI string; boring/textbook/template-clone questions retired.
- New absurd hypotheticals with sourced inputs, explicit assumptions and reproducible calculations.
- Editorial style per question (absurd / surprising / everyday / other) with a coverage report against the 50/25/15/10 target.
- Verification v2: evidence context checks (value, unit, calculation, year), semantic duplicate detection, `manualCheck` notes for human-verified values.

## 1.0.0 — 2026-12-01

First public release.

- Core loop: auto-focused numeric input with Hebrew number parsing (2.5 מיליון, 12k, 3×10^6, simple arithmetic), Enter to throw, Enter to advance.
- Flagship animated logarithmic reveal bar (always LTR, answer centred, ÷10…×10 thresholds, smooth expansion for extreme guesses).
- Modes: זרוק חופשי, הזריקה היומית, זרוק על חבר, ללא רחמים, זרוק הזוי, זרוק ישראלי, זרוק במסיבה.
- Server-side answers; HMAC-signed daily/challenge runs and results.
- Spoiler-free sharing (WhatsApp, native share, clipboard), local stats, 18 achievements, light/dark, optional sound, reduced motion.
- Question pipeline with evidence-matched source verification; 507 verified questions.
