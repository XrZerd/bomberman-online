import { describe, expect, it } from 'vitest';
import { applyItem, BotBrain, botProfile, createGame, DEFAULT_RULES, GameState, ItemType, PlayerInput, STAGES, step, TICK_RATE } from '../src/shared';

function play(stageId: string, seed: number, level: number, extras: ItemType[], seconds: number) {
  const s: GameState = createGame({ stageId, seed, players: [1, 2, 3, 4].map((id, i) => ({ id, colorIndex: i, isBot: true })) });
  for (const p of s.players) for (const it of extras) applyItem(p, it, DEFAULT_RULES, s);
  const brains = s.players.map((p) => new BotBrain(p.id, botProfile(level), seed * 100 + p.id));
  const still = new Map<number, number>();
  const age = new Map<number, number>();
  let maxStill = 0;
  let maxAge = 0;
  let detonations = 0;
  for (let t = 0; t < seconds * TICK_RATE && s.phase === 'playing'; t++) {
    const inp: Record<number, PlayerInput> = {};
    for (const b of brains) inp[b.playerId] = b.think(s, DEFAULT_RULES);
    detonations += Object.values(inp).filter((i) => i.action).length;
    const before = new Map(s.players.map((p) => [p.id, `${p.x},${p.y}`]));
    step(s, inp);
    for (const p of s.players) {
      if (!p.alive || p.dyingTimer > 0) continue;
      const n = before.get(p.id) === `${p.x},${p.y}` ? (still.get(p.id) ?? 0) + 1 : 0;
      still.set(p.id, n);
      maxStill = Math.max(maxStill, n);
    }
    for (const b of s.bombs) {
      const owner = s.players.find((p) => p.id === b.owner)!;
      if (!b.remote || !owner.alive || owner.dyingTimer > 0) continue;
      age.set(b.id, (age.get(b.id) ?? 0) + 1);
      maxAge = Math.max(maxAge, age.get(b.id)!);
    }
  }
  return { maxStill: maxStill / TICK_RATE, maxAge: maxAge / TICK_RATE, detonations };
}

describe('bots com controle remoto', () => {
  it.each([[['remote']], [['remote', 'bombUp', 'bombUp', 'fireUp']], [['remote', 'glove', 'kick', 'bombUp']], [['remote', 'egg', 'bombUp']]] as ItemType[][][])(
    'detonam e continuam se movendo com %j',
    (extras) => {
      const stats = [];
      for (const stage of STAGES) for (const seed of [1, 2, 3]) stats.push(play(stage.id, seed, 3, extras, 45));
      console.log(extras.join('+'), 'parado', Math.max(...stats.map((x) => x.maxStill)).toFixed(1), 'bomba', Math.max(...stats.map((x) => x.maxAge)).toFixed(1), 'detonações', stats.reduce((n, x) => n + x.detonations, 0));
      expect(Math.max(...stats.map((x) => x.maxStill))).toBeLessThan(6);
      expect(stats.filter((x) => x.maxAge > 12).length).toBeLessThanOrEqual(1);
      for (const x of stats) expect(x.detonations).toBeGreaterThan(3);
    },
    60_000,
  );
});
