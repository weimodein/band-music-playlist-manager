// M4 verification: node server/routes/check-playlists.js
// Starts the app on a free port with a temporary database, then drives every playlist route over HTTP
// as two users. Every list change is followed by a fresh GET that must match the response's nodes.

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tracklink-m4-'));
process.env.TRACKLINK_DB = path.join(tmpDir, 'check.db');
process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');

const { createApp } = require('../app');
const { getDb, closeDb } = require('../db');
const repo = require('../repo/playlistRepo');
const { silentMp3 } = require('../seed');

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`\nPASS  ${name}`);
  } catch (err) {
    failed++;
    console.log(`\nFAIL  ${name}\n      ${err.stack.split('\n').slice(0, 5).join('\n      ')}`);
  }
}
const log = (...a) => console.log('  ', ...a);

let base = '';
class Client {
  constructor() {
    this.cookie = '';
  }
  async call(method, url, body) {
    const init = { method, headers: {} };
    if (this.cookie) init.headers.cookie = this.cookie;
    if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(base + url, init);
    const set = res.headers.getSetCookie();
    if (set.length) this.cookie = set[0].split(';')[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  async upload(title, band) {
    const form = new FormData();
    form.append('title', title);
    form.append('band', band);
    form.append('file', new Blob([silentMp3(1)], { type: 'audio/mpeg' }), 'x.mp3');
    const res = await fetch(base + '/api/songs', { method: 'POST', headers: { cookie: this.cookie }, body: form });
    assert.strictEqual(res.status, 201);
    return (await res.json()).song;
  }
}

// ---- assertions shared by every check ----

// following nextId from headId and prevId from tailId must both visit the nodes in order
function assertChain(body) {
  const { playlist, nodes } = body;
  assert.strictEqual(playlist.size, nodes.length, 'size');
  assert.strictEqual(playlist.headId, nodes.length ? nodes[0].id : null, 'headId');
  assert.strictEqual(playlist.tailId, nodes.length ? nodes[nodes.length - 1].id : null, 'tailId');
  nodes.forEach((n, i) => {
    assert.strictEqual(n.prevId, i === 0 ? null : nodes[i - 1].id, `prevId of node ${n.id}`);
    assert.strictEqual(n.nextId, i === nodes.length - 1 ? null : nodes[i + 1].id, `nextId of node ${n.id}`);
    assert.deepStrictEqual(Object.keys(n).sort(), ['id', 'nextId', 'prevId', 'song']); // no position field
    assert.deepStrictEqual(Object.keys(n.song).sort(), ['band', 'id', 'title', 'url']);
  });
}
function assertOp(op, name, complexityStart) {
  assert.ok(op, 'op is missing');
  assert.strictEqual(op.name, name);
  assert.ok(op.complexity.startsWith(complexityStart), `complexity ${op.complexity}`);
  assert.ok(Number.isInteger(op.pointersChanged));
  assert.ok(Array.isArray(op.touched) && op.touched.every(Number.isInteger));
}
const songIds = (body) => body.nodes.map((n) => n.song.id);
const nodeIds = (body) => body.nodes.map((n) => n.id);
const titles = (body) => body.nodes.map((n) => n.song.title);
function show(label, body) {
  const op = body.op ? `  [${body.op.name} ${body.op.complexity}, ${body.op.pointersChanged} pointers, touched ${body.op.touched}]` : '';
  console.log(`   ${label.padEnd(18)} HEAD <-> ${body.nodes.map((n) => `#${n.id} ${n.song.title}`).join(' <-> ') || '(empty)'} <-> TAIL${op}`);
}

async function main() {
  const server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;

  const alice = new Client();
  const bob = new Client();
  const anon = new Client();
  for (const [c, name] of [[alice, 'alice'], [bob, 'bob']]) {
    assert.strictEqual((await c.call('POST', '/api/auth/register', { username: name, password: `${name}-pass1` })).status, 201);
  }
  const S1 = await alice.upload('Neon Rain', 'The Static');
  const S2 = await alice.upload('alpha dawn', 'Moth');
  const S3 = await alice.upload('Zebra Crossing', 'The Static');
  const S4 = await alice.upload('Bravo', 'moth');
  const S5 = await alice.upload('Echo Static', 'Atlas');
  const B1 = await bob.upload('Bob Song', 'Bobs');

  const db = getDb();
  const rowCount = () => db.prepare('SELECT COUNT(*) AS c FROM playlist_nodes').get().c;

  // a list change: expects a status, then a fresh GET must return exactly the same playlist and nodes
  async function change(client, method, url, body, { status = 200, op } = {}) {
    const r = await client.call(method, url, body);
    assert.strictEqual(r.status, status, `${method} ${url} -> ${r.status} ${JSON.stringify(r.body)}`);
    assertChain(r.body);
    assert.strictEqual(r.body.current, null);
    if (op) assertOp(r.body.op, op[0], op[1]);
    const plId = r.body.playlist.id;
    const fresh = await client.call('GET', `/api/playlists/${plId}`);
    assert.strictEqual(fresh.status, 200);
    assert.deepStrictEqual(fresh.body.nodes, r.body.nodes, `${method} ${url}: nodes differ from a fresh GET`);
    assert.deepStrictEqual(fresh.body.playlist, r.body.playlist);
    repo.load(plId).validate(); // and the saved rows form a valid list
    return r.body;
  }

  // ------------------------------------------------------------------
  let P; // the main playlist id (alice)
  await check('playlist CRUD: create, list, get, rename, delete', async () => {
    const made = await alice.call('POST', '/api/playlists', { name: '  Road Trip ' });
    assert.strictEqual(made.status, 201);
    assertChain(made.body);
    assert.deepStrictEqual(made.body.playlist, { id: made.body.playlist.id, name: 'Road Trip', coverUrl: null, headId: null, tailId: null, size: 0 });
    assert.deepStrictEqual(made.body.nodes, []);
    assertOp(made.body.op, 'newList', 'O(1)');
    log('create ->', JSON.stringify(made.body.playlist), 'HEAD and TAIL are both null');
    P = made.body.playlist.id;

    const second = await alice.call('POST', '/api/playlists', { name: 'Throwaway' });
    const list = await alice.call('GET', '/api/playlists');
    assert.deepStrictEqual(list.body, [{ id: P, name: 'Road Trip', size: 0, coverUrl: null }, { id: second.body.playlist.id, name: 'Throwaway', size: 0, coverUrl: null }]);

    const got = await alice.call('GET', `/api/playlists/${P}`);
    assert.strictEqual(got.status, 200);
    assert.strictEqual(got.body.op, null);
    assert.strictEqual(got.body.current, null);

    const renamed = await alice.call('PATCH', `/api/playlists/${P}`, { name: 'Late Night Mix' });
    assert.strictEqual(renamed.status, 200);
    assert.strictEqual(renamed.body.playlist.name, 'Late Night Mix');
    assert.strictEqual((await alice.call('GET', `/api/playlists/${P}`)).body.playlist.name, 'Late Night Mix');

    // delete removes the list and its nodes
    const t = second.body.playlist.id;
    await change(alice, 'POST', `/api/playlists/${t}/nodes`, { songId: S1.id, where: 'tail' }, { status: 201 });
    const before = rowCount();
    assert.strictEqual((await alice.call('GET', '/api/playlists')).body.find((p) => p.id === t).size, 1);
    assert.strictEqual((await alice.call('DELETE', `/api/playlists/${t}`)).status, 204);
    assert.strictEqual(rowCount(), before - 1, 'its node row was not deleted');
    assert.strictEqual((await alice.call('GET', `/api/playlists/${t}`)).status, 404);
    assert.strictEqual((await alice.call('DELETE', `/api/playlists/${t}`)).status, 404);
    assert.ok(db.prepare('SELECT id FROM songs WHERE id = ?').get(S1.id), 'deleting a playlist must keep the song');
    for (const url of ['/api/playlists/abc', '/api/playlists/0', '/api/playlists/-1', '/api/playlists/1.5']) {
      assert.strictEqual((await alice.call('GET', url)).status, 404, url);
    }
  });

  await check('each insert mode (head, tail, position, after) puts the song where expected', async () => {
    const url = `/api/playlists/${P}/nodes`;
    const add = (song, extra, op) => change(alice, 'POST', url, { songId: song.id, ...extra }, { status: 201, op });
    let b;
    b = await add(S1, { where: 'tail' }, ['append', 'O(1)']);
    show('tail S1', b);
    assert.deepStrictEqual(songIds(b), [S1.id]);
    assert.strictEqual(b.playlist.headId, b.playlist.tailId); // a one-node list: head and tail are the same node
    b = await add(S2, { where: 'tail' }, ['append', 'O(1)']);
    assert.deepStrictEqual(songIds(b), [S1.id, S2.id]);
    b = await add(S3, { where: 'head' }, ['prepend', 'O(1)']);
    show('head S3', b);
    assert.deepStrictEqual(songIds(b), [S3.id, S1.id, S2.id]);
    b = await add(S4, { where: 'index', index: 1 }, ['insertAt', 'O(n)']);
    show('index 1 S4', b);
    assert.deepStrictEqual(songIds(b), [S3.id, S4.id, S1.id, S2.id]);
    b = await add(S5, { where: 'index', index: 0 }, ['insertAt', 'O(n)']);
    assert.deepStrictEqual(songIds(b), [S5.id, S3.id, S4.id, S1.id, S2.id]);
    b = await add(S1, { where: 'index', index: 5 }, ['insertAt', 'O(n)']); // index === size: the end
    show('index 5 S1 again', b);
    assert.deepStrictEqual(songIds(b), [S5.id, S3.id, S4.id, S1.id, S2.id, S1.id]);
    assert.strictEqual(new Set(nodeIds(b)).size, 6, 'the same song twice must be two nodes');
    const s3Node = b.nodes[1].id;
    b = await add(S2, { where: 'after', afterId: s3Node }, ['insertAfter', 'O(n)']);
    show('after S3 node', b);
    assert.deepStrictEqual(songIds(b), [S5.id, S3.id, S2.id, S4.id, S1.id, S2.id, S1.id]);
    const tailNode = b.playlist.tailId;
    b = await add(S4, { where: 'after', afterId: tailNode }, ['insertAfter', 'O(n)']); // after the tail: becomes the tail
    assert.deepStrictEqual(songIds(b).slice(-2), [S1.id, S4.id]);
    assert.strictEqual(b.nodes.at(-1).song.id, S4.id);
    assert.strictEqual(b.playlist.tailId, b.nodes.at(-1).id);
    assert.strictEqual(b.playlist.size, 8);
    assert.ok(b.op.touched.includes(b.playlist.tailId) && b.op.touched.includes(tailNode));
    // the playlist list shows the count
    assert.strictEqual((await alice.call('GET', '/api/playlists')).body.find((p) => p.id === P).size, 8);
  });

  await check('moving with afterId: null puts the node at the head; other moves relink as expected', async () => {
    const url = (id) => `/api/playlists/${P}/nodes/${id}/move`;
    let b = (await alice.call('GET', `/api/playlists/${P}`)).body;
    const ids = nodeIds(b); // [S5 S3 S2 S4 S1 S2 S1 S4]
    show('start', b);

    b = await change(alice, 'PATCH', url(ids[7]), { afterId: null }, { op: ['moveToHead', 'O(n)'] }); // tail -> head
    show('tail to head', b);
    assert.deepStrictEqual(nodeIds(b), [ids[7], ...ids.slice(0, 7)]);
    assert.strictEqual(b.playlist.headId, ids[7]);
    assert.strictEqual(b.playlist.tailId, ids[6]);

    b = await change(alice, 'PATCH', url(ids[3]), { afterId: null }); // a middle node -> head
    assert.strictEqual(b.nodes[0].id, ids[3]);

    b = await change(alice, 'PATCH', url(ids[3]), { afterId: null }); // already the head: nothing changes
    assert.strictEqual(b.op.pointersChanged, 0);
    assert.deepStrictEqual(b.op.touched, []);

    b = await change(alice, 'PATCH', url(ids[0]), { afterId: ids[6] }, { op: ['moveAfter', 'O(n)'] }); // head-ish node -> after the tail
    show('after the tail', b);
    assert.strictEqual(b.nodes.at(-1).id, ids[0]);
    assert.strictEqual(b.playlist.tailId, ids[0]);
    assert.ok(b.op.pointersChanged <= 6 && b.op.touched.length <= 5);

    const mid = nodeIds(b);
    b = await change(alice, 'PATCH', url(mid[2]), { afterId: mid[5] }); // a middle move
    assert.deepStrictEqual(nodeIds(b), [mid[0], mid[1], mid[3], mid[4], mid[5], mid[2], ...mid.slice(6)]);
    show('middle move', b);

    const cur = nodeIds(b);
    b = await change(alice, 'PATCH', url(cur[4]), { afterId: cur[4] }); // after itself: nothing changes
    assert.strictEqual(b.op.pointersChanged, 0);
    assert.deepStrictEqual(nodeIds(b), cur);
  });

  await check('sorting returns complexity O(n log n) with the nodes in order', async () => {
    const url = `/api/playlists/${P}/sort`;
    const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
    const expectSorted = (before, by, sign) =>
      before.slice().sort((a, b) => sign * collator.compare(a.song[by], b.song[by])).map((n) => n.id); // Array.sort is stable

    for (const [by, dir] of [['title', 'asc'], ['band', 'asc'], ['band', 'desc'], ['title', 'desc']]) {
      const before = (await alice.call('GET', `/api/playlists/${P}`)).body;
      const b = await change(alice, 'POST', url, { by, dir }, { op: ['mergeSort', 'O(n log n)'] });
      assert.strictEqual(b.op.complexity, 'O(n log n)');
      assert.deepStrictEqual(nodeIds(b), expectSorted(before.nodes, by, dir === 'asc' ? 1 : -1), `${by} ${dir}`);
      show(`${by} ${dir}`, b);
      // sorting what is already sorted rewrites nothing
      const again = await change(alice, 'POST', url, { by, dir });
      assert.strictEqual(again.op.pointersChanged, 0);
      assert.deepStrictEqual(again.op.touched, []);
      assert.deepStrictEqual(nodeIds(again), nodeIds(b));
    }
    // the expected order above comes from a stable sort, so 'Moth' and 'moth' (equal bands) keep their old order
    // dir defaults to asc
    const dflt = await change(alice, 'POST', url, { by: 'title' }, { op: ['mergeSort', 'O(n log n)'] });
    assert.deepStrictEqual(titles(dflt).map((t) => t.toLowerCase()), titles(dflt).map((t) => t.toLowerCase()).sort());
  });

  await check('search returns the matching node ids and how many nodes it checked', async () => {
    const cur = (await alice.call('GET', `/api/playlists/${P}`)).body;
    const q = async (text) => alice.call('GET', `/api/playlists/${P}/search?q=${encodeURIComponent(text)}`);

    let r = await q('STATIC'); // matches the band "The Static" and the title "Echo Static", ignoring case
    assert.strictEqual(r.status, 200);
    const expected = cur.nodes.filter((n) => [S1.id, S3.id, S5.id].includes(n.song.id)).map((n) => n.id);
    assert.deepStrictEqual(r.body, { matches: expected, checked: cur.nodes.length });
    log('q=STATIC ->', JSON.stringify(r.body));

    r = await q('moth'); // "Moth" and "moth" bands
    assert.deepStrictEqual(r.body.matches, cur.nodes.filter((n) => n.song.band.toLowerCase() === 'moth').map((n) => n.id));
    r = await q('  neon  '); // trimmed; matches a title
    assert.deepStrictEqual(r.body.matches, cur.nodes.filter((n) => n.song.id === S1.id).map((n) => n.id));
    r = await q('no such thing');
    assert.deepStrictEqual(r.body, { matches: [], checked: cur.nodes.length }); // a miss still walks every node
    for (const bad of ['', '   ']) assert.strictEqual((await q(bad)).status, 400);
    assert.strictEqual((await alice.call('GET', `/api/playlists/${P}/search`)).status, 400);
    assert.strictEqual((await q('x'.repeat(101))).status, 400);
    // an empty playlist checks 0 nodes
    const empty = (await alice.call('POST', '/api/playlists', { name: 'Empty' })).body.playlist.id;
    assert.deepStrictEqual((await alice.call('GET', `/api/playlists/${empty}/search?q=a`)).body, { matches: [], checked: 0 });
    // search is read-only
    assert.deepStrictEqual((await alice.call('GET', `/api/playlists/${P}`)).body.nodes, cur.nodes);
  });

  await check('removing nodes (head, middle, tail, last one) relinks and saves', async () => {
    let b = (await alice.call('GET', `/api/playlists/${P}`)).body;
    const rows0 = rowCount();
    const url = (id) => `/api/playlists/${P}/nodes/${id}`;
    const ids = nodeIds(b);

    b = await change(alice, 'DELETE', url(ids[0]), undefined, { op: ['remove', 'O(n)'] }); // head
    assert.deepStrictEqual(nodeIds(b), ids.slice(1));
    assert.ok(b.op.touched.includes(ids[0]) && b.op.touched.includes(ids[1]));
    assert.strictEqual(b.nodes[0].prevId, null);

    b = await change(alice, 'DELETE', url(ids[4])); // middle
    assert.ok(!nodeIds(b).includes(ids[4]));
    assert.strictEqual(b.op.pointersChanged, 2);
    show('middle removed', b);

    const last = nodeIds(b).at(-1);
    b = await change(alice, 'DELETE', url(last)); // tail
    assert.strictEqual(b.playlist.tailId, b.nodes.at(-1).id);
    assert.strictEqual(b.nodes.at(-1).nextId, null);
    assert.strictEqual(rowCount(), rows0 - 3, 'removed node rows must be deleted');

    assert.strictEqual((await alice.call('DELETE', url(last))).status, 404); // already gone
    assert.strictEqual((await alice.call('DELETE', url(99999))).status, 404);

    // remove everything: head and tail end up null
    for (const id of nodeIds(b)) b = await change(alice, 'DELETE', url(id));
    assert.deepStrictEqual(b.playlist, { id: P, name: 'Late Night Mix', coverUrl: null, headId: null, tailId: null, size: 0 });
    assert.deepStrictEqual(b.nodes, []);
    assert.deepStrictEqual(db.prepare('SELECT head_node_id, tail_node_id FROM playlists WHERE id = ?').get(P), { head_node_id: null, tail_node_id: null });
    show('all removed', b);
    // an empty list still works
    b = await change(alice, 'POST', `/api/playlists/${P}/nodes`, { songId: S1.id, where: 'head' }, { status: 201 });
    assert.strictEqual(b.nodes.length, 1);
  });

  await check("another user's playlist returns 404 on every route, and signed-out requests return 401", async () => {
    // give alice's playlist some content to protect
    for (const s of [S2, S3]) await change(alice, 'POST', `/api/playlists/${P}/nodes`, { songId: s.id, where: 'tail' }, { status: 201 });
    const before = (await alice.call('GET', `/api/playlists/${P}`)).body;
    const [n1, n2] = nodeIds(before);
    const routes = [
      ['GET', `/api/playlists/${P}`],
      ['PATCH', `/api/playlists/${P}`, { name: 'hacked' }],
      ['DELETE', `/api/playlists/${P}`],
      ['POST', `/api/playlists/${P}/nodes`, { songId: B1.id, where: 'tail' }],
      ['PATCH', `/api/playlists/${P}/nodes/${n1}/move`, { afterId: null }],
      ['DELETE', `/api/playlists/${P}/nodes/${n1}`],
      ['POST', `/api/playlists/${P}/sort`, { by: 'title' }],
      ['GET', `/api/playlists/${P}/search?q=a`],
    ];
    for (const [method, url, body] of routes) {
      const r = await bob.call(method, url, body);
      assert.strictEqual(r.status, 404, `bob ${method} ${url} -> ${r.status}`);
      log(`bob ${method.padEnd(6)} ${url.replace(/\/api\/playlists\/\d+/, '/api/playlists/:id')} -> 404`);
      const s = await anon.call(method, url, body);
      assert.strictEqual(s.status, 401, `anon ${method} ${url}`);
    }
    assert.strictEqual((await anon.call('GET', '/api/playlists')).status, 401);
    assert.deepStrictEqual((await alice.call('GET', `/api/playlists/${P}`)).body, before); // nothing changed

    // bob only sees his own playlists
    assert.deepStrictEqual((await bob.call('GET', '/api/playlists')).body, []);
    const bp = (await bob.call('POST', '/api/playlists', { name: 'Bobs list' })).body.playlist.id;
    assert.deepStrictEqual((await alice.call('GET', '/api/playlists')).body.map((p) => p.id).includes(bp), false);

    // songs and nodes cannot cross over either
    assert.strictEqual((await bob.call('POST', `/api/playlists/${bp}/nodes`, { songId: S1.id, where: 'tail' })).status, 404); // alice's song
    assert.strictEqual((await alice.call('POST', `/api/playlists/${P}/nodes`, { songId: B1.id, where: 'tail' })).status, 404); // bob's song
    const bobNode = (await change(bob, 'POST', `/api/playlists/${bp}/nodes`, { songId: B1.id, where: 'tail' }, { status: 201 })).nodes[0].id;
    assert.strictEqual((await alice.call('DELETE', `/api/playlists/${P}/nodes/${bobNode}`)).status, 404); // a node of another playlist
    assert.strictEqual((await alice.call('PATCH', `/api/playlists/${P}/nodes/${n2}/move`, { afterId: bobNode })).status, 400);
    assert.strictEqual((await alice.call('POST', `/api/playlists/${P}/nodes`, { songId: S1.id, where: 'after', afterId: bobNode })).status, 400);
    assert.deepStrictEqual((await alice.call('GET', `/api/playlists/${P}`)).body, before);
    assert.strictEqual((await bob.call('GET', `/api/playlists/${bp}`)).body.nodes.length, 1);
  });

  await check('a bad where, index or afterId returns 400 and changes nothing', async () => {
    const snapshot = async () =>
      JSON.stringify({
        playlist: (await alice.call('GET', `/api/playlists/${P}`)).body,
        rows: db.prepare('SELECT * FROM playlist_nodes ORDER BY id').all(),
        playlists: db.prepare('SELECT * FROM playlists ORDER BY id').all(),
      });
    const cur = (await alice.call('GET', `/api/playlists/${P}`)).body;
    const [n1, n2] = nodeIds(cur);
    const size = cur.nodes.length;
    const ok = S1.id;
    const bobNode = (await bob.call('GET', '/api/playlists')).body[0].id;
    const bobNodeId = (await bob.call('GET', `/api/playlists/${bobNode}`)).body.nodes[0].id;
    const nodes = `/api/playlists/${P}/nodes`;

    const cases = [
      // insert: where
      ['POST', nodes, { songId: ok, where: 'middle' }, 400, 'unknown where'],
      ['POST', nodes, { songId: ok }, 400, 'missing where'],
      ['POST', nodes, { songId: ok, where: 5 }, 400, 'where is a number'],
      // insert: index
      ['POST', nodes, { songId: ok, where: 'index' }, 400, 'missing index'],
      ['POST', nodes, { songId: ok, where: 'index', index: -1 }, 400, 'negative index'],
      ['POST', nodes, { songId: ok, where: 'index', index: size + 1 }, 400, 'index past the end'],
      ['POST', nodes, { songId: ok, where: 'index', index: 1.5 }, 400, 'fractional index'],
      ['POST', nodes, { songId: ok, where: 'index', index: '1' }, 400, 'index as a string'],
      ['POST', nodes, { songId: ok, where: 'index', index: null }, 400, 'null index'],
      // insert: afterId
      ['POST', nodes, { songId: ok, where: 'after' }, 400, 'missing afterId'],
      ['POST', nodes, { songId: ok, where: 'after', afterId: 99999 }, 400, 'unknown afterId'],
      ['POST', nodes, { songId: ok, where: 'after', afterId: String(n1) }, 400, 'afterId as a string'],
      ['POST', nodes, { songId: ok, where: 'after', afterId: null }, 400, 'null afterId'],
      ['POST', nodes, { songId: ok, where: 'after', afterId: bobNodeId }, 400, "afterId in another user's playlist"],
      // insert: song
      ['POST', nodes, { where: 'tail' }, 400, 'missing songId'],
      ['POST', nodes, { songId: String(ok), where: 'tail' }, 400, 'songId as a string'],
      ['POST', nodes, { songId: 1.5, where: 'tail' }, 400, 'fractional songId'],
      ['POST', nodes, { songId: 99999, where: 'tail' }, 404, 'unknown song'],
      ['POST', nodes, { songId: B1.id, where: 'tail' }, 404, "another user's song"],
      // move
      ['PATCH', `${nodes}/${n1}/move`, {}, 400, 'move without afterId'],
      ['PATCH', `${nodes}/${n1}/move`, { afterId: 99999 }, 400, 'move after an unknown node'],
      ['PATCH', `${nodes}/${n1}/move`, { afterId: String(n2) }, 400, 'afterId as a string'],
      ['PATCH', `${nodes}/${n1}/move`, { afterId: bobNodeId }, 400, "move after another playlist's node"],
      ['PATCH', `${nodes}/99999/move`, { afterId: null }, 404, 'move an unknown node'],
      ['PATCH', `${nodes}/${bobNodeId}/move`, { afterId: null }, 404, "move another playlist's node"],
      ['PATCH', `${nodes}/abc/move`, { afterId: null }, 404, 'non-numeric node id'],
      // remove
      ['DELETE', `${nodes}/99999`, undefined, 404, 'remove an unknown node'],
      ['DELETE', `${nodes}/${bobNodeId}`, undefined, 404, "remove another playlist's node"],
      // sort
      ['POST', `/api/playlists/${P}/sort`, {}, 400, 'sort without by'],
      ['POST', `/api/playlists/${P}/sort`, { by: 'year' }, 400, 'sort by year'],
      ['POST', `/api/playlists/${P}/sort`, { by: 'title', dir: 'up' }, 400, 'sort dir up'],
      // names
      ['PATCH', `/api/playlists/${P}`, { name: '   ' }, 400, 'blank rename'],
      ['PATCH', `/api/playlists/${P}`, { name: 'x'.repeat(61) }, 400, 'rename too long'],
      ['PATCH', `/api/playlists/${P}`, { name: 42 }, 400, 'rename to a number'],
      ['PATCH', `/api/playlists/${P}`, {}, 400, 'rename without a name'],
    ];
    const before = await snapshot();
    for (const [method, url, body, status, label] of cases) {
      const r = await alice.call(method, url, body);
      assert.strictEqual(r.status, status, `${label}: got ${r.status} ${JSON.stringify(r.body)}`);
      assert.ok(r.body && r.body.error, `${label}: no error message`);
      assert.strictEqual(await snapshot(), before, `${label}: the request changed something`);
    }
    log(`${cases.length} bad requests: all rejected, and the playlist, every node row and every playlist row are unchanged`);
    assert.strictEqual((await alice.call('POST', '/api/playlists', { name: '' })).status, 400);
    assert.strictEqual((await alice.call('POST', '/api/playlists', {})).status, 400);
  });

  await check('a change is one transaction: a failed save leaves no half-written node', async () => {
    const before = JSON.stringify(db.prepare('SELECT * FROM playlist_nodes ORDER BY id').all());
    const ends = JSON.stringify(db.prepare('SELECT * FROM playlists ORDER BY id').all());
    // make the save step fail after createNode has already inserted the new node's row
    db.exec(`CREATE TRIGGER fail_update BEFORE UPDATE ON playlist_nodes BEGIN SELECT RAISE(ABORT, 'forced failure'); END`);
    const quiet = console.error;
    console.error = () => {};
    const r = await alice.call('POST', `/api/playlists/${P}/nodes`, { songId: S1.id, where: 'tail' });
    console.error = quiet;
    db.exec('DROP TRIGGER fail_update');
    assert.strictEqual(r.status, 500);
    assert.strictEqual(JSON.stringify(db.prepare('SELECT * FROM playlist_nodes ORDER BY id').all()), before, 'a node row was left behind');
    assert.strictEqual(JSON.stringify(db.prepare('SELECT * FROM playlists ORDER BY id').all()), ends);
    log('forced failure -> 500, and the new node row was rolled back');
    // the same request works once the failure is gone
    await change(alice, 'POST', `/api/playlists/${P}/nodes`, { songId: S1.id, where: 'tail' }, { status: 201 });
  });

  await check('the saved pointers rebuild the same list from scratch (what a reload sees)', async () => {
    const api = (await alice.call('GET', `/api/playlists/${P}`)).body;
    closeDb(); // the next request reopens the database file
    const again = (await alice.call('GET', `/api/playlists/${P}`)).body;
    assert.deepStrictEqual(again, api);
    const rows = getDb().prepare('SELECT id, prev_id, next_id FROM playlist_nodes WHERE playlist_id = ?').all(P);
    assert.deepStrictEqual(Object.keys(rows[0]), ['id', 'prev_id', 'next_id']);
    const pl = getDb().prepare('SELECT head_node_id, tail_node_id FROM playlists WHERE id = ?').get(P);
    assert.strictEqual(pl.head_node_id, api.playlist.headId);
    assert.strictEqual(pl.tail_node_id, api.playlist.tailId);
    log(`playlist ${P}: ${api.nodes.length} nodes, head ${pl.head_node_id}, tail ${pl.tail_node_id}`);
  });

  await new Promise((r) => server.close(r));
}

main()
  .catch((err) => {
    failed++;
    console.log('\nFAIL  script crashed\n', err);
  })
  .finally(() => {
    closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed === 0 ? 0 : 1);
  });
