# Tracklink — Band Playlist Manager Spec

## Overview

Tracklink is a web app where a signed-in user uploads band songs, builds playlists, and plays them in order. Every playlist is a hand-written doubly linked list, and the app shows that list live on screen. It is a DSA class project, built as an MVP in 2–3 hours with React + Tailwind, Node.js + Express and SQLite.

**Goals**

- Show a real doubly linked list built from scratch: `Node` objects with `prev` and `next` pointers, with no arrays inside the class.
- Use the list for real work: playback order, next/prev, insert, remove, move, search and sort.
- Store the pointers themselves in SQLite, so the saved data is also a linked list.
- Deliver a polished UI with light and dark modes, based on design direction A.

**In scope**

- Register, log in and log out (username + password)
- Upload MP3s, each with a song title and band name
- Create, rename and delete playlists
- Add a song at the head, at the tail, at a position or after a given song
- Remove a song, drag to reorder, play, pause, next and previous
- Search by title or band (a linear walk); merge sort by title or band, which relinks the nodes
- An "Under the hood" panel showing HEAD ⇄ nodes ⇄ TAIL, the current node and the last operation with its Big-O

**Out of scope**

- Album, genre, cover art and other song details
- Sharing playlists between users, social features and streaming services
- Unit tests and a Big-O README (not required for grading)
- Deploying the app; it runs locally for the demo

## Functional requirements

Each requirement is tied to the linked-list operation behind it, so the demo can point at the data structure every time.

| ID | As a user I can… | List operation | Priority |
| --- | --- | --- | --- |
| FR-1 | Register, log in and log out | — | Must |
| FR-2 | Upload an MP3 with a song title and band name | — | Must |
| FR-3 | Create, rename and delete a playlist | new list / destroy list | Must |
| FR-4 | Add a song to the end or the start of a playlist | `append`, `prepend` | Must |
| FR-5 | Insert a song at position *k* or right after another song | `insertAt`, `insertAfter` | Must |
| FR-6 | Remove a song from a playlist | `remove` | Must |
| FR-7 | Drag a song to a new place | `moveAfter` / `moveToHead` | Must |
| FR-8 | Play, pause, and skip to the next or previous song | `current.next`, `current.prev` | Must |
| FR-9 | Search the playlist by title or band | `find` (linear walk) | Must |
| FR-10 | Sort the playlist by title or band | `mergeSort` (relinks nodes) | Must |
| FR-11 | See the list as HEAD ⇄ nodes ⇄ TAIL, with the last operation and its Big-O | `toArray` for display | Must |
| FR-12 | Switch between light and dark mode | — | Must |
| FR-13 | Have playback move to the next song when one ends | `current.next` | Should |

**Rules**

- The same song may appear more than once in a playlist; each appearance is its own node.
- Removing the song that is playing moves playback to its `next` node, or to `prev` if it was the tail.
- Deleting an uploaded song removes every node that points to it, in every playlist.
- Users can only see and change their own songs and playlists.

## Doubly linked list design

The list lives in `server/ds/DoublyLinkedList.js` and is written from scratch. The class keeps only `head`, `tail` and `size`; nothing inside it uses an array. Each `Node` holds one playlist entry and links to its neighbours.

```js
class Node {
  constructor(id, song) {
    this.id = id;        // playlist_nodes.id
    this.song = song;    // { id, title, band, filePath }
    this.prev = null;
    this.next = null;
  }
}

class DoublyLinkedList {
  constructor() { this.head = null; this.tail = null; this.size = 0; }
  append(node) {}        prepend(node) {}
  insertAt(k, node) {}   insertAfter(targetId, node) {}
  remove(nodeId) {}      moveAfter(nodeId, targetId) {}
  moveToHead(nodeId) {}  getNode(nodeId) {}
  find(predicate) {}     mergeSort(compare) {}
  *[Symbol.iterator]() {} // walk head → tail
  toArray() {}           // only for JSON responses
  validate() {}          // dev check: forward and backward walks both find size nodes
}
```

| Operation | What it does | Time |
| --- | --- | --- |
| `append` / `prepend` | Link a node after the tail or before the head | O(1) |
| `insertAt(k)` | Walk to position *k*, then link | O(n) |
| `insertAfter(id)` | Find the target by walking, then link | O(n) find + O(1) link |
| `remove(id)` | Find the node, point its neighbours at each other | O(n) find + O(1) unlink |
| `moveAfter(id, target)` | Unlink the node, relink it after the target | O(n) find + O(1) relink |
| next / prev | Follow `current.next` or `current.prev` | O(1) |
| `find` | Walk from head and test each node | O(n) |
| `mergeSort` | Split with slow/fast pointers, merge by relinking, then fix `prev` and `tail` | O(n log n) time, O(log n) stack |

**Algorithm notes**

- Every change returns an `op` record: `{ name, complexity, pointersChanged, touched }`. The UI shows this in the "last op" line.
- Edge cases to handle in each method: empty list, one node, the node is the head, the node is the tail, and moving a node after itself (do nothing).
- `mergeSort` treats the list as singly linked while it splits and merges. One final walk then resets every `prev` pointer and sets `tail`.
- Sorting is stable, so songs by the same band keep their current order.

## Database and persistence

SQLite stores the pointers themselves, not a position number. A playlist row points to its head and tail nodes, and each node row points to its `prev` and `next`. Use `better-sqlite3`, which is synchronous and makes transactions short.

```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);
CREATE TABLE songs (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  band TEXT NOT NULL,
  file_path TEXT NOT NULL
);
CREATE TABLE playlists (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  head_node_id INTEGER,
  tail_node_id INTEGER
);
CREATE TABLE playlist_nodes (
  id INTEGER PRIMARY KEY,
  playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  prev_id INTEGER,
  next_id INTEGER
);
```

**Load (O(n))**: read all node rows for the playlist into a lookup by id, then start at `head_node_id` and follow `next_id` to build the in-memory `DoublyLinkedList`.

**Save**: each method records which nodes it touched. The route then updates only those rows, plus the playlist's head and tail, in one transaction. A move touches at most 6 rows. A sort rewrites every row once.

**Integrity check**: in development, `validate()` walks forward and backward and checks that both walks have `size` nodes. That catches broken pointers early.

Song length is not stored. The player reads it from the audio file while it plays.

## REST API

All routes except register and login need a session cookie (`express-session` + `bcrypt`). Every route that changes a playlist returns the same shape: `{ playlist, nodes: [...], current, op }`. Here `nodes` comes from `toArray()` and `op` is the last-operation record.

| Method | Path | Body | Does |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | `username, password` | Create a user and start a session |
| POST | `/api/auth/login` | `username, password` | Start a session |
| POST | `/api/auth/logout` | — | End the session |
| GET | `/api/auth/me` | — | Current user, or 401 |
| GET | `/api/songs` | — | The user's song library |
| POST | `/api/songs` | multipart: `file, title, band` | Upload an MP3 (multer, `.mp3` only, 20 MB max) |
| DELETE | `/api/songs/:id` | — | Delete a song and every node that uses it |
| GET | `/api/playlists` | — | Playlists with their song counts |
| POST | `/api/playlists` | `name` | Create an empty list |
| PATCH | `/api/playlists/:id` | `name` | Rename |
| DELETE | `/api/playlists/:id` | — | Delete the list and its nodes |
| GET | `/api/playlists/:id` | — | Load and walk the list |
| POST | `/api/playlists/:id/nodes` | `songId, where: head \| tail \| index \| after, index?, afterId?` | Insert |
| PATCH | `/api/playlists/:id/nodes/:nodeId/move` | `afterId` (`null` = to head) | Move |
| DELETE | `/api/playlists/:id/nodes/:nodeId` | — | Remove |
| POST | `/api/playlists/:id/sort` | `by: title \| band, dir: asc \| desc` | Merge sort |
| GET | `/api/playlists/:id/search?q=` | — | Matching node ids and the number of nodes checked |
| GET | `/uploads/:file` | — | Static MP3 streaming (`express.static`, supports range requests) |

Errors come back as `{ error: "message" }` with status 400, 401, 403 or 404.

## Frontend

The frontend is a Vite + React single-page app with React Router, styled with Tailwind. Playlist state comes from the server: after each change, the app re-renders from the returned `nodes`, so the screen always shows what the list really holds.

**Screens**

1. **Login / Register**: a centered card with a toggle between the two forms.
2. **Main**: playlist sidebar, playlist header, toolbar, track list, "Under the hood" panel and the player bar (the screen in mockup A).
3. **Library dialog**: upload an MP3 with title and band, or pick an uploaded song to insert, then choose where it goes (head, tail, position or after a song).

**Components**

| Component | Job |
| --- | --- |
| `AuthPage` | Login and register forms |
| `Sidebar` | Playlist list, new playlist, theme toggle, user and log out |
| `PlaylistHeader` | Name, song count, head and tail names |
| `Toolbar` | Search box, sort menu, Add song button |
| `TrackList` / `TrackRow` | Rows with drag handles (`@dnd-kit/sortable`); a drop calls the move route |
| `ListVisualizer` | HEAD ⇄ node chips ⇄ TAIL; shows the current node, nodes just changed and search hits |
| `OpLog` | The last few `op` records with their Big-O |
| `PlayerBar` | An `<audio>` element, play/pause, prev/next, progress bar, prev and next song names |
| `AddSongDialog` | Upload and insert-position form |

**State**: `AuthContext` for the user, `PlayerContext` for the current node and play state, and a `usePlaylist(id)` hook that loads the list and wraps each API call. Use plain `fetch` with a small `api.js` helper.

**Player**: next and prev use the `next` and `prev` node ids sent by the server, so the UI follows the real pointers rather than array indexes. When a song ends, the player moves to `next`; at the tail it stops.

## Design direction

The app follows direction A, the dark music app, with a light mode added; see the [design canvas](https://claude.ai/artifact/9iPWJpdfpvUBZ8YNRJYsEX). Tailwind uses `darkMode: 'class'`. Colors are CSS variables in `index.css` and mapped in `tailwind.config.js`, so components use names like `bg-panel` and never need `dark:` variants.

| Token | Dark | Light | Used for |
| --- | --- | --- | --- |
| `--bg` | #0E0F12 | #F5F6F8 | Page background |
| `--panel` | #14161A | #FFFFFF | Sidebar, list and visualizer cards |
| `--raised` | #17191E | #FFFFFF | Inputs, buttons, player bar |
| `--active` | #22252C | #EEECFB | Selected playlist, playing row |
| `--border` | #2A2D34 | #DFE2E8 | Borders and dividers |
| `--text` | #ECEDEF | #15161A | Main text |
| `--muted` | #9AA0AA | #5E6470 | Secondary text |
| `--accent` | #8B7CFF | #8B7CFF | Buttons, progress, current node |
| `--accent-text` | #8B7CFF | #564D9E | Accent used as text (darker in light mode so it stays readable) |

**Type**: Space Grotesk 700 for the logo and headings; Inter 400/500/600 for everything else.

**Shape and spacing**: 10–14 px corner radius, 8 px spacing steps, buttons and inputs at least 44 px tall.

**Motion**: a 150–200 ms color fade when the theme changes. When the list changes, the nodes that moved glow in the accent color for 600 ms, so the audience can see which pointers changed.

**Theme toggle**: a `useTheme` hook starts from the computer's light/dark setting, saves the user's choice in `localStorage`, and puts the `dark` class on `<html>`.

## Project structure

It is one repository with two folders. In development, the Vite dev server forwards `/api` and `/uploads` to Express on port 3001.

```text
tracklink/
  CLAUDE.md
  specs/
    SPEC.md                  # this file
    M0-project-scaffolding.md … M7-polish-and-demo-run.md   # one spec per milestone
  server/
    ds/DoublyLinkedList.js   # Node + DoublyLinkedList, no arrays
    ds/check.js              # M1 verification script
    db/schema.sql  db/index.js
    repo/playlistRepo.js     # load list from rows, save touched rows
    routes/auth.js  songs.js  playlists.js
    middleware/requireAuth.js
    uploads/                 # stored MP3s
    seed.js                  # demo user + 6 songs + 1 playlist
    index.js
  client/
    src/api.js  src/theme/useTheme.js
    src/context/AuthContext.jsx  PlayerContext.jsx
    src/components/...       # see Frontend
    src/pages/AuthPage.jsx  MainPage.jsx
    tailwind.config.js  index.css
```

**Packages**: server: `express better-sqlite3 express-session bcrypt multer cors`. Client: `react-router-dom @dnd-kit/core @dnd-kit/sortable tailwindcss`.

## How we build: lightweight spec-driven development

Every milestone has a one-page spec in `specs/M<n>-<name>.md`, and it is done only when every acceptance check in that spec passes.

1. **Spec**: open `specs/M<n>-<name>.md` and read the goal, the contract and the checks. Adjust it first if anything changes.
2. **Contract**: write the function signatures or request/response shapes first, before any logic.
3. **Build**: write only what the spec asks for. Anything new goes into the spec first, or into a later milestone.
4. **Verify**: run each acceptance check with a script, `curl` or a click-through, and tick it.
5. **Close**: fill in the spec's Result line, commit as `M<n>: <name>`, and move to the next milestone.

If a milestone runs over by more than 5 minutes, cut scope in its spec instead of skipping checks. Cut in this order: the op log history (keep only the last op), sort direction, and playlist rename.

## Milestones

| Milestone | Spec | Time |
| --- | --- | --- |
| M0 — Setup | [M0-project-scaffolding.md](M0-project-scaffolding.md) | 0:00–0:15 |
| M1 — Linked list core | [M1-linked-list-core.md](M1-linked-list-core.md) | 0:15–0:45 |
| M2 — Persistence | [M2-persistence-and-seed.md](M2-persistence-and-seed.md) | 0:45–1:05 |
| M3 — Auth and song upload | [M3-auth-and-song-upload.md](M3-auth-and-song-upload.md) | 1:05–1:20 |
| M4 — Playlist API | [M4-playlist-api.md](M4-playlist-api.md) | 1:20–1:35 |
| M5 — Screens and theme | [M5-screens-and-theme.md](M5-screens-and-theme.md) | 1:35–2:00 |
| M6 — Player and visualizer | [M6-player-and-visualizer.md](M6-player-and-visualizer.md) | 2:00–2:20 |
| M7 — Polish and demo run | [M7-polish-and-demo-run.md](M7-polish-and-demo-run.md) | 2:20–2:30 |

## Demo script

The demo takes about 5 minutes and shows each operation once while the visualizer is on screen.

1. Register a new user, then log in.
2. Upload two MP3s and create a playlist. Point out that HEAD and TAIL are both null.
3. Add songs at the tail and at the head. Insert one at position 2 and one after a chosen song.
4. Play a song and press next and prev. Explain that each press follows one pointer, which is O(1).
5. Drag a song to a new place. Point out that only its old and new neighbours changed.
6. Search for a band and show how many nodes were checked.
7. Sort by band with merge sort. The whole chain relinks.
8. Remove the song that is playing; playback moves to its next node.
9. Switch to light mode, then reload the page. The theme and the playlist order are both kept, because the pointers are saved in SQLite.

## Final acceptance checklist

- [ ] `DoublyLinkedList` uses no arrays inside the class; `toArray` is used only for responses
- [ ] Walking forward and walking backward give the same songs in reverse order after every operation
- [ ] Insert, remove and move work at the head, the tail and in the middle, and on lists of 0 and 1 songs
- [ ] Reloading the page keeps the order, because it is rebuilt from `prev_id`/`next_id`
- [ ] Next and prev follow pointers; next at the tail and prev at the head do nothing
- [ ] One user cannot see or change another user's songs or playlists
- [ ] Light and dark modes both look right and remember the user's choice
- [ ] Text is readable in both themes and every button can be used with the keyboard
