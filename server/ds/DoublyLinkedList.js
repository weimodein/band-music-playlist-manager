// A doubly linked list written from scratch.
// The class keeps only head, tail and size. Nothing in it is stored in an array.
// toArray() exists only to build JSON responses.

class Node {
  constructor(id, song) {
    this.id = id;     // playlist_nodes.id
    this.song = song; // { id, title, band, filePath }
    this.prev = null;
    this.next = null;
  }
}

// ---- helpers (module level, so the class stays free of extra state) ----

// One context object per operation. It remembers each pointer's value from
// before the operation, so the op record reports what really changed.
function beginOp(list) {
  return { before: new Map(), head: list.head, tail: list.tail, inserted: null };
}

// Remember a pointer's old value the first time it is touched.
function remember(ctx, node, field) {
  const key = `${node.id}.${field}`;
  if (!ctx.before.has(key)) ctx.before.set(key, { node, field, old: node[field] });
}

function setPtr(ctx, node, field, value) {
  remember(ctx, node, field);
  node[field] = value;
}

function finishOp(list, ctx, name, complexity) {
  const touched = new Set();
  let pointersChanged = 0;
  for (const { node, field, old } of ctx.before.values()) {
    if (node[field] !== old) {
      pointersChanged++;
      touched.add(node.id);
    }
  }
  // a newly inserted node always needs its row written, even if its pointers are both null
  if (ctx.inserted !== null) touched.add(ctx.inserted.id);
  if (list.head !== ctx.head) pointersChanged++;
  if (list.tail !== ctx.tail) pointersChanged++;
  return { name, complexity, pointersChanged, touched };
}

function noOp(name, complexity) {
  return { name, complexity, pointersChanged: 0, touched: new Set() };
}

// Merge sort treats the nodes as singly linked: only `next` is used.
function sortRun(head, compare) {
  if (head === null || head.next === null) return head;
  let slow = head;
  let fast = head.next;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;
    fast = fast.next.next;
  }
  const second = slow.next;
  slow.next = null;
  return mergeRuns(sortRun(head, compare), sortRun(second, compare), compare);
}

function mergeRuns(a, b, compare) {
  const dummy = { next: null };
  let tail = dummy;
  while (a !== null && b !== null) {
    // <= takes from the left run on ties, which keeps the sort stable
    if (compare(a.song, b.song) <= 0) {
      tail.next = a;
      a = a.next;
    } else {
      tail.next = b;
      b = b.next;
    }
    tail = tail.next;
  }
  tail.next = a !== null ? a : b;
  return dummy.next;
}

class DoublyLinkedList {
  constructor() {
    this.head = null;
    this.tail = null;
    this.size = 0;
  }

  // ---- inserting ----

  append(node) {
    const ctx = beginOp(this);
    this._linkAfterTail(ctx, node);
    return finishOp(this, ctx, 'append', 'O(1)');
  }

  prepend(node) {
    const ctx = beginOp(this);
    this._linkAtHead(ctx, node);
    return finishOp(this, ctx, 'prepend', 'O(1)');
  }

  // k is clamped to 0..size
  insertAt(k, node) {
    const ctx = beginOp(this);
    if (k <= 0) {
      this._linkAtHead(ctx, node);
    } else if (k >= this.size) {
      this._linkAfterTail(ctx, node);
    } else {
      let before = this.head; // walk to the node at position k - 1
      for (let i = 1; i < k; i++) before = before.next;
      this._linkAfter(ctx, before, node);
    }
    return finishOp(this, ctx, 'insertAt', 'O(n)');
  }

  insertAfter(targetId, node) {
    const target = this.getNode(targetId);
    if (target === null) throw new Error(`insertAfter: node ${targetId} not found`);
    const ctx = beginOp(this);
    this._linkAfter(ctx, target, node);
    return finishOp(this, ctx, 'insertAfter', 'O(n) find + O(1) link');
  }

  // ---- removing and moving ----

  // Returns the op record plus the removed node.
  remove(nodeId) {
    const node = this.getNode(nodeId);
    if (node === null) throw new Error(`remove: node ${nodeId} not found`);
    const ctx = beginOp(this);
    this._unlink(ctx, node);
    node.prev = null; // the removed node's own row is deleted, so its pointers are not counted
    node.next = null;
    const op = finishOp(this, ctx, 'remove', 'O(n) find + O(1) unlink');
    op.touched.add(node.id);
    op.removed = node;
    return op;
  }

  moveAfter(nodeId, targetId) {
    const name = 'moveAfter';
    const complexity = 'O(n) find + O(1) relink';
    const node = this.getNode(nodeId);
    if (node === null) throw new Error(`moveAfter: node ${nodeId} not found`);
    const target = this.getNode(targetId);
    if (target === null) throw new Error(`moveAfter: node ${targetId} not found`);
    // after itself, or already right after the target: nothing to do
    if (node === target || node.prev === target) return noOp(name, complexity);
    const ctx = beginOp(this);
    this._unlink(ctx, node);
    this._linkAfter(ctx, target, node);
    return finishOp(this, ctx, name, complexity);
  }

  moveToHead(nodeId) {
    const name = 'moveToHead';
    const complexity = 'O(n) find + O(1) relink';
    const node = this.getNode(nodeId);
    if (node === null) throw new Error(`moveToHead: node ${nodeId} not found`);
    if (node === this.head) return noOp(name, complexity);
    const ctx = beginOp(this);
    this._unlink(ctx, node);
    this._linkAtHead(ctx, node);
    return finishOp(this, ctx, name, complexity);
  }

  // ---- reading ----

  getNode(nodeId) {
    for (let n = this.head; n !== null; n = n.next) {
      if (n.id === nodeId) return n;
    }
    return null;
  }

  // Linear walk from the head. matches is a Set of node ids.
  find(predicate) {
    const matches = new Set();
    let checked = 0;
    for (let n = this.head; n !== null; n = n.next) {
      checked++;
      if (predicate(n.song, n)) matches.add(n.id);
    }
    return { matches, checked };
  }

  // ---- sorting ----

  // compare(songA, songB) returns <0, 0 or >0. Stable.
  mergeSort(compare) {
    const ctx = beginOp(this);
    if (this.size < 2) return finishOp(this, ctx, 'mergeSort', 'O(n log n)');

    // remember every pointer first, because the sort rewrites them in place
    for (let n = this.head; n !== null; n = n.next) {
      remember(ctx, n, 'prev');
      remember(ctx, n, 'next');
    }

    const newHead = sortRun(this.head, compare);

    // one final walk resets every prev pointer and finds the tail
    let prev = null;
    for (let n = newHead; n !== null; n = n.next) {
      n.prev = prev;
      prev = n;
    }
    this.head = newHead;
    this.tail = prev;
    return finishOp(this, ctx, 'mergeSort', 'O(n log n)');
  }

  *[Symbol.iterator]() {
    for (let n = this.head; n !== null; n = n.next) yield n;
  }

  // Only for JSON responses.
  toArray() {
    return Array.from(this, (n) => ({
      id: n.id,
      song: n.song,
      prevId: n.prev === null ? null : n.prev.id,
      nextId: n.next === null ? null : n.next.id,
    }));
  }

  // Dev check: the forward and backward walks must both find `size` nodes.
  validate() {
    if (this.size === 0) {
      if (this.head !== null || this.tail !== null) {
        throw new Error('validate: empty list must have null head and tail');
      }
      return true;
    }
    if (this.head === null || this.tail === null) {
      throw new Error('validate: non-empty list is missing head or tail');
    }
    if (this.head.prev !== null) throw new Error('validate: head.prev must be null');
    if (this.tail.next !== null) throw new Error('validate: tail.next must be null');

    let forward = 0;
    let last = null;
    for (let n = this.head; n !== null; n = n.next) {
      if (++forward > this.size) throw new Error('validate: forward walk is longer than size');
      if (n.next !== null && n.next.prev !== n) {
        throw new Error(`validate: node ${n.id}.next.prev does not point back`);
      }
      last = n;
    }
    if (forward !== this.size) throw new Error(`validate: forward walk found ${forward}, size is ${this.size}`);
    if (last !== this.tail) throw new Error('validate: forward walk does not end at tail');

    let backward = 0;
    let first = null;
    for (let n = this.tail; n !== null; n = n.prev) {
      if (++backward > this.size) throw new Error('validate: backward walk is longer than size');
      first = n;
    }
    if (backward !== this.size) throw new Error(`validate: backward walk found ${backward}, size is ${this.size}`);
    if (first !== this.head) throw new Error('validate: backward walk does not end at head');
    return true;
  }

  // ---- private linking steps (each one writes pointers through setPtr) ----

  _linkAtHead(ctx, node) {
    ctx.inserted = node;
    const oldHead = this.head;
    setPtr(ctx, node, 'prev', null);
    setPtr(ctx, node, 'next', oldHead);
    if (oldHead !== null) setPtr(ctx, oldHead, 'prev', node);
    else this.tail = node;
    this.head = node;
    this.size++;
  }

  _linkAfterTail(ctx, node) {
    ctx.inserted = node;
    const oldTail = this.tail;
    setPtr(ctx, node, 'next', null);
    setPtr(ctx, node, 'prev', oldTail);
    if (oldTail !== null) setPtr(ctx, oldTail, 'next', node);
    else this.head = node;
    this.tail = node;
    this.size++;
  }

  _linkAfter(ctx, before, node) {
    ctx.inserted = node;
    const after = before.next;
    setPtr(ctx, node, 'prev', before);
    setPtr(ctx, node, 'next', after);
    setPtr(ctx, before, 'next', node);
    if (after !== null) setPtr(ctx, after, 'prev', node);
    else this.tail = node;
    this.size++;
  }

  // Point the neighbours at each other. The node keeps its old pointers
  // until the caller relinks it or clears it.
  _unlink(ctx, node) {
    const before = node.prev;
    const after = node.next;
    if (before !== null) setPtr(ctx, before, 'next', after);
    else this.head = after;
    if (after !== null) setPtr(ctx, after, 'prev', before);
    else this.tail = before;
    this.size--;
  }
}

module.exports = { Node, DoublyLinkedList };
