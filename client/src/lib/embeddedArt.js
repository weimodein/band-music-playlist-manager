// Reads the cover art embedded in an MP3 (ID3v2 APIC / PIC frame), the way music players do.
// Only the tag is downloaded (HTTP Range), not the whole file. Results are cached per URL.

const MAX_TAG = 8 * 1024 * 1024;
const pending = new Map(); // url -> Promise<string | null>
const done = new Map(); // url -> string | null (an object URL, or null when there is no art)

const synchsafe = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
const uint32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const uint24 = (b, i) => (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];

async function fetchRange(url, from, to) {
  const res = await fetch(url, { headers: { Range: `bytes=${from}-${to}` }, credentials: 'same-origin' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  return res.status === 206 ? buf : buf.subarray(from, to + 1); // a server without Range support sends it all
}

// index just past the description's terminator (one zero byte, or two aligned ones for UTF-16)
function skipText(b, i, enc) {
  if (enc === 1 || enc === 2) {
    while (i + 1 < b.length && !(b[i] === 0 && b[i + 1] === 0)) i += 2;
    return i + 2;
  }
  while (i < b.length && b[i] !== 0) i++;
  return i + 1;
}

function parsePicture(body, v22) {
  const enc = body[0];
  let i = 1;
  let mime;
  if (v22) {
    mime = String.fromCharCode(body[1], body[2], body[3]).toUpperCase() === 'PNG' ? 'image/png' : 'image/jpeg';
    i = 4;
  } else {
    const start = i;
    while (i < body.length && body[i] !== 0) i++;
    mime = String.fromCharCode(...body.subarray(start, i)).toLowerCase() || 'image/jpeg';
    if (!mime.includes('/')) mime = `image/${mime}`;
    i++;
  }
  const type = body[i++];
  i = skipText(body, i, enc);
  return { type, mime, data: body.subarray(i) };
}

async function read(url) {
  const head = await fetchRange(url, 0, 9);
  if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return null; // no "ID3"
  const ver = head[3];
  const flags = head[5];
  const size = synchsafe(head, 6);
  if (flags & 0x80 || size <= 0 || size > MAX_TAG) return null; // unsynchronised tags are rare; skip them
  const tag = await fetchRange(url, 10, 9 + size);

  let pos = 0;
  if (flags & 0x40 && ver >= 3) pos = ver === 4 ? synchsafe(tag, 0) : uint32(tag, 0) + 4; // extended header
  const v22 = ver === 2;
  const headLen = v22 ? 6 : 10;
  let best = null;
  while (pos + headLen <= tag.length && tag[pos] !== 0) {
    const id = String.fromCharCode(...tag.subarray(pos, pos + (v22 ? 3 : 4)));
    const fsize = v22 ? uint24(tag, pos + 3) : ver === 4 ? synchsafe(tag, pos + 4) : uint32(tag, pos + 4);
    if (fsize <= 0 || pos + headLen + fsize > tag.length) break;
    if (id === 'APIC' || id === 'PIC') {
      const pic = parsePicture(tag.subarray(pos + headLen, pos + headLen + fsize), v22);
      if (pic.data.length && (!best || pic.type === 3)) best = pic; // 3 = front cover
      if (best?.type === 3) break;
    }
    pos += headLen + fsize;
  }
  return best ? URL.createObjectURL(new Blob([best.data], { type: best.mime })) : null;
}

// The art for `url` if it is already known: a string, null (none), or undefined (not read yet).
export const knownArt = (url) => done.get(url);

export function loadArt(url) {
  if (!pending.has(url)) {
    pending.set(
      url,
      read(url)
        .catch(() => null)
        .then((src) => {
          done.set(url, src);
          return src;
        })
    );
  }
  return pending.get(url);
}
