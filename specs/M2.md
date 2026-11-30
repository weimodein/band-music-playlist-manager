# M2 — Persistence (0:45–1:05)

**Goal:** a list survives a server restart exactly as it was.

**Contract:**
- `server/db/schema.sql`: the four tables from SPEC § Database and persistence
- `server/db/index.js`: `getDb()` opens `server/tracklink.db` (or the file in `TRACKLINK_DB`) with `better-sqlite3` on first use, turns on `foreign_keys` and runs the schema; `closeDb()` closes it
- `playlistRepo.load(playlistId) → DoublyLinkedList | null`: puts the rows in a lookup by id, starts at `head_node_id` and follows `next_id`. Throws if a pointer leads to a missing node, loops, leaves rows unreached, or disagrees with `prev_id` or `tail_node_id`. Returns `null` if the playlist does not exist.
- `playlistRepo.createPlaylist(userId, name) → playlistId`: inserts an empty playlist (`head_node_id` and `tail_node_id` are `NULL`)
- `playlistRepo.createNode(playlistId, songId) → Node`: inserts an unlinked row (`prev_id` and `next_id` are `NULL`) and returns a `Node` with its real id and song. A new node needs its id before it can be linked, so the row is inserted here and linked by the list operation plus `save`. M4 runs `createNode`, the list operation and `save` in one transaction.
- `playlistRepo.save(playlistId, list, touched)`: for each touched id, updates `prev_id`/`next_id` if the node is still in the list and deletes the row if it is not (a removed node), then sets `head_node_id`/`tail_node_id`, all in one transaction. It writes nothing else.
- `playlistRepo.deleteSong(songId) → filePath | null`: unlinks every node that uses the song, in every playlist (one `save` per playlist), then deletes the song, all in one transaction. Returns the song's `file_path` so M3 can delete the file, or `null` if the song did not exist.
- `server/seed.js`: `seedDemo()` creates a demo user `demo` / `demo1234`, 6 songs and the playlist "Late Night Drive", built with list operations so its order differs from the row-id order. It replaces any earlier demo data, so running it again resets it. `node server/seed.js` runs it. The 6 MP3s are short silent placeholder files written to `server/uploads/`; `songs.file_path` holds just the file name (M3 follows the same rule).

**Acceptance checks:**
- [x] Given the seeded playlist, `load` walks `head_node_id → next_id` and returns its 6 nodes in order
- [x] A move followed by `save` updates only the touched rows plus head and tail, all in one transaction
- [x] After a restart, `load` gives the same order and `validate()` passes
- [x] Deleting a song removes its nodes and relinks their neighbours
- [x] No table has a position or index column

**Out of scope:** HTTP routes, auth.

**Verify by:** `node server/repo/check.js` (load, move, save, reload, compare).

**Result:** All 5 checks pass (2026-11-30): `node server/repo/check.js` runs 7 groups, 0 failures, exit code 0, against a temporary database file.
- **load:** the seeded playlist loads as Slow Lanes, Neon Highway, Last Exit Home, Rearview, Midnight Static, Streetlight Hymn. That is not row-id order, so `load` really follows the pointers. Damaged pointers make it throw.
- **save:** a move wrote exactly its touched rows plus the playlist row (3 + 1 = 4 writes). A trigger that forced the last write to fail rolled back the earlier writes, so a save is one transaction. Inserts, removals and sorts follow the same rule, and an already-sorted list writes only the playlist row.
- **restart:** a separate Node process opened the database file and got the same order, and `validate()` passed.
- **deleteSong:** a song held three times in one playlist and once in another leaves both lists relinked and valid. No orphan rows are left. Deleting every song leaves head and tail as `NULL`.
- **No position column:** the tables have exactly the columns from the spec.
- **Also checked:** `node server/seed.js` runs and resets cleanly; `demo` / `demo1234` verifies with bcrypt.

Contract changes made first in this spec: `createPlaylist` and `createNode` were added, because a new node needs a real id before it can be linked. `save` no longer inserts rows. `deleteSong` returns the file path for M3. `getDb`/`closeDb` replace a single exported db. Seed MP3s are silent placeholders and `file_path` is just the file name.
