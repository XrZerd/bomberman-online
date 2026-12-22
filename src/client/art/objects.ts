import type { ItemType } from '../../shared';
import { hash, OUTLINE, Px } from './pixel';

export type BombKind = 'normal' | 'remote' | 'pierce';

/** Bomba 16x16 com 4 quadros de faísca no pavio. */
export function bombFrames(kind: BombKind): Px[] {
  const body = kind === 'remote' ? [0x8a1e2c, 0x4a0c16, 0xe0607a] : kind === 'pierce' ? [0x2a46b8, 0x162470, 0x80a0ff] : [0x2a2a3a, 0x101018, 0x6a6a8a];
  const frames: Px[] = [];
  for (let f = 0; f < 4; f++) {
    const p = new Px(16, 16);
    if (kind === 'pierce') {
      for (const [x, y] of [[7, 2], [1, 8], [14, 8], [7, 15]]) p.rect(x, y, 2, 1, 0xd0d8f0);
      p.rect(2, 3, 1, 1, 0xd0d8f0).rect(13, 3, 1, 1, 0xd0d8f0).rect(2, 14, 1, 1, 0xd0d8f0).rect(13, 14, 1, 1, 0xd0d8f0);
    }
    p.ellipse(7.5, 9, 6.2, 6, (nx, ny) => {
      const l = nx * 0.6 + ny * 0.8;
      return l > 0.45 ? body[1] : body[0];
    });
    p.rect(4, 5, 2, 2, 0xffffff).set(3, 7, body[2]).set(6, 4, body[2]);
    // Tampa e pavio
    p.rect(9, 2, 3, 2, 0x9a9aaa).set(9, 2, 0xd0d0dc);
    if (kind === 'remote') {
      p.line(11, 1, 13, 0, 0x9a9aaa);
      p.rect(13, 0, 2, 2, f % 2 === 0 ? 0xff3030 : 0x801010);
    } else {
      p.set(12, 1, 0xc89048).set(13, 1, 0xc89048);
      const spark = [0xfff8c0, 0xf8d040, 0xf89020, 0xffffff][f];
      p.set(14, 0, spark);
      if (f % 2 === 0) p.set(15, 1, 0xf8d040).set(13, 0, 0xf89020);
      else p.set(15, 0, 0xffffff).set(14, 1, 0xf86020);
    }
    p.outline(OUTLINE);
    frames.push(p);
  }
  return frames;
}

/** Intensidade da chama ao longo da sua duração (quadros 0..4). */
export const FLAME_INTENSITY = [0.55, 0.85, 1.0, 0.78, 0.45];

/**
 * Quadro de chama 16x16 para uma combinação de ligações (bits: cima 1, baixo 2, esquerda 4, direita 8).
 * A forma é a união de um círculo central com faixas na direção de cada ligação.
 */
export function flameFrame(mask: number, center: boolean, frame: number): Px {
  const I = FLAME_INTENSITY[frame];
  const r = 2.2 + 4.6 * I + (center ? 0.6 : 0);
  const p = new Px(16, 16);
  const segs: [number, number][] = [];
  if (mask & 1) segs.push([0, -1]);
  if (mask & 2) segs.push([0, 1]);
  if (mask & 4) segs.push([-1, 0]);
  if (mask & 8) segs.push([1, 0]);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const px = x + 0.5 - 8;
      const py = y + 0.5 - 8;
      let d = Math.hypot(px, py);
      for (const [sx, sy] of segs) {
        // Distância até o segmento do centro à borda.
        const t = Math.max(0, Math.min(9, px * sx + py * sy));
        d = Math.min(d, Math.hypot(px - sx * t, py - sy * t));
      }
      d += (hash(x, y, frame * 7 + mask) - 0.5) * 1.3;
      if (d > r) continue;
      const inner = r - d;
      p.set(x, y, inner < 1.4 ? 0xd83010 : inner < 2.8 ? 0xf88820 : inner < 4.2 ? 0xf8d848 : 0xfffbe4);
    }
  }
  return p;
}

const ITEM_BG: Record<ItemType, number> = {
  bombUp: 0x203878, fireUp: 0x203878, speedUp: 0x203878, kick: 0x203878, glove: 0x203878,
  egg: 0x3c6a2c, remote: 0x204a3c, pierce: 0x204a3c,
  fullFire: 0x8a1818, vest: 0x2a6a8a, skull: 0x4a1a5a,
};

function miniBomb(p: Px, cx: number, cy: number, r: number, color = 0x2a2a3a): void {
  p.ellipse(cx, cy, r, r, (nx, ny) => (nx * 0.6 + ny * 0.8 > 0.45 ? 0x101018 : color));
  p.set(cx - r * 0.4, cy - r * 0.4, 0xffffff);
  p.set(cx + r * 0.6, cy - r - 0.3, 0xf8b040);
}

function flame(p: Px, cx: number, base: number, h: number, w: number, colors: number[]): void {
  colors.forEach((c, i) => {
    const s = 1 - i * 0.28;
    p.ellipse(cx, base - w * s * 0.9, w * s, w * s, c);
    for (let k = 0; k < h * s; k++) {
      const half = Math.max(0, (w * s * (1 - k / (h * s))) - 0.2);
      p.rect(Math.round(cx - half), Math.round(base - w * s - k), Math.max(1, Math.round(half * 2)), 1, c);
    }
  });
}

function icon(type: ItemType): Px {
  const p = new Px(16, 16);
  switch (type) {
    case 'bombUp':
      miniBomb(p, 7.5, 9, 4.6);
      p.rect(10, 3, 5, 1, 0xffffff).rect(12, 1, 1, 5, 0xffffff);
      break;
    case 'fireUp':
      flame(p, 8, 14, 7, 4.5, [0xe03010, 0xf89020, 0xf8e050]);
      break;
    case 'fullFire':
      flame(p, 8, 14, 8, 5, [0xf8f8f8, 0xf8d040, 0xf88020]);
      p.rect(5, 12, 6, 1, 0xffffff);
      break;
    case 'speedUp':
      p.rect(5, 3, 4, 7, 0xe84838).rect(5, 8, 8, 3, 0xe84838).rect(5, 3, 4, 1, 0xff8070).rect(9, 8, 4, 1, 0xff8070);
      p.rect(4, 11, 10, 1, 0xd0d0d8);
      p.ellipse(6, 13, 1.6, 1.6, 0x404050).ellipse(11, 13, 1.6, 1.6, 0x404050);
      p.rect(1, 5, 2, 1, 0xa0c0ff).rect(0, 8, 3, 1, 0xa0c0ff);
      break;
    case 'kick':
      p.rect(6, 2, 4, 7, 0x3070f0).rect(6, 8, 8, 4, 0x3070f0).rect(6, 2, 4, 1, 0x90c0ff).rect(10, 8, 4, 1, 0x90c0ff);
      p.rect(6, 12, 8, 1, 0x1a3a90);
      miniBomb(p, 3, 11, 2.4);
      break;
    case 'glove':
      p.ellipse(8, 9, 4.2, 4, 0x50a0f8);
      for (let i = 0; i < 4; i++) p.rect(4 + i * 2, 3 + (i === 0 || i === 3 ? 1 : 0), 2, 4, 0x50a0f8);
      p.rect(12, 7, 2, 3, 0x50a0f8);
      p.rect(5, 12, 6, 2, 0xf8f8f8);
      for (let i = 0; i < 4; i++) p.set(5 + i * 2, 3 + (i === 0 || i === 3 ? 1 : 0), 0xb0d8ff);
      break;
    case 'remote':
      miniBomb(p, 7, 10, 4.4, 0x8a1e2c);
      p.line(9, 5, 12, 2, 0xc0c0d0);
      p.rect(12, 1, 2, 2, 0xff3030);
      break;
    case 'egg':
      p.ellipse(8, 8.5, 4.4, 5.4, (nx, ny) => (nx * 0.5 + ny * 0.8 > 0.5 ? 0xc8b890 : 0xfff8e0));
      p.ellipse(6, 7, 1.4, 1.4, 0x40b0a0).ellipse(10, 9.5, 1.6, 1.6, 0xf07060).ellipse(7, 11.5, 1.1, 1.1, 0xf0b030);
      p.set(6, 4, 0xffffff);
      break;
    case 'pierce':
      miniBomb(p, 8, 9, 4.2, 0x2a46b8);
      p.rect(7, 2, 2, 2, 0xe0e8ff).rect(2, 8, 2, 2, 0xe0e8ff).rect(12, 8, 2, 2, 0xe0e8ff);
      break;
    case 'vest':
      p.rect(4, 3, 8, 6, 0xe8f0ff);
      for (let k = 0; k < 4; k++) p.rect(4 + k, 9 + k, 8 - 2 * k, 1, 0xe8f0ff);
      p.rect(7, 4, 2, 7, 0x3070f0).rect(5, 6, 6, 2, 0x3070f0);
      p.rect(4, 3, 8, 1, 0xffffff);
      break;
    case 'skull':
      p.ellipse(8, 7, 5, 4.6, 0xf0ece0);
      p.rect(5, 10, 6, 3, 0xf0ece0);
      p.rect(5, 6, 2, 2, 0x200818).rect(9, 6, 2, 2, 0x200818).set(8, 9, 0x200818);
      p.rect(6, 12, 1, 1, 0x4a1a5a).rect(8, 12, 1, 1, 0x4a1a5a);
      break;
  }
  return p.outline(OUTLINE);
}

/** Item com moldura (2 quadros para piscar). */
export function itemFrames(type: ItemType): Px[] {
  const ic = icon(type);
  return [0, 1].map((f) => {
    const p = new Px(16, 16);
    p.rect(0, 0, 16, 16, OUTLINE);
    p.rect(1, 1, 14, 14, f === 0 ? 0xe02c1c : 0xf86a40);
    p.rect(1, 1, 14, 1, 0xff9a80);
    p.rect(2, 2, 12, 12, ITEM_BG[type]);
    p.rect(2, 2, 12, 1, f === 0 ? 0x384c98 : 0x4a60b8);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = ic.get(x, y);
      if (c >= 0 && x >= 1 && y >= 1 && x <= 14 && y <= 14) p.set(x, y, c);
    }
    return p;
  });
}

/** Fumaça/poeira (4 quadros) usada em mortes e blocos de pressão. */
export function puffFrames(): Px[] {
  return [0, 1, 2, 3].map((f) => {
    const p = new Px(16, 16);
    const r = 3 + f * 1.6;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + f * 0.3;
      p.ellipse(8 + Math.cos(a) * r * 0.7, 8 + Math.sin(a) * r * 0.7, 3.2 - f * 0.6, 3.2 - f * 0.6, f < 2 ? 0xf0f0f0 : 0xb0b0b8);
    }
    return p;
  });
}
