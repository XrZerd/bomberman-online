import { describe, expect, it } from 'vitest';
import {
  BotBrain,
  botProfile,
  createGame,
  DEFAULT_RULES,
  Floor,
  GameState,
  idx,
  PlayerInput,
  SPAWNS,
  STAGES,
  step,
  TICK_RATE,
  Tile,
} from '../src/shared';
import { placeAt, run } from './helpers';

const move = (dir: PlayerInput['dir']): PlayerInput => ({ dir, bomb: false, action: false });
const bomb: PlayerInput = { dir: null, bomb: true, action: false };

/** Arena da fase sem blocos destrutíveis (mantém paredes, cogumelos e o piso especial). */
function cleared(stageId: string, players = 2): GameState {
  const s = createGame({ stageId, seed: 7, players: Array.from({ length: players }, (_, i) => ({ id: i + 1, colorIndex: i, isBot: false })) });
  s.tiles = s.tiles.map((t) => (t === Tile.Block ? Tile.Floor : t));
  s.hidden = s.hidden.map(() => null);
  return s;
}

function cellsWith(s: GameState, f: Floor): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  s.floor.forEach((v, i) => v === f && out.push({ x: i % s.width, y: Math.floor(i / s.width) }));
  return out;
}

describe('fases', () => {
  it('todas as fases têm nascimentos livres, arenas simétricas e itens só em blocos', () => {
    for (const stage of STAGES) {
      for (const seed of [1, 2, 3]) {
        const s = createGame({ stageId: stage.id, seed, players: [1, 2, 3, 4].map((id, i) => ({ id, colorIndex: i, isBot: true })) });
        for (const sp of SPAWNS) {
          expect(s.tiles[idx(s, sp.x, sp.y)], `${stage.id} nascimento`).toBe(Tile.Floor);
          const dx = sp.x === 1 ? 1 : -1;
          const dy = sp.y === 1 ? 1 : -1;
          expect(s.tiles[idx(s, sp.x + dx, sp.y)], `${stage.id} saída`).toBe(Tile.Floor);
          expect(s.tiles[idx(s, sp.x, sp.y + dy)], `${stage.id} saída`).toBe(Tile.Floor);
        }
        if (stage.id !== 'factory') {
          for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) {
            expect(s.tiles[idx(s, x, y)], `${stage.id} simetria`).toBe(s.tiles[idx(s, s.width - 1 - x, s.height - 1 - y)]);
          }
        }
        s.hidden.forEach((h, i) => h && expect(s.tiles[i]).toBe(Tile.Block));
      }
    }
  });

  it('buraco de teletransporte leva a outro buraco e não devolve na hora', () => {
    const s = cleared('ice');
    const holes = cellsWith(s, Floor.Warp);
    expect(holes.length).toBe(6);
    const h = holes[0];
    placeAt(s, 1, h.x - 1, h.y);
    let warped = false;
    for (let i = 0; i < 60 && !warped; i++) {
      step(s, { 1: move('right') });
      warped = s.events.some((e) => e.type === 'warped');
    }
    expect(warped).toBe(true);
    const p = s.players[0];
    const landed = holes.find((o) => Math.floor(p.x) === o.x && Math.floor(p.y) === o.y);
    expect(landed).toBeDefined();
    expect(landed).not.toEqual(h);
    // Parado no buraco de chegada, não teleporta de novo.
    const before = { x: p.x, y: p.y };
    run(s, 0.5, { 1: move(null) });
    expect({ x: p.x, y: p.y }).toEqual(before);
  });

  it('túnel da borda leva ao lado oposto da arena', () => {
    const s = cleared('canal');
    const tunnels = cellsWith(s, Floor.Tunnel);
    expect(tunnels.length).toBe(6);
    const top = tunnels.find((t) => t.y === 0)!;
    placeAt(s, 1, top.x, 1);
    run(s, 0.6, { 1: move('up') });
    expect(Math.floor(s.players[0].y)).toBe(s.height - 1);
    expect(Math.floor(s.players[0].x)).toBe(top.x);
  });

  it('no canal um jogador não atravessa o outro', () => {
    const s = cleared('canal');
    placeAt(s, 1, 4, 5);
    placeAt(s, 2, 6, 5);
    run(s, 1, { 1: move('right') });
    expect(Math.floor(s.players[0].x)).toBe(5);
    // Na praça clássica eles se atravessam normalmente.
    const c = cleared('classic');
    c.tiles = c.tiles.map((t, i) => (t === Tile.Wall && i % c.width !== 0 && i % c.width !== c.width - 1 && i >= c.width && i < c.tiles.length - c.width ? Tile.Floor : t));
    placeAt(c, 1, 4, 5);
    placeAt(c, 2, 6, 5);
    run(c, 1, { 1: move('right') });
    expect(Math.floor(c.players[0].x)).toBeGreaterThan(6);
  });

  it('fogo na trincheira corre pelo anel inteiro e elimina quem está nela', () => {
    const s = cleared('trench');
    const ring = cellsWith(s, Floor.Fuse);
    expect(ring.length).toBeGreaterThan(20);
    // Bomba ao lado do canto superior esquerdo do anel; vítima no canto oposto.
    placeAt(s, 1, 2, 3);
    placeAt(s, 2, 11, 9);
    step(s, { 1: bomb });
    run(s, 0.3, { 1: move('up') });
    run(s, 0.5, { 1: move('left') });
    run(s, DEFAULT_RULES.fuseTime + 1.5);
    expect(s.players[1].alive && s.players[1].dyingTimer === 0).toBe(false);
  });

  it('esteira carrega jogador parado e bombas', () => {
    const s = cleared('factory');
    // (5,3) é esteira para a direita.
    expect(s.floor[idx(s, 5, 3)]).toBe(Floor.BeltRight);
    placeAt(s, 1, 5, 3);
    run(s, 1);
    expect(s.players[0].x).toBeGreaterThan(6.5);
    placeAt(s, 2, 3, 6);
    step(s, { 2: bomb });
    run(s, 0.5, { 2: move('right') });
    run(s, 1.2);
    // (3,6) é esteira para cima: a bomba subiu.
    expect(s.bombs[0].y).toBeLessThan(6);
  });

  it('cogumelo rebate a bomba chutada e faz a arremessada quicar', () => {
    const s = cleared('forest');
    // Linha y=6: cogumelos em (6,6) e (8,6); pilares em (2,6),(4,6),(10,6),(12,6).
    expect(s.tiles[idx(s, 6, 6)]).toBe(Tile.Bumper);
    s.tiles[idx(s, 4, 6)] = Tile.Floor;
    s.tiles[idx(s, 2, 6)] = Tile.Floor;
    const p = s.players[0];
    p.stats.kick = true;
    placeAt(s, 2, 13, 11);
    // Bomba em (4,6); jogador vindo de (2,6) chuta para a direita: ela bate no cogumelo (6,6) e volta.
    placeAt(s, 1, 4, 6);
    step(s, { 1: bomb });
    placeAt(s, 1, 2, 6);
    s.bombs[0].passable = [];
    let bounced = false;
    for (let i = 0; i < 30 && !bounced; i++) {
      step(s, { 1: move('right') });
      bounced = s.events.some((e) => e.type === 'bombBounced');
    }
    expect(bounced).toBe(true);
    expect(s.bombs[0].slide?.dir).toBe('left');

    // Bomba arremessada de (4,6) para a direita: o 4º salto cai no cogumelo (8,6), quica dois,
    // cai no pilar (10,6), quica mais um e pousa em (11,6).
    const t = cleared('forest');
    t.tiles[idx(t, 4, 6)] = Tile.Floor;
    t.players[0].stats.glove = true;
    placeAt(t, 2, 13, 11);
    placeAt(t, 1, 4, 6);
    step(t, { 1: bomb });
    t.players[0].facing = 'right';
    step(t, { 1: { dir: null, bomb: false, action: true } });
    let thrownBounced = false;
    for (let i = 0; i < 90; i++) {
      step(t, {});
      thrownBounced ||= t.events.some((e) => e.type === 'bombBounced');
    }
    expect(thrownBounced).toBe(true);
    expect(t.bombs[0].flight).toBeNull();
    expect([t.bombs[0].x, t.bombs[0].y]).toEqual([11, 6]);
  });

  it('bots jogam todas as fases sem travar a simulação', () => {
    for (const stage of STAGES) {
      const s = createGame({ stageId: stage.id, seed: 9, players: [1, 2, 3, 4].map((id, i) => ({ id, colorIndex: i, isBot: true })) });
      const brains = s.players.map((p) => new BotBrain(p.id, botProfile(3), p.id * 13));
      for (let t = 0; t < 30 * TICK_RATE && s.phase === 'playing'; t++) {
        const inp: Record<number, PlayerInput> = {};
        for (const b of brains) inp[b.playerId] = b.think(s, DEFAULT_RULES);
        step(s, inp);
        for (const p of s.players) {
          expect(Number.isFinite(p.x) && p.x >= 0 && p.x < s.width && p.y >= 0 && p.y < s.height, stage.id).toBe(true);
        }
      }
    }
  });
});
