import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import Cover from './Cover';
import { MuteIcon, NextIcon, PauseIcon, PlayIcon, PrevIcon, VolumeIcon } from './icons';

const clock = (s) => {
  if (!Number.isFinite(s)) return '0:00';
  const t = Math.floor(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

const VOLUME_KEY = 'tracklink-volume';
const BARS = 24;

// Routes the <audio> element through a Web Audio analyser, made on the first play
// (browsers only start an AudioContext after a click or key press).
function useAnalyser(audioRef) {
  const graph = useRef(null);
  const connect = useCallback(() => {
    const a = audioRef.current;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!a || !Ctx) return null;
    if (!graph.current) {
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.78;
      ctx.createMediaElementSource(a).connect(analyser);
      analyser.connect(ctx.destination);
      graph.current = { ctx, analyser };
    }
    if (graph.current.ctx.state === 'suspended') graph.current.ctx.resume();
    return graph.current.analyser;
  }, [audioRef]);
  useEffect(() => () => graph.current?.ctx.close(), []);
  return useMemo(() => ({ connect, get: () => graph.current?.analyser ?? null }), [connect]);
}

// Frequency bars drawn from the analyser. While paused the bars fall to rest and the loop stops.
function Spectrum({ analyserFor, playing }) {
  const canvas = useRef(null);
  const levels = useRef(new Float32Array(BARS));

  useEffect(() => {
    const el = canvas.current;
    if (!el) return undefined;
    const g = el.getContext('2d');
    let data = null;
    let frame = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth, h = el.clientHeight;
      if (w === 0 || h === 0) return; // hidden on narrow screens: nothing to draw
      if (el.width !== w * dpr) {
        el.width = w * dpr;
        el.height = h * dpr;
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const css = getComputedStyle(document.documentElement);
      const accent = css.getPropertyValue('--accent').trim() || '#8B7CFF';
      const rest = css.getPropertyValue('--border').trim() || '#2A2D34';

      // looked up each frame: the parent makes the analyser after this effect has run
      const analyser = analyserFor();
      if (playing && analyser) {
        if (!data) data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
      }
      let moving = false;
      const gap = 3;
      const bw = (w - gap * (BARS - 1)) / BARS;
      for (let i = 0; i < BARS; i++) {
        let target = 0;
        if (playing && data) {
          // log-spaced bins, so the low end does not take every bar
          const lo = Math.floor(2 * (data.length / 2) ** (i / BARS));
          const hi = Math.max(lo + 1, Math.floor(2 * (data.length / 2) ** ((i + 1) / BARS)));
          let sum = 0;
          for (let k = lo; k < hi && k < data.length; k++) sum += data[k];
          target = sum / (hi - lo) / 255;
        }
        const prev = levels.current[i];
        const v = target > prev ? target : prev * 0.88;
        levels.current[i] = v;
        if (v > 0.01) moving = true;
        const bh = Math.max(2, v * h);
        g.fillStyle = v > 0.02 ? accent : rest;
        g.globalAlpha = v > 0.02 ? 0.45 + 0.55 * v : 1;
        g.beginPath();
        g.roundRect(i * (bw + gap), h - bh, bw, bh, Math.min(2, bw / 2));
        g.fill();
      }
      g.globalAlpha = 1;
      if (playing || moving) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [playing, analyserFor]);

  return <canvas ref={canvas} className="hidden h-8 w-full min-w-0 max-w-[180px] xl:block" aria-hidden="true" />;
}

export default function PlayerBar() {
  const { current, prevNode, nextNode, isPlaying, play, pause, next, prev, ended, setIsPlaying } = usePlayer();
  const audioRef = useRef(null);
  const loadedNode = useRef(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => {
    const v = Number(localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(v) && v > 0 && v <= 1 ? v : 0.8;
  });
  const [muted, setMuted] = useState(false);
  const analyser = useAnalyser(audioRef);
  const analyserFor = useCallback(() => analyser.get(), [analyser]);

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
      analyser.connect();
      a.play().catch((e) => {
        if (e.name !== 'AbortError') setIsPlaying(false); // the browser refused or the file failed
      });
    } else {
      a.pause();
    }
  }, [current, isPlaying, setIsPlaying, analyser]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = volume;
    a.muted = muted;
    localStorage.setItem(VOLUME_KEY, String(volume));
  }, [volume, muted]);

  // Space plays or pauses, Shift+← and Shift+→ follow prev and next, M mutes.
  // Not while typing, and not when a button or dialog has the key already.
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t.closest?.('input, textarea, select, [contenteditable="true"], dialog')) return;
      if (e.code === 'Space' && !t.closest?.('button, a')) {
        e.preventDefault();
        if (isPlaying) pause();
        else play();
      } else if (e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if (e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      } else if (e.key === 'm' || e.key === 'M') {
        setMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPlaying, play, pause, next, prev]);

  const seekFill = duration ? `${(Math.min(time, duration) / duration) * 100}%` : '0%';
  const shownVolume = muted ? 0 : volume;
  // prev/next: a 36 px circle, the ::before keeps the tap target at 44 px
  const skip =
    'relative flex h-9 w-9 items-center justify-center rounded-full text-muted before:absolute before:-inset-1 before:content-[""] hover:bg-active hover:text-text disabled:hover:bg-transparent';
  const round =
    'flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-active hover:text-text disabled:hover:bg-transparent';

  return (
    <div
      role="region"
      aria-label="Player"
      className="sticky bottom-0 z-20 -mx-4 -mb-7 mt-auto grid grid-cols-1 items-center gap-x-6 gap-y-2 border-t border-border bg-raised px-4 py-3 sm:-mx-8 sm:px-8 md:h-[var(--player-h)] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1fr)] md:py-0"
    >
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={ended}
        onError={() => setIsPlaying(false)}
      />

      {/* now playing */}
      <div className="flex min-w-0 items-center gap-3">
        {current ? (
          <Cover title={current.song.title} band={current.song.band} size={48} />
        ) : (
          <span className="h-12 w-12 shrink-0 rounded-[22%] border border-dashed border-border" aria-hidden="true" />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold" aria-live="polite">
            {current ? current.song.title : 'Nothing playing'}
          </span>
          <span className="truncate text-xs text-muted">{current ? current.song.band : 'Pick a song to start'}</span>
        </div>
        <div className="hidden min-w-0 max-w-40 flex-1 flex-col border-l border-border pl-4 text-xs text-muted xl:flex">
          <span className="truncate">
            prev → <span className="text-text">{prevNode ? prevNode.song.title : 'null'}</span>
          </span>
          <span className="truncate">
            next → <span className="text-text">{nextNode ? nextNode.song.title : 'null'}</span>
          </span>
        </div>
      </div>

      {/* transport and seek */}
      <div className="flex min-w-0 flex-col items-center justify-center gap-1.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={prev}
            disabled={!prevNode}
            aria-label={prevNode ? `Previous: ${prevNode.song.title}` : 'Previous song'}
            title="Previous (Shift+←)"
            className={skip}
          >
            <PrevIcon size={18} />
          </button>
          <button
            type="button"
            onClick={() => (isPlaying ? pause() : play())}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-text text-bg transition-transform before:absolute before:-inset-0.5 before:content-[''] hover:scale-105 active:scale-95"
          >
            {isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} className="translate-x-px" />}
          </button>
          <button
            type="button"
            onClick={next}
            disabled={!nextNode}
            aria-label={nextNode ? `Next: ${nextNode.song.title}` : 'Next song'}
            title="Next (Shift+→)"
            className={skip}
          >
            <NextIcon size={18} />
          </button>
        </div>
        <div className="flex w-full items-center gap-3 text-xs tabular-nums text-muted">
          <span className="w-9 text-right">{clock(time)}</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(time, duration || 0)}
            disabled={!current || !duration}
            aria-label="Seek"
            aria-valuetext={`${clock(time)} of ${clock(duration)}`}
            onChange={(e) => {
              audioRef.current.currentTime = Number(e.target.value);
              setTime(Number(e.target.value));
            }}
            className="range range-compact flex-1"
            style={{ '--fill': seekFill }}
          />
          <span className="w-9">{clock(duration)}</span>
        </div>
      </div>

      {/* pointers, spectrum and volume */}
      <div className="hidden min-w-0 items-center justify-end gap-4 md:flex">
        <Spectrum analyserFor={analyserFor} playing={isPlaying && !!current} />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute' : 'Mute'}
            aria-pressed={muted}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
            className={round}
          >
            {shownVolume === 0 ? <MuteIcon size={18} /> : <VolumeIcon size={18} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={shownVolume}
            aria-label="Volume"
            aria-valuetext={`${Math.round(shownVolume * 100)}%`}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v === 0) setMuted(true); // keep the last level for unmute
              else {
                setVolume(v);
                setMuted(false);
              }
            }}
            className="range hidden w-24 lg:block"
            style={{ '--fill': `${shownVolume * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
