import { settings } from '../settings';

/**
 * Efeitos sonoros e músicas originais sintetizados com Web Audio (ondas quadradas, triangulares e ruído),
 * no espírito dos chips de som de 16 bits. Nenhum arquivo de áudio externo.
 */

let ctx: AudioContext | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  sfxGain = ctx.createGain();
  musicGain = ctx.createGain();
  sfxGain.connect(ctx.destination);
  musicGain.connect(ctx.destination);
  applyVolumes();
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Navegadores só liberam áudio após interação do usuário. */
export function unlockAudio(): void {
  const c = audio();
  if (c && c.state === 'suspended') void c.resume();
}

export function applyVolumes(): void {
  if (sfxGain) sfxGain.gain.value = (settings.sfxVolume / 10) * 0.35;
  if (musicGain) musicGain.gain.value = (settings.musicVolume / 10) * 0.16;
}

function tone(type: OscillatorType, freq: number, endFreq: number, start: number, dur: number, vol: number, dest: GainNode | null): void {
  const c = audio();
  if (!c || !dest) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + dur);
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  o.connect(g).connect(dest);
  o.start(start);
  o.stop(start + dur + 0.02);
}

function noise(start: number, dur: number, vol: number, filterFreq: number, endFilter: number): void {
  const c = audio();
  if (!c || !sfxGain || !noiseBuffer) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(filterFreq, start);
  f.frequency.exponentialRampToValueAtTime(endFilter, start + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(f).connect(g).connect(sfxGain);
  src.start(start);
  src.stop(start + dur + 0.05);
}

export type Sfx = 'move' | 'select' | 'back' | 'error' | 'place' | 'explode' | 'item' | 'die' | 'kick' | 'throw' | 'hurry' | 'win' | 'lose' | 'pressure' | 'pause' | 'skull' | 'warp' | 'fuse' | 'bounce';

export function playSfx(name: Sfx): void {
  const c = audio();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.005;
  switch (name) {
    case 'move':
      tone('square', 880, 880, t, 0.04, 0.3, sfxGain);
      break;
    case 'select':
      tone('square', 660, 660, t, 0.06, 0.35, sfxGain);
      tone('square', 990, 990, t + 0.06, 0.1, 0.35, sfxGain);
      break;
    case 'back':
      tone('square', 520, 330, t, 0.12, 0.3, sfxGain);
      break;
    case 'error':
      tone('square', 160, 140, t, 0.18, 0.35, sfxGain);
      break;
    case 'pause':
      tone('square', 1046, 1046, t, 0.05, 0.3, sfxGain);
      tone('square', 784, 784, t + 0.07, 0.05, 0.3, sfxGain);
      break;
    case 'place':
      tone('triangle', 220, 90, t, 0.12, 0.6, sfxGain);
      break;
    case 'explode':
      noise(t, 0.7, 0.9, 2400, 120);
      tone('triangle', 110, 40, t, 0.45, 0.6, sfxGain);
      break;
    case 'item':
      [784, 988, 1175, 1568].forEach((f, i) => tone('square', f, f, t + i * 0.045, 0.06, 0.28, sfxGain));
      break;
    case 'skull':
      [400, 300, 250, 200].forEach((f, i) => tone('sawtooth', f, f * 0.9, t + i * 0.07, 0.08, 0.2, sfxGain));
      break;
    case 'kick':
      tone('square', 300, 600, t, 0.07, 0.3, sfxGain);
      break;
    case 'throw':
      tone('triangle', 300, 900, t, 0.2, 0.4, sfxGain);
      break;
    case 'die':
      tone('square', 880, 110, t, 0.6, 0.35, sfxGain);
      tone('square', 660, 80, t + 0.05, 0.6, 0.2, sfxGain);
      break;
    case 'hurry':
      for (let i = 0; i < 6; i++) tone('square', i % 2 ? 988 : 1318, i % 2 ? 988 : 1318, t + i * 0.1, 0.08, 0.3, sfxGain);
      break;
    case 'pressure':
      noise(t, 0.15, 0.5, 900, 200);
      break;
    case 'warp':
      tone('sine', 300, 1400, t, 0.18, 0.35, sfxGain);
      tone('sine', 1400, 500, t + 0.18, 0.14, 0.25, sfxGain);
      break;
    case 'fuse':
      noise(t, 0.6, 0.35, 5000, 1500);
      break;
    case 'bounce':
      tone('square', 200, 500, t, 0.05, 0.3, sfxGain);
      tone('square', 500, 260, t + 0.05, 0.06, 0.25, sfxGain);
      break;
    case 'win':
      [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone('square', f, f, t + i * 0.11, i === 5 ? 0.4 : 0.1, 0.32, sfxGain));
      break;
    case 'lose':
      [392, 370, 349, 330].forEach((f, i) => tone('triangle', f, f, t + i * 0.18, 0.18, 0.5, sfxGain));
      break;
  }
}

/* ---------- Música ---------- */

interface Song {
  bpm: number;
  /** Notas em semitons relativos a A4 (null = pausa), uma por colcheia. */
  lead: (number | null)[];
  bass: (number | null)[];
  drums: string;
}

const n = (s: number) => 440 * Math.pow(2, s / 12);

/** Composições originais simples em loop. */
const SONGS: Record<'title' | 'battle' | 'menu', Song> = {
  title: {
    bpm: 138,
    lead: [3, null, 7, 10, 15, null, 14, 10, 12, null, 10, 7, 10, null, null, null, 3, null, 7, 10, 15, null, 17, 15, 14, 12, 10, 12, 10, null, null, null],
    bass: [-21, null, -9, null, -21, null, -9, null, -16, null, -4, null, -16, null, -4, null, -21, null, -9, null, -21, null, -9, null, -14, null, -2, null, -14, null, -2, null],
    drums: 'k.h.s.h.k.h.s.hhk.h.s.h.k.k.s.hs',
  },
  battle: {
    bpm: 150,
    lead: [10, 10, null, 13, null, 10, 8, null, 6, null, 8, 10, null, null, 5, null, 10, 10, null, 13, null, 15, 17, null, 15, null, 13, 10, null, null, null, null],
    bass: [-14, null, -2, null, -14, null, -2, null, -16, null, -4, null, -16, null, -4, null, -19, null, -7, null, -19, null, -7, null, -21, null, -9, null, -16, null, -4, null],
    drums: 'k.hsk.hsk.hsk.shk.hsk.hsk.hsksss',
  },
  menu: {
    bpm: 120,
    lead: [7, null, 10, null, 12, null, 14, 12, 10, null, 7, null, 5, null, null, null, 7, null, 10, null, 12, null, 15, 14, 12, null, 10, null, 12, null, null, null],
    bass: [-17, null, -5, null, -17, null, -5, null, -19, null, -7, null, -19, null, -7, null, -21, null, -9, null, -21, null, -9, null, -19, null, -7, null, -19, null, -7, null],
    drums: 'k...s...k.k.s...k...s...k.k.s.hh',
  },
};

let musicTimer: number | null = null;
let currentSong: keyof typeof SONGS | null = null;

export function playMusic(song: keyof typeof SONGS): void {
  if (currentSong === song) return;
  stopMusic();
  const c = audio();
  if (!c) return;
  currentSong = song;
  const s = SONGS[song];
  const stepDur = 60 / s.bpm / 2;
  let stepIndex = 0;
  let nextTime = c.currentTime + 0.1;
  const schedule = () => {
    if (!ctx || currentSong !== song) return;
    while (nextTime < ctx.currentTime + 0.25) {
      if (ctx.state === 'running') {
        const i = stepIndex % s.lead.length;
        const lead = s.lead[i];
        const bass = s.bass[i];
        if (lead !== null) tone('square', n(lead), n(lead), nextTime, stepDur * 0.9, 0.22, musicGain);
        if (bass !== null) tone('triangle', n(bass), n(bass), nextTime, stepDur * 0.95, 0.5, musicGain);
        const d = s.drums[i % s.drums.length];
        if (d === 'k') tone('sine', 150, 45, nextTime, 0.12, 0.7, musicGain);
        if (d === 's' || d === 'h') {
          const nb = noiseBuffer;
          if (nb && musicGain) {
            const src = ctx.createBufferSource();
            src.buffer = nb;
            const f = ctx.createBiquadFilter();
            f.type = 'highpass';
            f.frequency.value = d === 's' ? 1500 : 6000;
            const g = ctx.createGain();
            g.gain.setValueAtTime(d === 's' ? 0.35 : 0.12, nextTime);
            g.gain.exponentialRampToValueAtTime(0.001, nextTime + (d === 's' ? 0.12 : 0.04));
            src.connect(f).connect(g).connect(musicGain);
            src.start(nextTime);
            src.stop(nextTime + 0.15);
          }
        }
      }
      nextTime += stepDur;
      stepIndex++;
    }
  };
  schedule();
  musicTimer = window.setInterval(schedule, 60);
}

export function stopMusic(): void {
  if (musicTimer !== null) window.clearInterval(musicTimer);
  musicTimer = null;
  currentSong = null;
}
