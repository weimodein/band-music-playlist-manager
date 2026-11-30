# M3 — Auth and song upload (1:05–1:20)

**Goal:** users can sign up, sign in, and upload MP3s that belong only to them.

**Contract:**
- `POST /api/auth/register` `{ username, password }` → `201 { user }` and starts a session
- `POST /api/auth/login` `{ username, password }` → `200 { user }` or `401`
- `POST /api/auth/logout` → `204`
- `GET /api/auth/me` → `{ user }` or `401`
- `middleware/requireAuth.js`: returns 401 when `req.session.userId` is missing
- `GET /api/songs` → `[{ id, title, band, url }]`
- `POST /api/songs` multipart `file, title, band` → `201 { song }` (multer, `.mp3` / `audio/mpeg` only, 20 MB max, saved to `server/uploads/`)
- `DELETE /api/songs/:id` → `204` (uses `playlistRepo.deleteSong`)
- `/uploads` served with `express.static`, behind `requireAuth` and an owner check: the file must belong to one of the signed-in user's songs, otherwise `404`. Range requests still work.

**Rules this milestone adds:**
- `server/app.js` exports `createApp()` and `server/index.js` only listens, so the check script can start the app on a free port. Env overrides: `PORT` (3001), `TRACKLINK_DB`, `UPLOADS_DIR`, `SESSION_SECRET`.
- Register: the username is 3–30 characters from `A-Z a-z 0-9 _ . -`, and the password is 6–72 bytes (bcrypt ignores anything past 72). Usernames are unique without regard to case. Every failure is `400 { error }`.
- Login gives the same `401` for an unknown user and a wrong password. Register and login start a fresh session, and logout destroys it.
- Upload: the name must end in `.mp3`, the type must be `audio/mpeg` (or `audio/mp3`), and the first 4 KB must hold an ID3 tag or an MPEG frame sync. The title and band are trimmed, 1–200 characters. The file is stored as `<uuid>.mp3` and `songs.file_path` holds that name only. The original file name is never kept. A rejected upload leaves no file behind.
- A song that belongs to someone else behaves like one that does not exist: `404` on delete and on `/uploads/<file>`.
- The session store is the in-memory default, so a server restart signs everyone out. That is fine for a local demo.

**Acceptance checks:**
- [x] Registering with a name that is taken returns 400
- [x] Passwords are stored as bcrypt hashes, never as plain text
- [x] With no session cookie, `/api/songs` returns 401
- [x] Uploading `.mp3` with a title and band saves the file and the row; any other file type returns 400; a missing title or band returns 400
- [x] User B gets 403 or 404 for user A's song
- [x] `/uploads/<file>` plays in the browser and supports seeking (range requests)

**Out of scope:** playlist routes, UI.

**Verify by:** a `curl` script with a cookie jar for two users.

**Result:** All 6 checks pass (2026-11-30). `node server/routes/check.js` runs 8 groups, 0 failures, exit code 0. It starts the app on a free port with a temporary database and drives it as two users, each with a cookie jar (Node `fetch` instead of `curl`).
- **Taken name:** a second `alice`, and `ALICE`, return 400, as do bad usernames, short or over-72-byte passwords and missing fields.
- **bcrypt:** both stored hashes match `$2b$10$...`, verify with `bcrypt.compare`, and the plain text is not in the database file.
- **401 without a cookie:** `GET/POST /api/songs`, `DELETE /api/songs/1`, `/api/auth/me` and `/uploads/...` all return 401, and so does a made-up cookie.
- **Upload:** a valid `.mp3` returns 201 with `{ id, title, band, url }`, saves one `<uuid>.mp3` and one row with `file_path` set to that name. Twelve kinds of bad upload each return 400 and leave no file behind. They are .txt, .wav, wrong type, wrong extension, text posing as MP3, empty file, missing or blank title, missing or blank band, missing file and a 201-character title. A file over 20 MB returns 400 too.
- **User B:** B's library is empty, B gets 404 deleting A's song or fetching A's file, and the song and file are untouched. Path tricks on `/uploads` return 400 or 404.
- **Ranges:** `Range: bytes=0-99` returns 206 with the right `Content-Range`, as do a middle range and the last 200 bytes. A range past the end returns 416.
- **Delete:** removes the file, the row and every playlist node that used the song, and the playlist stays valid.
- **In a real browser** (Chromium via Playwright, real server and seeded database, signed in as `demo`): the first seeded song loaded as 23.95 s, was seekable to the end, and a seek to 11 s landed at 11 s.

Found and fixed along the way: Express 5 hands listen errors to the `listen` callback, so `index.js` printed "Tracklink server on ..." even when the port was taken and then exited. It now prints "Port 3001 is already in use" and exits 1.
