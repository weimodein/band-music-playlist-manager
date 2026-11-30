// M2 verification: node server/repo/check.js
// Seeds a temporary database, then checks load, save, restart and deleteSong.

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

// point the app at a throwaway database before anything opens it
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tracklink-m2-'));
const dbFile = path.join(tmpDir, 'check.db');
process.env.TRACKLINK_DB = dbFile;

const { getDb, closeDb } = require('../db');
const repo = require('./playlistRepo');
const { seedDemo, SEED_ORDER } = require('../seed');

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`\nPASS  ${name}`);
  } catch (err) {
    failed++;
    console.log(`\nFAIL  ${name}\n      ${err.stack.split('\n').slice(0, 4).join('\n      ')}`);
  }
}

const titles = (list) => Array.from(list, (n) => n.song.title);
const ids = (list) => Array.from(list, (n) => n.id);
const rowsOf = (playlistId) =>
  getDb().prepare('SELECT id, prev_id, next_id FROM playlist_nodes WHERE playlist_id = ? ORDER BY id').all(playlistId);
const ends = (playlistId) =>
  getDb().prepare('SELECT head_node_id, tail_node_id FROM playlists WHERE id = ?').get(playlistId);
const totalChanges = () => getDb().prepare('SELECT total_changes() AS c').get().c;
function show(label, list) {
  const f = Array.from(list, (n) => `${n.id}:${n.song.title}`).join(' <-> ');
  const b = [];
  for (let n = list.tail; n !== null; n = n.prev) b.push(n.id);
  console.log(`  ${label.padEnd(26)} HEAD <-> ${f || '(empty)'} <-> TAIL   back: ${b.join(' ')}`);
}

const uploadsDir = path.join(tmpDir, 'uploads');
const { userId, playlistId, songIds } = seedDemo({ uploadsDir });

// ---------------------------------------------------------------------------
check('load walks head_node_id -> next_id and returns the 6 seeded nodes in order', () => {
  const list = repo.load(playlistId);
  show('loaded', list);
  assert.strictEqual(list.size, 6);
  assert.deepStrictEqual(titles(list), SEED_ORDER);
  list.validate();
  // the walk really follows pointers: row-id order is NOT the playlist order
  const rowIds = rowsOf(playlistId).map((r) => r.id);
  assert.notDeepStrictEqual(ids(list), rowIds);
  assert.strictEqual(list.head.id, ends(playlistId).head_node_id);
  assert.strictEqual(list.tail.id, ends(playlistId).tail_node_id);
  assert.strictEqual(repo.load(99999), null);
  // song data comes along with each node
  assert.deepStrictEqual(Object.keys(list.head.song).sort(), ['band', 'filePath', 'id', 'title']);
  // damaged pointers are detected, not silently accepted
  const db = getDb();
  const victim = list.head.next;
  db.prepare('UPDATE playlist_nodes SET next_id = NULL WHERE id = ?').run(victim.id);
  assert.throws(() => repo.load(playlistId), /load:/);
  db.prepare('UPDATE playlist_nodes SET next_id = ? WHERE id = ?').run(victim.next.id, victim.id);
  assert.deepStrictEqual(titles(repo.load(playlistId)), SEED_ORDER);
});

check('a move followed by save updates only the touched rows plus head and tail, in one transaction', () => {
  const list = repo.load(playlistId);
  const before = rowsOf(playlistId);
  const endsBefore = ends(playlistId);

  // move the tail node to the head: changes head, and touches the old head, the old tail's neighbour and itself
  const tail = list.tail;
  const op = list.moveToHead(tail.id);
  const changes0 = totalChanges();
  repo.save(playlistId, list, op.touched);
  const written = totalChanges() - changes0;
  show('after moveToHead(tail)', list);
  console.log(`  touched ${[...op.touched]}; rows written: ${written} (= ${op.touched.size} node rows + 1 playlist row)`);

  assert.strictEqual(written, op.touched.size + 1);
  const after = rowsOf(playlistId);
  const changedIds = after.filter((r, i) => r.prev_id !== before[i].prev_id || r.next_id !== before[i].next_id).map((r) => r.id);
  for (const id of changedIds) assert.ok(op.touched.has(id), `row ${id} changed but was not touched`);
  assert.ok(op.touched.size <= 3);
  assert.strictEqual(ends(playlistId).head_node_id, tail.id);
  assert.notStrictEqual(ends(playlistId).tail_node_id, endsBefore.tail_node_id);
  assert.deepStrictEqual(ids(repo.load(playlistId)), ids(list));

  // a middle move touches at most 5 node rows
  const mid = repo.load(playlistId);
  const op2 = mid.moveAfter(mid.head.next.id, mid.tail.id);
  repo.save(playlistId, mid, op2.touched);
  assert.ok(op2.touched.size <= 5);
  assert.deepStrictEqual(ids(repo.load(playlistId)), ids(mid));
  show('after middle move', mid);

  // all-or-nothing: make the third write fail and check nothing was written
  const db = getDb();
  const l = repo.load(playlistId);
  const snapshot = JSON.stringify([rowsOf(playlistId), ends(playlistId)]);
  const op3 = l.moveAfter(l.head.id, l.tail.id); // head -> tail: touches several rows and changes head and tail
  const order = [...op3.touched];
  assert.ok(order.length >= 3);
  db.exec(`CREATE TRIGGER fail_save BEFORE UPDATE ON playlist_nodes WHEN NEW.id = ${order[order.length - 1]}
           BEGIN SELECT RAISE(ABORT, 'forced failure'); END`);
  assert.throws(() => repo.save(playlistId, l, op3.touched), /forced failure/);
  db.exec('DROP TRIGGER fail_save');
  assert.strictEqual(JSON.stringify([rowsOf(playlistId), ends(playlistId)]), snapshot, 'a failed save left partial writes');
  console.log('  forced failure on the last write: earlier writes rolled back');
  // and the same save succeeds once the failure is gone
  repo.save(playlistId, l, op3.touched);
  assert.deepStrictEqual(ids(repo.load(playlistId)), ids(l));
});

check('inserts and removals save only their touched rows too', () => {
  const list = repo.load(playlistId);
  const db = getDb();
  const node = repo.createNode(playlistId, songIds[0]); // the same song again: its own node
  const ins = list.insertAt(2, node);
  const c0 = totalChanges();
  repo.save(playlistId, list, ins.touched);
  assert.strictEqual(totalChanges() - c0, ins.touched.size + 1);
  assert.strictEqual(list.size, 7);
  assert.deepStrictEqual(ids(repo.load(playlistId)), ids(list));
  show('after insertAt(2)', list);

  const rem = list.remove(node.id);
  const c1 = totalChanges();
  repo.save(playlistId, list, rem.touched);
  assert.strictEqual(totalChanges() - c1, rem.touched.size + 1);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM playlist_nodes WHERE id = ?').get(node.id).c, 0);
  assert.deepStrictEqual(titles(repo.load(playlistId)).length, 6);
  show('after remove', list);

  // sort rewrites the changed rows, and sorting again writes nothing but the playlist row
  const sorted = repo.load(playlistId);
  const s = sorted.mergeSort((a, b) => a.band.localeCompare(b.band));
  repo.save(playlistId, sorted, s.touched);
  assert.deepStrictEqual(ids(repo.load(playlistId)), ids(sorted));
  show('after sort by band', sorted);
  const again = sorted.mergeSort((a, b) => a.band.localeCompare(b.band));
  assert.strictEqual(again.touched.size, 0);
  const c2 = totalChanges();
  repo.save(playlistId, sorted, again.touched);
  assert.strictEqual(totalChanges() - c2, 1);
});

check('after a restart, load gives the same order and validate() passes', () => {
  const list = repo.load(playlistId);
  const op = list.moveAfter(list.head.id, list.tail.id);
  repo.save(playlistId, list, op.touched);
  const expected = ids(list);
  closeDb(); // close this connection; the next process opens the file fresh

  const script = `
    const repo = require(${JSON.stringify(path.join(__dirname, 'playlistRepo.js'))});
    const list = repo.load(${playlistId});
    list.validate();
    console.log(JSON.stringify(Array.from(list, (n) => n.id)));
  `;
  const out = execFileSync(process.execPath, ['-e', script], { env: process.env, encoding: 'utf8' });
  const fresh = JSON.parse(out.trim());
  console.log(`  before restart: ${expected}`);
  console.log(`  new process:    ${fresh}`);
  assert.deepStrictEqual(fresh, expected);
  assert.deepStrictEqual(ids(repo.load(playlistId)), expected); // reopens in this process too
});

check('deleting a song removes its nodes and relinks their neighbours', () => {
  const db = getDb();
  // a second playlist that holds one song three times, among others
  const second = repo.createPlaylist(userId, 'Doubles');
  const l2 = repo.load(second);
  const doomed = songIds[1];
  const plan = [songIds[1], songIds[0], songIds[1], songIds[2], songIds[1]];
  for (const sid of plan) repo.save(second, l2, l2.append(repo.createNode(second, sid)).touched);
  assert.strictEqual(l2.size, 5);
  show('second playlist before', l2);
  const first = repo.load(playlistId);
  const firstBefore = titles(first);
  const doomedTitle = first.head.song.id === doomed ? first.head.song.title : Array.from(first).find((n) => n.song.id === doomed).song.title;
  show('first playlist before', first);

  const filePath = repo.deleteSong(doomed);
  assert.strictEqual(filePath, 'seed-2.mp3');

  const a = repo.load(playlistId);
  const b = repo.load(second);
  show('first playlist after', a);
  show('second playlist after', b);
  assert.deepStrictEqual(titles(a), firstBefore.filter((t) => t !== doomedTitle));
  assert.deepStrictEqual(b.size, 2);
  assert.deepStrictEqual(Array.from(b, (n) => n.song.id), [songIds[0], songIds[2]]);
  a.validate();
  b.validate();
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM songs WHERE id = ?').get(doomed).c, 0);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM playlist_nodes WHERE song_id = ?').get(doomed).c, 0);
  // no node row is left unreachable, and no pointer leads to a deleted row
  for (const pid of [playlistId, second]) {
    const rows = rowsOf(pid);
    assert.strictEqual(rows.length, repo.load(pid).size);
    const rowIds = new Set(rows.map((r) => r.id));
    for (const r of rows) {
      assert.ok(r.prev_id === null || rowIds.has(r.prev_id));
      assert.ok(r.next_id === null || rowIds.has(r.next_id));
    }
  }
  assert.strictEqual(repo.deleteSong(doomed), null); // already gone

  // deleting every remaining song empties both lists and resets head and tail
  for (const sid of songIds) repo.deleteSong(sid);
  for (const pid of [playlistId, second]) {
    assert.deepStrictEqual(ends(pid), { head_node_id: null, tail_node_id: null });
    assert.strictEqual(repo.load(pid).size, 0);
  }
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM playlist_nodes').get().c, 0);
  console.log('  all songs deleted: both playlists empty, head and tail are NULL');
});

check('no table has a position or index column', () => {
  const db = getDb();
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
  assert.deepStrictEqual(tables.map((t) => t.name).sort(), ['playlist_nodes', 'playlists', 'songs', 'users']);
  for (const { name } of tables) {
    const cols = db.prepare(`PRAGMA table_info(${name})`).all().map((c) => c.name);
    console.log(`  ${name.padEnd(15)} ${cols.join(', ')}`);
    for (const col of cols) {
      assert.ok(!/pos|index|idx|order|rank|sort|seq/i.test(col), `${name}.${col} looks like a position column`);
    }
  }
  const nodeCols = db.prepare('PRAGMA table_info(playlist_nodes)').all().map((c) => c.name);
  assert.deepStrictEqual(nodeCols, ['id', 'playlist_id', 'song_id', 'prev_id', 'next_id']);
  const plCols = db.prepare('PRAGMA table_info(playlists)').all().map((c) => c.name);
  assert.deepStrictEqual(plCols, ['id', 'user_id', 'name', 'head_node_id', 'tail_node_id', 'cover_path']);
  // and the schema file itself has none
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8').replace(/--.*$/gm, '');
  assert.ok(!/\b(position|pos|idx|order_index|sort_order|rank)\b/i.test(sql));
});

check('seed: demo user can log in with demo1234 and owns 6 songs and the playlist', () => {
  const bcrypt = require('bcrypt');
  const db = getDb();
  seedDemo({ uploadsDir }); // running it again resets the data
  const user = db.prepare("SELECT id, password_hash FROM users WHERE username = 'demo'").get();
  assert.ok(bcrypt.compareSync('demo1234', user.password_hash));
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM users').get().c, 1);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM songs WHERE user_id = ?').get(user.id).c, 6);
  const pl = db.prepare("SELECT id FROM playlists WHERE name = 'Late Night Drive' AND user_id = ?").all(user.id);
  assert.strictEqual(pl.length, 1);
  assert.deepStrictEqual(titles(repo.load(pl[0].id)), SEED_ORDER);
  const files = fs.readdirSync(uploadsDir).filter((f) => f.endsWith('.mp3')).sort(); // the playlist picture is there too
  assert.strictEqual(files.length, 6);
  const mp3 = fs.readFileSync(path.join(uploadsDir, files[0]));
  // a real MP3 starts with an ID3 tag (the seed files carry cover art) or an audio frame
  const tagged = mp3.toString('latin1', 0, 3) === 'ID3';
  assert.ok(tagged || (mp3[0] === 0xff && mp3[1] === 0xfb));
  console.log(`  ${files.join(', ')} (${tagged ? 'composed audio with cover art' : 'silent placeholders'}; seed-1 is ${Math.round(mp3.length / 1024)} KB)`);
});

closeDb();
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
