# M4 — Playlist API (1:20–1:35)

**Goal:** every list operation can be reached over HTTP and is saved.

**Contract:** the playlist routes from SPEC § REST API. Every route that changes a list does load → change → save, and responds with:

```json
{
  "playlist": { "id": 1, "name": "Late Night Drive", "headId": 4, "tailId": 9, "size": 6 },
  "nodes": [{ "id": 4, "song": { "id": 1, "title": "…", "band": "…", "url": "/uploads/…" }, "prevId": null, "nextId": 7 }],
  "current": null,
  "op": { "name": "moveAfter", "complexity": "O(1) relink", "pointersChanged": 4, "touched": [4, 7, 9] }
}
```

- `POST /api/playlists/:id/nodes` `{ songId, where: "head" | "tail" | "index" | "after", index?, afterId? }`
- `PATCH /api/playlists/:id/nodes/:nodeId/move` `{ afterId }` (`null` = to head)
- `DELETE /api/playlists/:id/nodes/:nodeId`
- `POST /api/playlists/:id/sort` `{ by: "title" | "band", dir: "asc" | "desc" }`
- `GET /api/playlists/:id/search?q=` → `{ matches: [nodeId], checked }`
- Plus list, create, rename, delete and get for playlists:
  - `GET /api/playlists` → `[{ id, name, size }]`
  - `POST /api/playlists` `{ name }` → `201` with the response above (empty list: `headId`/`tailId` `null`, `nodes: []`, `op` named `newList` with `pointersChanged: 0`)
  - `PATCH /api/playlists/:id` `{ name }` → the response above with `op: null`
  - `DELETE /api/playlists/:id` → `204`; its nodes go with it
  - `GET /api/playlists/:id` → the response above with `op: null`

**Rules this milestone adds:**
- `current` is always `null` here. Which node is playing is client state (M6), including the "remove the playing song" rule.
- `touched` in `op` is an array of node ids (the list's `Set`, in order). `song` in each node is `{ id, title, band, url }` with `url = /uploads/<file>`, the same shape as `GET /api/songs`.
- Inserting a node returns `201`; the other list changes return `200`.
- A change is one transaction: `createNode`, the list operation and `save` commit together or not at all. All checks on the request run before anything is written.
- Insert: `where` must be one of the four values. `index` must be an integer from `0` to `size` (inclusive). `afterId` must be a node of this playlist. `songId` must be an integer, otherwise `400`. A song that does not exist or belongs to someone else is `404`.
- Move and remove: a `nodeId` that is not in this playlist is `404`. `afterId` must be `null` or a node of this playlist, otherwise `400`; leaving `afterId` out is `400`. `afterId` equal to `nodeId` is a no-op (`pointersChanged: 0`).
- Sort: `by` is required; `dir` defaults to `asc`. Comparison ignores case and accent (`Intl.Collator`) and is stable, so equal titles or bands keep their order. Sorting an already sorted list changes `0` pointers.
- Search: `q` is required and non-blank (`400` otherwise), at most 100 characters. It matches the title or band as a case-insensitive substring. `matches` are in list order. `checked` is the number of nodes walked.
- A playlist name is trimmed, 1–60 characters, otherwise `400`. Someone else's playlist, or one that does not exist, is `404` on every route.

**Acceptance checks:**
- [x] Each insert mode (head, tail, position, after) puts the song where expected
- [x] Moving with `afterId: null` puts the node at the head
- [x] Sorting returns `complexity: "O(n log n)"` with the nodes in order
- [x] Search returns the matching node ids and how many nodes it checked
- [x] Every response's `nodes` matches a fresh `GET` of the same playlist
- [x] Another user's playlist returns 403 or 404
- [x] A bad `where`, `index` or `afterId` returns 400 and changes nothing

**Out of scope:** UI.

**Verify by:** a `requests.http` or `curl` script run top to bottom.

**Result:** All 7 checks pass (2026-11-30). `node server/routes/check-playlists.js` runs 10 groups, 0 failures, exit code 0. It starts the app on a free port with a temporary database and drives every route over HTTP as two users (Node `fetch` instead of `curl`). A second run with `curl` and a cookie jar against the seeded "Late Night Drive" playlist returned the shapes above.
- **Insert modes:** head, tail, index (0, middle and `size`) and after (a middle node and the tail) each put the song in the expected place, with the right op (`prepend`, `append`, `insertAt`, `insertAfter`). The same song added twice is two nodes.
- **Move:** `afterId: null` moves the node to the head, including from the tail. Moving after the tail, in the middle, after itself and to a head that is already the head all give the expected order. A real move changes at most 6 pointers and touches at most 5 nodes. The no-ops return `pointersChanged: 0`.
- **Sort:** title and band, asc and desc, return `complexity: "O(n log n)"` and the same order as a stable sort with the same comparison. Sorting an already sorted list changes 0 pointers.
- **Search:** `q=STATIC` found the band "The Static" and the title "Echo Static" in list order and reported `checked` equal to the list size. A miss and an empty list also report `checked` correctly.
- **Response equals a fresh GET:** every list change in every test is followed by a `GET`, and the `nodes` and `playlist` must match. A chain check also confirms `headId`, `tailId`, every `prevId` and `nextId`, and that no position field exists.
- **Other users:** all 8 playlist routes return 404 for user B, and 401 with no session. A node or song from another user cannot be used.
- **Bad input:** 35 bad requests (bad `where`, `index`, `afterId`, `songId`, sort and rename values) were each rejected with the right 400 or 404, and a snapshot of every node row and playlist row was identical afterwards.
- **One transaction:** with a trigger forcing the save to fail after the new node row was inserted, the request returned 500 and the node row was rolled back.

`current` is always `null` here, since playback state is client-side in M6. The sort comparator uses `Intl.Collator`, so "alpha dawn" sorts before "Bravo".
