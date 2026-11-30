# M0 — Setup (0:00–0:15)

**Goal:** both apps start, and the theme variables are in place.

**Contract:**
- `server/index.js`: Express on port 3001, with `GET /api/health` → `{ ok: true }`
- `client/`: Vite + React + Tailwind; `vite.config.js` forwards `/api` and `/uploads` to `http://localhost:3001`
- `client/src/index.css`: the theme variables from SPEC § Design direction, under `:root` (light) and `.dark` (dark)
- `client/tailwind.config.js`: `darkMode: 'class'`, with the color names `bg`, `panel`, `raised`, `active`, `border`, `text`, `muted`, `accent` and `accent-text` mapped to those variables
- Root `package.json` scripts: `dev` starts the server and the client together

**Acceptance checks:**
- [x] `GET /api/health` returns `{ ok: true }` through the Vite proxy (`curl localhost:5173/api/health`)
- [x] A test page shows `bg-panel` and `text-muted` correctly in both themes
- [x] Adding the `dark` class to `<html>` by hand switches all the colors
- [x] One `npm run dev` command starts both apps

**Out of scope:** the database, routes other than health, real screens.

**Verify by:** curl + a visual check of the test page.

**Result:** All 4 checks pass (2026-11-30). `curl localhost:5173/api/health` → `{"ok":true}` through the Vite proxy. The test page (`client/src/App.jsx`) shows every token; computed colors match the table in both themes (light panel rgb(255,255,255), muted rgb(94,100,112); dark panel rgb(20,22,26), muted rgb(154,160,170)), and adding `dark` to `<html>` by hand switches them all. `npm run dev` starts both apps through `concurrently`. Note: Tailwind is pinned to v3 so `tailwind.config.js` + `darkMode: 'class'` work as specified.
