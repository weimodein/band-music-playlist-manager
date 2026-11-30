# M7 — Polish and demo run (2:20–2:30)

**Goal:** the demo script in SPEC runs from start to finish with no errors.

**Contract:** no new features. Only empty states, error handling, accessibility fixes and the demo run.

**Acceptance checks:**
- [x] Empty states for no playlists, an empty playlist (HEAD and TAIL shown as null) and no search results
- [x] Error toasts for failed requests
- [x] Focus rings show and every button works from the keyboard; icon-only buttons have an `aria-label`
- [x] Text passes contrast checks in both themes
- [x] Every step of the SPEC demo script works on a freshly seeded database (`npm run seed`)
- [x] Every item in SPEC § Final acceptance checklist is ticked

**Out of scope:** anything not already in the spec.

**Verify by:** running the demo script start to finish.

**Result:** All 6 checks pass. A scripted run of the SPEC demo (headless Chromium, freshly seeded DB via `npm run seed`, new user, 2 real MP3s) passed every step, plus empty states (no playlists, empty list with HEAD · null / TAIL · null, no search matches), a rejected-upload error, 25 keyboard tab stops with a visible focus ring, no unlabelled icon buttons and no unexpected console errors. Contrast computed for every text/background pair: all >= 4.5:1 in both themes; the light-mode drag-grip colour `--dim` was 2.63:1, now #7A808B (>= 3:1). Added `npm run seed` (root and server). Server check scripts: 10 + 7 + 8 + 10 pass.
