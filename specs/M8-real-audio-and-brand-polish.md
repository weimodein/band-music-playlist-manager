# M8 — Real audio, UI/UX and brand polish (extra, after M7)

**Goal:** the demo songs play real music, and the app looks and feels like a finished music product.

**Contract:**
- `server/tools/compose.mjs` synthesizes six original instrumental tracks (drums, bass, chords, arpeggio; one key, tempo and mood per song) and encodes them to 128 kbps MP3 with `@breezystack/lamejs` (a dev dependency). Output: `server/seed-audio/seed-1.mp3` … `seed-6.mp3`, committed. Run: `node server/tools/compose.mjs`.
- `seedDemo()` copies `seed-audio/seed-N.mp3` into the uploads folder; if a file is missing it falls back to `silentMp3()`. Songs still store only title, band and file (rule 6).
- Client (no server API change):
  - `components/Cover.jsx`: `coverFor(title, band)` → deterministic gradient cover art made from the text (band picks the colours, title the pattern), plus `Mosaic` for the playlist header. Nothing is stored.
  - `PlayerBar` routes its `<audio>` element through a Web Audio `AnalyserNode`, made on the first play (browsers need a user gesture). Player state stays in `PlayerContext`.
  - `PlayerBar`: cover, live frequency-bar visualizer, volume and mute, keyboard shortcuts (Space play/pause, Shift+← / Shift+→ prev/next following the node pointers).
  - `TrackRow`: cover thumbnail, animated equalizer on the playing row; clicking the playing row pauses it.
  - `PlaylistHeader`: mosaic cover and a "Play from head" / Pause button. Sign-in has a "Try the demo account" button.
  - Brand: new logo mark (linked nodes that form a waveform), wordmark, favicon, sign-in screen with a brand panel. Labels in sentence case.

**Acceptance checks:**
- [x] `node server/tools/compose.mjs` writes 6 MP3s, each 30–45 s long and not silent
- [x] `npm run seed` copies them; in the browser the demo songs play with real signal (the analyser shows it; not checked by ear)
- [x] The visualizer moves while a song plays and stops when it is paused
- [x] Volume, mute and the keyboard shortcuts work; shortcuts are ignored while typing in a field
- [x] New logo shows in the sidebar, sign-in screen and favicon, in both themes
- [x] All 4 server check scripts still pass, and `vite build` succeeds
- [x] Contrast stays >= 4.5:1 for text in both themes; `prefers-reduced-motion` stops the equalizer animation

**Out of scope:** new server endpoints, storing durations or cover art.

**Result:** All 7 checks pass. The composer writes 6 MP3s of 38–45 s at equal loudness (RMS 0.16). A headless Chromium run on a freshly seeded temp database passed 17/17: demo login, play from head (40.5 s file, currentTime advancing), spectrum lit while playing (334 px) and at rest when paused (0 px), Space / Shift+← / Shift+→ / M, volume slider, Space typed into search does not pause, clicking the playing row pauses, equalizer stops under reduced motion, no console errors. Screenshots checked at 1440 px (dark and light) and 390 px. New text uses only existing token pairs, already checked >= 4.5:1 in M7. Bug found and fixed: the spectrum read the analyser before the parent effect made it (child effects run first), so it now looks it up each frame. Server checks: 10 + 7 + 8 + 10 pass; `vite build` succeeds.

**Follow-up (user feedback):** the player bar is solid (`bg-raised`, no blur) and shares one height (`--player-h`, 96 px), border and colour with the sidebar's user block, so the two form one bottom strip. Measured at 1920, 1440, 1024 and 800 px: both tops at the same y, both 96 px tall. The spectrum shows from 1280 px up (it overflowed at 1024), the volume slider from 1024 px up. Fixed a canvas error when the spectrum is hidden (zero width gave negative bar sizes). Click-through still 17/17. The sidebar user block is one row (avatar, name over "Signed in", a 44 px Log out icon button with `aria-label`), centred like the player beside it. Player controls are smaller (play 40 px, prev/next 36 px, each keeping a 44 px hit area through a `::before`) with a 20 px seek row, so the group is centred in the 96 px bar (15.5 px above, 14.5 px below; the 1 px is the top border).

**Follow-up (user feedback: real covers instead of generated art):**
- Contract: each demo MP3 carries its own front cover as an ID3v2.3 `APIC` frame, plus `TIT2` / `TPE1`, the way real music files do. Rule 6 still holds: the songs table stores only title, band and file; the art is inside the file. Covers are Unsplash photos (Unsplash License) in `server/seed-audio/covers/`, credited in `CREDITS.md`. `server/tools/id3.mjs` writes the tag; `node server/tools/tag-covers.mjs` re-tags without re-composing (compose.mjs runs it too).
- Client: `lib/embeddedArt.js` reads the tag with HTTP Range requests (the first 10 bytes, then only the tag) and caches an object URL per song. `Cover` shows it; a file without art gets a plain music-note placeholder. The generated patterns are gone. The sign-in preview uses small copies in `client/public/covers/` because it cannot read `/uploads` before login.
- [x] The 6 seed files start with `ID3` and carry a JPEG front cover; re-tagging is idempotent
- [x] In the browser all 10 covers on the main screen are decoded 600 px images from the MP3 tags (206 partial responses only)
- [x] An uploaded MP3 with no tag shows the placeholder; no page errors
- [x] Server checks 10 + 7 + 8 + 10 pass (the seed check now accepts an ID3 tag); click-through 17/17; `vite build` succeeds
