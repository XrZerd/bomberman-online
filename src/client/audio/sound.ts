import { audio, duckMusic } from './context';

export { applyVolumes, unlockAudio } from './context';
export { playMusic, stopMusic } from './music';

/** Efeitos sonoros originais sintetizados com Web Audio. Nenhum arquivo de áudio externo. */

function tone(type: OscillatorType, freq: number, endFreq: number, start: number, dur: number, vol: number, dest: GainNode | null): void {
  const c = audio()?.ctx;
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
  const bus = audio();
  if (!bus) return;
  const c = bus.ctx;
  const src = c.createBufferSource();
  src.buffer = bus.noise;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(filterFreq, start);
  f.frequency.exponentialRampToValueAtTime(endFilter, start + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(f).connect(g).connect(bus.sfx);
  src.start(start);
  src.stop(start + dur + 0.05);
}

export type Sfx = 'move' | 'select' | 'back' | 'error' | 'place' | 'explode' | 'item' | 'die' | 'kick' | 'throw' | 'hurry' | 'win' | 'lose' | 'pressure' | 'pause' | 'skull' | 'warp' | 'warpOut' | 'fuse' | 'bounce' | 'mount' | 'mountLost' | 'dash' | 'hop' | 'push' | 'scatter';

export function playSfx(name: Sfx): void {
  const bus = audio();
  if (!bus || bus.ctx.state !== 'running') return;
  const c = bus.ctx;
  const sfxGain = bus.sfx;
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
      duckMusic();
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
      tone('sine', 1300, 260, t, 0.3, 0.4, sfxGain);
      break;
    case 'warpOut':
      tone('sine', 300, 1500, t, 0.2, 0.4, sfxGain);
      tone('square', 1500, 1500, t + 0.18, 0.05, 0.15, sfxGain);
      break;
    case 'mount':
      [392, 523, 659, 784].forEach((f, i) => tone('square', f, f * 1.05, t + i * 0.06, 0.08, 0.28, sfxGain));
      break;
    case 'mountLost':
      tone('square', 900, 200, t, 0.3, 0.35, sfxGain);
      tone('triangle', 500, 120, t + 0.08, 0.3, 0.4, sfxGain);
      break;
    case 'dash':
      noise(t, 0.35, 0.45, 600, 4000);
      break;
    case 'hop':
      tone('square', 220, 760, t, 0.16, 0.28, sfxGain);
      break;
    case 'push':
      noise(t, 0.3, 0.6, 500, 160);
      tone('triangle', 90, 60, t, 0.2, 0.5, sfxGain);
      break;
    case 'scatter':
      [1200, 1000, 1350, 900].forEach((f, i) => tone('square', f, f * 0.8, t + i * 0.05, 0.05, 0.18, sfxGain));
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

