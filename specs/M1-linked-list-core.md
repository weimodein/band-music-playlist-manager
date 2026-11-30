# M1 — Linked list core (0:15–0:45)

**Goal:** a from-scratch `DoublyLinkedList` that passes every edge case, with no database or HTTP yet.

**Contract:** `server/ds/DoublyLinkedList.js` exports `Node` and `DoublyLinkedList`.

```js
new Node(id, song)                 // { id, song, prev: null, next: null }
list.append(node)                  // O(1)
list.prepend(node)                 // O(1)
list.insertAt(k, node)             // O(n); k is clamped to the range 0..size
list.insertAfter(targetId, node)   // O(n) find + O(1) link
list.remove(nodeId)                // O(n) find + O(1) unlink; returns the op record plus the removed node
list.moveAfter(nodeId, targetId)   // O(n) find + O(1) relink
list.moveToHead(nodeId)            // O(n) find + O(1) relink
list.getNode(nodeId)               // O(n)
list.find(predicate)               // O(n); predicate(song, node); returns { matches: Set<nodeId>, checked }
list.mergeSort(compare)            // O(n log n); compare(songA, songB); stable; relinks the nodes
list[Symbol.iterator]()            // walks head → tail
list.toArray()                     // [{ id, song, prevId, nextId }], only for JSON responses
list.validate()                    // throws if the forward and backward walks disagree with size
```

Every method that changes the list returns `{ name, complexity, pointersChanged, touched: Set<nodeId> }`.
- `pointersChanged` counts the pointers (`prev`, `next`, `head`, `tail`) whose value really differs after the operation. A no-op returns 0 with an empty `touched`.
- `touched` holds the ids of nodes whose `prev` or `next` changed, plus a newly inserted node and a removed node, so the repo knows which rows to write or delete.

**Acceptance checks:**
- [x] Given an empty list, `append` makes the new node both head and tail
- [x] Insert, remove and move each work at the head, the tail and the middle, and on lists of 1 and 2 nodes
- [x] `moveAfter(x, x)` does nothing and returns `pointersChanged: 0`
- [x] Removing the only node leaves head, tail and size as `null`, `null` and `0`
- [x] After every operation, `validate()` passes: the forward and backward walks both find `size` nodes
- [x] `mergeSort` by band is stable, fixes every `prev` and sets `tail`
- [x] `find` reports how many nodes it checked
- [x] Searching `DoublyLinkedList.js` for `[]`, `new Array` and `.push(` finds nothing inside the class (`toArray` only builds the output)

**Out of scope:** SQLite, Express, UI.

**Verify by:** `node server/ds/check.js`, which runs every case and prints each list forward and backward.

**Result:** All 8 checks pass (2026-11-30): `node server/ds/check.js` runs 10 groups, 0 failures, exit code 0. The script prints every list forward and backward after each step, and also runs 3000 random operations against a plain-array model with `validate()` after each one. A separate `grep -nE '\[\]|new Array|\.push\('` on `DoublyLinkedList.js` finds nothing; the only `Array` use is `Array.from` inside `toArray`. One bug found and fixed on the way: a node appended to an empty list changed no pointer, so it was missing from `touched`; inserted nodes are now always added.
