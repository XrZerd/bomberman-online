import { describe, expect, it } from 'vitest';
import { chordNotes, noteToMidi, Song, SONGS, stageSong } from '../src/client/audio/songs';
import { STAGES } from '../src/shared';

describe('trilha sonora', () => {
  it('cada fase tem uma música própria', () => {
    const songs = STAGES.map((s) => stageSong(s.id));
    expect(new Set(songs).size).toBe(STAGES.length);
    expect(new Set(songs.map((id) => SONGS[id].lead.join())).size).toBe(STAGES.length);
  });

  it.each(Object.entries(SONGS) as [string, Song][])('%s: compassos completos e melodia dentro da harmonia', (_id, song) => {
    const chords = song.chords.split(' ');
    expect(chords).toHaveLength(song.lead.length);
    for (const pattern of [song.arp, song.bass, song.drums, song.fill]) expect(pattern).toHaveLength(song.steps);
    song.lead.forEach((bar, i) => {
      const notes = bar.split(' ');
      expect(notes, `compasso ${i + 1}`).toHaveLength(song.steps);
      const tones = chordNotes(chords[i]).map((m) => m % 12);
      // Tempos fortes: 1 (e 3, em 4/4) caem em notas do acorde.
      for (const beat of song.steps === 8 ? [0, 4] : [0]) {
        if (/^[A-G]/.test(notes[beat])) expect(tones, `compasso ${i + 1}, nota ${notes[beat]}`).toContain(noteToMidi(notes[beat]) % 12);
      }
    });
  });
});
