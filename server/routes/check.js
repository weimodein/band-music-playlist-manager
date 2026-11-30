// M3 verification: node server/routes/check.js
// Starts the app on a free port with a temporary database and uploads folder,
// then drives it over HTTP as two separate users (each with their own cookie jar).

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tracklink-m3-'));
const uploadsDir = path.join(tmpDir, 'uploads');
const dbFile = path.join(tmpDir, 'check.db');
process.env.TRACKLINK_DB = dbFile;
process.env.UPLOADS_DIR = uploadsDir;

const { createApp } = require('../app');
const { getDb, closeDb } = require('../db');
const repo = require('../repo/playlistRepo');
const { silentMp3 } = require('../seed');
const bcrypt = require('bcrypt');

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`\nPASS  ${name}`);
  } catch (err) {
    failed++;
    console.log(`\nFAIL  ${name}\n      ${err.stack.split('\n').slice(0, 4).join('\n      ')}`);
  }
}

let base = '';

// a tiny client with its own cookie jar
class Client {
  constructor(label) {
    this.label = label;
    this.cookie = '';
  }
  async req(method, url, { json, form, headers = {} } = {}) {
    const init = { method, headers: { ...headers } };
    if (this.cookie) init.headers.cookie = this.cookie;
    if (json !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(json);
    }
    if (form) init.body = form;
    const res = await fetch(base + url, init);
    const set = res.headers.getSetCookie();
    if (set.length) {
      const pair = set[0].split(';')[0];
      this.cookie = pair.endsWith('=') ? '' : pair; // a cleared cookie has an empty value
    }
    return res;
  }
  async json(method, url, opts) {
    const res = await this.req(method, url, opts);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, res };
  }
}

function mp3Form({ title, band, name = 'track.mp3', type = 'audio/mpeg', bytes = silentMp3(1), omitFile = false }) {
  const form = new FormData();
  if (title !== undefined) form.append('title', title);
  if (band !== undefined) form.append('band', band);
  if (!omitFile) form.append('file', new Blob([bytes], { type }), name);
  return form;
}
const filesInUploads = () => (fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir).length : 0);
const log = (...a) => console.log('  ', ...a);

async function main() {
  const server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  console.log(`app on ${base}, db and uploads in ${tmpDir}`);

  const alice = new Client('alice');
  const bob = new Client('bob');
  const anon = new Client('anon');

  await check('registering a name that is taken returns 400', async () => {
    const a = await alice.json('POST', '/api/auth/register', { json: { username: 'alice', password: 'alicepass1' } });
    assert.strictEqual(a.status, 201);
    assert.deepStrictEqual(Object.keys(a.body), ['user']);
    assert.deepStrictEqual(Object.keys(a.body.user).sort(), ['id', 'username']);
    log('register alice ->', a.status, JSON.stringify(a.body));
    const b = await bob.json('POST', '/api/auth/register', { json: { username: 'bob', password: 'bobpass123' } });
    assert.strictEqual(b.status, 201);

    const dup = await anon.json('POST', '/api/auth/register', { json: { username: 'alice', password: 'whatever1' } });
    assert.strictEqual(dup.status, 400);
    log('register alice again ->', dup.status, JSON.stringify(dup.body));
    const dupCase = await anon.json('POST', '/api/auth/register', { json: { username: 'ALICE', password: 'whatever1' } });
    assert.strictEqual(dupCase.status, 400);
    assert.strictEqual(getDb().prepare('SELECT COUNT(*) AS c FROM users').get().c, 2);

    // bad input is 400 too
    const bad = [
      [{}, 'missing fields'],
      [{ username: 'ab', password: 'longenough' }, 'short username'],
      [{ username: 'has space', password: 'longenough' }, 'bad characters'],
      [{ username: 'carol', password: '123' }, 'short password'],
      [{ username: 'carol', password: 'x'.repeat(73) }, 'password over 72 bytes'],
      [{ username: 42, password: 'longenough' }, 'non-string username'],
    ];
    for (const [body, label] of bad) {
      const r = await anon.json('POST', '/api/auth/register', { json: body });
      assert.strictEqual(r.status, 400, label);
    }
    assert.strictEqual((await anon.json('POST', '/api/auth/register', { json: 'oops' })).status, 400);
  });

  await check('passwords are stored as bcrypt hashes, never as plain text', async () => {
    const rows = getDb().prepare('SELECT username, password_hash FROM users ORDER BY id').all();
    for (const [i, pw] of ['alicepass1', 'bobpass123'].entries()) {
      assert.ok(/^\$2[aby]\$\d\d\$/.test(rows[i].password_hash), 'not a bcrypt hash');
      assert.notStrictEqual(rows[i].password_hash, pw);
      assert.ok(await bcrypt.compare(pw, rows[i].password_hash));
      log(`${rows[i].username}: ${rows[i].password_hash.slice(0, 20)}...`);
    }
    // the plain text is nowhere in the database file either
    getDb().pragma('wal_checkpoint(TRUNCATE)');
    const bytes = fs.readFileSync(dbFile).toString('latin1');
    assert.ok(!bytes.includes('alicepass1') && !bytes.includes('bobpass123'));
  });

  await check('with no session cookie, /api/songs (and everything else private) returns 401', async () => {
    for (const [method, url] of [
      ['GET', '/api/songs'],
      ['POST', '/api/songs'],
      ['DELETE', '/api/songs/1'],
      ['GET', '/api/auth/me'],
      ['GET', '/uploads/anything.mp3'],
    ]) {
      const r = await anon.json(method, url);
      assert.strictEqual(r.status, 401, `${method} ${url}`);
      log(`${method} ${url} -> 401`);
    }
    // a made-up cookie is no better
    const fake = new Client('fake');
    fake.cookie = 'tracklink.sid=s%3Anot-a-real-session.abc';
    assert.strictEqual((await fake.json('GET', '/api/songs')).status, 401);
    assert.strictEqual((await anon.json('GET', '/api/health')).status, 200); // health stays public
  });

  await check('sign in, /me and sign out work', async () => {
    const me = await alice.json('GET', '/api/auth/me');
    assert.strictEqual(me.status, 200);
    assert.strictEqual(me.body.user.username, 'alice');
    assert.ok(!('password_hash' in me.body.user));

    const wrong = await anon.json('POST', '/api/auth/login', { json: { username: 'alice', password: 'nope-nope' } });
    const ghost = await anon.json('POST', '/api/auth/login', { json: { username: 'nobody', password: 'nope-nope' } });
    assert.strictEqual(wrong.status, 401);
    assert.strictEqual(ghost.status, 401);
    assert.deepStrictEqual(wrong.body, ghost.body); // does not reveal which names exist
    assert.strictEqual((await anon.json('POST', '/api/auth/login', { json: {} })).status, 400);

    const second = new Client('alice-second-device');
    const login = await second.json('POST', '/api/auth/login', { json: { username: 'Alice', password: 'alicepass1' } });
    assert.strictEqual(login.status, 200);
    assert.strictEqual(login.body.user.username, 'alice');
    assert.strictEqual((await second.json('GET', '/api/auth/me')).status, 200);

    const oldCookie = second.cookie;
    const out = await second.req('POST', '/api/auth/logout');
    assert.strictEqual(out.status, 204);
    const stale = new Client('stale');
    stale.cookie = oldCookie;
    assert.strictEqual((await stale.json('GET', '/api/auth/me')).status, 401); // the old session is dead
    assert.strictEqual((await alice.json('GET', '/api/auth/me')).status, 200);  // other sessions are untouched
  });

  let aliceSong; // { id, title, band, url }
  await check('uploading .mp3 with a title and band saves the file and the row; other types and missing fields return 400', async () => {
    const before = filesInUploads();
    const ok = await alice.json('POST', '/api/songs', { form: mp3Form({ title: '  Neon Rain ', band: 'The Static' }) });
    assert.strictEqual(ok.status, 201);
    aliceSong = ok.body.song;
    log('201', JSON.stringify(aliceSong));
    assert.deepStrictEqual(Object.keys(aliceSong).sort(), ['band', 'id', 'title', 'url']);
    assert.strictEqual(aliceSong.title, 'Neon Rain'); // trimmed
    assert.match(aliceSong.url, /^\/uploads\/[0-9a-f-]{36}\.mp3$/);
    const stored = path.join(uploadsDir, path.basename(aliceSong.url));
    assert.ok(fs.existsSync(stored), 'file was not saved');
    assert.strictEqual(filesInUploads(), before + 1);
    const row = getDb().prepare('SELECT * FROM songs WHERE id = ?').get(aliceSong.id);
    assert.deepStrictEqual(Object.keys(row).sort(), ['band', 'file_path', 'id', 'title', 'user_id']);
    assert.strictEqual(row.file_path, path.basename(aliceSong.url)); // just the file name, not the original name
    assert.strictEqual(row.user_id, getDb().prepare("SELECT id FROM users WHERE username = 'alice'").get().id);

    const list = await alice.json('GET', '/api/songs');
    assert.deepStrictEqual(list.body, [aliceSong]);

    // an upper-case extension is fine
    const upper = await alice.json('POST', '/api/songs', { form: mp3Form({ title: 'Loud', band: 'CAPS', name: 'LOUD.MP3' }) });
    assert.strictEqual(upper.status, 201);
    assert.strictEqual((await alice.json('DELETE', `/api/songs/${upper.body.song.id}`)).status, 204);

    // every rejection is 400 and leaves nothing behind
    const count = filesInUploads();
    const rejected = [
      ['a .txt file', mp3Form({ title: 'T', band: 'B', name: 'notes.txt', type: 'text/plain' })],
      ['a .wav file', mp3Form({ title: 'T', band: 'B', name: 'song.wav', type: 'audio/wav' })],
      ['.mp3 name but wrong type', mp3Form({ title: 'T', band: 'B', name: 'song.mp3', type: 'text/plain' })],
      ['right type but .wav name', mp3Form({ title: 'T', band: 'B', name: 'song.wav', type: 'audio/mpeg' })],
      ['text pretending to be an mp3', mp3Form({ title: 'T', band: 'B', bytes: Buffer.from('just some text, no audio here') })],
      ['an empty file', mp3Form({ title: 'T', band: 'B', bytes: Buffer.alloc(0) })],
      ['missing title', mp3Form({ band: 'B' })],
      ['blank title', mp3Form({ title: '   ', band: 'B' })],
      ['missing band', mp3Form({ title: 'T' })],
      ['blank band', mp3Form({ title: 'T', band: '' })],
      ['missing file', mp3Form({ title: 'T', band: 'B', omitFile: true })],
      ['title over 200 characters', mp3Form({ title: 'x'.repeat(201), band: 'B' })],
    ];
    for (const [label, form] of rejected) {
      const r = await alice.json('POST', '/api/songs', { form });
      assert.strictEqual(r.status, 400, `${label}: got ${r.status}`);
      assert.ok(r.body.error, label);
      log(`400 ${label.padEnd(30)} ${r.body.error}`);
    }
    // not multipart at all
    assert.strictEqual((await alice.json('POST', '/api/songs', { json: { title: 'T', band: 'B' } })).status, 400);
    assert.strictEqual(filesInUploads(), count, 'a rejected upload left a file behind');

    // 20 MB limit
    const big = await alice.json('POST', '/api/songs', { form: mp3Form({ title: 'Big', band: 'B', bytes: Buffer.concat([silentMp3(1), Buffer.alloc(21 * 1024 * 1024)]) }) });
    assert.strictEqual(big.status, 400);
    log(`400 file over 20 MB                ${big.body.error}`);
    assert.strictEqual(filesInUploads(), count, 'the oversized upload left a file behind');
    assert.strictEqual(getDb().prepare('SELECT COUNT(*) AS c FROM songs').get().c, 1);
  });

  await check("user B gets 404 for user A's song, file and library", async () => {
    assert.deepStrictEqual((await bob.json('GET', '/api/songs')).body, []); // not listed

    const del = await bob.json('DELETE', `/api/songs/${aliceSong.id}`);
    assert.strictEqual(del.status, 404);
    log('bob DELETE alice song ->', del.status);
    assert.strictEqual((await bob.json('DELETE', '/api/songs/99999')).status, 404); // same answer as a missing song
    assert.strictEqual((await bob.json('DELETE', '/api/songs/abc')).status, 404);
    assert.ok(getDb().prepare('SELECT id FROM songs WHERE id = ?').get(aliceSong.id), 'bob deleted alice song');
    assert.ok(fs.existsSync(path.join(uploadsDir, path.basename(aliceSong.url))));

    const file = await bob.req('GET', aliceSong.url);
    assert.strictEqual(file.status, 404);
    log('bob GET', aliceSong.url, '->', file.status);
    assert.strictEqual((await alice.req('GET', aliceSong.url)).status, 200);

    // bob has his own library that alice cannot see
    const mine = await bob.json('POST', '/api/songs', { form: mp3Form({ title: 'Bob Song', band: 'Bobs' }) });
    assert.strictEqual(mine.status, 201);
    assert.strictEqual((await alice.req('GET', mine.body.song.url)).status, 404);
    assert.strictEqual((await bob.req('GET', mine.body.song.url)).status, 200);
    assert.deepStrictEqual((await alice.json('GET', '/api/songs')).body, [aliceSong]);
    assert.strictEqual((await alice.json('DELETE', `/api/songs/${mine.body.song.id}`)).status, 404);

    // path tricks do not reach other files
    for (const url of ['/uploads/../check.db', '/uploads/%2e%2e%2fcheck.db', '/uploads/..%5Ccheck.db', '/uploads/%']) {
      const r = await bob.req('GET', url);
      assert.ok([400, 404].includes(r.status), `${url} -> ${r.status}`);
    }
  });

  await check('/uploads/<file> supports range requests, so seeking works', async () => {
    const size = fs.statSync(path.join(uploadsDir, path.basename(aliceSong.url))).size;
    const full = await alice.req('GET', aliceSong.url);
    assert.strictEqual(full.status, 200);
    assert.strictEqual(full.headers.get('accept-ranges'), 'bytes');
    assert.match(full.headers.get('content-type'), /audio\/mpeg/);
    assert.strictEqual((await full.arrayBuffer()).byteLength, size);

    const head = await alice.req('GET', aliceSong.url, { headers: { range: 'bytes=0-99' } });
    assert.strictEqual(head.status, 206);
    assert.strictEqual(head.headers.get('content-range'), `bytes 0-99/${size}`);
    assert.strictEqual((await head.arrayBuffer()).byteLength, 100);

    const middle = await alice.req('GET', aliceSong.url, { headers: { range: 'bytes=5000-5999' } });
    assert.strictEqual(middle.status, 206);
    assert.strictEqual(middle.headers.get('content-range'), `bytes 5000-5999/${size}`);
    const body = Buffer.from(await middle.arrayBuffer());
    assert.strictEqual(body.length, 1000);
    assert.ok(body.equals(fs.readFileSync(path.join(uploadsDir, path.basename(aliceSong.url))).subarray(5000, 6000)));

    const tail = await alice.req('GET', aliceSong.url, { headers: { range: 'bytes=-200' } });
    assert.strictEqual(tail.status, 206);
    assert.strictEqual((await tail.arrayBuffer()).byteLength, 200);
    const past = await alice.req('GET', aliceSong.url, { headers: { range: `bytes=${size + 10}-` } });
    assert.strictEqual(past.status, 416);
    log(`file is ${size} bytes: 0-99 -> 206, 5000-5999 -> 206, last 200 -> 206, past the end -> 416`);
    assert.strictEqual((await anon.req('GET', aliceSong.url, { headers: { range: 'bytes=0-99' } })).status, 401);
  });

  await check("deleting a song removes its file, its row and its playlist nodes", async () => {
    const aliceId = getDb().prepare("SELECT id FROM users WHERE username = 'alice'").get().id;
    const pid = repo.createPlaylist(aliceId, 'Alice list');
    const list = repo.load(pid);
    const extra = await alice.json('POST', '/api/songs', { form: mp3Form({ title: 'Second', band: 'The Static' }) });
    const ids = [aliceSong.id, extra.body.song.id, aliceSong.id];
    for (const sid of ids) repo.save(pid, list, list.append(repo.createNode(pid, sid)).touched);
    assert.strictEqual(list.size, 3);

    const file = path.join(uploadsDir, path.basename(aliceSong.url));
    assert.ok(fs.existsSync(file));
    const del = await alice.req('DELETE', `/api/songs/${aliceSong.id}`);
    assert.strictEqual(del.status, 204);
    assert.ok(!fs.existsSync(file), 'the file is still on disk');
    assert.strictEqual(getDb().prepare('SELECT COUNT(*) AS c FROM songs WHERE id = ?').get(aliceSong.id).c, 0);
    const after = repo.load(pid);
    assert.deepStrictEqual(Array.from(after, (n) => n.song.id), [extra.body.song.id]);
    after.validate();
    assert.strictEqual((await alice.req('GET', aliceSong.url)).status, 404);
    log('both nodes of the song were unlinked; the playlist keeps the other song');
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
