import type { ItemType } from '../../../shared';
import type { BombKind } from '../objects';
import { Px } from '../pixel';

const S = 16;
const cell = (sheet: Px, col: number, row: number) => sheet.crop(col * S, row * S, S, S);

/** Primeira paleta da folha: bomba comum, com antena (controle remoto) e com espinhos (perfurante). */
const BOMB_CELLS: Record<BombKind, [col: number, row: number]> = { normal: [0, 0], remote: [4, 0], pierce: [4, 6] };

export function localBombs(sheet: Px): Record<BombKind, Px[]> {
  const frames = (kind: BombKind) => [0, 1, 2, 3].map((i) => cell(sheet, BOMB_CELLS[kind][0] + i, BOMB_CELLS[kind][1]));
  return { normal: frames('normal'), remote: frames('remote'), pierce: frames('pierce') };
}

/** A folha vai da chama mais fraca (linha 1) à mais forte (linha 5): cresce e depois apaga. */
const FLAME_ROWS = [2, 4, 5, 3, 1];

/** Coluna da chama conforme as ligações (cima 1, baixo 2, esquerda 4, direita 8). */
function flameColumn(mask: number, center: boolean): number {
  if (center) return 6;
  switch (mask) {
    case 2: return 0;
    case 1: return 1;
    case 8: return 2;
    case 4: return 3;
    case 3: return 4;
    case 12: return 5;
    default: return 6;
  }
}

export function localFlame(sheet: Px, mask: number, center: boolean, frame: number): Px {
  return cell(sheet, flameColumn(mask, center), FLAME_ROWS[frame]);
}

/** Posição de cada item na folha. O ovo não existe nela e continua com o desenho do projeto. */
const ITEM_CELLS: Partial<Record<ItemType, [col: number, row: number]>> = {
  bombUp: [0, 0], fireUp: [1, 0], pierce: [2, 0], fullFire: [3, 0], skull: [5, 0], vest: [6, 0], remote: [7, 0],
  speedUp: [1, 1], kick: [2, 1], glove: [3, 1],
};

/** Linhas entre a versão de moldura vermelha e a azul. */
const BLUE_ROWS = 3;
const FRAME_COLORS = [0xf52b1b, 0x2065f4];

export function localItems(sheet: Px): Partial<Record<ItemType, Px[]>> {
  const out: Partial<Record<ItemType, Px[]>> = {};
  for (const [type, [col, row]] of Object.entries(ITEM_CELLS) as [ItemType, [number, number]][]) {
    out[type] = FRAME_COLORS.map((color, i) => {
      const p = cell(sheet, col, row + i * BLUE_ROWS);
      // O Fogo Máximo veio na folha sem a moldura.
      if (type === 'fullFire') p.rect(0, 0, S, 1, color).rect(0, S - 1, S, 1, color).rect(0, 0, 1, S, color).rect(S - 1, 0, 1, S, color);
      return p;
    });
  }
  return out;
}
