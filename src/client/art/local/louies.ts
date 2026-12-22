import { MOUNT_KINDS, MountKind } from '../../../shared';
import { Px } from '../pixel';
import { recolor } from './sheet';

/** Quadro 32x32, com a sombra dos pés terminando na mesma linha da dos personagens. */
const SIZE = 32;
const FEET = 30;

/** Recorte na folha: x, y, largura, altura e coluna (absoluta) que fica no centro do quadro. */
type Cut = [x: number, y: number, w: number, h: number, center: number];

const front = (x: number, y: number, h: number): Cut => [x, y, 16, h, x + 8];

/** Parado, passo A e passo B. */
const WALK: Cut[] = [
  front(26, 11, 27), front(7, 11, 27), front(45, 11, 27),
  front(35, 117, 27), front(8, 117, 27), front(60, 117, 27),
  [43, 79, 27, 26, 56], [5, 78, 30, 27, 20], [76, 78, 30, 27, 91],
];

const CROUCH: Cut[] = [front(92, 12, 26), front(87, 118, 26), [112, 81, 29, 24, 126]];
const KICK: Cut[] = [front(69, 11, 27), CROUCH[1], CROUCH[2]];
const JUMP: Cut[] = [front(115, 10, 28), front(116, 116, 28), [147, 80, 26, 28, 160]];
const HURT: Cut = [97, 182, 16, 20, 105];

/** Habilidade (frente, costas, lado) de cada animal. */
const ACT: Record<MountKind, Cut[]> = { dash: [WALK[1], WALK[4], WALK[7]], punt: KICK, line: CROUCH, hop: JUMP, push: CROUCH };

/** Cores de Super Bomberman 3: a cor indica a habilidade. */
const COLORS: Record<MountKind, [light: number, dark: number]> = {
  dash: [0x00f830, 0x00b010],
  punt: [0x00a2ff, 0x0051b5],
  line: [0x906868, 0x684040],
  hop: [0xf878f8, 0xd050d0],
  push: [0xf8d000, 0xe8b000],
};

export const LOUIE_NAMES: Record<MountKind, string> = {
  dash: 'LOUIE VERDE', punt: 'LOUIE AZUL', line: 'LOUIE MARROM', hop: 'LOUIE ROSA', push: 'LOUIE AMARELO',
};

/** Quadro extra depois dos de MOUNT_FRAMES: animal atingido. */
export const LOUIE_HURT_FRAME = 12;

export function localLouies(sheet: Px): Record<MountKind, Px[]> {
  const build = (kind: MountKind): Px[] => {
    const [light, dark] = COLORS[kind];
    const src = recolor(sheet, new Map([[0x00a2ff, light], [0x00a0f8, light], [0x0051b5, dark], [0x0050b0, dark]]));
    return [...WALK, ...ACT[kind], HURT].map(([x, y, w, h, center]) => new Px(SIZE, SIZE).blit(src.crop(x, y, w, h), SIZE / 2 + x - center, FEET - h));
  };
  return Object.fromEntries(MOUNT_KINDS.map((k) => [k, build(k)])) as Record<MountKind, Px[]>;
}
