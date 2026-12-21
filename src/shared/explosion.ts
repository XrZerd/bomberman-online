import { tileAt } from './grid';
import { DIRS, DIR_BIT, DIR_VEC, GameState, OPPOSITE, Tile } from './types';

export interface BlastCell {
  x: number;
  y: number;
  mask: number;
  center: boolean;
}

export interface Blast {
  cells: BlastCell[];
  blocks: { x: number; y: number }[];
  bombIds: number[];
  itemIds: number[];
}

/**
 * Calcula a área de uma explosão em cruz sem alterar o estado.
 * - Paredes indestrutíveis interrompem o raio.
 * - Blocos destrutíveis são atingidos e interrompem o raio (exceto com bomba perfurante).
 * - Bombas e itens recebem a chama e interrompem o raio.
 */
export function computeBlast(state: GameState, x: number, y: number, fire: number, pierce: boolean): Blast {
  const cells = new Map<number, BlastCell>();
  const blocks: { x: number; y: number }[] = [];
  const bombIds: number[] = [];
  const itemIds: number[] = [];
  const key = (cx: number, cy: number) => cy * state.width + cx;
  cells.set(key(x, y), { x, y, mask: 0, center: true });

  for (const d of DIRS) {
    const v = DIR_VEC[d];
    let prev = cells.get(key(x, y))!;
    for (let i = 1; i <= fire; i++) {
      const cx = x + v.x * i;
      const cy = y + v.y * i;
      const t = tileAt(state, cx, cy);
      if (t === Tile.Wall || t === Tile.Bumper) break;
      if (t === Tile.Block) {
        if (!blocks.some((b) => b.x === cx && b.y === cy)) blocks.push({ x: cx, y: cy });
        if (!pierce) break;
      }
      const cell = cells.get(key(cx, cy)) ?? { x: cx, y: cy, mask: 0, center: false };
      cell.mask |= DIR_BIT[OPPOSITE[d]];
      prev.mask |= DIR_BIT[d];
      cells.set(key(cx, cy), cell);
      prev = cell;
      const bomb = state.bombs.find((b) => !b.flight && b.x === cx && b.y === cy);
      if (bomb) {
        bombIds.push(bomb.id);
        break;
      }
      const item = state.items.find((it) => it.x === cx && it.y === cy);
      if (item) {
        itemIds.push(item.id);
        break;
      }
    }
  }
  return { cells: [...cells.values()], blocks, bombIds, itemIds };
}
