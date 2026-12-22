import { OUTLINE, Px, Shader } from './pixel';

export interface BomberPalette {
  name: string;
  head: number;
  headDark: number;
  headLight: number;
  suit: number;
  suitDark: number;
  accent: number;
  accentDark: number;
}

/** Personagens jogáveis (cores originais do projeto). */
export const BOMBERS: BomberPalette[] = [
  { name: 'BRANCO', head: 0xf0f0fa, headDark: 0xa8a8c8, headLight: 0xffffff, suit: 0x2f6ae0, suitDark: 0x1c3f98, accent: 0xf060a8, accentDark: 0xa82c70 },
  { name: 'PRETO', head: 0x4c4c5e, headDark: 0x282834, headLight: 0x8686a0, suit: 0xe4e4f0, suitDark: 0x9c9cb8, accent: 0xf060a8, accentDark: 0xa82c70 },
  { name: 'VERMELHO', head: 0xe63c2e, headDark: 0x961c16, headLight: 0xff9478, suit: 0xf0f0fa, suitDark: 0xa8a8c8, accent: 0xf8c838, accentDark: 0xb88410 },
  { name: 'AZUL', head: 0x2f7cf0, headDark: 0x1a48a4, headLight: 0x90c4ff, suit: 0xf0f0fa, suitDark: 0xa8a8c8, accent: 0xf8c838, accentDark: 0xb88410 },
  { name: 'VERDE', head: 0x3cc04a, headDark: 0x1c762a, headLight: 0xa0f4a8, suit: 0xf8d838, suitDark: 0xb89418, accent: 0xe63c2e, accentDark: 0x961c16 },
  { name: 'AMARELO', head: 0xf8d030, headDark: 0xb8880e, headLight: 0xfff4b0, suit: 0x8c40c0, suitDark: 0x582080, accent: 0x40d0e0, accentDark: 0x1c8498 },
];

const SKIN = 0xfcd2aa;
const SKIN_DARK = 0xe09a70;
const EYE = 0x181018;
const ANTENNA = 0x6c6c80;
const BUCKLE = 0xf8d848;

export type BomberView = 'down' | 'up' | 'side';
export type BomberPose = 'normal' | 'win' | 'dazed';

function sphere(base: number, dark: number, light: number): Shader {
  return (nx, ny) => {
    const l = nx * 0.55 + ny * 0.8;
    if (l > 0.5) return dark;
    if (l < -0.62 && nx < -0.1) return light;
    return base;
  };
}

/** Desenha um quadro do bombardeiro (16x24). Visão lateral olha para a direita. */
export function drawBomber(pal: BomberPalette, view: BomberView, step: number, pose: BomberPose = 'normal'): Px {
  const p = new Px(16, 24);
  const bob = step === 0 ? 0 : -1;
  const foot = sphere(pal.accent, pal.accentDark, pal.accent);

  // Pés
  if (view === 'side') {
    const f = step === 1 ? 2 : step === 2 ? -2 : 0;
    p.ellipse(6.5 - f, 21.6, 3, 1.7, pal.accentDark);
    p.ellipse(9 + f, 21.6, 3, 1.7, foot);
  } else {
    p.ellipse(4.8, 21.6 - (step === 1 ? 1 : 0), 2.7, 1.7, foot);
    p.ellipse(11.2, 21.6 - (step === 2 ? 1 : 0), 2.7, 1.7, foot);
  }

  // Corpo
  const by = 17.6 + bob;
  p.ellipse(8, by, view === 'side' ? 3.6 : 4.2, 3.3, sphere(pal.suit, pal.suitDark, pal.suit));
  p.rect(view === 'side' ? 5 : 4, Math.floor(by) + 1, view === 'side' ? 6 : 8, 1, pal.suitDark);
  if (view === 'down') p.rect(7, Math.floor(by) + 1, 2, 1, BUCKLE);

  // Mãos
  const hand = sphere(pal.accent, pal.accentDark, pal.accent);
  if (pose === 'win') {
    p.rect(2, 9 + bob, 2, 6, pal.suit);
    p.rect(12, 9 + bob, 2, 6, pal.suit);
    p.ellipse(3, 8 + bob, 2, 2, hand);
    p.ellipse(13, 8 + bob, 2, 2, hand);
  } else if (view === 'side') {
    const sw = step === 1 ? -2 : step === 2 ? 2 : 0;
    p.ellipse(8.5 + sw, by + 0.2, 1.9, 1.9, hand);
  } else {
    p.ellipse(3, by - 0.5 + (step === 1 ? -1 : 0), 1.9, 1.9, hand);
    p.ellipse(13, by - 0.5 + (step === 2 ? -1 : 0), 1.9, 1.9, hand);
  }

  // Cabeça e antena
  const hy = 10 + bob;
  p.rect(8, 2 + bob, 1, 3, ANTENNA);
  p.ellipse(8.5, 2 + bob, 1.7, 1.7, sphere(pal.accent, pal.accentDark, 0xffffff));
  p.ellipse(8, hy, 7, 6.4, sphere(pal.head, pal.headDark, pal.headLight));

  // Rosto
  const fy = Math.floor(hy) - 3;
  if (view === 'down') {
    p.round(3, fy, 10, 7, SKIN);
    p.rect(4, fy + 6, 8, 1, SKIN_DARK);
    if (pose === 'dazed') {
      for (const ex of [5, 9]) {
        p.set(ex, fy + 2, EYE); p.set(ex + 1, fy + 3, EYE); p.set(ex + 2, fy + 4, EYE);
        p.set(ex + 2, fy + 2, EYE); p.set(ex, fy + 4, EYE);
      }
    } else if (pose === 'win') {
      for (const ex of [5, 9]) {
        p.set(ex, fy + 3, EYE); p.set(ex + 1, fy + 2, EYE); p.set(ex + 2, fy + 3, EYE);
      }
      p.rect(7, fy + 5, 2, 1, 0xc04060);
    } else {
      p.rect(5, fy + 1, 2, 4, EYE);
      p.rect(9, fy + 1, 2, 4, EYE);
      p.set(5, fy + 1, 0x6a78ff);
      p.set(9, fy + 1, 0x6a78ff);
    }
  } else if (view === 'side') {
    p.round(8, fy, 7, 7, SKIN);
    p.rect(9, fy + 6, 5, 1, SKIN_DARK);
    p.rect(11, fy + 1, 2, 4, EYE);
    p.set(11, fy + 1, 0x6a78ff);
  } else {
    // Costas da cabeça: faixa de brilho.
    p.rect(5, fy + 1, 6, 1, pal.headLight);
  }
  return p.outline(OUTLINE);
}

/** Ordem dos quadros na spritesheet de cada personagem. */
export const BOMBER_FRAMES = {
  down: [0, 1, 2],
  up: [3, 4, 5],
  side: [6, 7, 8],
  win: [9, 10],
  dazed: 11,
  /** Sentado na montaria: frente, costas, lado. */
  sit: { down: 12, up: 13, side: 14 },
  /** Encolhido, rolando pelo túnel. */
  roll: [15, 16, 17, 18],
};

/** Corpo cortado na cintura: as pernas ficam atrás do corpo do animal. */
function drawSitting(pal: BomberPalette, view: BomberView): Px {
  const p = drawBomber(pal, view, 0);
  for (let y = 20; y < 24; y++) for (let x = 0; x < 16; x++) p.clear(x, y);
  return p;
}

/** Bola encolhida em quatro ângulos: rosto, pés, nuca e topo passam pela frente conforme gira. */
function drawRoll(pal: BomberPalette, i: number): Px {
  const p = new Px(16, 24);
  const cy = 15;
  p.ellipse(8, cy, 6.4, 6.4, sphere(pal.head, pal.headDark, pal.headLight));
  const a = (i / 4) * Math.PI * 2;
  const at = (offset: number, r: number) => ({ x: 8 + Math.cos(a + offset) * r, y: cy + Math.sin(a + offset) * r });
  const face = at(0, 2.6);
  p.ellipse(face.x, face.y, 3, 3, SKIN);
  for (const o of [-0.35, 0.35]) {
    const e = at(o, 3.4);
    p.rect(Math.round(e.x) - 1, Math.round(e.y) - 1, 1, 2, EYE);
  }
  const suit = at(Math.PI * 0.75, 3.8);
  p.ellipse(suit.x, suit.y, 2.6, 2.6, pal.suit);
  for (const o of [Math.PI * 0.55, Math.PI * 0.95]) {
    const f = at(o, 5.2);
    p.ellipse(f.x, f.y, 1.7, 1.7, pal.accent);
  }
  const ant = at(-Math.PI * 0.6, 6.4);
  p.ellipse(ant.x, ant.y, 1.5, 1.5, pal.accent);
  return p.outline(OUTLINE);
}

export function bomberSheet(pal: BomberPalette): Px[] {
  const frames: Px[] = [];
  for (const view of ['down', 'up', 'side'] as BomberView[]) for (const s of [0, 1, 2]) frames.push(drawBomber(pal, view, s));
  frames.push(drawBomber(pal, 'down', 0, 'win'), drawBomber(pal, 'down', 1, 'win'), drawBomber(pal, 'down', 0, 'dazed'));
  for (const view of ['down', 'up', 'side'] as BomberView[]) frames.push(drawSitting(pal, view));
  for (let i = 0; i < 4; i++) frames.push(drawRoll(pal, i));
  return frames;
}

/** Ícone de cabeça usado no HUD e nos menus (14x12). */
export function headIcon(pal: BomberPalette, dead = false): Px {
  const p = new Px(16, 14);
  const sh = sphere(pal.head, pal.headDark, pal.headLight);
  p.ellipse(8, 7.5, 6.6, 5.6, dead ? (nx, ny) => (nx + ny > 0.5 ? 0x404048 : 0x707078) : sh);
  p.set(12, 1, pal.accent);
  p.set(13, 1, pal.accent);
  p.round(3, 5, 10, 5, dead ? 0x9a9aa2 : SKIN);
  if (dead) {
    p.set(5, 6, EYE); p.set(6, 7, EYE); p.set(5, 8, EYE); p.set(7, 6, EYE); p.set(7, 8, EYE);
    p.set(9, 6, EYE); p.set(10, 7, EYE); p.set(9, 8, EYE); p.set(11, 6, EYE); p.set(11, 8, EYE);
  } else {
    p.rect(5, 6, 2, 3, EYE);
    p.rect(9, 6, 2, 3, EYE);
  }
  return p.outline(OUTLINE);
}

export function shadowPx(): Px {
  const p = new Px(14, 6);
  p.ellipse(7, 3, 6.5, 2.6, 0x101018);
  return p;
}
