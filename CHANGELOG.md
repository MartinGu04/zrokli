# Changelog

## 1.1.0 — unreleased (in review)

Product direction: ZROKLI is a chaotic, funny estimation game, not a trivia quiz.

### Gameplay
- **True randomness.** Free play draws from the whole published pool with a soft difficulty bias, a recent-questions buffer and category down-weighting. Root causes fixed: the first three questions came from the easy-only sub-pool (~25% of the bank), so independent sessions collided; and a refresh restored the pending question. API routes are now `force-dynamic`.
- **Refresh rules.** Every visit/refresh draws a new question. A revealed loss stays lost; an unanswered question abandoned mid-streak forfeits the streak (best streak is kept). Daily and friend challenges stay deterministic.
- **No category navigation.** Category tabs, labels and the absurd/Israel modes are gone from the UI (old URLs redirect home). Daily, friend, party and hardcore live in one small menu.
- **Directional accuracy bar** (fill only between answer and guess, centre celebration for exact hits, multi-marker support).
- **Absurd first.** Free play weights absurd hypotheticals up (1.7×) and plain trivia down (0.6×); every new run, on first visit or after a loss, opens with an absurd question. In a 200-question run absurd questions were 53% of draws (41% of the bank).
- **No repeated anchors.** Recurring comparison objects (Moon, Kinneret, Eiffel, Olympic pools, "all Israelis"…) are tagged; a question that shares one with the last 8 is strongly down-weighted.
- **Faster flow:** reveal sweep 0.7–1.25 s (was up to 2 s).
- **Notifications never cover play.** Achievement, record and audio notices appear one at a time in the logo's slot of the header, inside normal page layout: they can't overlap the question, answer cards, accuracy bar, input, next button or header controls, and cause no layout shift.
- Reveal reads "גבוה פי 2.4" / "נמוך פי 3.7"; calculation lines and number hints keep left-to-right math in right-to-left text (they were rendering reversed).

### Audio
- Original generative background music (seamless loop, varied sections, reveal tension, ducking under effects), expanded synthesized effects, separate persisted music/effects volumes and mute.

### Content
- **1,009 live questions** (from 507), all source-verified and Hebrew-reviewed. Live mix: absurd 410 (41%), surprising 350 (35%), everyday 146 (14%), other 103 (10%) — target 50/25/15/10; absurd is still below target.
- Full Hebrew editorial review of every question, explanation, reaction and UI string. Of the 507 v1.0 questions, 236 are still live (210 of them reworded) and 271 were retired as boring, textbook or template clones.
- 902 new questions written during v1.1: 773 live, 129 retired (in the editorial review, the final audit of overused frames, and as duplicates). 400 questions retired in total.
- Final audit of repetitive structures: Moon and Kinneret were each in 26 live questions, Olympic pools in 20, "all Israelis" frames in 17; 37 of the weakest repeats were retired (`content/editorial/audit-v11-anchors.txt`).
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
