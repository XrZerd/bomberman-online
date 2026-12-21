import { describe, expect, it } from 'vitest';
import {
  applyItem,
  computeBlast,
  createGame,
  DEFAULT_RULES,
  generateArena,
  getStage,
  idx,
  pressureOrder,
  SPAWNS,
  STAGES,
  Tile,
  withRules,
} from '../src/shared';
import { emptyGame, placeAt, press, run, setTile } from './helpers';

const far = (state: ReturnType<typeof emptyGame>) => placeAt(state, 2, 13, 11);

describe('movimentação', () => {
  it('anda na direção pressionada com a velocidade base', () => {
    const s = emptyGame();
    far(s);
    placeAt(s, 1, 3, 3);
    run(s, 0.5, { 1: { dir: 'right', bomb: false, action: false } });
    const p = s.players[0];
    expect(p.x).toBeCloseTo(3.5 + DEFAULT_RULES.baseSpeed * 0.5, 1);
    expect(p.y).toBeCloseTo(3.5);
  });

  it('para ao encostar em uma parede', () => {
    const s = emptyGame();
    far(s);
    placeAt(s, 1, 1, 1);
    run(s, 2, { 1: { dir: 'left', bomb: false, action: false } });
    expect(s.players[0].x).toBeCloseTo(1.5);
  });

  it('contorna a quina quando está levemente desalinhado', () => {
    const s = emptyGame();
    far(s);
    setTile(s, 4, 2, Tile.Wall);
    placeAt(s, 1, 3, 2);
    s.players[0].y = 2.5 + 0.35; // quase no trilho de baixo
    run(s, 0.6, { 1: { dir: 'right', bomb: false, action: false } });
    expect(Math.floor(s.players[0].y)).toBe(3);
    expect(s.players[0].x).toBeGreaterThan(4);
  });

  it('não atravessa bombas, exceto a que acabou de colocar', () => {
    const s = emptyGame();
    far(s);
    placeAt(s, 1, 3, 3);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    expect(s.bombs).toHaveLength(1);
    run(s, 0.6, { 1: { dir: 'right', bomb: false, action: false } });
    expect(s.players[0].x).toBeGreaterThan(4);
    run(s, 0.6, { 1: { dir: 'left', bomb: false, action: false } });
    // Saiu da bomba: agora ela bloqueia.
    expect(s.players[0].x).toBeGreaterThanOrEqual(4.5 - 1e-6);
  });
});

describe('bombas e explosões', () => {
  it('respeita o limite de bombas', () => {
    const s = emptyGame();
    far(s);
    placeAt(s, 1, 3, 3);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    placeAt(s, 1, 5, 3);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    expect(s.bombs).toHaveLength(1);
    s.players[0].stats.maxBombs = 2;
    press(s, { 1: { dir: null, bomb: true, action: false } });
    expect(s.bombs).toHaveLength(2);
  });

  it('explode após o pavio em cruz com o alcance do jogador', () => {
    const s = emptyGame();
    far(s);
    placeAt(s, 1, 7, 6);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    placeAt(s, 1, 1, 1);
    run(s, DEFAULT_RULES.fuseTime);
    const cells = s.flames.map((f) => `${f.x},${f.y}`).sort();
    expect(cells).toEqual(['5,6', '6,6', '7,4', '7,5', '7,6', '7,7', '7,8', '8,6', '9,6'].sort());
  });

  it('é interrompida por paredes e destrói apenas o primeiro bloco', () => {
    const s = emptyGame();
    far(s);
    setTile(s, 8, 6, Tile.Wall);
    setTile(s, 6, 6, Tile.Block);
    setTile(s, 5, 6, Tile.Block);
    const blast = computeBlast(s, 7, 6, 3, false);
    expect(blast.cells.some((c) => c.x === 8 || c.x === 9)).toBe(false);
    expect(blast.blocks).toEqual([{ x: 6, y: 6 }]);
    expect(blast.cells.some((c) => c.x === 6 && c.y === 6)).toBe(false);
  });

  it('bomba perfurante atravessa blocos destrutíveis', () => {
    const s = emptyGame();
    setTile(s, 6, 6, Tile.Block);
    setTile(s, 5, 6, Tile.Block);
    const blast = computeBlast(s, 7, 6, 3, true);
    expect(blast.blocks).toHaveLength(2);
  });

  it('blocos atingidos quebram e revelam o item escondido', () => {
    const s = emptyGame();
    far(s);
    setTile(s, 8, 6, Tile.Block);
    s.hidden[idx(s, 8, 6)] = 'fireUp';
    placeAt(s, 1, 7, 6);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    placeAt(s, 1, 1, 1);
    run(s, DEFAULT_RULES.fuseTime + DEFAULT_RULES.blockBreakTime + 0.1);
    expect(s.tiles[idx(s, 8, 6)]).toBe(Tile.Floor);
    expect(s.items.map((i) => i.type)).toEqual(['fireUp']);
  });

  it('reação em cadeia detona bombas atingidas no mesmo tick', () => {
    const s = emptyGame();
    far(s);
    s.players[0].stats.maxBombs = 2;
    placeAt(s, 1, 3, 6);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    run(s, 1.0);
    placeAt(s, 1, 5, 6);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    placeAt(s, 1, 1, 11);
    // A primeira explode e leva a segunda junto, bem antes do pavio dela.
    run(s, DEFAULT_RULES.fuseTime - 1.0);
    expect(s.bombs).toHaveLength(0);
    expect(s.flames.some((f) => f.x === 7 && f.y === 6)).toBe(true);
  });

  it('elimina jogadores atingidos e encerra o round com vencedor', () => {
    const s = emptyGame();
    placeAt(s, 1, 1, 1);
    placeAt(s, 2, 3, 1);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    run(s, 1.0, { 1: { dir: 'down', bomb: false, action: false } });
    run(s, DEFAULT_RULES.fuseTime + DEFAULT_RULES.dyingTime);
    expect(s.players[1].alive).toBe(false);
    expect(s.players[0].alive).toBe(true);
    expect(s.phase).toBe('ended');
    expect(s.winner).toBe(1);
  });

  it('chute faz a bomba deslizar até o obstáculo', () => {
    const s = emptyGame();
    far(s);
    s.players[0].stats.kick = true;
    setTile(s, 9, 3, Tile.Wall);
    placeAt(s, 1, 3, 3);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    run(s, 0.4, { 1: { dir: 'left', bomb: false, action: false } });
    run(s, 0.6, { 1: { dir: 'right', bomb: false, action: false } });
    run(s, 0.5);
    expect(s.bombs[0].x).toBe(8);
    expect(s.bombs[0].slide).toBeNull();
  });

  it('luva arremessa a bomba por cima dos blocos', () => {
    const s = emptyGame();
    far(s);
    s.players[0].stats.glove = true;
    setTile(s, 4, 3, Tile.Block);
    setTile(s, 5, 3, Tile.Block);
    placeAt(s, 1, 3, 3);
    s.players[0].facing = 'right';
    press(s, { 1: { dir: null, bomb: true, action: false } });
    press(s, { 1: { dir: null, bomb: false, action: true } });
    run(s, 1);
    expect(s.bombs[0].flight).toBeNull();
    expect(s.bombs[0].x).toBe(7);
  });

  it('controle remoto só explode sob comando', () => {
    const s = emptyGame();
    far(s);
    s.players[0].stats.remote = true;
    placeAt(s, 1, 3, 3);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    placeAt(s, 1, 9, 9);
    run(s, DEFAULT_RULES.fuseTime + 1);
    expect(s.bombs).toHaveLength(1);
    press(s, { 1: { dir: null, bomb: false, action: true } });
    expect(s.bombs).toHaveLength(0);
    expect(s.flames.length).toBeGreaterThan(0);
  });

  it('line bomb coloca as bombas restantes em linha', () => {
    const s = emptyGame();
    far(s);
    s.players[0].stats.lineBomb = true;
    s.players[0].stats.maxBombs = 4;
    s.players[0].facing = 'right';
    placeAt(s, 1, 3, 3);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    press(s, { 1: { dir: null, bomb: true, action: false } });
    expect(s.bombs.map((b) => b.x).sort()).toEqual([3, 4, 5, 6]);
  });
});

describe('itens e atributos', () => {
  it('coletar itens altera os atributos respeitando os limites', () => {
    const s = emptyGame();
    const p = s.players[0];
    const rules = withRules({ limits: { maxBombs: 3, maxFire: 4, maxSpeedLevel: 2 } });
    for (let i = 0; i < 5; i++) {
      applyItem(p, 'bombUp', rules, s);
      applyItem(p, 'fireUp', rules, s);
      applyItem(p, 'speedUp', rules, s);
    }
    expect(p.stats.maxBombs).toBe(3);
    expect(p.stats.fire).toBe(4);
    expect(p.stats.speedLevel).toBe(2);
    applyItem(p, 'remote', rules, s);
    applyItem(p, 'pierce', rules, s);
    expect(p.stats.remote).toBe(false);
    expect(p.stats.pierce).toBe(true);
  });

  it('jogador coleta o item ao passar pela célula', () => {
    const s = emptyGame();
    far(s);
    placeAt(s, 1, 3, 3);
    s.items.push({ id: 99, x: 4, y: 3, type: 'bombUp', protect: 0 });
    run(s, 0.4, { 1: { dir: 'right', bomb: false, action: false } });
    expect(s.items).toHaveLength(0);
    expect(s.players[0].stats.maxBombs).toBe(2);
  });

  it('colete protege contra uma explosão', () => {
    const s = emptyGame();
    far(s);
    placeAt(s, 1, 3, 3);
    s.players[0].vestTimer = 5;
    press(s, { 1: { dir: null, bomb: true, action: false } });
    run(s, DEFAULT_RULES.fuseTime + 0.2);
    expect(s.players[0].dyingTimer).toBe(0);
    expect(s.players[0].alive).toBe(true);
  });

  it('chamas destroem itens expostos', () => {
    const s = emptyGame();
    far(s);
    s.items.push({ id: 50, x: 5, y: 3, type: 'fireUp', protect: 0 });
    placeAt(s, 1, 3, 3);
    press(s, { 1: { dir: null, bomb: true, action: false } });
    placeAt(s, 1, 9, 9);
    run(s, DEFAULT_RULES.fuseTime + 0.1);
    expect(s.items).toHaveLength(0);
  });
});

describe('arenas e regras do round', () => {
  it('gera arenas simétricas com cantos de nascimento livres', () => {
    for (const stage of STAGES) {
      const arena = generateArena(getStage(stage.id), { rng: 42 });
      const w = 15;
      const h = 13;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) expect(arena.tiles[y * w + x]).toBe(arena.tiles[y * w + (w - 1 - x)]);
      for (const sp of SPAWNS) {
        expect(arena.tiles[sp.y * w + sp.x]).toBe(Tile.Floor);
      }
      const hiddenCount = arena.hidden.filter(Boolean).length;
      expect(hiddenCount).toBeGreaterThan(20);
    }
  });

  it('itens escondidos só ficam em blocos destrutíveis', () => {
    const arena = generateArena(getStage('classic'), { rng: 7 });
    arena.hidden.forEach((item, i) => {
      if (item) expect(arena.tiles[i]).toBe(Tile.Block);
    });
  });

  it('blocos de pressão cobrem toda a área interna', () => {
    const order = pressureOrder(15, 13);
    expect(order).toHaveLength(13 * 11);
    expect(new Set(order.map((c) => `${c.x},${c.y}`)).size).toBe(13 * 11);
  });

  it('tempo esgotado termina em empate', () => {
    const s = createGame({ stageId: 'classic', seed: 3, players: [{ id: 1, colorIndex: 0, isBot: false }, { id: 2, colorIndex: 1, isBot: false }] });
    s.timeLeft = 0.05;
    s.hurryAnnounced = true;
    s.pressureIndex = 10_000;
    run(s, 0.1);
    expect(s.phase).toBe('ended');
    expect(s.winner).toBeNull();
  });
});
