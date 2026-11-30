# M5 — Screens and theme (1:35–2:00)

**Goal:** a user can do everything from the browser, in mockup A's style, in light and dark mode.

**Contract:**
- `src/api.js`: a `fetch` wrapper that sends cookies, parses JSON and throws on `{ error }`
- `AuthContext`, with `AuthPage` for the login and register forms
- `MainPage` made of `Sidebar`, `PlaylistHeader`, `Toolbar` and `TrackList`/`TrackRow` (`@dnd-kit/sortable`)
- `AddSongDialog`: upload an MP3 with title and band, or pick an uploaded song, then choose head, tail, a position, or after a song
- `usePlaylist(id)`: loads the list and wraps insert, move, remove, sort and search
- `useTheme()`: starts from `prefers-color-scheme`, saves the choice in `localStorage` and sets the `dark` class on `<html>`; the toggle sits in the sidebar header

**Details this milestone fixes:**
- **Routes:** `/login` for `AuthPage`; `/` and `/playlists/:id` for `MainPage`. The selected playlist is in the URL, so a reload returns to the same playlist. Signed-out visitors go to `/login`; `/` opens the first playlist.
- **Extra tokens.** Mockup A uses a few colors beyond the table in CLAUDE.md. They live in `index.css` and `tailwind.config.js` beside the others (dark / light): `dim` #6B717C / #9AA0AA, `soft` #C4C8CF / #3A3F48, `art` #2A2340 / #ECE9FF, `avatar` #2F3340 / #E2E4E9, `node-current` #1E1B2E / #F1EFFF, `invert` #ECEDEF / #15161A, `on-accent` #0E0F12 / #0E0F12, `danger` #FF6B6B / #C62828, `on-danger` #0E0F12 / #FFFFFF (text on a danger button). `dim` is for icons only, never text.
- **Fonts** come from `@fontsource` packages, bundled by Vite, so the demo works offline.
- **Playlist actions:** New playlist is in the sidebar. Rename and delete are icon buttons in `PlaylistHeader`; delete asks for confirmation in a dialog. Each row has a drag handle (mouse, touch and keyboard) and a remove button.
- **Search** runs 250 ms after typing stops. Matching rows and chips are highlighted, the other rows fade, and a line under the toolbar says how many nodes matched and were checked. It re-runs after every change to the list.
- **Sort** is a menu with Title and Band, A to Z and Z to A. Choosing one calls the sort route; the list order changes, the menu keeps no state.
- **Add song dialog:** pick a song from the library, or upload a new one (the title starts as the file name). Then choose the start, the end, a position (1 to size + 1) or after a chosen song. If an upload works but the insert fails, the song stays selected in the library, so a retry does not upload it twice.
- **Under the hood panel (basic).** To match mockup A, `ListVisualizer` is built now as a read-only HEAD ⇄ chips ⇄ TAIL row, walked by following `nextId` from `headId`, plus a last-op line (name and arguments, Big-O, pointers changed). M6 adds the current-node mark, the 600 ms glow and the history.
- **Not in M5:** the player bar (M6), song durations (not stored; M6 reads them from the audio), and a screen for deleting songs from the library (the route exists from M3).

**Acceptance checks:**
- [x] Logging in leads to the main screen; logging out returns to the login page; a reload keeps you logged in
- [x] Creating, renaming and deleting a playlist updates the sidebar
- [x] Dropping a dragged row calls the move route, and the order is still the same after a reload
- [x] The add-song dialog uploads a song and inserts it at the chosen spot
- [x] Sort and search work from the toolbar; search hits are highlighted
- [x] The theme starts from the computer's setting, the toggle switches it, and the choice is still there after a reload
- [x] The layout matches mockup A in both themes, and no component uses a `dark:` variant

**Out of scope:** audio playback, the visualizer.

**Verify by:** a click-through in both themes.

**Result:** All 7 checks pass (2026-11-30), by a click-through in Chromium (Playwright) against an isolated stack: a temporary database and uploads folder on port 3057, with Vite pointed at it through `API_PORT` (default 3001). The four server check scripts still pass (10, 7, 8 and 10 groups).
- **Login and reload:** logging in as `demo` led to `/playlists/1`; logging out returned to `/login`; a reload kept the session and the same playlist; a protected URL while signed out redirected to `/login`. A wrong password showed "Invalid username or password". A new account landed on a "Make your first playlist" screen.
- **Playlists:** creating "Garage Rehearsal" opened it and added it to the sidebar; renaming it to "Sunday Acoustic" changed the header and sidebar; deleting it (through the confirmation dialog) removed it from the sidebar and the server (404), and its uploaded song stayed in the library. The sidebar counts follow adds and removes.
- **Drag and drop:** a mouse drag of the last row to the top called the move route (`moveToHead(#5)`, `prevId: null`) and the order survived a reload. Keyboard dragging (Space, Arrow Up twice, Space) moved a row up two places, with spoken announcements ("over position 6 of 8"), and the server saved it.
- **Add song dialog:** uploading a file and adding it at the end of an empty playlist made it both head and tail; uploading at position 2 and picking a library song to go after another each landed in the right spot. A text file was rejected with the server's message inline, keeping the dialog and its fields. The screen always matched a fresh `GET`.
- **Sort and search:** "Band, A to Z" returned the stable order, and `mergeSort(band, asc)` showed in the panel. Search for "static" marked the matching text, faded the other rows, marked the chip in the panel and said "1 match · checked 8 nodes". The result re-ran after the sort.
- **Theme:** with no saved choice, the page followed the system setting (light and dark, including a live change). The toggle saved `light` in `localStorage`, and a reload with the system still on dark stayed light. The fade is 180 ms.
- **Layout and rules:** screenshots in both themes match mockup A. `grep dark:` in `client/src` finds nothing. Measured in the browser in both themes: 60 text elements each, lowest contrast 5.1 (light) and 5.54 (dark), with none below 4.5, and the filled accent button at 5.86. Every button has a name, and every control is 44 px tall (the search `<input>` sits inside its 44 px label). The layout stacks cleanly at 390 px with no horizontal scroll.

Fixed during the click-through: the delete button's text had about 3:1 contrast in light mode (added an `on-danger` token); the list's ⇄ and → glyphs were 2.6:1 (now `muted`); the playlist title was cut off at phone width (now wraps).

Not in M5, as written above: the player bar, durations and a library screen for deleting songs. The "At the start" (head) option of the dialog was not clicked through; it shares the code path of the other modes, and the head insert is covered by `check-playlists.js`.
