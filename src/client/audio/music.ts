import { audio } from './context';
import { chordNotes, noteToMidi, Song, SongId, SONGS } from './songs';

/** Sequenciador: agenda as notas de SONGS um pouco à frente, com fade entre músicas. */

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const HARMONIC_RICHNESS: Record<string, number> = { square: 0.5, sawtooth: 0.5, triangle: 1, sine: 1.1 };

function voice(ctx: BaseAudioContext, dest: AudioNode, type: OscillatorType, midi: number, t: number, dur: number, vol: number): void {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = hz(midi);
  // Ataque e soltura curtos evitam estalos; o corpo decai de leve.
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol * HARMONIC_RICHNESS[type], t + 0.008);
  g.gain.exponentialRampToValueAtTime(vol * HARMONIC_RICHNESS[type] * 0.45, t + dur * 0.85);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function drum(ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer, kind: string, t: number): void {
  const g = ctx.createGain();
  g.connect(dest);
  if (kind === 'k') {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.16);
    return;
  }
  const snare = kind === 's';
  const dur = snare ? 0.12 : 0.04;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = snare ? 1500 : 6500;
  g.gain.setValueAtTime(snare ? 0.3 : 0.1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g);
  src.start(t, 0, dur + 0.02);
}

export function stepSeconds(song: Song): number {
  return 60 / song.bpm / 2;
}

export function songSteps(song: Song): number {
  return song.lead.length * song.steps;
}

/** Agenda uma colcheia da música. Aceita qualquer contexto, inclusive OfflineAudioContext (medição de volume). */
export function scheduleStep(ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer, song: Song, index: number, time: number): void {
  const dur = stepSeconds(song);
  const i = index % songSteps(song);
  const bar = Math.floor(i / song.steps);
  const s = i % song.steps;
  const t = time + (s % 2 ? dur * (song.swing ?? 0) : 0);

  const melody = song.lead.flatMap((b) => b.split(' '));
  const note = melody[i];
  if (note !== '-' && note !== '.') {
    let len = 1;
    while (melody[i + len] === '-') len++;
    voice(ctx, dest, song.wave.lead, noteToMidi(note), t, dur * len * 0.95, 0.42);
  }
  const chord = chordNotes(song.chords.split(' ')[bar]);
  const a = song.arp[s];
  if (a !== '.') voice(ctx, dest, song.wave.harmony, a === '3' ? chord[0] + 24 : chord[Number(a)] + 12, t, dur * 0.9, 0.16);
  const b = song.bass[s];
  if (b !== '.') voice(ctx, dest, song.wave.bass, chord[0] - 12 + (b === '5' ? 7 : b === '8' ? 12 : 0), t, dur * 0.95, 0.5);
  const d = (bar % 8 === 7 ? song.fill : song.drums)[s];
  if (d !== '.') drum(ctx, dest, noise, d, t);
}

const FADE_IN = 0.25;
const FADE_OUT = 0.35;

let current: { id: SongId; gain: GainNode; timer: number } | null = null;

export function playMusic(id: SongId): void {
  if (current?.id === id) return;
  stopMusic();
  const bus = audio();
  if (!bus) return;
  const { ctx } = bus;
  const song: Song = SONGS[id];
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(song.gain, ctx.currentTime + FADE_IN);
  gain.connect(bus.duck);
  const dur = stepSeconds(song);
  let index = 0;
  let next = ctx.currentTime + 0.1;
  const schedule = () => {
    if (ctx.state !== 'running') {
      next = ctx.currentTime + 0.1;
      return;
    }
    // Aba suspensa: retoma do ponto atual em vez de despejar as notas atrasadas de uma vez.
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    // Em segundo plano o navegador só acorda o timer uma vez por segundo.
    const ahead = document.hidden ? 1.5 : 0.25;
    while (next < ctx.currentTime + ahead) {
      scheduleStep(ctx, gain, bus.noise, song, index++, next);
      next += dur;
    }
  };
  schedule();
  current = { id, gain, timer: window.setInterval(schedule, 60) };
}

export function stopMusic(): void {
  if (!current) return;
  const { gain, timer } = current;
  current = null;
  window.clearInterval(timer);
  const t = gain.context.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setTargetAtTime(0, t, FADE_OUT / 4);
  window.setTimeout(() => gain.disconnect(), 2000);
}

export function currentMusic(): SongId | null {
  return current?.id ?? null;
}
