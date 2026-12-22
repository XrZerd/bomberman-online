import { grayscale, ROLL_CENTER } from '../characters';
import { Px } from '../pixel';
import { centered, recolor } from './sheet';

const W = 24;
const H = 32;

/** Trecho usado do sprites.json: nome da animação → linha e colunas na grade 24x32. */
export type AnimationTable = Record<string, { linha: number; quadros: number[] }>;

interface Palette {
  /** Capacete: claro, sombra e borda. */
  head: [number, number, number];
  limbs: number;
  /** Macacão: claro e escuro. */
  suit: [number, number];
  accent: number;
}

/** Cores da folha recolorível (o verde puro marca braços e pernas). */
const SOURCE: Palette = { head: [0xe0e0e0, 0xb0b0b0, 0x606060], limbs: 0x00ff00, suit: [0x0070f8, 0x0000b8], accent: 0xc84088 };

/** Na mesma ordem de BOMBERS: branco, preto, vermelho, azul, verde e amarelo. */
const PALETTES: Palette[] = [
  { ...SOURCE, limbs: 0xc8c8c8 },
  { head: [0x585860, 0x383840, 0x181820], limbs: 0x787880, suit: [0x606070, 0x303038], accent: 0xc84088 },
  { head: [0xe84010, 0xb02800, 0x681000], limbs: 0xf07040, suit: [0xe03800, 0x901800], accent: 0x20a038 },
  { head: [0x2868f8, 0x1040c0, 0x082060], limbs: 0x70a0f8, suit: [0x0070f8, 0x0000b8], accent: 0xc84088 },
  { head: [0x38b840, 0x188028, 0x0c4018], limbs: 0x78d878, suit: [0xf8a020, 0xa85800], accent: 0xf0d040 },
  { head: [0xf8d030, 0xc89010, 0x705008], limbs: 0xf8e080, suit: [0x9050d8, 0x5020a0], accent: 0x20a8c0 },
];

function paletteMap(to: Palette): Map<number, number> {
  const flat = (p: Palette) => [...p.head, p.limbs, ...p.suit, p.accent];
  const dst = flat(to);
  return new Map(flat(SOURCE).map((c, i) => [c, dst[i]]));
}

export interface BomberArt {
  /** Quadros na ordem de BOMBER_FRAMES, seguidos dos quadros de morte. */
  frames: Px[];
  head: Px;
  deadHead: Px;
}

/** Monta os quadros dos seis personagens a partir da folha recolorível. */
export function localBombers(sheet: Px, anims: AnimationTable): BomberArt[] {
  return PALETTES.map((pal) => {
    const src = recolor(sheet, paletteMap(pal));
    const cell = (name: string, i = 0) => {
      const a = anims[name];
      return src.crop(a.quadros[i] * W, a.linha * H, W, H);
    };
    // Cada animação de andar é [parado, passo A, parado, passo B].
    const walk = (dir: string) => [0, 1, 3].map((i) => cell(`andar_${dir}`, i));
    const frames = [
      ...walk('baixo'), ...walk('cima'), ...walk('direita'),
      cell('vitoria', 0), cell('vitoria', 1),
      cell('tonto'),
      cell('pulo_baixo'), cell('pulo_cima'), cell('pulo_direita'),
      ...[1, 3, 6, 8].map((i) => centered(cell('giro_a', i), W, H, W / 2, H - ROLL_CENTER)),
      // A folha não tem piscada: repete o quadro parado.
      cell('andar_baixo'), cell('andar_direita'),
      ...anims.morte.quadros.map((_, i) => cell('morte', i)),
    ];
    return {
      frames,
      head: centered(cell('cabeca_baixo'), 20, 18, 10, 9),
      deadHead: grayscale(centered(cell('tonto').crop(0, 0, W, 18), 20, 18, 10, 9)),
    };
  });
}
