import { hash, mix, OUTLINE, Px } from './pixel';
import type { ThemeTiles } from './tiles';

/** Cenários das fases com mecânica: canal, trincheira, fábrica e bosque (pixel art original). */

type Bevel = (p: Px, face: number, light: number, dark: number, deep: number, seed: number) => void;
type Breaker = (block: Px) => Px[];

function speckled(base: number, dark: number, light: number, seed: number, shadowTint: number) {
  return (shadow: boolean, v: number) => {
    const p = new Px(16, 16).rect(0, 0, 16, 16, base);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = hash(x + v * 23, y, seed);
      if (r < 0.07) p.set(x, y, dark);
      else if (r > 0.965) p.set(x, y, light);
    }
    if (shadow) p.map((c, _x, y) => (y < 4 ? mix(c, shadowTint, y < 3 ? 0.5 : 0.25) : c));
    return p;
  };
}

function pack(floor: (s: boolean, v: number) => Px, wall: Px, pillar: Px, block: Px, backdrop: number, br: Breaker): ThemeTiles {
  return {
    floor: [0, 1, 2].map((v) => floor(false, v)),
    floorShadow: [0, 1, 2].map((v) => floor(true, v)),
    wall, pillar, block, breakFrames: br(block), backdrop,
  };
}

/** Canal: água azul com ondinhas, muretas de tijolo laranja e boias octogonais verdes. */
export function canal(bevel: Bevel, br: Breaker): ThemeTiles {
  const floor = (shadow: boolean, v: number) => {
    const p = new Px(16, 16).rect(0, 0, 16, 16, 0x2a64c8);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (hash(x, y + v * 9, 12) < 0.05) p.set(x, y, 0x2256b0);
    const wy = 4 + v * 4;
    for (let x = 2; x < 8; x++) p.set(x + v * 2, wy + (x % 3 === 0 ? 1 : 0), 0x6ea2ec);
    p.set(11, 12 - v, 0xa8ccf8);
    if (shadow) p.map((c, _x, y) => (y < 4 ? mix(c, 0x0c2060, y < 3 ? 0.5 : 0.25) : c));
    return p;
  };
  const wall = new Px(16, 16);
  bevel(wall, 0xd8743a, 0xf8b070, 0x9a4420, 0x5a2410, 21);
  for (const y of [5, 10]) wall.rect(2, y, 12, 1, 0x9a4420);
  wall.rect(8, 2, 1, 3, 0x9a4420).rect(5, 6, 1, 4, 0x9a4420).rect(10, 11, 1, 3, 0x9a4420);
  const block = new Px(16, 16);
  // Boia octogonal verde.
  block.ellipse(8, 8.5, 7.6, 7.2, (nx, ny) => {
    const l = nx * 0.5 + ny * 0.8;
    return l > 0.45 ? 0x1c7430 : l < -0.45 ? 0x7ce07c : 0x38a848;
  });
  for (const [x, y] of [[1, 1], [14, 1], [1, 15], [14, 15]] as const) block.clear(x, y);
  block.rect(5, 6, 6, 5, 0x1c7430).rect(6, 7, 4, 3, 0xf8f8e0);
  block.outline(OUTLINE);
  return pack(floor, wall, wall, block, 0x0c1c40, br);
}

/** Trincheira: terra batida, tendas listradas como pilares e barris de madeira. */
export function trench(bevel: Bevel, br: Breaker): ThemeTiles {
  const floor = speckled(0xb08a58, 0x94703e, 0xc8a470, 31, 0x4a3010);
  const wall = new Px(16, 16);
  bevel(wall, 0x7a6a5a, 0xa89888, 0x4c4038, 0x2c241e, 32);
  const pillar = new Px(16, 16);
  // Tenda: triângulo listrado com estaca.
  for (let y = 1; y < 15; y++) {
    const half = Math.floor((y * 7) / 14) + 1;
    for (let x = 8 - half; x < 8 + half; x++) {
      const stripe = Math.floor((x + 16) / 3) % 2 === 0;
      const lit = x < 8;
      pillar.set(x, y, stripe ? (lit ? 0xf0e0c0 : 0xc8b090) : (lit ? 0xd04030 : 0x982820));
    }
  }
  pillar.rect(7, 9, 2, 6, 0x3a2010);
  pillar.outline(OUTLINE);
  const block = new Px(16, 16);
  // Barril.
  block.ellipse(8, 8.5, 6.8, 7.4, (nx) => (nx < -0.4 ? 0xd09050 : nx > 0.5 ? 0x7a4a20 : 0xa86c34));
  for (const y of [4, 12]) block.rect(2, y, 12, 1, 0x5a5a64);
  block.ellipse(8, 2.5, 5, 1.6, 0xc08048);
  block.outline(OUTLINE);
  return pack(floor, wall, pillar, block, 0x2a1c10, br);
}

/** Fábrica: chapa metálica rebitada, colunas de aço e caixotes. */
export function factory(bevel: Bevel, br: Breaker): ThemeTiles {
  const floor = (shadow: boolean, v: number) => {
    const p = new Px(16, 16).rect(0, 0, 16, 16, 0x6a7484);
    p.rect(0, 0, 16, 1, 0x8a94a4).rect(0, 15, 16, 1, 0x4a5262);
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]] as const) p.set(x, y, 0x9aa4b4);
    if (v === 1) p.line(4, 11, 11, 4, 0x5e6878);
    if (v === 2) p.rect(6, 6, 4, 4, 0x606a7a);
    if (shadow) p.map((c, _x, y) => (y < 4 ? mix(c, 0x101828, y < 3 ? 0.5 : 0.25) : c));
    return p;
  };
  const wall = new Px(16, 16);
  bevel(wall, 0x4c5c74, 0x8aa0c0, 0x2c3648, 0x161c28, 41);
  wall.rect(3, 7, 10, 2, 0xe0b020).rect(3, 7, 2, 2, 0x202020).rect(8, 7, 2, 2, 0x202020);
  const block = new Px(16, 16);
  block.rect(0, 0, 16, 16, 0xb8883c);
  block.rect(0, 0, 16, 2, 0xd8a858).rect(0, 14, 16, 2, 0x7a5420);
  block.line(1, 2, 14, 13, 0x8a6028).line(1, 13, 14, 2, 0x8a6028);
  block.rect(0, 0, 1, 16, 0xd8a858).rect(15, 0, 1, 16, 0x7a5420);
  block.rect(0, 15, 16, 1, OUTLINE);
  return pack(floor, wall, wall, block, 0x101420, br);
}

/** Bosque: grama escura com folhas, troncos como bordas e pedras musgosas. */
export function forest(bevel: Bevel, br: Breaker): ThemeTiles {
  const floor = (shadow: boolean, v: number) => {
    const p = speckled(0x3c8a34, 0x2c7028, 0x58a848, 51, 0x0c2c0c)(false, v);
    if (v === 1) { p.set(5, 5, 0xc87830); p.set(6, 5, 0xa85c20); p.set(6, 6, 0xc87830); }
    if (v === 2) { p.set(10, 10, 0xd8c040); p.set(11, 11, 0xb8a030); }
    if (shadow) p.map((c, _x, y) => (y < 4 ? mix(c, 0x0c2c0c, y < 3 ? 0.5 : 0.25) : c));
    return p;
  };
  const wall = new Px(16, 16);
  // Tronco deitado.
  wall.rect(0, 0, 16, 16, 0x6a4424);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if ((y + Math.floor(hash(x >> 2, 0, 52) * 3)) % 4 === 0) wall.set(x, y, 0x4c2e14);
  }
  wall.rect(0, 0, 16, 2, 0x8c6034).rect(0, 15, 16, 1, OUTLINE);
  const pillar = new Px(16, 16);
  bevel(pillar, 0x7a8478, 0xaab4a4, 0x4a5248, 0x2a3028, 53);
  pillar.rect(1, 1, 7, 3, 0x4c9a3c).rect(2, 4, 3, 2, 0x4c9a3c);
  const block = new Px(16, 16);
  // Moita de samambaia.
  block.ellipse(8, 9, 7.8, 6.8, (nx, ny, x, y) => {
    const n = hash(x, y, 54);
    const l = nx * 0.4 + ny * 0.9;
    if (l > 0.4) return n < 0.4 ? 0x14501c : 0x1c6024;
    if (l < -0.4) return n < 0.5 ? 0x70c058 : 0x5aac48;
    return n < 0.25 ? 0x2c7a30 : 0x3a903a;
  });
  block.outline(OUTLINE);
  void bevel;
  return pack(floor, wall, pillar, block, 0x0c200c, br);
}
