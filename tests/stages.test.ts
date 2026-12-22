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
  tunnelPose,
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

  it('buraco leva por um túnel visível até outro buraco, sem devolver na hora', () => {
    const s = cleared('ice');
    const holes = cellsWith(s, Floor.Warp);
    expect(holes.length).toBe(6);
    const h = holes[0];
    const p = s.players[0];
    placeAt(s, 1, h.x - 1, h.y);
    for (let i = 0; i < 60 && !p.motion; i++) step(s, { 1: move('right') });
    if (p.motion?.kind !== 'tunnel') throw new Error('não entrou no túnel');
    const target = { x: Math.floor(p.motion.to.x), y: Math.floor(p.motion.to.y) };
    expect(holes).toContainEqual(target);
    expect(target).not.toEqual(h);
    const phases = new Set<string>();
    let last = { x: p.x, y: p.y };
    let warped = false;
    for (let i = 0; i < 300 && !warped; i++) {
      if (p.motion?.kind === 'tunnel') phases.add(tunnelPose(p.motion, DEFAULT_RULES).phase);
      // Input durante o trajeto não tem efeito e o percurso é contínuo (sem salto).
      step(s, { 1: { dir: 'left', bomb: true, action: true } });
      expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(0.3);
      last = { x: p.x, y: p.y };
      warped = s.events.some((e) => e.type === 'warped');
    }
    expect(warped).toBe(true);
    expect([...phases]).toEqual(['enter', 'ride', 'exit']);
    expect(s.bombs).toHaveLength(0);
    expect({ x: Math.floor(p.x), y: Math.floor(p.y) }).toEqual(target);
    run(s, 0.5, { 1: move(null) });
    expect(p.motion).toBeNull();
    // Continua andando normalmente depois de sair.
    const before = { x: p.x, y: p.y };
    run(s, 0.4, { 1: move(target.x > 7 ? 'left' : 'right') });
    expect(Math.hypot(p.x - before.x, p.y - before.y)).toBeGreaterThan(0.5);
  });

  it('dentro do túnel o fogo não atinge; bomba ou parede na saída são resolvidas', () => {
    const enter = () => {
      const s = cleared('ice');
      const h = cellsWith(s, Floor.Warp)[0];
      placeAt(s, 1, h.x, h.y);
      step(s, {});
      const m = s.players[0].motion;
      if (m?.kind !== 'tunnel') throw new Error('não entrou no túnel');
      return { s, p: s.players[0], to: { x: Math.floor(m.to.x), y: Math.floor(m.to.y) } };
    };
    const a = enter();
    a.s.flames = a.s.tiles.map((_, i) => ({ x: i % a.s.width, y: Math.floor(i / a.s.width), timer: 0.2, mask: 0, center: false }));
    a.s.players[1].vestTimer = 5;
    run(a.s, 2);
    expect(a.p.alive).toBe(true);

    const b = enter();
    placeAt(b.s, 2, b.to.x, b.to.y);
    b.s.players[1].warpLock = idx(b.s, b.to.x, b.to.y);
    step(b.s, { 2: bomb });
    for (let i = 0; i < 200 && b.p.motion; i++) step(b.s, {});
    expect(b.s.bombs[0].passable).toContain(1);

    const c = enter();
    c.s.tiles[idx(c.s, c.to.x, c.to.y)] = Tile.Wall;
    for (let i = 0; i < 200 && c.p.motion; i++) step(c.s, {});
    expect(c.p.dyingTimer).toBe(0);
    expect(c.s.floor[idx(c.s, Math.floor(c.p.x), Math.floor(c.p.y))]).toBe(Floor.Warp);
    expect(c.s.tiles[idx(c.s, Math.floor(c.p.x), Math.floor(c.p.y))]).toBe(Tile.Floor);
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

  it('personagens se atravessam em todas as fases', () => {
    for (const stage of STAGES) {
      const s = cleared(stage.id);
      // Corredor livre na linha 5, sem piso especial.
      for (let x = 1; x < s.width - 1; x++) {
        s.tiles[idx(s, x, 5)] = Tile.Floor;
        s.floor[idx(s, x, 5)] = Floor.Plain;
      }
      placeAt(s, 1, 4, 5);
      placeAt(s, 2, 6, 5);
      run(s, 1, { 1: move('right') });
      expect(Math.floor(s.players[0].x), stage.id).toBeGreaterThan(6);
      expect(s.players[1].x, stage.id).toBe(6.5);
    }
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
