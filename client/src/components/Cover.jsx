// Album art. The picture comes from the song's own MP3 (its embedded ID3 cover), the way music
// players show it, so nothing extra is stored. A song without art gets a plain placeholder.
import { useEffect, useState } from 'react';
import { knownArt, loadArt } from '../lib/embeddedArt';
import { MusicIcon } from './icons';

// small sleeves get small corners, as in most music apps
const radius = (size) => (size >= 96 ? 'rounded-ctl' : size >= 48 ? 'rounded-md' : 'rounded');

function useArt(url) {
  const [art, setArt] = useState(() => (url ? knownArt(url) : null));
  useEffect(() => {
    if (!url) return setArt(null);
    const known = knownArt(url);
    if (known !== undefined) return setArt(known);
    setArt(undefined);
    let live = true;
    loadArt(url).then((src) => live && setArt(src));
    return () => {
      live = false;
    };
  }, [url]);
  return art; // undefined while loading
}

// `url` is the song's MP3; `src` is a ready image (used on the sign-in screen).
export default function Cover({ url, src, size = 40, className = '' }) {
  const art = useArt(src ? null : url);
  const image = src ?? art;
  const box = `shrink-0 overflow-hidden ${radius(size)} ${className}`;

  if (image) {
    return <img src={image} alt="" width={size} height={size} className={`${box} object-cover`} draggable="false" />;
  }
  return (
    <span
      className={`${box} flex items-center justify-center bg-active text-muted`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {art === null && <MusicIcon size={Math.round(size * 0.4)} strokeWidth={1.6} />}
    </span>
  );
}

// A 2x2 grid of the first four songs' covers (in list order), like a playlist sleeve.
export function Mosaic({ songs, size = 112, fallback }) {
  if (songs.length < 4) {
    const s = songs[0];
    return s ? <Cover url={s.url} size={size} /> : fallback;
  }
  const half = size / 2;
  return (
    <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-ctl" style={{ width: size, height: size }} aria-hidden="true">
      {songs.slice(0, 4).map((s, i) => (
        <Cover key={i} url={s.url} size={half} className="!rounded-none" />
      ))}
    </div>
  );
}
