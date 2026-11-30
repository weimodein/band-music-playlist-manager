// Synthesizes the six demo songs (original instrumentals) and encodes them to MP3.
// Run: node server/tools/compose.mjs   → server/seed-audio/seed-1.mp3 … seed-6.mp3 (then tagged with covers)
// Everything is generated from code: no samples, so there is nothing to license.
// The output is deterministic (seeded random numbers), so re-running gives the same files.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mp3Encoder } from '@breezystack/lamejs';
import { tagCovers } from './tag-covers.mjs';

const SR = 44100;
const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed-audio');

// ---------- helpers ----------
const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);
const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const QUALITY = { '': [0, 4, 7], m: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], sus2: [0, 2, 7], add9: [0, 4, 7, 14] };

// "F#m7" -> { root: 6, tones: [0,3,7,10] }
function chord(name) {
  const m = /^([A-G][b#]?)(.*)$/.exec(name);
  return { root: NOTE[m[1]], tones: QUALITY[m[2]] };
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// PolyBLEP oscillators (less aliasing than naive saw/square)
function blep(t, dt) {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}
const saw = (ph, dt) => 2 * ph - 1 - blep(ph, dt);
const square = (ph, dt) => (ph < 0.5 ? 1 : -1) + blep(ph, dt) - blep((ph + 0.5) % 1, dt);
const tri = (ph) => 1 - 4 * Math.abs(ph - 0.5);

class Mix {
  constructor(seconds) {
    const n = Math.ceil(seconds * SR);
    this.n = n;
    this.dry = [new Float32Array(n), new Float32Array(n)];
    this.verb = [new Float32Array(n), new Float32Array(n)];
    this.delay = [new Float32Array(n), new Float32Array(n)];
  }
  // add a mono signal fn(i, t) for `dur` seconds at `start`, with pan and sends
  add(start, dur, fn, { gain = 1, pan = 0, verb = 0, delay = 0 } = {}) {
    const i0 = Math.floor(start * SR);
    const len = Math.min(Math.floor(dur * SR), this.n - i0);
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
    for (let i = 0; i < len; i++) {
      const v = fn(i, i / SR);
      const k = i0 + i;
      this.dry[0][k] += v * gl;
      this.dry[1][k] += v * gr;
      if (verb) {
        this.verb[0][k] += v * gl * verb;
        this.verb[1][k] += v * gr * verb;
      }
      if (delay) {
        this.delay[0][k] += v * gl * delay;
        this.delay[1][k] += v * gr * delay;
      }
    }
  }
}

// ---------- instruments ----------
function kick(mix, t, { gain = 0.9 } = {}) {
  let ph = 0;
  mix.add(t, 0.45, (i, s) => {
    const f = 45 + 110 * Math.exp(-s * 28);
    ph += f / SR;
    const click = s < 0.004 ? (1 - s / 0.004) * 0.4 : 0;
    return (Math.sin(2 * Math.PI * ph) * Math.exp(-s * 7) + click) * 1.0;
  }, { gain });
}

function snare(mix, t, r, { gain = 0.4, verb = 0.25 } = {}) {
  let hp = 0, last = 0;
  mix.add(t, 0.3, (i, s) => {
    const n = r() * 2 - 1;
    hp = 0.85 * (hp + n - last); // high-pass the noise
    last = n;
    const tone = Math.sin(2 * Math.PI * 185 * s) * Math.exp(-s * 30) * 0.5;
    return (hp * Math.exp(-s * 16) + tone);
  }, { gain, verb, pan: 0.05 });
}

// hi-hat: twice high-passed noise with a fast decay
function hat(mix, t, r, { gain = 0.12, open = false, pan = 0.25 } = {}) {
  let hp = 0, last = 0, hp2 = 0, last2 = 0;
  const decay = open ? 10 : 55;
  mix.add(t, open ? 0.4 : 0.09, (i, s) => {
    const n = r() * 2 - 1;
    hp = 0.7 * (hp + n - last);
    last = n;
    hp2 = 0.7 * (hp2 + hp - last2);
    last2 = hp;
    return hp2 * Math.exp(-s * decay);
  }, { gain, pan });
}

function bass(mix, t, dur, midi, { gain = 0.42, wave = 'saw', cutoff = 420, env = 1200 } = {}) {
  const f = midiHz(midi), dt = f / SR;
  let ph = 0, lp1 = 0, lp2 = 0;
  mix.add(t, dur, (i, s) => {
    ph = (ph + dt) % 1;
    const raw = wave === 'square' ? square(ph, dt) : saw(ph, dt);
    const sub = Math.sin(2 * Math.PI * ph) * 0.6;
    const fc = cutoff + env * Math.exp(-s * 9);
    const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
    lp1 += a * (raw - lp1);
    lp2 += a * (lp1 - lp2);
    const amp = Math.min(1, s / 0.004) * Math.min(1, (dur - s) / 0.02);
    return (lp2 + sub) * amp;
  }, { gain });
}

function pad(mix, t, dur, midis, { gain = 0.1, cutoff = 1400, attack = 0.6, verb = 0.5, bright = 0 } = {}) {
  for (const [k, m] of midis.entries()) {
    const voices = [-0.09, 0, 0.08].map((d) => midiHz(m + d));
    const ph = voices.map((_, j) => (j * 0.37 + k * 0.11) % 1);
    let lp1 = 0, lp2 = 0;
    const pan = ((k % 3) - 1) * 0.45;
    mix.add(t, dur + 0.8, (i, s) => {
      let v = 0;
      for (let j = 0; j < 3; j++) {
        const dt = voices[j] / SR;
        ph[j] = (ph[j] + dt) % 1;
        v += saw(ph[j], dt);
      }
      const lfo = 1 + 0.25 * Math.sin(2 * Math.PI * 0.2 * (t + s));
      const fc = (cutoff + bright * Math.min(1, s / dur)) * lfo;
      const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
      lp1 += a * (v - lp1);
      lp2 += a * (lp1 - lp2);
      const amp = Math.min(1, s / attack) * (s > dur ? Math.exp(-(s - dur) * 6) : 1);
      return lp2 * amp;
    }, { gain, pan, verb });
  }
}

function pluck(mix, t, dur, midi, { gain = 0.16, wave = 'square', decay = 7, cutoff = 2600, pan = 0, delay = 0.35, verb = 0.2 } = {}) {
  const f = midiHz(midi), dt = f / SR;
  let ph = 0, lp = 0;
  mix.add(t, dur + 0.25, (i, s) => {
    ph = (ph + dt) % 1;
    const raw = wave === 'tri' ? tri(ph) : wave === 'saw' ? saw(ph, dt) : square(ph, dt) * 0.7;
    const fc = 300 + cutoff * Math.exp(-s * decay * 0.6);
    const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
    lp += a * (raw - lp);
    return lp * Math.exp(-s * decay) * Math.min(1, s / 0.003);
  }, { gain, pan, delay, verb });
}

function bell(mix, t, dur, midi, { gain = 0.14, pan = 0, verb = 0.55, delay = 0.25 } = {}) {
  const f = midiHz(midi);
  mix.add(t, dur + 1.5, (i, s) => {
    const mod = Math.sin(2 * Math.PI * f * 3.5 * s) * 1.6 * Math.exp(-s * 3);
    return Math.sin(2 * Math.PI * f * s + mod) * Math.exp(-s * 2.2) * Math.min(1, s / 0.002);
  }, { gain, pan, verb, delay });
}

function lead(mix, t, dur, midi, { gain = 0.1, pan = 0.1, verb = 0.35, delay = 0.3 } = {}) {
  const f = midiHz(midi);
  const dts = [f, f * 1.004].map((x) => x / SR);
  const ph = [0, 0.5];
  let lp = 0;
  mix.add(t, dur + 0.15, (i, s) => {
    const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * s) * Math.min(1, s / 0.3);
    let v = 0;
    for (let j = 0; j < 2; j++) {
      ph[j] = (ph[j] + dts[j] * vib) % 1;
      v += saw(ph[j], dts[j]);
    }
    const a = 1 - Math.exp((-2 * Math.PI * 2200) / SR);
    lp += a * (v - lp);
    const amp = Math.min(1, s / 0.02) * (s > dur ? Math.exp(-(s - dur) * 25) : 1);
    return lp * amp * 0.5;
  }, { gain, pan, verb, delay });
}

// ---------- effects ----------
function applyDelay(mix, seconds, feedback = 0.38) {
  const d = Math.floor(seconds * SR);
  const [l, r] = mix.delay;
  const bl = new Float32Array(mix.n), br = new Float32Array(mix.n);
  for (let i = 0; i < mix.n; i++) {
    // ping-pong: left feeds right and back
    const fl = i >= d ? br[i - d] : 0;
    const fr = i >= d ? bl[i - d] : 0;
    bl[i] = l[i] + fl * feedback;
    br[i] = r[i] + fr * feedback;
  }
  for (let i = d; i < mix.n; i++) {
    mix.dry[0][i] += br[i - d] * 0.7;
    mix.dry[1][i] += bl[i - d] * 0.7;
    mix.verb[0][i] += br[i - d] * 0.15;
    mix.verb[1][i] += bl[i - d] * 0.15;
  }
}

// Freeverb-style: parallel damped combs, then all-passes
function applyReverb(mix, { room = 0.84, damp = 0.3, wet = 0.32 } = {}) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356];
  const aps = [556, 441, 341];
  for (let ch = 0; ch < 2; ch++) {
    const input = mix.verb[ch];
    const out = new Float32Array(mix.n);
    const spread = ch * 23;
    for (const c of combs) {
      const len = c + spread;
      const buf = new Float32Array(len);
      let idx = 0, store = 0;
      for (let i = 0; i < mix.n; i++) {
        const y = buf[idx];
        store = y * (1 - damp) + store * damp;
        buf[idx] = input[i] * 0.015 + store * room;
        out[i] += y;
        idx = (idx + 1) % len;
      }
    }
    for (const a of aps) {
      const len = a + spread;
      const buf = new Float32Array(len);
      let idx = 0;
      for (let i = 0; i < mix.n; i++) {
        const b = buf[idx];
        const y = -out[i] + b;
        buf[idx] = out[i] + b * 0.5;
        out[i] = y;
        idx = (idx + 1) % len;
      }
    }
    for (let i = 0; i < mix.n; i++) mix.dry[ch][i] += out[i] * wet;
  }
}

function master(mix, fadeIn = 0.05, fadeOut = 3) {
  const [l, r] = mix.dry;
  let peak = 0, sum = 0;
  for (let i = 0; i < mix.n; i++) {
    l[i] = Math.tanh(l[i] * 1.1);
    r[i] = Math.tanh(r[i] * 1.1);
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    sum += l[i] * l[i] + r[i] * r[i];
  }
  // same loudness for every song (RMS target), never past the peak ceiling
  const rms = Math.sqrt(sum / (2 * mix.n));
  const g = Math.min(0.89 / peak, 0.16 / rms);
  const total = mix.n / SR;
  for (let i = 0; i < mix.n; i++) {
    const s = i / SR;
    const env = Math.min(1, s / fadeIn) * Math.min(1, (total - s) / fadeOut);
    l[i] *= g * env;
    r[i] *= g * env;
  }
}

// ---------- arranger ----------
// Each song: key root (MIDI of the tonic around octave 3), bpm, chords (one per bar, looped),
// sections [{ bars, parts: Set }], and per-song instrument flavour.
function render(song) {
  const r = rng(song.seed);
  const beat = 60 / song.bpm;
  const bar = beat * 4;
  const totalBars = song.sections.reduce((a, s) => a + s.bars, 0);
  const seconds = totalBars * bar + 3.5;
  const mix = new Mix(seconds);
  const swing = song.swing ?? 0;
  const step16 = (n) => n * (beat / 4) + (n % 2 === 1 ? swing * (beat / 4) : 0);

  // a 2-bar melody motif: scale steps from the key, reused across the song
  const scale = song.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const motif = [];
  let deg = 4;
  for (let i = 0; i < 16; i++) {
    if (r() < (song.leadDensity ?? 0.55)) {
      deg = Math.max(0, Math.min(9, deg + Math.round((r() - 0.5) * 4)));
      const len = r() < 0.3 ? 2 : 1;
      motif.push({ step: i, deg, len });
      i += len - 1;
    }
  }
  const degMidi = (d) => song.key + 24 + scale[d % 7] + 12 * Math.floor(d / 7);

  let barNo = 0;
  for (const sec of song.sections) {
    const P = new Set(sec.parts);
    for (let b = 0; b < sec.bars; b++, barNo++) {
      const t0 = barNo * bar;
      const ch = chord(song.chords[barNo % song.chords.length]);
      const rootMidi = song.key - 12 + ((ch.root - (song.key % 12) + 12) % 12);
      const chordMidis = ch.tones.map((x) => rootMidi + 12 + x);

      if (P.has('pad')) pad(mix, t0, bar, chordMidis, song.pad);
      if (P.has('bass')) {
        for (const [st, len, oct] of song.bassPattern) bass(mix, t0 + step16(st), len * (beat / 4) * 0.95, rootMidi + (oct ?? 0), song.bass);
      }
      if (P.has('arp')) {
        const notes = [...chordMidis, chordMidis[0] + 12, chordMidis[1] + 12];
        const order = song.arpOrder ?? [0, 1, 2, 3, 4, 3, 2, 1];
        const per = song.arpRate ?? 16;
        const count = per === 16 ? 16 : 8;
        for (let n = 0; n < count; n++) {
          const st = per === 16 ? n : n * 2;
          pluck(mix, t0 + step16(st), (beat / 4) * (per === 16 ? 1 : 2), notes[order[n % order.length] % notes.length] + 12, {
            ...song.arp,
            pan: n % 2 ? 0.35 : -0.35,
          });
        }
      }
      if (P.has('bells')) {
        for (const [st, idx] of song.bellPattern) bell(mix, t0 + step16(st), beat, chordMidis[idx % chordMidis.length] + 24, song.bell);
      }
      if (P.has('lead')) {
        const half = barNo % 2; // the motif spans two bars
        for (const m of motif) {
          if (Math.floor(m.step / 8) !== half) continue;
          let midi = degMidi(m.deg);
          // pull towards the nearest chord tone on strong steps
          if (m.step % 4 === 0) {
            const pcs = chordMidis.map((x) => x % 12);
            for (let d = 0; d < 3 && !pcs.includes(midi % 12); d++) midi += d % 2 ? -d : d + 1;
          }
          lead(mix, t0 + step16((m.step % 8) * 2), m.len * beat * 0.5 * 0.92, midi, song.lead);
        }
      }
      if (P.has('kick')) for (const st of song.kick) kick(mix, t0 + step16(st), song.kickOpts);
      if (P.has('snare')) for (const st of song.snare) snare(mix, t0 + step16(st), r, song.snareOpts);
      if (P.has('hats')) {
        for (let st = 0; st < 16; st += song.hatEvery ?? 2) {
          const open = (song.openHat ?? []).includes(st);
          hat(mix, t0 + step16(st), r, { gain: (st % 4 === 2 ? 0.13 : 0.08) * (song.hatGain ?? 1), open });
        }
      }
      if (P.has('fill') && b === sec.bars - 1) {
        for (let st = 12; st < 16; st++) snare(mix, t0 + step16(st), r, { gain: 0.18 + 0.06 * (st - 12) });
      }
    }
  }

  applyDelay(mix, beat * 0.75, 0.4);
  applyReverb(mix, song.reverb);
  master(mix);
  return mix.dry;
}

// ---------- the six songs ----------
const FOUR = [0, 4, 8, 12];
const SONGS = [
  {
    file: 'seed-1.mp3', title: 'Neon Highway', seed: 11, bpm: 100, key: 57, minor: true,
    chords: ['Am', 'F', 'C', 'G'],
    bassPattern: [[0, 2], [2, 1], [3, 1, 12], [4, 2], [6, 1], [7, 1, 12], [8, 2], [10, 1], [11, 1, 12], [12, 2], [14, 1], [15, 1, 12]],
    bass: { wave: 'saw', cutoff: 380, env: 1400 },
    pad: { gain: 0.08, cutoff: 1300 },
    arp: { wave: 'square', gain: 0.1, decay: 9, cutoff: 3000 },
    lead: { gain: 0.09 },
    kick: FOUR, snare: [4, 12], openHat: [14],
    sections: [
      { bars: 4, parts: ['pad', 'arp'] },
      { bars: 4, parts: ['pad', 'arp', 'bass', 'kick', 'hats', 'fill'] },
      { bars: 4, parts: ['pad', 'arp', 'bass', 'kick', 'snare', 'hats', 'lead'] },
      { bars: 2, parts: ['pad', 'bass'] },
      { bars: 2, parts: ['pad', 'arp', 'bass', 'kick', 'snare', 'hats', 'lead'] },
    ],
  },
  {
    file: 'seed-2.mp3', title: 'Midnight Static', seed: 23, bpm: 92, key: 50, minor: true,
    chords: ['Dm', 'Bb', 'Gm', 'A'],
    bassPattern: [[0, 3], [3, 1], [6, 2], [10, 2], [12, 1], [14, 2]],
    bass: { wave: 'square', cutoff: 300, env: 900, gain: 0.45 },
    pad: { gain: 0.09, cutoff: 900, attack: 1.2, bright: 900 },
    arp: { wave: 'saw', gain: 0.08, decay: 6, cutoff: 1800 }, arpRate: 8, arpOrder: [0, 2, 1, 3, 2, 4, 3, 1],
    lead: { gain: 0.08, pan: -0.15 },
    kick: [0, 7, 10], snare: [8], hatEvery: 1, hatGain: 0.6, leadDensity: 0.4,
    reverb: { room: 0.88, wet: 0.36 },
    sections: [
      { bars: 4, parts: ['pad', 'hats'] },
      { bars: 4, parts: ['pad', 'bass', 'kick', 'snare', 'hats', 'arp'] },
      { bars: 4, parts: ['pad', 'bass', 'kick', 'snare', 'hats', 'arp', 'lead'] },
      { bars: 4, parts: ['pad', 'bass', 'arp', 'lead'] },
    ],
  },
  {
    file: 'seed-3.mp3', title: 'Slow Lanes', seed: 37, bpm: 78, key: 51, minor: false, swing: 0.28,
    chords: ['Ebmaj7', 'Cm7', 'Abmaj7', 'Bb7'],
    bassPattern: [[0, 3], [6, 1], [8, 3], [14, 2, 7]],
    bass: { wave: 'saw', cutoff: 220, env: 500, gain: 0.5 },
    pad: { gain: 0.07, cutoff: 1000, attack: 0.3 },
    arp: { wave: 'tri', gain: 0.17, decay: 5, cutoff: 1500, delay: 0.25 }, arpRate: 8, arpOrder: [0, 2, 3, 1, 4, 2, 3, 0],
    lead: { gain: 0.07 }, leadDensity: 0.35,
    kick: [0, 7, 10], snare: [4, 12], snareOpts: { gain: 0.28, verb: 0.15 }, hatGain: 0.8,
    sections: [
      { bars: 2, parts: ['pad', 'arp'] },
      { bars: 4, parts: ['pad', 'arp', 'bass', 'kick', 'snare', 'hats'] },
      { bars: 4, parts: ['pad', 'arp', 'bass', 'kick', 'snare', 'hats', 'lead'] },
      { bars: 2, parts: ['pad', 'arp', 'bass'] },
    ],
  },
  {
    file: 'seed-4.mp3', title: 'Rearview', seed: 41, bpm: 110, key: 54, minor: true,
    chords: ['F#m', 'D', 'A', 'E'],
    bassPattern: [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, 2]),
    bass: { wave: 'saw', cutoff: 500, env: 1600, gain: 0.38 },
    pad: { gain: 0.08, cutoff: 1600 },
    arp: { wave: 'square', gain: 0.09, decay: 11, cutoff: 3400 }, arpOrder: [0, 2, 4, 2, 1, 3, 5, 3],
    lead: { gain: 0.1 },
    kick: [0, 4, 8, 10, 12], snare: [4, 12], openHat: [6, 14],
    sections: [
      { bars: 4, parts: ['arp', 'hats'] },
      { bars: 4, parts: ['arp', 'bass', 'kick', 'snare', 'hats', 'pad', 'fill'] },
      { bars: 4, parts: ['arp', 'bass', 'kick', 'snare', 'hats', 'pad', 'lead'] },
      { bars: 4, parts: ['pad', 'bass', 'kick', 'snare', 'hats', 'lead'] },
    ],
  },
  {
    file: 'seed-5.mp3', title: 'Streetlight Hymn', seed: 53, bpm: 70, key: 48, minor: false,
    chords: ['Cadd9', 'Am', 'F', 'Gsus2'],
    bassPattern: [[0, 8], [8, 8]],
    bass: { wave: 'saw', cutoff: 160, env: 200, gain: 0.45 },
    pad: { gain: 0.11, cutoff: 1100, attack: 1.5, verb: 0.7 },
    bellPattern: [[0, 0], [3, 2], [6, 1], [8, 3], [11, 2], [14, 1]], bell: { gain: 0.12 },
    lead: { gain: 0.06, verb: 0.6 }, leadDensity: 0.3,
    kick: [0, 10], snare: [8], snareOpts: { gain: 0.22, verb: 0.5 }, hatEvery: 4, hatGain: 0.7,
    reverb: { room: 0.9, wet: 0.42 },
    sections: [
      { bars: 2, parts: ['pad'] },
      { bars: 4, parts: ['pad', 'bells', 'bass'] },
      { bars: 4, parts: ['pad', 'bells', 'bass', 'kick', 'snare', 'hats', 'lead'] },
      { bars: 2, parts: ['pad', 'bells'] },
    ],
  },
  {
    file: 'seed-6.mp3', title: 'Last Exit Home', seed: 67, bpm: 120, key: 55, minor: true,
    chords: ['Gm', 'Eb', 'Bb', 'F'],
    bassPattern: [2, 6, 10, 14].map((s) => [s, 2]).concat([[0, 1, -12], [8, 1, -12]]),
    bass: { wave: 'saw', cutoff: 450, env: 1800, gain: 0.4 },
    pad: { gain: 0.08, cutoff: 1500, bright: 1500 },
    arp: { wave: 'saw', gain: 0.08, decay: 10, cutoff: 2800 },
    lead: { gain: 0.11 }, leadDensity: 0.65,
    kick: FOUR, snare: [4, 12], openHat: [2, 6, 10, 14], hatGain: 0.9,
    sections: [
      { bars: 4, parts: ['pad', 'kick'] },
      { bars: 4, parts: ['pad', 'kick', 'bass', 'hats', 'arp', 'fill'] },
      { bars: 8, parts: ['pad', 'kick', 'bass', 'hats', 'snare', 'arp', 'lead'] },
      { bars: 4, parts: ['pad', 'arp', 'lead'] },
    ],
  },
];

function encode([l, r]) {
  const enc = new Mp3Encoder(2, SR, 128);
  const toI16 = (f) => {
    const out = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767)));
    return out;
  };
  const L = toI16(l), R = toI16(r);
  const chunks = [];
  for (let i = 0; i < L.length; i += 1152) {
    const buf = enc.encodeBuffer(L.subarray(i, i + 1152), R.subarray(i, i + 1152));
    if (buf.length) chunks.push(Buffer.from(buf));
  }
  const end = enc.flush();
  if (end.length) chunks.push(Buffer.from(end));
  return Buffer.concat(chunks);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const song of SONGS) {
  const started = Date.now();
  const pcm = render(song);
  let sum = 0;
  for (let i = 0; i < pcm[0].length; i++) sum += pcm[0][i] * pcm[0][i];
  const rms = Math.sqrt(sum / pcm[0].length);
  const mp3 = encode(pcm);
  fs.writeFileSync(path.join(OUT_DIR, song.file), mp3);
  console.log(
    `${song.file}  ${song.title.padEnd(17)} ${(pcm[0].length / SR).toFixed(1)} s  rms ${rms.toFixed(3)}  ${(mp3.length / 1024).toFixed(0)} KB  (${Date.now() - started} ms)`
  );
}

// title, band and cover art go into each file as an ID3 tag
tagCovers();
