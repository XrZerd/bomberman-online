import { describe, expect, it } from 'vitest';
import { applyItem, DEFAULT_RULES, Dir, GameState, idx, ItemType, MountKind, PlayerInput, predictPlayer, step, Tile } from '../src/shared';
import { emptyGame, placeAt, run, setTile } from './helpers';

const ride = (dir: Dir | null = null): PlayerInput => ({ dir, bomb: false, action: false, mount: true });
const walk = (dir: Dir | null): PlayerInput => ({ dir, bomb: false, action: false });
const bomb: PlayerInput = { dir: null, bomb: true, action: false };

function mounted(kind: MountKind): GameState {
  const s = emptyGame();
  placeAt(s, 1, 3, 3);
  placeAt(s, 2, 13, 11);
  s.players[0].mount = kind;
  return s;
}

function addItem(s: GameState, x: number, y: number, type: ItemType): void {
  s.items.push({ id: s.nextId++, x, y, type, protect: 0 });
}

describe('montarias', () => {
  it('ovo monta o jogador; já montado, o ovo fica no chão', () => {
    const s = emptyGame();
    placeAt(s, 1, 3, 3);
    addItem(s, 3, 3, 'egg');
    step(s, {});
    const first = s.players[0].mount;
    expect(first).not.toBeNull();
    expect(s.events.some((e) => e.type === 'mounted')).toBe(true);
    addItem(s, 3, 3, 'egg');
    step(s, {});
    expect(s.players[0].mount).toBe(first);
    expect(s.items).toHaveLength(1);
  });

  it('explosão tira só a montaria, protege por 1 s e a seguinte elimina', () => {
    const s = mounted('dash');
    const p = s.players[0];
    p.stats.fire = 5;
    p.collected = ['fireUp'];
    const flames = () => (s.flames = [{ x: 3, y: 3, timer: 0.1, mask: 0, center: true }]);
    flames();
    step(s, {});
    expect(p.mount).toBeNull();
    expect(p.dyingTimer).toBe(0);
    expect(p.stats.fire).toBe(5);
    run(s, 0.8);
    flames();
    step(s, {});
    expect(p.dyingTimer).toBe(0);
    run(s, 0.4);
    flames();
    step(s, {});
    expect(p.dyingTimer).toBeGreaterThan(0);
  });

  it('investida corre até ser bloqueada, e um segundo toque interrompe', () => {
    const s = mounted('dash');
    setTile(s, 10, 3, Tile.Wall);
    step(s, { 1: ride('right') });
    run(s, 1.2);
    expect(s.players[0].motion).toBeNull();
    expect(Math.floor(s.players[0].x)).toBe(9);
    const t = mounted('dash');
    step(t, { 1: ride('right') });
    run(t, 0.2);
    step(t, { 1: ride('right') });
    const x = t.players[0].x;
    run(t, 0.3);
    expect(t.players[0].motion).toBeNull();
    expect(t.players[0].x).toBeCloseTo(x, 0);
  });

  it('pulo passa por cima de um bloco, mas não de dois, e escapa do fogo no ar', () => {
    const s = mounted('hop');
    setTile(s, 4, 3, Tile.Block);
    step(s, { 1: ride('right') });
    s.flames = [{ x: 3, y: 3, timer: 0.3, mask: 0, center: true }, { x: 4, y: 3, timer: 0.3, mask: 0, center: false }];
    run(s, 0.6);
    expect(Math.floor(s.players[0].x)).toBe(5);
    expect(s.players[0].mount).toBe('hop');
    expect(s.tiles[idx(s, 4, 3)]).toBe(Tile.Block);
    const t = mounted('hop');
    setTile(t, 4, 3, Tile.Block);
    setTile(t, 5, 3, Tile.Block);
    step(t, { 1: ride('right') });
    run(t, 0.6);
    expect(Math.floor(t.players[0].x)).toBe(3);
  });

  it('chute alto lança a bomba à frente por cima de blocos', () => {
    const s = mounted('punt');
    placeAt(s, 1, 4, 3);
    step(s, { 1: bomb });
    placeAt(s, 1, 3, 3);
    setTile(s, 5, 3, Tile.Block);
    step(s, { 1: ride('right') });
    expect(s.bombs[0].flight).not.toBeNull();
    run(s, 0.6);
    expect([s.bombs[0].x, s.bombs[0].y]).toEqual([7, 3]);
  });

  it('linha solta todas as bombas à frente, até o limite do jogador', () => {
    const s = mounted('line');
    s.players[0].stats.maxBombs = 4;
    step(s, { 1: ride('right') });
    expect(s.bombs.map((b) => b.x).sort()).toEqual([3, 4, 5, 6]);
  });

  it('empurrão desliza o bloco com o item escondido até um obstáculo', () => {
    const s = mounted('push');
    setTile(s, 4, 3, Tile.Block);
    setTile(s, 9, 3, Tile.Wall);
    s.hidden[idx(s, 4, 3)] = 'kick';
    step(s, { 1: ride('right') });
    run(s, 1);
    expect(s.tiles[idx(s, 4, 3)]).toBe(Tile.Floor);
    expect(s.tiles[idx(s, 8, 3)]).toBe(Tile.Block);
    expect(s.hidden[idx(s, 8, 3)]).toBe('kick');
    expect(s.pushed).toHaveLength(0);
  });

  it('predição do cliente acompanha investida e pulo', () => {
    for (const kind of ['dash', 'hop'] as const) {
      const s = mounted(kind);
      step(s, { 1: ride('right') });
      const dirs: Dir[] = new Array(12).fill('right');
      const predicted = predictPlayer(s, 1, dirs)!;
      for (const d of dirs) step(s, { 1: walk(d) });
      expect(predicted.x).toBeCloseTo(s.players[0].x, 5);
      expect(predicted.y).toBeCloseTo(s.players[0].y, 5);
    }
  });
});

describe('bomba chutada e itens', () => {
  it.each([['right', 1, 0], ['left', -1, 0], ['down', 0, 1], ['up', 0, -1]] as const)('chute para %s destrói o item e segue em frente', (dir, dx, dy) => {
    const s = emptyGame();
    placeAt(s, 2, 1, 1);
    s.players[0].stats.kick = true;
    placeAt(s, 1, 7, 6);
    step(s, { 1: bomb });
    placeAt(s, 1, 7 - dx, 6 - dy);
    s.bombs[0].passable = [];
    addItem(s, 7 + dx * 2, 6 + dy * 2, 'fireUp');
    let burned = false;
    for (let i = 0; i < 50; i++) {
      step(s, { 1: walk(dir) });
      burned ||= s.events.some((e) => e.type === 'itemBurned');
    }
    expect(burned).toBe(true);
    expect(s.items).toHaveLength(0);
    expect(Math.abs(s.bombs[0].x - 7) + Math.abs(s.bombs[0].y - 6)).toBeGreaterThan(2);
  });
});

describe('power-ups na morte', () => {
  it('devolve um item por power-up acumulado e zera os atributos', () => {
    const s = emptyGame(3);
    const p = s.players[0];
    placeAt(s, 1, 7, 6);
    const got: ItemType[] = ['bombUp', 'bombUp', 'bombUp', 'fireUp', 'fireUp', 'speedUp', 'speedUp', 'remote'];
    for (const t of got) applyItem(p, t, DEFAULT_RULES, s);
    s.flames = [{ x: 7, y: 6, timer: 0.4, mask: 0, center: true }];
    step(s, {});
    expect(s.events.filter((e) => e.type === 'itemScattered')).toHaveLength(8);
    expect(s.items.map((i) => i.type).sort()).toEqual([...got].sort());
    expect(new Set(s.items.map((i) => idx(s, i.x, i.y))).size).toBe(8);
    for (const it of s.items) expect(s.tiles[idx(s, it.x, it.y)]).toBe(Tile.Floor);
    expect(p.stats).toEqual({ maxBombs: 1, fire: 2, speedLevel: 0, kick: false, glove: false, remote: false, pierce: false });
  });

  it('não conta itens acima do limite, nem o controle remoto trocado pela perfurante', () => {
    const s = emptyGame();
    const p = s.players[0];
    for (let i = 0; i < 12; i++) applyItem(p, 'bombUp', DEFAULT_RULES, s);
    applyItem(p, 'remote', DEFAULT_RULES, s);
    applyItem(p, 'pierce', DEFAULT_RULES, s);
    expect(p.collected.filter((c) => c === 'bombUp')).toHaveLength(7);
    expect(p.collected).toContain('pierce');
    expect(p.collected).not.toContain('remote');
  });

  it('não espalha em área fechada por paredes', () => {
    const s = emptyGame();
    placeAt(s, 1, 7, 6);
    placeAt(s, 2, 1, 1);
    for (let y = 1; y < s.height - 1; y++) setTile(s, 4, y, Tile.Wall);
    for (let i = 0; i < 6; i++) applyItem(s.players[0], 'bombUp', DEFAULT_RULES, s);
    s.flames = [{ x: 7, y: 6, timer: 0.4, mask: 0, center: true }];
    step(s, {});
    expect(s.items).toHaveLength(6);
    for (const it of s.items) expect(it.x).toBeLessThan(4);
  });
});
