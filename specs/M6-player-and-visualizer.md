# M6 — Player and visualizer (2:00–2:20)

**Goal:** playback follows the real pointers, and the audience can watch the list change.

**Contract:**
- `PlayerContext`: `{ currentNodeId, isPlaying, play(nodeId), pause(), next(), prev() }`. `next` and `prev` read the current node's `nextId` and `prevId` from the latest `nodes`.
- `PlayerBar`: an `<audio>` element, play/pause, prev/next buttons, progress and time read from the audio file, and the prev and next song names
- `ListVisualizer`: `HEAD ⇄ [#n title] ⇄ … ⇄ TAIL · null`, built by following `nextId` from `headId`; marks the current node and search hits; touched nodes glow in the accent color for 600 ms
- `OpLog`: the last op, as name, complexity and pointers changed (plus a short history if time allows)

**Acceptance checks:**
- [ ] Next and prev follow the current node's `next` and `prev`; next does nothing at the tail and prev does nothing at the head
- [ ] When a song ends, the next one starts; at the tail, playback stops
- [ ] Removing the song that is playing moves playback to its `next` node, or to `prev` at the tail
- [ ] The visualizer shows HEAD ⇄ nodes ⇄ TAIL, marks the current node, and makes the touched nodes glow for 600 ms
- [ ] The last-op line shows the operation's name, its Big-O and how many pointers changed
- [ ] Clicking a track row plays that node

**Out of scope:** shuffle, repeat, volume memory.

**Verify by:** a click-through with at least 3 real MP3s.

**Result:**
