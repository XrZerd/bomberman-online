import { describe, expect, it } from 'vitest';
import { BotBrain, botProfile, computeDanger, createGame, DEFAULT_RULES, PlayerInput, step, TICK_RATE } from '../src/shared';
import { emptyGame, placeAt, press } from './helpers';

describe('inteligência artificial', () => {
  it('mapa de perigo considera reação em cadeia', () => {
    const s = emptyGame();
    placeAt(s, 2, 13, 11);
    s.players[0].stats.maxBombs = 2;
    placeAt(s, 1, 3, 6);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    placeAt(s, 1, 5, 6);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    const danger = computeDanger(s);
    // A célula 7,6 só é atingida pela segunda bomba, mas no tempo da primeira.
    expect(danger[6 * s.width + 7]).toBeCloseTo(s.bombs[0].timer, 2);
  });

  it('bot foge da própria bomba', () => {
    const s = emptyGame();
    placeAt(s, 2, 13, 11);
    placeAt(s, 1, 6, 6);
    const brain = new BotBrain(1, botProfile(3), 5);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    for (let i = 0; i < DEFAULT_RULES.fuseTime * TICK_RATE + 30; i++) {
      step(s, { 1: brain.think(s, DEFAULT_RULES) });
    }
    expect(s.players[0].dyingTimer).toBe(0);
    expect(s.players[0].alive).toBe(true);
  });

  it('bots quebram blocos e sobrevivem às próprias bombas em partida real', () => {
    let survivedOwnBombs = 0;
    let blocksBroken = 0;
    for (const seed of [11, 12, 13]) {
      const s = createGame({
        stageId: 'classic',
        seed,
        players: [1, 2, 3, 4].map((id, i) => ({ id, colorIndex: i, isBot: true })),
      });
      const brains = s.players.map((p) => new BotBrain(p.id, botProfile(5), seed * 10 + p.id));
      const ticks = 20 * TICK_RATE;
      for (let t = 0; t < ticks && s.phase === 'playing'; t++) {
        const inputs: Record<number, PlayerInput> = {};
        for (const b of brains) inputs[b.playerId] = b.think(s, DEFAULT_RULES);
        step(s, inputs);
        blocksBroken += s.events.filter((e) => e.type === 'blockBroken').length;
      }
      survivedOwnBombs += s.players.filter((p) => p.alive).length;
    }
    expect(blocksBroken).toBeGreaterThan(15);
    // Em 20s, a maioria dos bots de nível máximo deve continuar viva.
    expect(survivedOwnBombs).toBeGreaterThanOrEqual(7);
  });
});
