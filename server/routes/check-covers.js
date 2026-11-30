// M8 verification (playlist pictures): node server/routes/check-covers.js
// Starts the app on a free port with a temporary database that has the OLD schema (no cover_path),
// so the migration runs too, then drives the cover routes over HTTP as two users.

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const Database = require('better-sqlite3');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tracklink-covers-'));
process.env.TRACKLINK_DB = path.join(tmpDir, 'check.db');
process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');

// a database made before playlist pictures existed
const old = new Database(process.env.TRACKLINK_DB);
old.exec(`CREATE TABLE playlists (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL,
          head_node_id INTEGER, tail_node_id INTEGER)`);
old.close();

const { createApp } = require('../app');
const { getDb, closeDb } = require('../db');

const JPEG = fs.readFileSync(path.join(__dirname, '..', 'seed-audio', 'covers', 'playlist-late-night-drive.jpg'));
// the smallest valid PNG header is enough for the magic-byte check
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${name}\n      ${err.stack.split('\n').slice(0, 5).join('\n      ')}`);
  }
}

let base = '';
class Client {
  constructor() {
    this.cookie = '';
  }
  async call(method, url, body) {
    const init = { method, headers: {} };
    if (this.cookie) init.headers.cookie = this.cookie;
    if (body instanceof FormData) init.body = body;
    else if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(base + url, init);
    const set = res.headers.getSetCookie();
    if (set.length) this.cookie = set[0].split(';')[0];
    const type = res.headers.get('content-type') || '';
    const raw = Buffer.from(await res.arrayBuffer());
    return { status: res.status, type, raw, body: type.includes('json') && raw.length ? JSON.parse(raw) : null };
  }
  cover(id, bytes, type, name = 'pic') {
    const form = new FormData();
    form.append('image', new Blob([bytes], { type }), name);
    return this.call('PUT', `/api/playlists/${id}/cover`, form);
  }
}

const uploads = () => (fs.existsSync(process.env.UPLOADS_DIR) ? fs.readdirSync(process.env.UPLOADS_DIR).filter((f) => f.startsWith('cover-')) : []);
const fileOf = (url) => url.replace('/uploads/', '');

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
  const P = (await alice.call('POST', '/api/playlists', { name: 'Night Drive' })).body.playlist.id;

  await check('migration adds playlists.cover_path to an existing database', () => {
    const cols = getDb().prepare('PRAGMA table_info(playlists)').all().map((c) => c.name);
    assert.ok(cols.includes('cover_path'), cols.join(','));
  });

  let first;
  await check('upload a JPEG: response is { playlist, nodes, current, op: null } with coverUrl', async () => {
    const r = await alice.cover(P, JPEG, 'image/jpeg', 'night.jpg');
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual(Object.keys(r.body).sort(), ['current', 'nodes', 'op', 'playlist']);
    assert.strictEqual(r.body.op, null);
    assert.match(r.body.playlist.coverUrl, /^\/uploads\/cover-[0-9a-f-]+\.jpg$/);
    first = r.body.playlist.coverUrl;
    assert.deepStrictEqual(uploads(), [fileOf(first)]);
  });

  await check('the owner can fetch the picture; GET /api/playlists and GET /:id carry coverUrl', async () => {
    const img = await alice.call('GET', first);
    assert.strictEqual(img.status, 200);
    assert.ok(img.raw.equals(JPEG), 'bytes differ');
    assert.strictEqual((await alice.call('GET', '/api/playlists')).body[0].coverUrl, first);
    assert.strictEqual((await alice.call('GET', `/api/playlists/${P}`)).body.playlist.coverUrl, first);
  });

  await check('another user cannot fetch, replace or remove it (404); signed out gets 401', async () => {
    assert.strictEqual((await bob.call('GET', first)).status, 404);
    assert.strictEqual((await bob.cover(P, JPEG, 'image/jpeg')).status, 404);
    assert.strictEqual((await bob.call('DELETE', `/api/playlists/${P}/cover`)).status, 404);
    assert.strictEqual((await anon.call('GET', first)).status, 401);
    assert.strictEqual((await anon.cover(P, JPEG, 'image/jpeg')).status, 401);
    assert.deepStrictEqual(uploads(), [fileOf(first)], 'no stray file from the refused uploads');
  });

  await check('replacing with a PNG deletes the old file', async () => {
    const r = await alice.cover(P, PNG, 'image/png', 'x.png');
    assert.strictEqual(r.status, 200);
    assert.match(r.body.playlist.coverUrl, /\.png$/);
    assert.deepStrictEqual(uploads(), [fileOf(r.body.playlist.coverUrl)]);
    first = r.body.playlist.coverUrl;
  });

  await check('bad files are refused with a clear message and leave nothing behind', async () => {
    const fake = await alice.cover(P, Buffer.from('not really a jpeg'), 'image/jpeg', 'fake.jpg');
    assert.strictEqual(fake.status, 400);
    assert.match(fake.body.error, /not a valid/);
    const gif = await alice.cover(P, Buffer.from('GIF89a'), 'image/gif', 'a.gif');
    assert.strictEqual(gif.status, 400);
    assert.match(gif.body.error, /JPEG, PNG or WebP/);
    const big = await alice.cover(P, Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]), 'image/jpeg', 'big.jpg');
    assert.strictEqual(big.status, 400);
    assert.match(big.body.error, /5 MB/);
    const none = await alice.call('PUT', `/api/playlists/${P}/cover`, new FormData());
    assert.strictEqual(none.status, 400);
    assert.deepStrictEqual(uploads(), [fileOf(first)], 'the current picture is untouched');
    assert.strictEqual((await alice.call('GET', `/api/playlists/${P}`)).body.playlist.coverUrl, first);
  });

  await check('removing the picture clears coverUrl and deletes the file', async () => {
    const r = await alice.call('DELETE', `/api/playlists/${P}/cover`);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.playlist.coverUrl, null);
    assert.deepStrictEqual(uploads(), []);
    assert.strictEqual((await alice.call('GET', first)).status, 404);
  });

  await check('deleting a playlist deletes its picture', async () => {
    const r = await alice.cover(P, JPEG, 'image/jpeg');
    assert.strictEqual(uploads().length, 1);
    assert.strictEqual((await alice.call('DELETE', `/api/playlists/${P}`)).status, 204);
    assert.deepStrictEqual(uploads(), []);
    assert.strictEqual((await alice.call('GET', r.body.playlist.coverUrl)).status, 404);
  });

  await new Promise((r) => server.close(r));
}

main()
  .catch((err) => {
    failed++;
    console.log('FAIL  script crashed\n', err);
  })
  .finally(() => {
    closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed === 0 ? 0 : 1);
  });
