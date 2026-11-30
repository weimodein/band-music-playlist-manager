# Tracklink: band playlist manager (DSA class project)

Web app where a signed-in user uploads band MP3s, builds playlists and plays them.
Every playlist is a **hand-written doubly linked list**, shown live in the UI.
The full spec is in `specs/SPEC.md`. Read it before you start a milestone.

## Stack
- Client: Vite + React + React Router + Tailwind, with `@dnd-kit/core` and `@dnd-kit/sortable`
- Server: Node.js + Express, with `better-sqlite3`, `express-session`, `bcrypt` and `multer`
- One repo with `client/` and `server/`. Vite forwards `/api` and `/uploads` to Express on port 3001.

## Rules that must not be broken
1. `server/ds/DoublyLinkedList.js` is written from scratch. It holds only `head`, `tail`, `size` and `Node { id, song, prev, next }`. **No arrays inside the class.** `toArray()` exists only to build JSON responses.
2. SQLite stores the pointers themselves: `playlists.head_node_id` and `tail_node_id`, and `playlist_nodes.prev_id` and `next_id`. Never store a position or index column.
3. Loading a playlist means starting at the head and following `next_id`. Saving updates only the rows an operation touched, in one transaction.
4. Every list change returns `{ name, complexity, pointersChanged, touched }`. API changes respond with `{ playlist, nodes, current, op }`.
5. Player next and prev follow the node's `next` and `prev`, never array indexes.
6. Each song stores only a title, a band and the MP3 file. Nothing else.
7. Users can only see and change their own songs and playlists.

## Workflow: lightweight spec-driven development
For each milestone M0–M7 (one file each: `specs/M0-project-scaffolding.md` … `specs/M7-polish-and-demo-run.md`):
1. Open `specs/M<n>-<name>.md`. It already holds the goal, the contract and the acceptance checks.
2. Write the contract first: function signatures and request/response shapes.
3. Build only what that spec asks for. Anything new goes into the spec first.
4. Run every acceptance check (script, curl or click-through) and tick it in the spec file.
5. Commit as `M<n>: <name>`. Then stop and report which checks pass before starting the next milestone.

If a milestone runs more than 5 minutes over, cut scope in its spec rather than skip a check.

| Milestone | Time |
| --- | --- |
| M0 Setup | 0:00–0:15 |
| M1 Linked list core (`node server/ds/check.js`) | 0:15–0:45 |
| M2 Persistence and seed | 0:45–1:05 |
| M3 Auth and song upload | 1:05–1:20 |
| M4 Playlist API | 1:20–1:35 |
| M5 Screens and theme | 1:35–2:00 |
| M6 Player and visualizer | 2:00–2:20 |
| M7 Polish and demo run | 2:20–2:30 |

## Design (direction A, dark music app, with light mode)
Tailwind `darkMode: 'class'`. Colors are CSS variables in `client/src/index.css`, mapped in `tailwind.config.js` (`bg-panel`, `text-muted`, …). Components do not use `dark:` variants.

| Token | Dark | Light |
| --- | --- | --- |
| `--bg` | #0E0F12 | #F5F6F8 |
| `--panel` | #14161A | #FFFFFF |
| `--raised` | #17191E | #FFFFFF |
| `--active` | #22252C | #EEECFB |
| `--border` | #2A2D34 | #DFE2E8 |
| `--text` | #ECEDEF | #15161A |
| `--muted` | #9AA0AA | #5E6470 |
| `--accent` | #8B7CFF | #8B7CFF |
| `--accent-text` | #8B7CFF | #564D9E |

- **Type:** Space Grotesk 700 for the logo and headings, Inter 400/500/600 for everything else.
- **Shape:** 10–14 px corner radius, 8 px spacing steps, buttons and inputs at least 44 px tall.
- **Main screen:** sidebar (logo, theme toggle, playlists, user and log out), playlist header, toolbar (search, sort, + Add song), track list with drag handles, an "Under the hood" panel (HEAD ⇄ node chips ⇄ TAIL, plus a last-op line with its Big-O), and a bottom player bar showing the prev and next song names.
- **Motion:** 150–200 ms theme fade; touched nodes glow in the accent color for 600 ms.
- **Theme:** `useTheme` starts from `prefers-color-scheme`, saves the choice in `localStorage` and sets the `dark` class on `<html>`.
- **Icons:** inline stroke SVG, no emoji. Use real `<button>` elements, and give icon-only buttons an `aria-label`.
