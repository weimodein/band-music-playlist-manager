// Minimal ID3v2.3 writer: title (TIT2), artist (TPE1) and front cover (APIC).
// Real MP3s carry their album art this way, so the cover travels inside the file and the
// songs table still holds only title, band and file.

const synchsafe = (n) => Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);

function frame(id, body) {
  const head = Buffer.alloc(10);
  head.write(id, 0, 'latin1');
  head.writeUInt32BE(body.length, 4); // v2.3: a plain 32-bit size
  return Buffer.concat([head, body]);
}

// encoding 1 = UTF-16 with a byte-order mark, so any title is safe
const textFrame = (id, text) => frame(id, Buffer.concat([Buffer.from([1, 0xff, 0xfe]), Buffer.from(text, 'utf16le')]));

function apicFrame(jpeg) {
  return frame(
    'APIC',
    Buffer.concat([
      Buffer.from([0]), // latin1 text
      Buffer.from('image/jpeg\0', 'latin1'),
      Buffer.from([3]), // picture type 3: front cover
      Buffer.from([0]), // empty description
      jpeg,
    ])
  );
}

// Removes an ID3v2 tag from the start of `mp3`, if there is one.
export function stripId3(mp3) {
  if (mp3.length < 10 || mp3.toString('latin1', 0, 3) !== 'ID3') return mp3;
  const size = (mp3[6] << 21) | (mp3[7] << 14) | (mp3[8] << 7) | mp3[9];
  const footer = mp3[5] & 0x10 ? 10 : 0;
  return mp3.subarray(10 + size + footer);
}

// Returns `mp3` with a fresh ID3v2.3 tag in front (any old tag is replaced).
export function withId3(mp3, { title, artist, cover }) {
  const frames = [title && textFrame('TIT2', title), artist && textFrame('TPE1', artist), cover && apicFrame(cover)].filter(Boolean);
  const body = Buffer.concat(frames);
  const header = Buffer.concat([Buffer.from('ID3', 'latin1'), Buffer.from([3, 0, 0]), synchsafe(body.length)]);
  return Buffer.concat([header, body, stripId3(mp3)]);
}
