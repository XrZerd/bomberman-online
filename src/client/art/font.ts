import Phaser from 'phaser';
import { mix, OUTLINE, Px } from './pixel';

/**
 * Fonte bitmap própria (5x7 + acentos). Gera duas famílias:
 *  - "small": 6x10 com sombra, para textos corridos;
 *  - "big-*": 8x12 grossa, com contorno e degradê, no estilo de títulos 16 bits.
 */

const G: Record<string, string> = {
  A: '.###.#...##...#######...##...##...#', B: '####.#...##...#####.#...##...#####.', C: '.###.#...##....#....#....#...#.###.',
  D: '####.#...##...##...##...##...#####.', E: '######....#....####.#....#....#####', F: '######....#....####.#....#....#....',
  G: '.###.#...##....#.####...##...#.####', H: '#...##...##...#######...##...##...#', I: '.###...#....#....#....#....#...###.',
  J: '..###...#....#....#.#..#.#..#..##..', K: '#...##..#.#.#..##...#.#..#..#.#...#', L: '#....#....#....#....#....#....#####',
  M: '#...###.###.#.##.#.##...##...##...#', N: '#...###..##.#.##..###...##...##...#', O: '.###.#...##...##...##...##...#.###.',
  P: '####.#...##...#####.#....#....#....', Q: '.###.#...##...##...##.#.##..#..##.#', R: '####.#...##...#####.#.#..#..#.#...#',
  S: '.#####....#.....###.....#....#####.', T: '#####..#....#....#....#....#....#..', U: '#...##...##...##...##...##...#.###.',
  V: '#...##...##...##...##...#.#.#...#..', W: '#...##...##...##.#.##.#.###.###...#', X: '#...##...#.#.#...#...#.#.#...##...#',
  Y: '#...##...#.#.#...#....#....#....#..', Z: '#####....#...#...#...#...#....#####',
  '0': '.###.#...##..###.#.###..##...#.###.', '1': '..#...##....#....#....#....#...###.', '2': '.###.#...#....#..##..#...#....#####',
  '3': '####.....#....#.###.....#....#####.', '4': '...#...##..#.#.#..#.#####...#....#.', '5': '######....####.....#....##...#.###.',
  '6': '.###.#....#....####.#...##...#.###.', '7': '#####....#...#...#...#....#....#...', '8': '.###.#...##...#.###.#...##...#.###.',
  '9': '.###.#...##...#.####....#....#.###.', ' ': '...................................',
  '!': '..#....#....#....#....#.........#..', '?': '.###.#...#....#..##...#.........#..', '.': '................................#..',
  ',': '...........................#...#...', ':': '.......#..............#............', '-': '...............###.................',
  '/': '....#....#...#...#...#...#....#....', '(': '...#...#...#....#....#.....#.....#.', ')': '.#.....#.....#....#....#...#...#...',
  '+': '.......#....#..#####..#....#.......', '%': '##..###..#...#...#...#...#..###..##', '<': '...#...#...#...#.....#.....#.....#.',
  '>': '.#.....#.....#.....#...#...#...#...', '=': '..........#####.....#####..........', "'": '..#....#....#......................',
  '*': '.......#.#.#.#.#####.#.#.#.#.......', '#': '.#.#.#####.#.#..#.#.#####.#.#......',
};

const ACCENT: Record<string, [string, string]> = {
  'Á': ['A', 'acute'], 'À': ['A', 'grave'], 'Â': ['A', 'circ'], 'Ã': ['A', 'tilde'], 'É': ['E', 'acute'], 'Ê': ['E', 'circ'],
  'Í': ['I', 'acute'], 'Ó': ['O', 'acute'], 'Ô': ['O', 'circ'], 'Õ': ['O', 'tilde'], 'Ú': ['U', 'acute'], 'Ç': ['C', 'cedilla'],
};

const MARKS: Record<string, string[]> = {
  acute: ['...#.', '..#..'], grave: ['.#...', '..#..'], circ: ['..#..', '.#.#.'], tilde: ['.##.#', '#.##.'],
};

export const CHARSET = Object.keys(G).join('') + Object.keys(ACCENT).join('');

/** Bitmap 5x10 de um caractere (linhas 0-1 acentos, 2-8 letra, 9 descendente). */
export function glyph(ch: string): boolean[][] {
  const rows: boolean[][] = Array.from({ length: 10 }, () => new Array(5).fill(false));
  let base = ch;
  let mark: string | null = null;
  if (ACCENT[ch]) [base, mark] = ACCENT[ch];
  const src = G[base] ?? G['?'];
  for (let i = 0; i < 35; i++) if (src[i] === '#') rows[2 + Math.floor(i / 5)][i % 5] = true;
  if (mark === 'cedilla') rows[9][2] = true;
  else if (mark) MARKS[mark].forEach((r, y) => [...r].forEach((c, x) => (rows[y][x] = c === '#')));
  return rows;
}

export interface FontStyle {
  key: string;
  /** Fonte monoespaçada limpa, para códigos (0 cortado, I e 1 com serifas distintas). */
  code?: boolean;
  big: boolean;
  colors: number[];
}

export const FONT_STYLES: FontStyle[] = [
  { key: 'small', big: false, colors: [0xf8f8f8] },
  { key: 'small-yellow', big: false, colors: [0xf8d848] },
  { key: 'small-gray', big: false, colors: [0x9090a0] },
  { key: 'small-red', big: false, colors: [0xff6050] },
  { key: 'small-dark', big: false, colors: [0x203040] },
  { key: 'code', big: false, code: true, colors: [0xffffff] },
  { key: 'big-orange', big: true, colors: [0xfff070, 0xf8b030, 0xf07818, 0xd84810] },
  { key: 'big-blue', big: true, colors: [0xc8f4ff, 0x58c8f8, 0x2878e8, 0x1848b0] },
  { key: 'big-red', big: true, colors: [0xffb0a0, 0xf85840, 0xd82818, 0xa01010] },
  { key: 'big-white', big: true, colors: [0xffffff, 0xe8e8f0, 0xc0c0d0, 0x9090a8] },
  { key: 'big-gray', big: true, colors: [0xa0a0a8, 0x88888f, 0x707078, 0x5a5a62] },
  { key: 'big-green', big: true, colors: [0xd8ffc0, 0x88f060, 0x40c030, 0x208a20] },
];

function gradient(colors: number[], t: number): number {
  const pos = t * (colors.length - 1);
  const i = Math.min(colors.length - 2, Math.floor(pos));
  if (colors.length === 1) return colors[0];
  return mix(colors[i], colors[i + 1], pos - i);
}

/** Formas próprias da fonte de código, para caracteres que se confundem. */
const CODE_SHAPES: Record<string, string> = {
  '0': '.###.#...##..###.#.###..##...#.###.', O: '.###.#...##...##...##...##...#.###.',
  '1': '..#...##..#.#....#....#....#..#####', I: '#####..#....#....#....#....#..#####',
  '-': '...............#####...............',
};

function renderCodeGlyph(ch: string, color: number): Px {
  const src = CODE_SHAPES[ch] ?? G[ch] ?? G[' '];
  const p = new Px(7, 9);
  for (let i = 0; i < 35; i++) if (src[i] === '#') p.set(1 + (i % 5), 1 + Math.floor(i / 5), color);
  return p.outline(OUTLINE, true);
}

function renderGlyph(ch: string, style: FontStyle): Px {
  if (style.code) return renderCodeGlyph(ch, style.colors[0]);
  const g = glyph(ch);
  if (!style.big) {
    const p = new Px(7, 11);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) if (g[y][x]) p.set(x + 1, y + 1, OUTLINE);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) if (g[y][x]) p.set(x, y, style.colors[0]);
    return p;
  }
  const p = new Px(8, 12);
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 5; x++) {
      if (!g[y][x]) continue;
      const c = gradient(style.colors, Math.max(0, (y - 2) / 7));
      p.set(x + 1, y + 1, c);
      p.set(x + 2, y + 1, c);
    }
  }
  p.outline(OUTLINE, true);
  return p;
}

export function registerFonts(scene: Phaser.Scene): void {
  for (const style of FONT_STYLES) {
    const sample = renderGlyph('A', style);
    const perRow = 16;
    const rows = Math.ceil(CHARSET.length / perRow);
    const sheet = new Px(sample.w * perRow, sample.h * rows);
    [...CHARSET].forEach((ch, i) => sheet.blit(renderGlyph(ch, style), (i % perRow) * sample.w, Math.floor(i / perRow) * sample.h));
    const key = `font-${style.key}`;
    if (scene.textures.exists(key)) continue;
    scene.textures.addCanvas(key, sheet.toCanvas());
    const data = Phaser.GameObjects.RetroFont.Parse(scene, {
      image: key,
      width: sample.w,
      height: sample.h,
      chars: CHARSET,
      charsPerRow: perRow,
      'offset.x': 0,
      'offset.y': 0,
      'spacing.x': 0,
      'spacing.y': 0,
      lineSpacing: 2,
    });
    scene.cache.bitmapFont.add(key, data);
  }
}

/** Cria um texto em pixel art. Letras minúsculas são convertidas (a fonte é toda maiúscula). */
export function pixelText(scene: Phaser.Scene, x: number, y: number, text: string, style = 'small', scale = 1): Phaser.GameObjects.BitmapText {
  const t = scene.add.bitmapText(x, y, `font-${style}`, text.toUpperCase());
  t.setScale(scale);
  return t;
}

export function setPixelText(t: Phaser.GameObjects.BitmapText, text: string): void {
  t.setText(text.toUpperCase());
}
