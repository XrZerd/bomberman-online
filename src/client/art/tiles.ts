import type { StageTheme } from '../../shared';
import { hash, mix, OUTLINE, Px } from './pixel';
import { canal, factory, forest, trench } from './themesExtra';

/** Tiles 16x16 de cada cenário: chão, chão sombreado, parede fixa, bloco destrutível e quebra. */

function bevel(p: Px, face: number, light: number, dark: number, deep: number, seed: number): void {
  p.rect(0, 0, 16, 16, face);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = hash(x, y, seed);
      if (r < 0.08) p.set(x, y, mix(face, dark, 0.35));
      else if (r > 0.95) p.set(x, y, mix(face, light, 0.5));
    }
  }
  p.rect(0, 0, 16, 2, light);
  p.rect(0, 0, 2, 16, light);
  p.rect(0, 14, 16, 2, dark);
  p.rect(14, 0, 2, 16, dark);
  p.set(1, 15, dark); p.set(15, 1, dark); p.set(14, 1, light); p.set(1, 14, light);
  p.rect(0, 15, 16, 1, deep);
  p.rect(15, 0, 1, 16, deep);
}

function bricks(p: Px, brick: number, light: number, dark: number, mortar: number): void {
  p.rect(0, 0, 16, 16, mortar);
  for (let row = 0; row < 4; row++) {
    const y = row * 4;
    const off = row % 2 === 0 ? 0 : 4;
    for (let bx = -8; bx < 16; bx += 8) {
      const x0 = bx + off;
      for (let yy = y; yy < y + 3; yy++) {
        for (let xx = x0; xx < x0 + 7; xx++) {
          if (xx < 0 || xx > 15) continue;
          const c = yy === y ? light : yy === y + 2 ? dark : brick;
          p.set(xx, yy, hash(xx, yy, 5) < 0.06 ? dark : c);
        }
      }
    }
  }
  p.rect(0, 15, 16, 1, OUTLINE);
}

export interface ThemeTiles {
  floor: Px[];
  floorShadow: Px[];
  wall: Px;
  pillar: Px;
  block: Px;
  breakFrames: Px[];
  /** Cor de fundo atrás da arena. */
  backdrop: number;
}

function classic(): ThemeTiles {
  const base = 0x2c763a;
  const floor = (shadow: boolean, v: number) => {
    const p = new Px(16, 16).rect(0, 0, 16, 16, base);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = hash(x + v * 16, y, 1);
      if (r < 0.05) p.set(x, y, 0x24653a);
      else if (r > 0.975) p.set(x, y, 0x3c8c48);
    }
    if (shadow) {
      p.rect(0, 0, 16, 3, 0x174a24);
      p.rect(0, 3, 16, 1, 0x1f5a2c);
    }
    return p;
  };
  const wall = new Px(16, 16);
  bevel(wall, 0x9a9aa6, 0xd4d4dc, 0x62626e, 0x3a3a46, 2);
  const block = new Px(16, 16);
  bricks(block, 0x8c8c96, 0xb4b4be, 0x5e5e6a, 0x40404a);
  return { floor: [0, 1, 2].map((v) => floor(false, v)), floorShadow: [0, 1, 2].map((v) => floor(true, v)), wall, pillar: wall, block, breakFrames: breakFrames(block), backdrop: 0x1c1c24 };
}

function ice(): ThemeTiles {
  const floor = (shadow: boolean, v: number) => {
    const p = new Px(16, 16).rect(0, 0, 16, 16, 0x8ed2f2);
    p.rect(0, 0, 16, 1, 0xd2f2ff);
    p.rect(0, 0, 1, 16, 0xd2f2ff);
    p.rect(0, 15, 16, 1, 0x62aedc);
    p.rect(15, 0, 1, 16, 0x62aedc);
    for (let i = 0; i < 4; i++) p.set(3 + i + v * 2, 9 - i, 0xc8ecff);
    if (hash(v, 3, 9) > 0.4) p.set(11, 4, 0xffffff);
    if (shadow) p.map((c, _x, y) => (y < 4 ? mix(c, 0x2a5c94, y < 3 ? 0.45 : 0.25) : c));
    return p;
  };
  const wall = new Px(16, 16);
  bevel(wall, 0xb8e4fa, 0xffffff, 0x6aa2d6, 0x335f9c, 3);
  wall.line(4, 11, 11, 4, 0xffffff).line(5, 11, 11, 5, 0xe0f6ff);
  const block = new Px(16, 16);
  // Caixote de madeira com neve por cima.
  block.rect(0, 0, 16, 16, 0xa0643a);
  for (let y = 3; y < 16; y += 4) block.rect(0, y, 16, 1, 0x6c3e20);
  block.rect(1, 2, 1, 13, 0xc08050).rect(14, 2, 1, 13, 0x6c3e20);
  block.line(2, 14, 13, 3, 0x7a4828);
  block.ellipse(8, 1.5, 8.5, 3, (_nx, ny) => (ny > 0.3 ? 0xc8e6f8 : 0xffffff));
  block.rect(0, 15, 16, 1, OUTLINE);
  return { floor: [0, 1, 2].map((v) => floor(false, v)), floorShadow: [0, 1, 2].map((v) => floor(true, v)), wall, pillar: wall, block, breakFrames: breakFrames(block), backdrop: 0x14304c };
}

function garden(): ThemeTiles {
  const floor = (shadow: boolean, v: number) => {
    const p = new Px(16, 16).rect(0, 0, 16, 16, 0x5aa83a);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = hash(x + v * 31, y, 4);
      if (r < 0.1) p.set(x, y, 0x468e2c);
      else if (r > 0.96) p.set(x, y, 0x78c450);
    }
    if (v === 1) { p.set(4, 5, 0xf8f8f8); p.set(3, 6, 0xf8f8f8); p.set(5, 6, 0xf8f8f8); p.set(4, 7, 0xf8f8f8); p.set(4, 6, 0xf8d030); }
    if (v === 2) { p.set(11, 10, 0xf05070); p.set(10, 11, 0xf05070); p.set(12, 11, 0xf05070); p.set(11, 12, 0xf05070); p.set(11, 11, 0xf8e040); }
    if (shadow) p.map((c, _x, y) => (y < 4 ? mix(c, 0x1c4a14, y < 3 ? 0.5 : 0.25) : c));
    return p;
  };
  const wall = new Px(16, 16);
  bevel(wall, 0xa08c70, 0xd4c4a4, 0x6c5a44, 0x40342a, 6);
  wall.rect(2, 2, 12, 1, 0xb8a888);
  const block = new Px(16, 16);
  // Arbusto redondo com flores.
  block.ellipse(8, 8.5, 8, 7.6, (nx, ny, x, y) => {
    const l = nx * 0.5 + ny * 0.85;
    const n = hash(x, y, 8);
    if (l > 0.45) return n < 0.3 ? 0x1c5a1c : 0x236a22;
    if (l < -0.5) return n < 0.4 ? 0x6cc450 : 0x58b040;
    return n < 0.2 ? 0x2c7a28 : 0x3c9230;
  });
  for (const [fx, fy, c] of [[4, 5, 0xf86080], [11, 6, 0xf8e040], [7, 11, 0xffffff]] as const) {
    block.set(fx, fy, c); block.set(fx + 1, fy, c); block.set(fx, fy + 1, c); block.set(fx + 1, fy + 1, 0xf8c030);
  }
  block.outline(OUTLINE);
  const pillar = new Px(16, 16);
  bevel(pillar, 0x8c7a60, 0xc8b898, 0x5a4a38, 0x382c22, 7);
  pillar.ellipse(8, 7, 4, 3, 0x48a038).ellipse(8, 6, 2, 1.5, 0xf86080);
  return { floor: [0, 1, 2].map((v) => floor(false, v)), floorShadow: [0, 1, 2].map((v) => floor(true, v)), wall, pillar, block, breakFrames: breakFrames(block), backdrop: 0x1c3010 };
}

/** Animação de quebra: o bloco pega fogo e se desfaz em pedaços. */
function breakFrames(block: Px): Px[] {
  const frames: Px[] = [];
  for (let f = 0; f < 6; f++) {
    const p = block.clone();
    const t = (f + 1) / 6;
    p.map((c, x, y) => {
      const heat = hash(x, y, 40 + f);
      return mix(c, heat > 0.5 ? 0xf8b020 : 0xe04010, Math.min(1, t * 0.9));
    });
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (hash(x >> 1, y >> 1, 77) < t * 0.95) p.clear(x, y);
      else if (hash(x, y, 90 + f) < 0.12) p.set(x, y, 0xfff4c0);
    }
    frames.push(p);
  }
  return frames;
}

export function buildTheme(theme: StageTheme): ThemeTiles {
  if (theme === 'ice') return ice();
  if (theme === 'garden') return garden();
  if (theme === 'canal') return canal(bevel, breakFrames);
  if (theme === 'trench') return trench(bevel, breakFrames);
  if (theme === 'factory') return factory(bevel, breakFrames);
  if (theme === 'forest') return forest(bevel, breakFrames);
  return classic();
}

/** Miniatura do cenário usada na seleção de fases. */
/** Cores do piso especial na miniatura da arena (índice = Floor). */
const FLOOR_DOT = [-1, 0x100820, 0x8a1c14, 0xf0c020, 0xf0c020, 0xf0c020, 0xf0c020, 0x10182c];

export function stageThumb(theme: ThemeTiles, tiles: number[], w: number, h: number, cell = 6, floor: number[] = []): Px {
  const p = new Px(w * cell, h * cell);
  const sample = (src: Px, x: number, y: number) => src.get(Math.floor((x * 16) / cell), Math.floor((y * 16) / cell));
  for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
    const t = tiles[cy * w + cx];
    const border = cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1;
    const src = t === 1 ? (border ? theme.wall : theme.pillar) : t === 2 ? theme.block : theme.floor[0];
    const dot = t === 3 ? 0xe02838 : (FLOOR_DOT[floor[cy * w + cx] ?? 0] ?? -1);
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const c = sample(src, x, y);
      const inner = x > 0 && y > 0 && x < cell - 1 && y < cell - 1;
      p.set(cx * cell + x, cy * cell + y, dot >= 0 && (inner || t === 3) ? dot : c >= 0 ? c : theme.floor[0].get(0, 0));
    }
  }
  return p;
}
