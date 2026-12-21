import { hash, mix, OUTLINE, Px } from './pixel';

/** Cenários de fundo dos menus (todos desenhados proceduralmente). */

export const SCREEN_W = 256;
export const SCREEN_H = 256;

/** Céu em faixas com pontilhado, típico de telas-título 16 bits. */
export function skyPx(): Px {
  const p = new Px(SCREEN_W, SCREEN_H);
  const bands = [0x1838a8, 0x1c48c0, 0x2058d0, 0x2868dc, 0x3078e4, 0x3c88ec, 0x4c98f0];
  for (let y = 0; y < SCREEN_H; y++) {
    const t = (y / SCREEN_H) * (bands.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    for (let x = 0; x < SCREEN_W; x++) {
      const dither = ((x + y) % 2 === 0 ? 0.25 : -0.25) + f;
      p.set(x, y, bands[Math.min(bands.length - 1, dither > 0.5 ? i + 1 : i)]);
    }
  }
  return p;
}

export function cloudPx(seed: number, w = 64, h = 22): Px {
  const p = new Px(w, h);
  const blobs = 5 + Math.floor(hash(seed, 1) * 3);
  for (let i = 0; i < blobs; i++) {
    const cx = 8 + (i / (blobs - 1)) * (w - 16);
    const r = 5 + hash(seed, i) * 6;
    p.ellipse(cx, h - r - 1, r * 1.3, r, (_nx, ny) => (ny > 0.35 ? 0xb8d8f8 : 0xffffff));
  }
  p.rect(4, h - 4, w - 8, 3, 0xb8d8f8);
  return p;
}

/** Silhuetas de prédios com janelas acesas. */
export function cityPx(seed: number, far: boolean): Px {
  const w = SCREEN_W * 2;
  const h = far ? 70 : 60;
  const p = new Px(w, h);
  let x = 0;
  let i = 0;
  while (x < w) {
    const bw = 18 + Math.floor(hash(seed, i, 1) * 26);
    const bh = (far ? 30 : 20) + Math.floor(hash(seed, i, 2) * (far ? 38 : 36));
    const body = far ? 0x34509c : 0x707888;
    const dark = far ? 0x283c7c : 0x4c5464;
    const light = far ? 0x4864b0 : 0x9aa2b2;
    p.rect(x, h - bh, bw, bh, body);
    p.rect(x, h - bh, 1, bh, light);
    p.rect(x + bw - 2, h - bh, 2, bh, dark);
    for (let wy = h - bh + 4; wy < h - 4; wy += 6) {
      for (let wx = x + 3; wx < x + bw - 5; wx += 5) {
        const lit = hash(wx, wy, seed) > (far ? 0.55 : 0.4);
        p.rect(wx, wy, 2, 3, lit ? (far ? 0xf8e880 : 0x2858c8) : dark);
        if (!far && lit) p.set(wx, wy, 0x80b8ff);
      }
    }
    x += bw + (far ? 1 : 3);
    i++;
  }
  return p;
}

/** Muro de concreto com crateras + calçada e rua: cenário dos menus de batalha. */
export function concretePx(): Px {
  const p = new Px(SCREEN_W, SCREEN_H);
  for (let y = 0; y < 192; y++) {
    for (let x = 0; x < SCREEN_W; x++) {
      const r = hash(x, y, 3);
      p.set(x, y, r < 0.07 ? 0x9a9aa2 : r > 0.95 ? 0xc6c6ce : 0xb0b0b8);
    }
  }
  for (let i = 0; i < 26; i++) {
    const cx = Math.floor(hash(i, 0, 11) * SCREEN_W);
    const cy = Math.floor(hash(i, 1, 11) * 176) + 4;
    const r = 1.5 + hash(i, 2, 11) * 3;
    p.ellipse(cx, cy, r, r * 0.85, (nx, ny) => (nx + ny < -0.3 ? 0x6a6a74 : nx + ny > 0.6 ? 0xe0e0e6 : 0x84848e));
  }
  // Rachaduras e sombra na base do muro.
  for (let x = 0; x < SCREEN_W; x++) {
    const n = hash(x, 0, 21);
    p.set(x, 186 + Math.floor(n * 3), 0x8a8a94);
  }
  p.rect(0, 188, SCREEN_W, 4, 0x8a8a94);
  // Calçada
  p.rect(0, 192, SCREEN_W, 14, 0xc8c8d0);
  p.rect(0, 192, SCREEN_W, 1, 0xe8e8f0);
  for (let x = 0; x < SCREEN_W; x += 24) p.rect(x, 193, 1, 13, 0x9898a2);
  p.rect(0, 206, SCREEN_W, 3, 0x7a7a84);
  // Rua
  p.rect(0, 209, SCREEN_W, 47, 0x3a3a44);
  for (let y = 209; y < 256; y++) for (let x = 0; x < SCREEN_W; x++) if (hash(x, y, 5) < 0.05) p.set(x, y, 0x46464f);
  p.rect(0, 230, SCREEN_W, 2, 0xe8e8e8);
  return p;
}

/** Lousa verde com moldura branca (painel dos menus). */
export function boardPx(w: number, h: number): Px {
  const p = new Px(w, h);
  p.rect(0, 0, w, h, OUTLINE);
  p.rect(1, 1, w - 2, h - 2, 0xe8e8ec);
  p.rect(2, 2, w - 4, h - 4, 0x9898a0);
  p.rect(3, 3, w - 6, h - 6, 0x2e6634);
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
    const r = hash(x, y, 31);
    if (r < 0.05) p.set(x, y, 0x346e3a);
    else if (r > 0.985) p.set(x, y, 0x3e7a44);
  }
  return p;
}

/** Barra superior do HUD (laranja com laterais listradas). */
export function hudBarPx(): Px {
  const p = new Px(SCREEN_W, 24);
  p.rect(0, 0, SCREEN_W, 24, 0x2a0c10);
  for (let y = 1; y < 23; y += 2) {
    p.rect(0, y, 10, 1, 0xd83828);
    p.rect(SCREEN_W - 10, y, 10, 1, 0xd83828);
  }
  p.rect(10, 1, SCREEN_W - 20, 22, OUTLINE);
  p.rect(11, 2, SCREEN_W - 22, 20, 0xf8a830);
  p.rect(11, 2, SCREEN_W - 22, 2, 0xfcd070);
  p.rect(11, 20, SCREEN_W - 22, 2, 0xc06818);
  p.ellipse(16, 12, 3, 3, (nx, ny) => (nx + ny > 0 ? 0xc07018 : 0xfce090)).rect(14, 12, 5, 1, 0x804010);
  p.ellipse(SCREEN_W - 17, 12, 3, 3, (nx, ny) => (nx + ny > 0 ? 0xc07018 : 0xfce090)).rect(SCREEN_W - 19, 12, 5, 1, 0x804010);
  return p;
}

/** Caixa escura do HUD para números. */
export function hudBoxPx(w: number): Px {
  const p = new Px(w, 14);
  p.rect(0, 0, w, 14, 0xe83828);
  p.rect(1, 1, w - 2, 12, 0x100810);
  p.rect(1, 1, w - 2, 1, 0x302030);
  return p;
}

/** Faixa inferior com os atributos do jogador local. */
export function statusBarPx(): Px {
  const p = new Px(SCREEN_W, 24);
  p.rect(0, 0, SCREEN_W, 24, OUTLINE);
  p.rect(0, 1, SCREEN_W, 23, 0x2a2a48);
  p.rect(0, 1, SCREEN_W, 1, 0x4a4a78);
  return p;
}

/** Logotipo original "BOMBER ONLINE" montado a partir da própria fonte. */
export function logoPx(glyphs: (ch: string) => boolean[][]): Px {
  const word = (text: string, scale: number, colors: number[], gap: number) => {
    const w = text.length * (6 * scale + gap);
    const p = new Px(w + 8, 7 * scale + 8);
    [...text].forEach((ch, i) => {
      const g = glyphs(ch);
      for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) {
        if (!g[y + 2][x]) continue;
        for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale + 1; sx++) {
          const py = y * scale + sy;
          const t = py / (7 * scale);
          const c = colors[Math.min(colors.length - 1, Math.floor(t * colors.length))];
          p.set(4 + i * (6 * scale + gap) + x * scale + sx, 4 + py, c);
        }
      }
    });
    p.map((c, x, y) => (y % 3 === 0 && hash(x, y, 2) > 0.7 ? mix(c, 0xffffff, 0.3) : c));
    p.outline(0xfff4d0);
    p.outline(OUTLINE, true);
    p.outline(OUTLINE);
    return p;
  };
  const top = word('BOMBER', 4, [0xfff6a0, 0xffd040, 0xf8a020, 0xf07818, 0xe04810, 0xc02808], 2);
  const bottom = word('ONLINE', 3, [0xe0f8ff, 0x80d8ff, 0x40a0f0, 0x2068d8, 0x1840a8], 2);
  const p = new Px(Math.max(top.w, bottom.w) + 4, top.h + bottom.h - 4);
  p.blit(top, Math.floor((p.w - top.w) / 2), 0);
  p.blit(bottom, Math.floor((p.w - bottom.w) / 2) + 18, top.h - 6);
  return p;
}
