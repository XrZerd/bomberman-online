import { ARENA_HEIGHT, ARENA_WIDTH } from './config';
import { randomInt, shuffle } from './rng';
import { ItemType, Tile } from './types';

export type StageTheme = 'classic' | 'ice' | 'garden';

export interface StageDef {
  id: string;
  name: string;
  theme: StageTheme;
  /** Chance (0..1) de uma célula livre do quadrante receber um bloco destrutível. */
  blockDensity: number;
  /** Pilares extras ou removidos, descritos em coordenadas do quadrante superior esquerdo. */
  pillar: (x: number, y: number) => boolean;
  /** Células do quadrante superior esquerdo que devem ficar sempre livres. */
  keepClear: (x: number, y: number) => boolean;
  /** Quantidade de cada item escondido nos blocos. */
  items: Partial<Record<ItemType, number>>;
}

const BASE_ITEMS: Partial<Record<ItemType, number>> = {
  bombUp: 8,
  fireUp: 8,
  speedUp: 4,
  kick: 2,
  glove: 2,
  remote: 1,
  lineBomb: 1,
  pierce: 1,
  fullFire: 1,
  vest: 1,
  skull: 2,
};

const classicPillar = (x: number, y: number) => x % 2 === 0 && y % 2 === 0;

export const STAGES: StageDef[] = [
  {
    id: 'classic',
    name: 'PRAÇA CLÁSSICA',
    theme: 'classic',
    blockDensity: 0.88,
    pillar: classicPillar,
    keepClear: () => false,
    items: BASE_ITEMS,
  },
  {
    id: 'ice',
    name: 'LAGO CONGELADO',
    theme: 'ice',
    blockDensity: 0.78,
    // Praça central aberta: sem pilares no miolo da arena.
    pillar: (x, y) => classicPillar(x, y) && !(x >= 6 && y >= 5),
    keepClear: (x, y) => x >= 6 && y >= 5,
    items: { ...BASE_ITEMS, kick: 3, glove: 3 },
  },
  {
    id: 'garden',
    name: 'JARDIM FLORIDO',
    theme: 'garden',
    blockDensity: 0.8,
    // Canteiros: pilares em losango em vez de grade completa.
    pillar: (x, y) => classicPillar(x, y) && (x + y) % 4 === 0,
    keepClear: () => false,
    items: { ...BASE_ITEMS, speedUp: 5, lineBomb: 2, remote: 2 },
  },
];

export function getStage(id: string): StageDef {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

/** Posições de nascimento (cantos). */
export const SPAWNS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 1, y: 1 },
  { x: ARENA_WIDTH - 2, y: ARENA_HEIGHT - 2 },
  { x: ARENA_WIDTH - 2, y: 1 },
  { x: 1, y: ARENA_HEIGHT - 2 },
];

export interface Arena {
  tiles: Tile[];
  hidden: (ItemType | null)[];
}

/**
 * Gera uma arena simétrica: o quadrante superior esquerdo é sorteado e espelhado nos outros três,
 * garantindo que todos os jogadores comecem em condições iguais.
 */
export function generateArena(stage: StageDef, holder: { rng: number }): Arena {
  const w = ARENA_WIDTH;
  const h = ARENA_HEIGHT;
  const tiles: Tile[] = new Array(w * h).fill(Tile.Floor);
  const midX = Math.floor(w / 2);
  const midY = Math.floor(h / 2);

  const spawnSafe = (x: number, y: number) => (x <= 2 && y <= 1) || (x <= 1 && y <= 2);

  for (let y = 0; y <= midY; y++) {
    for (let x = 0; x <= midX; x++) {
      let t: Tile;
      if (x === 0 || y === 0) t = Tile.Wall;
      else if (stage.pillar(x, y)) t = Tile.Wall;
      else if (spawnSafe(x, y) || stage.keepClear(x, y)) t = Tile.Floor;
      else t = (randomInt(holder, 1000) / 1000) < stage.blockDensity ? Tile.Block : Tile.Floor;
      const mirrors = [
        [x, y],
        [w - 1 - x, y],
        [x, h - 1 - y],
        [w - 1 - x, h - 1 - y],
      ];
      for (const [mx, my] of mirrors) tiles[my * w + mx] = t;
    }
  }

  const hidden: (ItemType | null)[] = new Array(w * h).fill(null);
  const blockCells: number[] = [];
  tiles.forEach((t, i) => {
    if (t === Tile.Block) blockCells.push(i);
  });
  shuffle(holder, blockCells);
  let cursor = 0;
  for (const [type, count] of Object.entries(stage.items) as [ItemType, number][]) {
    for (let n = 0; n < count && cursor < blockCells.length; n++) hidden[blockCells[cursor++]] = type;
  }
  return { tiles, hidden };
}
