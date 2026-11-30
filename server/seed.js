// Demo data: user demo / demo1234, 6 songs and the playlist "Late Night Drive".
// Run: node server/seed.js   (running it again resets the demo data)

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { getDb, closeDb } = require('./db');
const repo = require('./repo/playlistRepo');
const { uploadsDir: defaultUploadsDir } = require('./config');

const DEMO_USER = 'demo';
const DEMO_PASSWORD = 'demo1234';
const PLAYLIST_NAME = 'Late Night Drive';
const SEED_AUDIO_DIR = path.join(__dirname, 'seed-audio');
const PLAYLIST_COVER = 'playlist-late-night-drive.jpg'; // in seed-audio/covers, copied to uploads

// The real audio is in seed-audio/seed-N.mp3 (made by tools/compose.mjs). seconds is only
// used for the silent placeholder written when that file is missing.
const SONGS = [
  { title: 'Neon Highway', band: 'Glass Harbor', seconds: 24 },
  { title: 'Midnight Static', band: 'Paper Satellites', seconds: 28 },
  { title: 'Slow Lanes', band: 'Glass Harbor', seconds: 20 },
  { title: 'Rearview', band: 'The Low Tides', seconds: 26 },
  { title: 'Streetlight Hymn', band: 'Paper Satellites', seconds: 22 },
  { title: 'Last Exit Home', band: 'The Low Tides', seconds: 30 },
];

// Title order of the seeded playlist (it is not the order the rows were created in).
const SEED_ORDER = ['Slow Lanes', 'Neon Highway', 'Last Exit Home', 'Rearview', 'Midnight Static', 'Streetlight Hymn'];

// A valid MPEG-1 Layer III file made of silent 128 kbps / 44.1 kHz frames (417 bytes, about 26 ms each).
function silentMp3(seconds) {
  const frame = Buffer.alloc(417);
  frame[0] = 0xff;
  frame[1] = 0xfb;
  frame[2] = 0x90;
  frame[3] = 0x00;
  const frames = Math.round(seconds / 0.026122);
  return Buffer.concat(Array.from({ length: frames }, () => frame));
}

function seedDemo({ uploadsDir = defaultUploadsDir() } = {}) {
  const db = getDb();
  fs.mkdirSync(uploadsDir, { recursive: true });

  return db.transaction(() => {
    // wipe earlier demo data; playlist_nodes rows go with their playlists and songs
    const old = db.prepare('SELECT id FROM users WHERE username = ?').get(DEMO_USER);
    if (old) {
      db.prepare('DELETE FROM playlists WHERE user_id = ?').run(old.id);
      db.prepare('DELETE FROM songs WHERE user_id = ?').run(old.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(old.id);
    }

    const userId = Number(
      db
        .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
        .run(DEMO_USER, bcrypt.hashSync(DEMO_PASSWORD, 10)).lastInsertRowid
    );

    const insertSong = db.prepare('INSERT INTO songs (user_id, title, band, file_path) VALUES (?, ?, ?, ?)');
    const songIds = SONGS.map((s, i) => {
      const fileName = `seed-${i + 1}.mp3`;
      const composed = path.join(SEED_AUDIO_DIR, fileName);
      if (fs.existsSync(composed)) fs.copyFileSync(composed, path.join(uploadsDir, fileName));
      else fs.writeFileSync(path.join(uploadsDir, fileName), silentMp3(s.seconds));
      return Number(insertSong.run(userId, s.title, s.band, fileName).lastInsertRowid);
    });

    // build the playlist with real list operations, saving each change
    const playlistId = repo.createPlaylist(userId, PLAYLIST_NAME);
    const coverSrc = path.join(SEED_AUDIO_DIR, 'covers', PLAYLIST_COVER);
    if (fs.existsSync(coverSrc)) {
      fs.copyFileSync(coverSrc, path.join(uploadsDir, PLAYLIST_COVER));
      db.prepare('UPDATE playlists SET cover_path = ? WHERE id = ?').run(PLAYLIST_COVER, playlistId);
    }
    const list = repo.load(playlistId);
    const n = songIds.map((songId) => repo.createNode(playlistId, songId));
    const steps = [
      () => list.append(n[0]),              // [1]
      () => list.append(n[1]),              // [1 2]
      () => list.prepend(n[2]),             // [3 1 2]
      () => list.insertAfter(n[0].id, n[3]), // [3 1 4 2]
      () => list.append(n[4]),              // [3 1 4 2 5]
      () => list.insertAt(2, n[5]),         // [3 1 6 4 2 5]
    ];
    for (const step of steps) repo.save(playlistId, list, step().touched);

    return { userId, playlistId, songIds };
  })();
}

module.exports = { seedDemo, silentMp3, SEED_ORDER, SONGS, DEMO_USER, DEMO_PASSWORD, PLAYLIST_NAME };

if (require.main === module) {
  const { playlistId } = seedDemo();
  const list = repo.load(playlistId);
  console.log(`Seeded user "${DEMO_USER}" / "${DEMO_PASSWORD}" and playlist "${PLAYLIST_NAME}" (id ${playlistId}):`);
  console.log('  HEAD <-> ' + Array.from(list, (nd) => nd.song.title).join(' <-> ') + ' <-> TAIL');
  closeDb();
}
