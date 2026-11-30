import { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { NextIcon, PauseIcon, PlayIcon, PrevIcon } from './icons';

const clock = (s) => {
  if (!Number.isFinite(s)) return '0:00';
  const t = Math.floor(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export default function PlayerBar() {
  const { current, prevNode, nextNode, isPlaying, play, pause, next, prev, ended, setIsPlaying } = usePlayer();
  const audioRef = useRef(null);
  const loadedNode = useRef(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // load the file when the current node changes, and start or stop it with isPlaying
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (!current) {
      a.pause();
      if (loadedNode.current !== null) {
        a.removeAttribute('src');
        a.load();
        loadedNode.current = null;
        setTime(0);
        setDuration(0);
      }
      return;
    }
    if (loadedNode.current !== current.id) {
      a.src = current.song.url;
      loadedNode.current = current.id;
      setTime(0);
      setDuration(0);
    }
    if (isPlaying) {
      a.play().catch((e) => {
        if (e.name !== 'AbortError') setIsPlaying(false); // the browser refused or the file failed
      });
    } else {
      a.pause();
    }
  }, [current, isPlaying, setIsPlaying]);

  const name = current ? current.song.title : 'Nothing playing';
  return (
    <div
      role="region"
      aria-label="Player"
      className="sticky bottom-0 z-20 -mx-4 -mb-7 mt-auto flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border bg-raised px-4 py-3 sm:-mx-8 sm:px-8"
    >
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={ended}
        onError={() => setIsPlaying(false)}
      />

      <div className="flex min-w-[160px] flex-1 flex-col">
        <span className="truncate text-sm font-semibold" aria-live="polite">
          {name}
        </span>
        <span className="truncate text-xs text-muted">{current ? current.song.band : 'Pick a song to start'}</span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={prev}
          disabled={!prevNode}
          aria-label={prevNode ? `Previous: ${prevNode.song.title}` : 'Previous song'}
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-active hover:text-text"
        >
          <PrevIcon size={20} />
        </button>
        <button
          type="button"
          onClick={() => (isPlaying ? pause() : play())}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-on-accent hover:brightness-110"
        >
          {isPlaying ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
        </button>
        <button
          type="button"
          onClick={next}
          disabled={!nextNode}
          aria-label={nextNode ? `Next: ${nextNode.song.title}` : 'Next song'}
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-active hover:text-text"
        >
          <NextIcon size={20} />
        </button>
      </div>

      <div className="flex min-w-[200px] flex-[2] items-center gap-3 text-xs tabular-nums text-muted">
        <span className="w-9 text-right">{clock(time)}</span>
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(time, duration || 0)}
          disabled={!current || !duration}
          aria-label="Seek"
          onChange={(e) => {
            audioRef.current.currentTime = Number(e.target.value);
            setTime(Number(e.target.value));
          }}
          className="h-11 flex-1 accent-[var(--accent)]"
        />
        <span className="w-9">{clock(duration)}</span>
      </div>

      <div className="hidden min-w-[180px] flex-col text-xs text-muted lg:flex">
        <span className="truncate">
          prev: <span className="text-text">{prevNode ? prevNode.song.title : 'null'}</span>
        </span>
        <span className="truncate">
          next: <span className="text-text">{nextNode ? nextNode.song.title : 'null'}</span>
        </span>
      </div>
    </div>
  );
}
