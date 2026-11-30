# M6 — Player and visualizer (2:00–2:20)

**Goal:** playback follows the real pointers, and the audience can watch the list change.

**Contract:**
- `PlayerContext`: `{ currentNodeId, isPlaying, play(nodeId), pause(), next(), prev() }`. `next` and `prev` read the current node's `nextId` and `prevId` from the latest `nodes`.
- `PlayerBar`: an `<audio>` element, play/pause, prev/next buttons, progress and time read from the audio file, and the prev and next song names
- `ListVisualizer`: `HEAD ⇄ [#n title] ⇄ … ⇄ TAIL · null`, built by following `nextId` from `headId`; marks the current node and search hits; touched nodes glow in the accent color for 600 ms
- `OpLog`: the last op, as name, complexity and pointers changed (plus a short history if time allows)

**Acceptance checks:**
- [x] Next and prev follow the current node's `next` and `prev`; next does nothing at the tail and prev does nothing at the head
- [x] When a song ends, the next one starts; at the tail, playback stops
- [x] Removing the song that is playing moves playback to its `next` node, or to `prev` at the tail
- [x] The visualizer shows HEAD ⇄ nodes ⇄ TAIL, marks the current node, and makes the touched nodes glow for 600 ms
- [x] The last-op line shows the operation's name, its Big-O and how many pointers changed
- [x] Clicking a track row plays that node

**Out of scope:** shuffle, repeat, volume memory.

**Verify by:** a click-through with at least 3 real MP3s.

**Result:** All 6 checks pass in a headless-Chromium click-through on an isolated stack with the 6 seed MP3s (silent placeholders). Next/prev follow `nextId`/`prevId` (Next disabled at the tail); a song ending starts its next node and stops at the tail; removing the playing node continues with its old `next`, or its old `prev` at the tail; touched chips glow 600 ms (1 chip at 100 ms, 0 at 900 ms); the last-op line shows e.g. `remove(#3) · 2 pointers changed · O(n) find + O(1) unlink`; clicking a row plays that node. Op history cut (last op only).
