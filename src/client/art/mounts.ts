import type { MountKind } from '../../shared';
import { mix, OUTLINE, Px, Shader } from './pixel';

/**
 * Montarias em pixel art original, desenhadas por código (24x24, pés na linha 22).
 * Quadros: 0-2 frente, 3-5 costas, 6-8 lado (olhando para a direita), 9-11 habilidade (frente, costas, lado).
 */

type View = 'down' | 'up' | 'side';

export const MOUNT_FRAMES = { down: [0, 1, 2], up: [3, 4, 5], side: [6, 7, 8], act: { down: 9, up: 10, side: 11 } } as const;

export const MOUNT_NAMES: Record<MountKind, string> = {
  dash: 'AVESTRUZ', punt: 'CARNEIRO', line: 'TATU', hop: 'SAPO', push: 'JAVALI',
};

interface Colors {
  body: number;
  dark: number;
  light: number;
  belly: number;
  foot: number;
}

const COLORS: Record<MountKind, Colors> = {
  dash: { body: 0x28a8a0, dark: 0x146460, light: 0x78e4d8, belly: 0xf4f0dc, foot: 0xf0a030 },
  punt: { body: 0xf0e8d8, dark: 0xb8a898, light: 0xffffff, belly: 0x5c4a58, foot: 0x3c2c38 },
  line: { body: 0xb87840, dark: 0x704020, light: 0xe8b878, belly: 0xf0d0a0, foot: 0x885030 },
  hop: { body: 0x70c038, dark: 0x347818, light: 0xc0f078, belly: 0xf4f4b0, foot: 0x58a028 },
  push: { body: 0x984838, dark: 0x582018, light: 0xd08060, belly: 0xe0a888, foot: 0x402020 },
};

const EYE = 0x181018;
const WHITE = 0xffffff;

function shade(c: Colors): Shader {
  return (nx, ny) => {
    const l = nx * 0.5 + ny * 0.85;
    return l > 0.5 ? c.dark : l < -0.6 ? c.light : c.body;
  };
}

function eyes(p: Px, view: View, x: number, y: number, gap: number): void {
  if (view === 'up') return;
  if (view === 'side') {
    p.rect(x, y, 2, 3, EYE).set(x, y, WHITE);
    return;
  }
  p.rect(x - gap - 1, y, 2, 3, EYE).set(x - gap - 1, y, WHITE);
  p.rect(x + gap - 1, y, 2, 3, EYE).set(x + gap - 1, y, WHITE);
}

/** Pernas curtas animadas; `step` 0 parado, 1 e 2 alternam. */
function legs(p: Px, view: View, c: Colors, step: number, spread: number, top: number, w = 3): void {
  const h = 22 - top;
  const lift = (n: number) => (step === n ? 1 : 0);
  if (view === 'side') {
    const s = step === 1 ? 2 : step === 2 ? -2 : 0;
    p.rect(11 - spread + s, top, w, h, c.dark).rect(9 + spread - s, top, w, h, c.dark);
    p.rect(11 - spread + s, 21, w + 1, 1, c.foot).rect(9 + spread - s, 21, w + 1, 1, c.foot);
  } else {
    p.rect(12 - spread - w, top, w, h - lift(1), c.dark).rect(12 + spread, top, w, h - lift(2), c.dark);
    p.rect(12 - spread - w, 21 - lift(1), w, 1, c.foot).rect(12 + spread, 21 - lift(2), w, 1, c.foot);
  }
}

type Draw = (p: Px, view: View, step: number, act: boolean, c: Colors) => void;

const ostrich: Draw = (p, view, step, act, c) => {
  const lean = act ? 2 : 0;
  const s = step === 1 ? 2 : step === 2 ? -2 : 0;
  if (view === 'side') {
    for (const k of [s, -s]) p.line(10, 16, 10 + k, 21, c.foot).line(11, 16, 11 + k, 21, c.foot).rect(10 + k, 21, 4, 1, c.foot);
    p.ellipse(4, 11, 3.2, 2.2, c.belly);
    p.ellipse(9.5, 13, 6.4, 4.6, shade(c));
    p.ellipse(9, 14, 3.6, 2, c.dark);
    p.line(15 + lean, 6 + lean, 14, 12, c.belly).line(16 + lean, 6 + lean, 15, 12, c.belly).line(17 + lean, 7 + lean, 16, 12, c.dark);
    p.ellipse(16.5 + lean, 5 + lean, 3, 2.6, shade(c));
    p.rect(19 + lean, 5 + lean, 3, 2, c.foot);
    eyes(p, view, 17 + lean, 4 + lean, 0);
  } else {
    p.line(9, 16, 9, 21 - (step === 1 ? 1 : 0), c.foot).line(14, 16, 14, 21 - (step === 2 ? 1 : 0), c.foot);
    p.rect(8, 21 - (step === 1 ? 1 : 0), 3, 1, c.foot).rect(13, 21 - (step === 2 ? 1 : 0), 3, 1, c.foot);
    p.ellipse(12, 13.5, 7, 4.8, shade(c));
    if (view === 'down') {
      p.ellipse(12, 15, 3.6, 2.8, c.belly);
      p.ellipse(12, 11 + lean, 3.6, 3, shade(c));
      p.rect(11, 12 + lean, 2, 3, c.foot);
      eyes(p, view, 12, 10 + lean, 2);
    } else {
      p.rect(11, 6, 2, 5, c.dark);
      p.ellipse(12, 5.5, 3, 2.5, shade(c));
      p.ellipse(12, 14, 4, 3, c.belly).rect(11, 12, 2, 4, c.light);
    }
  }
};

const ram: Draw = (p, view, step, act, c) => {
  legs(p, view, { ...c, dark: c.belly }, step, 4, 17);
  const horn = 0xb07838;
  const hornDark = 0x704818;
  if (view === 'side') {
    p.ellipse(9, 14, 7.4, 5, shade(c));
    for (const [x, y] of [[4, 11], [8, 10], [12, 11], [5, 15], [9, 14]]) p.rect(x, y, 2, 1, c.dark);
    const hx = act ? 18 : 17;
    const hy = act ? 13 : 11;
    p.ellipse(hx, hy, 3.6, 3.8, c.belly);
    p.ellipse(hx - 2, hy - 1, 3, 3, horn).ellipse(hx - 2, hy - 0.5, 1.4, 1.4, hornDark);
    eyes(p, view, hx + 1, hy - 1, 0);
  } else {
    p.ellipse(12, 13, 8, 5.4, shade(c));
    for (const [x, y] of [[6, 11], [16, 11], [8, 15], [14, 15]]) p.rect(x, y, 2, 1, c.dark);
    if (view === 'down') {
      const hy = act ? 15 : 13;
      p.ellipse(12, hy, 4, 4.4, c.belly).ellipse(12, hy + 3, 2, 1.2, mix(c.belly, WHITE, 0.3));
      for (const s of [-1, 1]) p.ellipse(12 + s * 5.5, hy - 1, 2.8, 3, horn).ellipse(12 + s * 5.5, hy - 0.5, 1.2, 1.3, hornDark);
      p.ellipse(12, hy - 4, 3.4, 1.8, c.light);
      eyes(p, view, 12, hy - 1, 2);
    } else {
      p.ellipse(12, 9, 3.6, 2.4, c.belly);
      for (const s of [-1, 1]) p.ellipse(12 + s * 5, 9, 2.4, 2.4, horn);
      p.ellipse(12, 17, 1.8, 1.6, c.light);
    }
  }
};

const armadillo: Draw = (p, view, step, act, c) => {
  legs(p, view, c, step, 4, 18);
  if (view === 'side') {
    p.line(1, 20, 5, 17, c.dark).line(1, 19, 5, 16, c.belly);
    p.ellipse(18, 16, 3.6, 2.6, c.belly).rect(20, 16, 3, 2, c.belly).set(22, 16, EYE);
    p.ellipse(10.5, 13.5, 8, act ? 6.6 : 5.6, shade(c));
    for (const x of [6, 9, 12, 15]) p.line(x, 9, x - 1, 18, c.dark);
    p.rect(17, 11, 2, 3, c.light);
    eyes(p, view, 18, 14, 0);
  } else {
    p.ellipse(12, 13.5, 8, act ? 6.6 : 5.8, shade(c));
    if (view === 'down') {
      p.ellipse(12, 16.5, 4, 3.4, c.belly).rect(11, 18, 2, 2, EYE);
      for (const s of [-1, 1]) p.rect(12 + s * 4 - 1, 11, 2, 3, c.light);
      p.rect(6, 10, 12, 1, c.dark);
      eyes(p, view, 12, 14, 2);
    } else {
      for (const y of [10, 13, 16]) p.rect(5, y, 14, 1, c.dark);
      p.rect(11, 18, 2, 4, c.belly);
    }
  }
};

const frog: Draw = (p, view, step, act, c) => {
  const up = act ? -2 : 0;
  const s = step === 0 ? 0 : 1;
  if (view === 'side') {
    p.ellipse(6, 18 + up / 2, 4, 3.4, c.dark);
    if (act) p.line(4, 19, 1, 22, c.foot).line(5, 19, 2, 22, c.foot);
    else p.rect(3, 21, 7 + s, 1, c.foot);
    p.rect(15 + s, 17, 2, 4, c.dark).rect(15 + s, 21, 4, 1, c.foot);
    p.ellipse(11, 14 + up, 8, 5, shade(c));
    p.ellipse(13, 17 + up, 5, 2, c.belly);
    p.ellipse(16, 9 + up, 3, 3, shade(c)).ellipse(17, 9 + up, 1.8, 2, WHITE).rect(17, 8 + up, 2, 3, EYE);
    p.rect(15, 14 + up, 5, 1, c.dark);
  } else {
    for (const k of [-1, 1]) {
      p.ellipse(12 + k * 7, 18, 3, 3.2, c.dark);
      p.rect(12 + k * 7 - 2, 21 + (act ? 1 : 0), 4, 1, c.foot);
    }
    p.ellipse(12, 14.5 + up, 8, 5.2, shade(c));
    for (const k of [-1, 1]) {
      p.ellipse(12 + k * 5, 9 + up, 3, 3, shade(c));
      if (view === 'down') p.ellipse(12 + k * 5, 9 + up, 1.9, 2, WHITE).rect(12 + k * 5 - 1, 8 + up, 2, 3, EYE);
    }
    if (view === 'down') p.ellipse(12, 17.5 + up, 5, 2.4, c.belly).rect(7, 14 + up, 10, 1, c.dark);
    else p.rect(9, 12 + up, 2, 2, c.light).rect(14, 14 + up, 2, 2, c.light).rect(10, 17 + up, 2, 1, c.dark);
  }
};

const boar: Draw = (p, view, step, act, c) => {
  legs(p, view, c, step, 4, 17);
  const mane = 0x301418;
  if (view === 'side') {
    p.ellipse(9, 13.5, 7.6, 5.2, shade(c));
    for (let x = 3; x < 15; x += 2) p.rect(x, 8 - (x > 9 ? 1 : 0), 1, 3, mane);
    const hx = act ? 18 : 16.5;
    const hy = act ? 15 : 13;
    p.ellipse(hx, hy, 4, 4, shade(c)).rect(Math.floor(hx) + 2, Math.floor(hy), 4, 4, c.belly).rect(Math.floor(hx) + 5, Math.floor(hy) + 1, 1, 2, EYE);
    p.line(Math.floor(hx) + 2, Math.floor(hy) + 3, Math.floor(hx) + 4, Math.floor(hy) - 1, WHITE);
    p.rect(Math.floor(hx) - 2, Math.floor(hy) - 5, 2, 3, c.dark);
    eyes(p, view, Math.floor(hx), Math.floor(hy) - 2, 0);
  } else {
    p.ellipse(12, 13, 7.6, 5.6, shade(c));
    if (view === 'down') {
      const hy = act ? 15 : 13;
      for (const s of [-1, 1]) p.rect(12 + s * 5 - 1, hy - 7, 3, 3, c.dark);
      p.ellipse(12, hy, 5.4, 5, shade(c));
      p.rect(10, hy - 6, 4, 2, mane);
      p.ellipse(12, hy + 2, 3, 2.2, c.belly).rect(10, hy + 2, 1, 1, EYE).rect(13, hy + 2, 1, 1, EYE);
      for (const s of [-1, 1]) p.rect(12 + s * 4 - (s > 0 ? 1 : 0), hy + 1, 1, 3, WHITE);
      eyes(p, view, 12, hy - 2, 3);
    } else {
      p.rect(11, 7, 2, 10, mane);
      p.line(12, 17, 14, 19, c.dark);
    }
  }
};

const DRAW: Record<MountKind, Draw> = { dash: ostrich, punt: ram, line: armadillo, hop: frog, push: boar };

function drawMount(kind: MountKind, view: View, step: number, act: boolean): Px {
  const p = new Px(26, 24);
  DRAW[kind](p, view, step, act, COLORS[kind]);
  return p.outline(OUTLINE);
}

export function mountSheet(kind: MountKind): Px[] {
  const views: View[] = ['down', 'up', 'side'];
  return [
    ...views.flatMap((v) => [0, 1, 2].map((s) => drawMount(kind, v, s, false))),
    ...views.map((v) => drawMount(kind, v, 1, true)),
  ];
}
