import { ARENA_HEIGHT, ARENA_WIDTH } from './config';
import { randomInt, shuffle } from './rng';
import { Floor, ItemType, Tile } from './types';

export type StageTheme = 'classic' | 'ice' | 'canal' | 'trench' | 'garden' | 'factory' | 'forest';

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
  /**
   * Layout fixo (13 linhas de 15 caracteres), quando a arena não é gerada por quadrante:
   * `#` parede, `:` bloco sorteado (blockDensity), `.` chão sempre livre, `B` bloco fixo,
   * `M` cogumelo, `O` buraco de teletransporte, `=` trincheira-pavio, `> < ^ v` esteiras,
   * `T` túnel na borda.
   */
  layout?: readonly string[];
  /** Jogadores não atravessam uns aos outros. */
  solidPlayers?: boolean;
  /** Frase curta sobre a mecânica, exibida na seleção. */
  hint: string;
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

const flip = (rows: string[]): string[] => [...rows, ...rows.slice(0, -1).reverse()];

/** Lago congelado: seis buracos no gelo levam a outro buraco sorteado. */
const ICE_LAYOUT = flip([
  '###############',
  '#..:::::::::..#',
  '#.#:#:#:#:#:#.#',
  '#:.O.:.O.:.O.:#',
  '#:#:#:#.#:#:#:#',
  '#::::::.::::::#',
  '#:#:#:#:#:#:#:#',
]);

/** Canal: túneis na borda atravessam a arena e ninguém passa por cima de ninguém. */
const CANAL_LAYOUT = flip([
  '###T#######T###',
  '#...:.....:...#',
  '#.#:###:###:#.#',
  '#::::::.::::::#',
  '#:#:#:#.#:#:#:#',
  '#:::::::::::::#',
  'T.:#:#:.:#:#:.T',
]);

/** Trincheira: um anel de pavio em volta do centro. */
const TRENCH_LAYOUT = flip([
  '###############',
  '#..:::::::::..#',
  '#.#:#:#:#:#:#.#',
  '#::=========::#',
  '#:#=#:#:#:#=#:#',
  '#::=:::::::=::#',
  '#:#=#:#.#:#=#:#',
]);

/** Fábrica: uma esteira em anel gira no sentido horário. */
const FACTORY_LAYOUT = [
  '###############',
  '#..:::::::::..#',
  '#.#:#:#:#:#:#.#',
  '#::>>>>>>>>v::#',
  '#:#^#:#:#:#v#:#',
  '#::^:::::::v::#',
  '#:#^#:#.#:#v#:#',
  '#::^:::::::v::#',
  '#:#^#:#:#:#v#:#',
  '#::^<<<<<<<<::#',
  '#.#:#:#:#:#:#.#',
  '#..:::::::::..#',
  '###############',
];

/** Bosque: cogumelos no lugar de alguns pilares rebatem as bombas. */
const FOREST_LAYOUT = flip([
  '###############',
  '#..:::::::::..#',
  '#.#:M:#:#:M:#.#',
  '#:::::::::::::#',
  '#:M:#:#:#:#:M:#',
  '#:::::::::::::#',
  '#:#:#:M.M:#:#:#',
]);

export const STAGES: StageDef[] = [
  {
    id: 'classic',
    name: 'PRAÇA CLÁSSICA',
    theme: 'classic',
    blockDensity: 0.88,
    pillar: classicPillar,
    keepClear: () => false,
    items: BASE_ITEMS,
    hint: 'A ARENA TRADICIONAL',
  },
  {
    id: 'ice',
    name: 'LAGO CONGELADO',
    theme: 'ice',
    blockDensity: 0.8,
    pillar: classicPillar,
    keepClear: () => false,
    items: { ...BASE_ITEMS, kick: 3 },
    layout: ICE_LAYOUT,
    hint: 'BURACOS LEVAM A OUTRO BURACO',
  },
  {
    id: 'canal',
    name: 'CANAL',
    theme: 'canal',
    blockDensity: 0.8,
    pillar: classicPillar,
    keepClear: () => false,
    items: { ...BASE_ITEMS, glove: 3 },
    layout: CANAL_LAYOUT,
    solidPlayers: true,
    hint: 'TÚNEIS NA BORDA - NINGUÉM ATRAVESSA',
  },
  {
    id: 'trench',
    name: 'TRINCHEIRA',
    theme: 'trench',
    blockDensity: 0.82,
    pillar: classicPillar,
    keepClear: () => false,
    items: { ...BASE_ITEMS, remote: 2 },
    layout: TRENCH_LAYOUT,
    hint: 'O FOGO CORRE PELA TRINCHEIRA',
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
    hint: 'CANTEIROS ABERTOS',
  },
  {
    id: 'factory',
    name: 'FÁBRICA',
    theme: 'factory',
    blockDensity: 0.78,
    pillar: classicPillar,
    keepClear: () => false,
    items: { ...BASE_ITEMS, kick: 3 },
    layout: FACTORY_LAYOUT,
    hint: 'A ESTEIRA LEVA VOCÊ E AS BOMBAS',
  },
  {
    id: 'forest',
    name: 'BOSQUE',
    theme: 'forest',
    blockDensity: 0.8,
    pillar: classicPillar,
    keepClear: () => false,
    items: { ...BASE_ITEMS, kick: 3, glove: 3 },
    layout: FOREST_LAYOUT,
    hint: 'COGUMELOS REBATEM AS BOMBAS',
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
  floor: Floor[];
  hidden: (ItemType | null)[];
}

const LAYOUT_FLOOR: Record<string, Floor> = {
  O: Floor.Warp, '=': Floor.Fuse, '^': Floor.BeltUp, v: Floor.BeltDown, '<': Floor.BeltLeft, '>': Floor.BeltRight, T: Floor.Tunnel,
};

/** Monta a arena de um layout fixo. Blocos sorteados são espelhados para manter a simetria. */
function fromLayout(stage: StageDef, layout: readonly string[], holder: { rng: number }): { tiles: Tile[]; floor: Floor[] } {
  const w = ARENA_WIDTH;
  const h = ARENA_HEIGHT;
  if (layout.length !== h || layout.some((r) => r.length !== w)) throw new Error(`Layout inválido em ${stage.id}`);
  const tiles: Tile[] = new Array(w * h).fill(Tile.Floor);
  const floor: Floor[] = new Array(w * h).fill(Floor.Plain);
  const rolls = new Map<number, boolean>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = layout[y][x];
      const i = y * w + x;
      if (ch === '#') tiles[i] = Tile.Wall;
      else if (ch === 'B') tiles[i] = Tile.Block;
      else if (ch === 'M') tiles[i] = Tile.Bumper;
      else if (ch === ':') {
        const key = Math.min(y, h - 1 - y) * w + Math.min(x, w - 1 - x);
        if (!rolls.has(key)) rolls.set(key, randomInt(holder, 1000) / 1000 < stage.blockDensity);
        if (rolls.get(key)) tiles[i] = Tile.Block;
      }
      floor[i] = LAYOUT_FLOOR[ch] ?? Floor.Plain;
    }
  }
  return { tiles, floor };
}

/**
 * Gera uma arena simétrica: o quadrante superior esquerdo é sorteado e espelhado nos outros três,
 * garantindo que todos os jogadores comecem em condições iguais.
 */
export function generateArena(stage: StageDef, holder: { rng: number }): Arena {
  const w = ARENA_WIDTH;
  const h = ARENA_HEIGHT;
  if (stage.layout) {
    const { tiles, floor } = fromLayout(stage, stage.layout, holder);
    return { tiles, floor, hidden: hideItems(stage, tiles, holder) };
  }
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

  return { tiles, floor: new Array(w * h).fill(Floor.Plain), hidden: hideItems(stage, tiles, holder) };
}

/** Esconde os itens da fase em blocos sorteados. */
function hideItems(stage: StageDef, tiles: Tile[], holder: { rng: number }): (ItemType | null)[] {
  const hidden: (ItemType | null)[] = new Array(tiles.length).fill(null);
  const blockCells: number[] = [];
  tiles.forEach((t, i) => {
    if (t === Tile.Block) blockCells.push(i);
  });
  shuffle(holder, blockCells);
  let cursor = 0;
  for (const [type, count] of Object.entries(stage.items) as [ItemType, number][]) {
    for (let n = 0; n < count && cursor < blockCells.length; n++) hidden[blockCells[cursor++]] = type;
  }
  return hidden;
}
