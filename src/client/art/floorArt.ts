import { hash, mix, OUTLINE, Px } from './pixel';

/** Sobreposições do piso especial (buraco, trincheira, esteira, túnel) e o cogumelo-rebatedor. */

/** Buraco de teletransporte: poço escuro com borda clara; 4 quadros de brilho girando. */
export function warpFrames(rim: number): Px[] {
  const frames: Px[] = [];
  for (let f = 0; f < 4; f++) {
    const p = new Px(16, 16);
    p.ellipse(8, 8.5, 7.5, 6.5, rim);
    p.ellipse(8, 8.5, 6.2, 5.2, mix(rim, 0x000000, 0.45));
    p.ellipse(8, 9, 5, 4, (nx, ny) => (Math.hypot(nx, ny) > 0.7 ? 0x14102a : 0x040208));
    const a = (f / 4) * Math.PI * 2;
    p.set(Math.round(8 + Math.cos(a) * 3), Math.round(9 + Math.sin(a) * 2.2), 0x8070f0);
    p.set(Math.round(8 - Math.cos(a) * 3), Math.round(9 - Math.sin(a) * 2.2), 0x4c40b0);
    p.rect(3, 4, 4, 1, mix(rim, 0xffffff, 0.6));
    frames.push(p);
  }
  return frames;
}

/** Trincheira: canaleta vermelho-escura cheia de pólvora. Uma peça por máscara de vizinhos (16). */
export function fuseFrames(): Px[] {
  const frames: Px[] = [];
  for (let mask = 0; mask < 16; mask++) {
    const p = new Px(16, 16);
    const fill = (x0: number, y0: number, w: number, h: number) => {
      p.rect(x0, y0, w, h, 0x6a1410);
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (hash(x, y, 61) < 0.25) p.set(x, y, 0x3a0808);
    };
    fill(3, 3, 10, 10);
    if (mask & 1) fill(3, 0, 10, 3);
    if (mask & 2) fill(3, 13, 10, 3);
    if (mask & 4) fill(0, 3, 3, 10);
    if (mask & 8) fill(13, 3, 3, 10);
    // Borda de madeira só nos lados fechados.
    if (!(mask & 1)) p.rect(3, 2, 10, 1, 0x9a5a2a);
    if (!(mask & 2)) p.rect(3, 13, 10, 1, 0x4a2810);
    if (!(mask & 4)) p.rect(2, 3, 1, 10, 0x9a5a2a);
    if (!(mask & 8)) p.rect(13, 3, 1, 10, 0x4a2810);
    frames.push(p);
  }
  return frames;
}

/** Esteira apontando para a direita, 4 quadros de animação (rodada no ArenaView para outras direções). */
export function beltFrames(): Px[] {
  const frames: Px[] = [];
  for (let f = 0; f < 4; f++) {
    const p = new Px(16, 16).rect(0, 0, 16, 16, 0x343a46);
    p.rect(0, 0, 16, 2, 0x8a94a4).rect(0, 14, 16, 2, 0x8a94a4).rect(0, 1, 16, 1, 0x5a6270).rect(0, 14, 16, 1, 0x5a6270);
    for (let x = 0; x < 16; x++) if ((x + f * 2) % 4 === 0) p.rect(x, 3, 1, 10, 0x262a34);
    // Seta.
    const ox = (f * 2) % 8;
    for (let i = 0; i < 4; i++) {
      p.set((ox + 4 + i) % 16, 4 + i, 0xf0c020);
      p.set((ox + 4 + i) % 16, 11 - i, 0xf0c020);
    }
    frames.push(p);
  }
  return frames;
}

/** Túnel na borda: arco escuro que leva ao outro lado. Feito para a borda de cima (girado no ArenaView). */
export function tunnelPx(): Px {
  const p = new Px(16, 16);
  p.rect(0, 0, 16, 16, 0x10182c);
  p.rect(0, 0, 2, 16, 0x9a4420).rect(14, 0, 2, 16, 0x5a2410);
  for (let y = 0; y < 16; y += 4) p.rect(2, y, 12, 1, 0x182848);
  p.rect(5, 10, 6, 1, 0x3a5a9a);
  return p;
}

/** Cogumelo gigante: indestrutível, rebate bombas. */
export function bumperPx(): Px {
  const p = new Px(16, 16);
  p.rect(5, 9, 6, 6, 0xf0e8d0).rect(9, 9, 2, 6, 0xc8b898);
  p.ellipse(8, 6.5, 7.6, 5.6, (nx, ny) => {
    const l = nx * 0.5 + ny * 0.8;
    return l > 0.45 ? 0xa01828 : l < -0.4 ? 0xf86060 : 0xe02838;
  });
  for (const [x, y, r] of [[4, 5, 1.4], [10, 4, 1.6], [8, 8, 1.1], [12, 8, 0.9]] as const) p.ellipse(x, y, r, r, 0xfff8f0);
  p.outline(OUTLINE);
  return p;
}
