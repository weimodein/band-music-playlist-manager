// M1 verification: node server/ds/check.js
// Runs every acceptance check from specs/M1-linked-list-core.md and prints each list forward and backward.
// Arrays are fine in this script. The rule is only about the class itself.

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { Node, DoublyLinkedList } = require('./DoublyLinkedList');

let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`\nPASS  ${name}`);
  } catch (err) {
    failed++;
    console.log(`\nFAIL  ${name}\n      ${err.message}`);
  }
}

const song = (id, title, band) => ({ id, title, band, filePath: `/uploads/${id}.mp3` });
const node = (id, title = `t${id}`, band = `b${id}`) => new Node(id, song(id, title, band));

function forward(list) {
  return Array.from(list, (n) => n.id);
}
function backward(list) {
  const out = [];
  for (let n = list.tail; n !== null; n = n.prev) out.push(n.id);
  return out;
}
function show(label, list) {
  const f = forward(list);
  console.log(
    `  ${label.padEnd(34)} fwd: ${f.join(' <-> ') || '(empty)'}   back: ${backward(list).join(' ') || '(empty)'}   size=${list.size}`
  );
}
// validate, and confirm the backward walk is the forward walk reversed
function ok(label, list) {
  list.validate();
  assert.deepStrictEqual(backward(list), forward(list).slice().reverse(), `${label}: backward is not the reverse of forward`);
  show(label, list);
}
function listOf(...ids) {
  const l = new DoublyLinkedList();
  ids.forEach((id) => l.append(node(id)));
  return l;
}
function opShape(op) {
  assert.ok(typeof op.name === 'string' && op.name.length > 0, 'op.name');
  assert.ok(typeof op.complexity === 'string' && op.complexity.startsWith('O('), 'op.complexity');
  assert.ok(Number.isInteger(op.pointersChanged), 'op.pointersChanged');
  assert.ok(op.touched instanceof Set, 'op.touched is a Set');
}

// ---------------------------------------------------------------------------
check('append on an empty list makes the node both head and tail', () => {
  const l = new DoublyLinkedList();
  assert.deepStrictEqual([l.head, l.tail, l.size], [null, null, 0]);
  const n = node(1);
  const op = l.append(n);
  opShape(op);
  assert.strictEqual(l.head, n);
  assert.strictEqual(l.tail, n);
  assert.strictEqual(l.size, 1);
  assert.strictEqual(n.prev, null);
  assert.strictEqual(n.next, null);
  assert.strictEqual(op.name, 'append');
  assert.ok(op.touched.has(1));
  ok('append(1) on empty', l);

  const p = new DoublyLinkedList();
  p.prepend(node(9));
  assert.strictEqual(p.head, p.tail);
  ok('prepend(9) on empty', p);
});

check('insert works at the head, tail and middle, and on lists of 0, 1 and 2 nodes', () => {
  // size 0: any k lands in the only slot
  for (const k of [0, 5, -3]) {
    const l = new DoublyLinkedList();
    l.insertAt(k, node(1));
    assert.deepStrictEqual(forward(l), [1]);
    ok(`insertAt(${k}) on empty`, l);
  }
  // size 1
  let l = listOf(1);
  l.insertAt(0, node(2)); ok('insertAt(0) on [1]', l);
  assert.deepStrictEqual(forward(l), [2, 1]);
  l = listOf(1);
  l.insertAt(1, node(2)); ok('insertAt(1) on [1]', l);
  assert.deepStrictEqual(forward(l), [1, 2]);
  l = listOf(1);
  l.insertAfter(1, node(2)); ok('insertAfter(1) on [1]', l);
  assert.deepStrictEqual(forward(l), [1, 2]);
  assert.strictEqual(l.tail.id, 2);
  // size 2
  l = listOf(1, 2);
  l.insertAt(1, node(3)); ok('insertAt(1) on [1,2] (middle)', l);
  assert.deepStrictEqual(forward(l), [1, 3, 2]);
  l = listOf(1, 2);
  l.insertAfter(1, node(3)); ok('insertAfter(1) on [1,2] (middle)', l);
  assert.deepStrictEqual(forward(l), [1, 3, 2]);
  l = listOf(1, 2);
  l.insertAfter(2, node(3)); ok('insertAfter(2) on [1,2] (tail)', l);
  assert.deepStrictEqual(forward(l), [1, 2, 3]);
  assert.strictEqual(l.tail.id, 3);
  // clamping and a longer middle
  l = listOf(1, 2, 3, 4);
  l.insertAt(99, node(5)); assert.deepStrictEqual(forward(l), [1, 2, 3, 4, 5]); ok('insertAt(99) clamps to tail', l);
  l.insertAt(-1, node(6)); assert.deepStrictEqual(forward(l), [6, 1, 2, 3, 4, 5]); ok('insertAt(-1) clamps to head', l);
  l.insertAt(3, node(7)); assert.deepStrictEqual(forward(l), [6, 1, 2, 7, 3, 4, 5]); ok('insertAt(3) middle', l);
  assert.throws(() => l.insertAfter(404, node(8)), /not found/);

  // remove: head, tail, middle, on sizes 1 and 2 and 3
  l = listOf(1, 2); l.remove(1); assert.deepStrictEqual(forward(l), [2]); ok('remove head of [1,2]', l);
  l = listOf(1, 2); l.remove(2); assert.deepStrictEqual(forward(l), [1]); ok('remove tail of [1,2]', l);
  l = listOf(1, 2, 3); l.remove(2); assert.deepStrictEqual(forward(l), [1, 3]); ok('remove middle of [1,2,3]', l);
  l = listOf(1, 2, 3); l.remove(1); assert.deepStrictEqual(forward(l), [2, 3]); ok('remove head of [1,2,3]', l);
  l = listOf(1, 2, 3); l.remove(3); assert.deepStrictEqual(forward(l), [1, 2]); ok('remove tail of [1,2,3]', l);
  assert.throws(() => l.remove(404), /not found/);

  // remove returns the op record plus the removed node
  l = listOf(1, 2, 3);
  const op = l.remove(2);
  opShape(op);
  assert.strictEqual(op.removed.id, 2);
  assert.strictEqual(op.removed.prev, null);
  assert.strictEqual(op.removed.next, null);
  assert.deepStrictEqual([...op.touched].sort(), [1, 2, 3]); // both neighbours rewired, node 2 deleted
  assert.strictEqual(op.pointersChanged, 2); // 1.next and 3.prev

  // move: moveAfter and moveToHead at head, tail and middle, on sizes 2 and 3
  l = listOf(1, 2); l.moveAfter(1, 2); assert.deepStrictEqual(forward(l), [2, 1]); ok('moveAfter(1,2) on [1,2]', l);
  l = listOf(1, 2); l.moveToHead(2); assert.deepStrictEqual(forward(l), [2, 1]); ok('moveToHead(2) on [1,2]', l);
  l = listOf(1, 2, 3); l.moveAfter(1, 3); assert.deepStrictEqual(forward(l), [2, 3, 1]); ok('move head after tail', l);
  assert.strictEqual(l.tail.id, 1);
  l = listOf(1, 2, 3); l.moveAfter(3, 1); assert.deepStrictEqual(forward(l), [1, 3, 2]); ok('move tail into middle', l);
  assert.strictEqual(l.tail.id, 2);
  l = listOf(1, 2, 3); l.moveAfter(2, 3); assert.deepStrictEqual(forward(l), [1, 3, 2]); ok('move middle to tail', l);
  l = listOf(1, 2, 3); l.moveToHead(3); assert.deepStrictEqual(forward(l), [3, 1, 2]); ok('moveToHead(tail)', l);
  l = listOf(1, 2, 3); l.moveToHead(2); assert.deepStrictEqual(forward(l), [2, 1, 3]); ok('moveToHead(middle)', l);
  l = listOf(1, 2, 3, 4); l.moveAfter(2, 3); assert.deepStrictEqual(forward(l), [1, 3, 2, 4]); ok('move after its next', l);
  l = listOf(1, 2, 3, 4); l.moveAfter(4, 1); assert.deepStrictEqual(forward(l), [1, 4, 2, 3]); ok('move tail after head', l);
  assert.throws(() => l.moveAfter(404, 1), /not found/);
  assert.throws(() => l.moveAfter(1, 404), /not found/);
  assert.throws(() => l.moveToHead(404), /not found/);

  // a move touches at most 6 rows' worth of pointers
  l = listOf(1, 2, 3, 4, 5);
  const mv = l.moveAfter(2, 4);
  opShape(mv);
  assert.ok(mv.pointersChanged <= 6, `move changed ${mv.pointersChanged} pointers`);
  assert.ok(mv.touched.size <= 5);
  ok('moveAfter(2,4) on 5 nodes', l);
});

check('moveAfter(x, x) does nothing and returns pointersChanged: 0', () => {
  const l = listOf(1, 2, 3);
  const op = l.moveAfter(2, 2);
  opShape(op);
  assert.strictEqual(op.pointersChanged, 0);
  assert.strictEqual(op.touched.size, 0);
  assert.deepStrictEqual(forward(l), [1, 2, 3]);
  ok('moveAfter(2,2)', l);
  // the other "nothing to move" cases are no-ops too
  assert.strictEqual(l.moveAfter(2, 1).pointersChanged, 0); // already right after 1
  assert.strictEqual(l.moveToHead(1).pointersChanged, 0);   // already the head
  const one = listOf(1);
  assert.strictEqual(one.moveAfter(1, 1).pointersChanged, 0);
  ok('one-node list after no-op moves', one);
});

check('removing the only node leaves head, tail and size as null, null and 0', () => {
  const l = listOf(1);
  const op = l.remove(1);
  assert.strictEqual(l.head, null);
  assert.strictEqual(l.tail, null);
  assert.strictEqual(l.size, 0);
  assert.strictEqual(op.removed.id, 1);
  assert.ok(op.touched.has(1));
  ok('remove only node', l);
  // and the list is usable again
  l.append(node(2));
  ok('append after emptying', l);
});

check('validate() passes after every operation and fails on broken pointers', () => {
  const l = new DoublyLinkedList();
  l.validate();
  const steps = [
    () => l.append(node(1)),
    () => l.append(node(2)),
    () => l.prepend(node(3)),
    () => l.insertAt(2, node(4)),
    () => l.insertAfter(1, node(5)),
    () => l.moveAfter(3, 2),
    () => l.moveToHead(2),
    () => l.remove(4),
    () => l.mergeSort((a, b) => a.title.localeCompare(b.title)),
    () => l.remove(l.head.id),
    () => l.remove(l.tail.id),
  ];
  steps.forEach((step, i) => {
    step();
    ok(`after step ${i + 1}`, l);
  });
  // validate really does catch corruption
  const bad = listOf(1, 2, 3);
  bad.head.next.prev = null;
  assert.throws(() => bad.validate(), /validate/);
  const bad2 = listOf(1, 2, 3);
  bad2.size = 4;
  assert.throws(() => bad2.validate(), /validate/);
  const bad3 = listOf(1, 2, 3);
  bad3.tail = bad3.head.next;
  assert.throws(() => bad3.validate(), /validate/);
});

check('mergeSort by band is stable, fixes every prev and sets tail', () => {
  const l = new DoublyLinkedList();
  // [id, title, band]; ids on the same band are in insertion order
  const rows = [
    [1, 'Zeta', 'Wolves'], [2, 'Alpha', 'Moth'], [3, 'Mid', 'Wolves'], [4, 'Bravo', 'Atlas'],
    [5, 'Echo', 'Moth'], [6, 'Delta', 'Atlas'], [7, 'Cadence', 'Wolves'],
  ];
  rows.forEach(([id, t, b]) => l.append(node(id, t, b)));
  show('before sort', l);
  const byBand = (a, b) => a.band.localeCompare(b.band);
  const op = l.mergeSort(byBand);
  opShape(op);
  assert.strictEqual(op.name, 'mergeSort');
  assert.strictEqual(op.complexity, 'O(n log n)');
  ok('after sort by band', l);
  // Atlas(4,6) Moth(2,5) Wolves(1,3,7): ties keep their old order
  assert.deepStrictEqual(forward(l), [4, 6, 2, 5, 1, 3, 7]);
  assert.strictEqual(l.tail.id, 7);
  assert.strictEqual(l.head.prev, null);
  assert.strictEqual(l.tail.next, null);
  for (const n of l) { // every prev points at the real previous node
    if (n.next) assert.strictEqual(n.next.prev, n);
  }
  assert.ok(op.pointersChanged > 0 && op.touched.size > 0);

  // descending is the same sort with the comparison flipped; stability still holds
  l.mergeSort((a, b) => byBand(b, a));
  ok('after sort by band desc', l);
  assert.deepStrictEqual(forward(l), [1, 3, 7, 2, 5, 4, 6]);

  // by title, and sorting an already sorted list changes nothing
  l.mergeSort((a, b) => a.title.localeCompare(b.title));
  ok('after sort by title', l);
  assert.deepStrictEqual(Array.from(l, (n) => n.song.title), ['Alpha', 'Bravo', 'Cadence', 'Delta', 'Echo', 'Zeta', 'Mid'].sort());
  const again = l.mergeSort((a, b) => a.title.localeCompare(b.title));
  assert.strictEqual(again.pointersChanged, 0);
  assert.strictEqual(again.touched.size, 0);

  // sizes 0, 1, 2
  const e = new DoublyLinkedList();
  assert.strictEqual(e.mergeSort(byBand).pointersChanged, 0); ok('sort empty', e);
  const one = listOf(1);
  assert.strictEqual(one.mergeSort(byBand).pointersChanged, 0); ok('sort one node', one);
  const two = new DoublyLinkedList();
  two.append(node(1, 'a', 'B')); two.append(node(2, 'b', 'A'));
  two.mergeSort(byBand);
  assert.deepStrictEqual(forward(two), [2, 1]); ok('sort two nodes', two);
  assert.strictEqual(two.tail.id, 1);
});

check('find reports how many nodes it checked', () => {
  const l = new DoublyLinkedList();
  l.append(node(1, 'Song A', 'Wolves'));
  l.append(node(2, 'Song B', 'Moth'));
  l.append(node(3, 'Song C', 'Wolves'));
  l.append(node(4, 'Song D', 'Atlas'));
  const hit = l.find((s) => s.band === 'Wolves');
  assert.deepStrictEqual([...hit.matches].sort(), [1, 3]);
  assert.strictEqual(hit.checked, 4); // a linear walk checks every node
  const miss = l.find((s) => s.band === 'Nobody');
  assert.strictEqual(miss.matches.size, 0);
  assert.strictEqual(miss.checked, 4);
  const empty = new DoublyLinkedList().find(() => true);
  assert.strictEqual(empty.checked, 0);
  assert.strictEqual(empty.matches.size, 0);
  assert.strictEqual(l.getNode(3).id, 3);
  assert.strictEqual(l.getNode(404), null);
  console.log(`  find band=Wolves -> matches ${[...hit.matches]}, checked ${hit.checked}`);
});

check('toArray gives prevId/nextId that mirror the pointers', () => {
  const l = listOf(1, 2, 3);
  const arr = l.toArray();
  assert.deepStrictEqual(
    arr.map((r) => [r.id, r.prevId, r.nextId]),
    [[1, null, 2], [2, 1, 3], [3, 2, null]]
  );
  assert.deepStrictEqual(new DoublyLinkedList().toArray(), []);
  assert.deepStrictEqual(Object.keys(arr[0]).sort(), ['id', 'nextId', 'prevId', 'song']);
});

check('random operations match a plain-array model (3000 steps)', () => {
  let seed = 12345;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const l = new DoublyLinkedList();
  let model = []; // ids in order
  const songs = new Map();
  let nextId = 1;
  const fresh = () => {
    const id = nextId++;
    const n = node(id, `t${rand(8)}`, `b${rand(4)}`);
    songs.set(id, n.song);
    return n;
  };
  for (let step = 0; step < 3000; step++) {
    const pick = rand(model.length === 0 ? 3 : 9);
    let op;
    if (pick === 0) { const n = fresh(); op = l.append(n); model.push(n.id); }
    else if (pick === 1) { const n = fresh(); op = l.prepend(n); model.unshift(n.id); }
    else if (pick === 2) { const n = fresh(); const k = rand(model.length + 3) - 1; op = l.insertAt(k, n); model.splice(Math.max(0, Math.min(k, model.length)), 0, n.id); }
    else if (pick === 3) { const n = fresh(); const t = model[rand(model.length)]; op = l.insertAfter(t, n); model.splice(model.indexOf(t) + 1, 0, n.id); }
    else if (pick === 4) { const id = model[rand(model.length)]; op = l.remove(id); model.splice(model.indexOf(id), 1); }
    else if (pick === 5) {
      const id = model[rand(model.length)]; const t = model[rand(model.length)];
      op = l.moveAfter(id, t);
      if (id !== t) { model.splice(model.indexOf(id), 1); model.splice(model.indexOf(t) + 1, 0, id); }
    }
    else if (pick === 6) { const id = model[rand(model.length)]; op = l.moveToHead(id); model.splice(model.indexOf(id), 1); model.unshift(id); }
    else if (pick === 7) {
      op = l.mergeSort((a, b) => a.band.localeCompare(b.band)); // stable: Array.sort is stable in Node 22
      model = model.slice().sort((a, b) => songs.get(a).band.localeCompare(songs.get(b).band));
    }
    else { const q = `b${rand(4)}`; const r = l.find((s) => s.band === q); assert.strictEqual(r.checked, model.length); continue; }
    opShape(op);
    l.validate();
    assert.deepStrictEqual(forward(l), model, `step ${step}`);
    assert.deepStrictEqual(backward(l), model.slice().reverse(), `step ${step} backward`);
    assert.strictEqual(l.size, model.length);
  }
  console.log(`  finished with ${l.size} nodes`);
});

check('the class has no arrays: no [], new Array or .push( in DoublyLinkedList.js', () => {
  const src = fs.readFileSync(path.join(__dirname, 'DoublyLinkedList.js'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/\[\s*\]/.test(code), 'found []');
  assert.ok(!/new\s+Array/.test(code), 'found new Array');
  assert.ok(!/\.push\(/.test(code), 'found .push(');
  // Array.from may only appear inside toArray
  const uses = code.match(/Array\.\w+/g) || [];
  assert.deepStrictEqual(uses, ['Array.from']);
  const toArray = code.slice(code.indexOf('toArray()'), code.indexOf('validate()'));
  assert.ok(toArray.includes('Array.from'), 'Array.from must be inside toArray');
  // the class holds only head, tail and size
  const ctor = code.slice(code.indexOf('class DoublyLinkedList'), code.indexOf('append(node)'));
  const fields = (ctor.match(/this\.\w+\s*=/g) || []).map((s) => s.replace(/this\.|\s*=/g, ''));
  assert.deepStrictEqual(fields, ['head', 'tail', 'size']);
  console.log('  clean');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
