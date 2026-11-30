# M7 — Polish and demo run (2:20–2:30)

**Goal:** the demo script in SPEC runs from start to finish with no errors.

**Contract:** no new features. Only empty states, error handling, accessibility fixes and the demo run.

**Acceptance checks:**
- [ ] Empty states for no playlists, an empty playlist (HEAD and TAIL shown as null) and no search results
- [ ] Error toasts for failed requests
- [ ] Focus rings show and every button works from the keyboard; icon-only buttons have an `aria-label`
- [ ] Text passes contrast checks in both themes
- [ ] Every step of the SPEC demo script works on a freshly seeded database (`npm run seed`)
- [ ] Every item in SPEC § Final acceptance checklist is ticked

**Out of scope:** anything not already in the spec.

**Verify by:** running the demo script start to finish.

**Result:**
