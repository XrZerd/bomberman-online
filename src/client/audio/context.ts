import { settings } from '../settings';

/** Contexto de áudio único e barramentos: efeitos e música (com redução nas explosões) → compressor → saída. */
export interface AudioBus {
  ctx: AudioContext;
  sfx: GainNode;
  music: GainNode;
  duck: GainNode;
  noise: AudioBuffer;
}

let bus: AudioBus | null = null;

export function makeNoise(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function audio(): AudioBus | null {
  if (bus) return bus;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  const ctx = new Ctor();
  // Segura os picos quando muitas explosões coincidem.
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -10;
  out.ratio.value = 6;
  out.connect(ctx.destination);
  const sfx = ctx.createGain();
  const music = ctx.createGain();
  const duck = ctx.createGain();
  sfx.connect(out);
  duck.connect(music).connect(out);
  bus = { ctx, sfx, music, duck, noise: makeNoise(ctx) };
  applyVolumes();
  return bus;
}

/** Navegadores só liberam áudio após interação do usuário. */
export function unlockAudio(): void {
  const b = audio();
  if (b && b.ctx.state === 'suspended') void b.ctx.resume();
}

export function applyVolumes(): void {
  if (!bus) return;
  bus.sfx.gain.value = (settings.sfxVolume / 10) * 0.35;
  bus.music.gain.value = (settings.musicVolume / 10) * 0.16;
}

/** Baixa a música por um instante para o efeito aparecer. */
export function duckMusic(): void {
  if (!bus) return;
  const t = bus.ctx.currentTime;
  const g = bus.duck.gain;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(0.6, t, 0.015);
  g.setTargetAtTime(1, t + 0.18, 0.15);
}
