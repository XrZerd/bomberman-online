/**
 * Trilha original do jogo, escrita como dados. Para adicionar uma música, basta uma nova entrada em SONGS;
 * a de uma fase usa o próprio id da fase como chave.
 *
 * `chords`: um acorde por compasso. `lead`: um compasso por linha, uma colcheia por símbolo
 * (nota, `-` sustenta, `.` pausa). Harmonia e baixo são derivados dos acordes.
 */
export interface Song {
  bpm: number;
  /** Colcheias por compasso: 8 (4/4) ou 6 (3/4). */
  steps: 6 | 8;
  /** Atraso da segunda colcheia de cada par (0 = reto). */
  swing?: number;
  wave: { lead: OscillatorType; harmony: OscillatorType; bass: OscillatorType };
  /** Notas do acorde por colcheia (0-2, 3 = oitava acima, `.` pausa). */
  arp: string;
  /** Baixo por colcheia: 1 fundamental, 5 quinta, 8 oitava, `.` pausa. */
  bass: string;
  /** Bateria por colcheia: k bumbo, s caixa, h chimbal, `.` nada. */
  drums: string;
  /** Virada tocada no último compasso de cada frase de 8. */
  fill: string;
  /** Ajuste de volume, medido para que todas soem com a mesma intensidade. */
  gain: number;
  chords: string;
  lead: string[];
}

export const SONGS = {
  title: {
    bpm: 138, steps: 8, gain: 0.95, wave: { lead: 'square', harmony: 'square', bass: 'triangle' },
    arp: '02120212', bass: '1.8.1.85', drums: 'khshkhsh', fill: 'khshkkss',
    chords: 'Bb Gm Eb F Bb Gm Cm F Eb F Dm Gm Cm Eb F F',
    lead: [
      'F5 - D5 F5 Bb5 - A5 Bb5', 'G5 - D5 - Bb4 - D5 -', 'Eb5 - G5 - Bb5 - G5 Eb5', 'F5 - - C5 A4 - . .',
      'F5 - D5 F5 Bb5 - C6 D6', 'Bb5 - G5 - D5 - G5 -', 'C5 - Eb5 - G5 - Eb5 C5', 'A5 - - F5 C5 - . .',
      'G5 - Bb5 - Eb5 - G5 Bb5', 'A5 - C6 - F5 - A5 C6', 'A5 - F5 - D5 - F5 A5', 'Bb5 - - - G5 - D5 -',
      'Eb5 - G5 - C6 - G5 -', 'Bb5 - G5 - Eb5 - G5 -', 'F5 - A5 - C6 - A5 -', 'F5 - C5 - A4 - . .',
    ],
  },
  menu: {
    bpm: 104, steps: 8, gain: 0.9, wave: { lead: 'triangle', harmony: 'square', bass: 'triangle' },
    arp: '0.1.2.1.', bass: '1...5...', drums: 'k.h.s.h.', fill: 'k.h.s.hh',
    chords: 'C G Am F C G F G Am F C G Dm F G G',
    lead: [
      'E5 - - G5 C5 - - -', 'D5 - - B4 G4 - B4 -', 'C5 - - E5 A4 - C5 -', 'A4 - C5 - F5 - - -',
      'G5 - - E5 C5 - E5 -', 'D5 - G5 - B4 - D5 -', 'C5 - - A4 F4 - A4 C5', 'B4 - D5 - G4 - . .',
      'E5 - A5 - C5 - E5 -', 'F5 - - C5 A4 - C5 -', 'G5 - E5 - C5 - G4 -', 'B4 - D5 - G5 - - -',
      'F5 - D5 - A4 - D5 -', 'C5 - A4 - F5 - C5 -', 'D5 - B4 - G4 - B4 -', 'D5 - - - G5 - . .',
    ],
  },
  result: {
    bpm: 126, steps: 8, gain: 0.95, wave: { lead: 'square', harmony: 'triangle', bass: 'triangle' },
    arp: '01230121', bass: '1.5.8.5.', drums: 'k.shk.sh', fill: 'k.shksss',
    chords: 'G C D G Em C D D',
    lead: [
      'G4 B4 D5 - G5 - D5 -', 'E5 - C5 E5 G5 - - -', 'F#5 - D5 F#5 A5 - F#5 -', 'G5 - D5 - B4 - . .',
      'E5 - G5 - B5 - G5 E5', 'C5 - E5 - G5 - E5 C5', 'D5 - F#5 - A5 - - -', 'F#5 - D5 - A4 - . .',
    ],
  },
  /** Praça: marchinha alegre em dó maior. */
  classic: {
    bpm: 148, steps: 8, gain: 1, wave: { lead: 'square', harmony: 'square', bass: 'triangle' },
    arp: '.1.2.1.2', bass: '1.5.1.5.', drums: 'khshkhsh', fill: 'khshksss',
    chords: 'C Am F G C Am Dm G F G Em Am Dm G C G',
    lead: [
      'G4 C5 - E5 G5 E5 - C5', 'A4 C5 - E5 A5 E5 C5 -', 'F4 A4 - C5 A4 F4 A4 C5', 'B4 - D5 - G4 - . .',
      'G4 C5 - E5 G5 E5 - D5', 'E5 - C5 A4 C5 - E5 -', 'F5 E5 D5 - A4 - D5 F5', 'D5 - B4 - G4 - . .',
      'A5 - F5 - C5 - F5 A5', 'G5 - D5 - B4 D5 G5 -', 'G5 - E5 - B4 - E5 G5', 'A5 G5 E5 - C5 - A4 -',
      'F5 - A5 - D5 F5 A5 -', 'G5 F5 D5 - B4 - D5 -', 'C5 - E5 G5 C6 - G5 -', 'B4 - G4 - D5 - . .',
    ],
  },
  /** Lago congelado: lenta e cristalina, em mi menor. */
  ice: {
    bpm: 112, steps: 8, gain: 0.88, wave: { lead: 'triangle', harmony: 'sine', bass: 'triangle' },
    arp: '01232123', bass: '1...5.8.', drums: 'k..hs..h', fill: 'k..hs.hh',
    chords: 'Em C G D Em C Am B C D Bm Em Am C B B',
    lead: [
      'E5 - - B4 G5 - F#5 -', 'E5 - - C5 G4 - C5 -', 'D5 - - B4 G5 - B4 -', 'A4 - D5 - F#5 - - -',
      'B5 - - G5 E5 - G5 -', 'C6 - - G5 E5 - C5 -', 'A5 - - E5 C5 - E5 -', 'F#5 - D#5 - B4 - - -',
      'G5 - E5 - C5 E5 G5 -', 'F#5 - D5 - A4 D5 F#5 -', 'D5 - B4 - F#5 - D5 -', 'E5 - - - B4 - . .',
      'C5 - E5 - A5 - E5 -', 'G5 - E5 - C5 - E5 -', 'D#5 - F#5 - B5 - A5 -', 'F#5 - D#5 - B4 - . .',
    ],
  },
  /** Canal: balanço no contratempo, em sol maior. */
  canal: {
    bpm: 126, steps: 8, gain: 1.05, wave: { lead: 'square', harmony: 'triangle', bass: 'triangle' },
    arp: '..1...2.', bass: '1..15..5', drums: 'k.hhs.hk', fill: 'k.hhs.ss',
    chords: 'G Em C D G Em Am D C Bm Am D C D G D',
    lead: [
      'B4 . D5 . G5 - E5 D5', 'B4 . E5 . G4 - B4 -', 'C5 . E5 . G5 - E5 C5', 'D5 . A4 . F#5 - - .',
      'G5 . D5 . B4 - D5 G5', 'E5 . G5 . B5 - G5 E5', 'C5 . E5 . A5 - G5 E5', 'F#5 . D5 . A4 - - .',
      'E5 - G5 - C5 - E5 -', 'D5 - F#5 - B4 - D5 -', 'C5 - E5 - A4 - C5 E5', 'D5 - F#5 - A5 - - .',
      'G5 . E5 C5 E5 - C5 .', 'F#5 . D5 A4 D5 - F#5 .', 'G5 - D5 B4 G4 - B4 D5', 'A4 - D5 - F#5 - . .',
    ],
  },
  /** Trincheira: marcha tensa em lá menor. */
  trench: {
    bpm: 138, steps: 8, gain: 1.15, wave: { lead: 'square', harmony: 'triangle', bass: 'sawtooth' },
    arp: '0.0.1.2.', bass: '11.11.5.', drums: 'k.sskss.', fill: 'ksssksss',
    chords: 'Am Am F G Am Am Dm E F G Am Am Dm Am E E',
    lead: [
      'A4 A4 . A4 C5 - E5 -', 'A5 - G5 E5 C5 - A4 -', 'F4 F4 . F4 A4 - C5 -', 'D5 - B4 - G4 - . .',
      'A4 A4 . A4 E5 - C5 -', 'E5 - A5 G5 E5 - C5 -', 'D5 D5 . F5 A5 - F5 D5', 'E5 - G#4 - B4 - . .',
      'C5 - F5 - A5 - F5 C5', 'B4 - D5 - G5 - D5 B4', 'C5 - E5 - A5 - - -', 'E5 D5 C5 B4 A4 - - -',
      'F5 - D5 - A4 - D5 F5', 'E5 - C5 - A4 - C5 E5', 'G#4 - B4 - E5 - D5 B4', 'E5 - G#5 - B5 - . .',
    ],
  },
  /** Jardim: valsa leve em fá maior. */
  garden: {
    bpm: 156, steps: 6, gain: 1.02, wave: { lead: 'triangle', harmony: 'square', bass: 'triangle' },
    arp: '..1.2.', bass: '1.....', drums: 'k.h.h.', fill: 'k.s.sh',
    chords: 'F Dm Bb C F Dm Gm C Bb F Gm C Bb C F C',
    lead: [
      'A4 - C5 - F5 -', 'D5 - F5 - A5 -', 'F5 - D5 - Bb4 -', 'C5 - E5 - G5 -',
      'A5 - G5 F5 C5 -', 'D5 - A4 - F5 -', 'G5 - F5 D5 Bb4 -', 'C5 - - - . .',
      'D5 F5 Bb5 - F5 -', 'C5 F5 A5 - F5 -', 'Bb4 D5 G5 - D5 -', 'E5 - G5 - C5 -',
      'F5 - D5 - Bb4 D5', 'E5 - C5 - G4 C5', 'F5 - A5 - C6 -', 'G5 - E5 - C5 -',
    ],
  },
  /** Fábrica: máquina insistente em ré menor. */
  factory: {
    bpm: 144, steps: 8, gain: 1.15, wave: { lead: 'square', harmony: 'sawtooth', bass: 'sawtooth' },
    arp: '0.2.0.2.', bass: '11811181', drums: 'khshkhsh', fill: 'kkshkkss',
    chords: 'Dm Dm Bb C Dm Dm Gm A Bb C Dm Dm Gm Bb A A',
    lead: [
      'D5 . D5 F5 . D5 A4 .', 'D5 . D5 F5 . A5 G5 .', 'F5 . F5 D5 . Bb4 D5 .', 'E5 . E5 G5 . E5 C5 .',
      'D5 . D5 F5 . D5 A4 .', 'A5 . F5 D5 . F5 A5 .', 'Bb5 . G5 D5 . G5 Bb5 .', 'A5 - - - C#5 - E5 .',
      'F5 - D5 - Bb4 - D5 F5', 'G5 - E5 - C5 - E5 G5', 'A5 - F5 - D5 - F5 A5', 'D5 . A4 . F4 . A4 .',
      'G5 - Bb5 - D5 - G5 -', 'F5 - Bb5 - D5 - F5 -', 'E5 . C#5 . A4 . C#5 .', 'E5 . G5 . A5 - . .',
    ],
  },
  /** Bosque: saltitante, com suingue, em ré maior. */
  forest: {
    bpm: 122, steps: 8, swing: 0.3, gain: 1, wave: { lead: 'triangle', harmony: 'square', bass: 'triangle' },
    arp: '.0.1.2.1', bass: '1..5.8..', drums: 'k.hhs.hh', fill: 'k.hss.ss',
    chords: 'D Bm G A D F#m G A Bm G D A Em G A A',
    lead: [
      'D5 - F#5 A5 - F#5 D5 -', 'B4 - D5 F#5 - D5 B4 -', 'G4 - B4 D5 - G5 D5 -', 'E5 - C#5 - A4 - . .',
      'A5 - F#5 D5 - F#5 A5 -', 'A5 - F#5 C#5 - F#5 A5 -', 'B5 - G5 D5 - B4 D5 -', 'C#5 - E5 - A5 - . .',
      'B5 . F#5 . D5 . F#5 .', 'B5 . G5 . D5 . G5 .', 'A5 . F#5 . D5 . A4 .', 'C#5 . E5 . A5 . E5 .',
      'G5 - E5 B4 - E5 G5 -', 'D5 - B4 G4 - B4 D5 -', 'E5 - C#5 A4 - C#5 E5 -', 'A5 - E5 - C#5 - . .',
    ],
  },
} satisfies Record<string, Song>;

export type SongId = keyof typeof SONGS;

/** Música de uma fase; fases sem composição própria usam a da praça. */
export function stageSong(stageId: string): SongId {
  return stageId in SONGS ? (stageId as SongId) : 'classic';
}

const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function pitchClass(name: string): number {
  return SEMITONE[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0);
}

/** 'F#5' → número MIDI. */
export function noteToMidi(note: string): number {
  return pitchClass(note) + (Number(note.at(-1)) + 1) * 12;
}

/** Tríade do acorde a partir da oitava 3 (números MIDI). */
export function chordNotes(chord: string): [number, number, number] {
  const minor = chord.endsWith('m');
  const root = 48 + ((pitchClass(chord) + 12) % 12);
  return [root, root + (minor ? 3 : 4), root + 7];
}
