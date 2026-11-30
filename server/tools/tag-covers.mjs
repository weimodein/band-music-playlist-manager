// Writes title, band and cover art (ID3v2.3) into server/seed-audio/seed-N.mp3.
// Covers come from server/seed-audio/covers/seed-N.jpg (see CREDITS.md there).
// Run: node server/tools/tag-covers.mjs   (compose.mjs also runs this at the end)

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { withId3 } from './id3.mjs';

const require = createRequire(import.meta.url);
const AUDIO_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed-audio');

export function tagCovers() {
  const { SONGS } = require('../seed.js'); // the same titles and bands the seed uses
  SONGS.forEach((song, i) => {
    const mp3Path = path.join(AUDIO_DIR, `seed-${i + 1}.mp3`);
    const coverPath = path.join(AUDIO_DIR, 'covers', `seed-${i + 1}.jpg`);
    if (!fs.existsSync(mp3Path)) return;
    const cover = fs.existsSync(coverPath) ? fs.readFileSync(coverPath) : null;
    fs.writeFileSync(mp3Path, withId3(fs.readFileSync(mp3Path), { title: song.title, artist: song.band, cover }));
    console.log(`tagged seed-${i + 1}.mp3  ${song.title} / ${song.band}${cover ? `  + cover ${(cover.length / 1024).toFixed(0)} KB` : ''}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) tagCovers();
