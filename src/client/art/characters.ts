import { mix, Px, Shader } from './pixel';

/** Enfeite do capacete: dá a cada personagem uma silhueta própria. */
type Crest = 'fuse' | 'ninja' | 'horns' | 'fin' | 'sprout' | 'bolt';

export interface BomberPalette {
  name: string;
  /** Capacete, macacão, cachecol/luvas/botas e cor dos olhos. */
  head: number;
  suit: number;
  accent: number;
  iris: number;
  skin: number;
  crest: Crest;
}

/** Personagens jogáveis, com desenho original do projeto. */
export const BOMBERS: BomberPalette[] = [
  { name: 'BRANCO', head: 0xe4e8f4, suit: 0x2f6ae0, accent: 0xf04848, iris: 0x2f6ae0, skin: 0xffd8b0, crest: 'fuse' },
  { name: 'PRETO', head: 0x50526a, suit: 0x8a8ea8, accent: 0xb050e8, iris: 0x9a40d8, skin: 0xf0c49a, crest: 'ninja' },
  { name: 'VERMELHO', head: 0xe44034, suit: 0x584858, accent: 0xf8b830, iris: 0xb84818, skin: 0xffd0a4, crest: 'horns' },
  { name: 'AZUL', head: 0x3888f0, suit: 0xe0e4f0, accent: 0xf88828, iris: 0x1868c8, skin: 0xffd8b0, crest: 'fin' },
  { name: 'VERDE', head: 0x4cb848, suit: 0xa8683c, accent: 0xf8e060, iris: 0x288028, skin: 0xe8b484, crest: 'sprout' },
  { name: 'AMARELO', head: 0xf8c828, suit: 0x7848c0, accent: 0x38c8d8, iris: 0x7038b0, skin: 0xffdcb8, crest: 'bolt' },
];

/** Quadro do personagem: pés na linha 30, centro em x = 12. */
const W = 24;
const H = 32;
const EYE = 0x201828;
const SHADE = 0x281858;
const GLOW = 0xfff8dc;

export type BomberView = 'down' | 'up' | 'side';
export type BomberPose = 'normal' | 'blink' | 'win' | 'dazed';

/** Tons de uma cor: sombras puxam para o violeta e luzes para o creme, como nas paletas de 16 bits. */
const dark = (c: number) => mix(c, SHADE, 0.36);
const deep = (c: number) => mix(c, SHADE, 0.6);
const light = (c: number) => mix(c, GLOW, 0.5);

/** Volume arredondado em cinco tons, com luz de cima à esquerda e luz rebatida na borda de baixo. */
function volume(c: number): Shader {
  const [l, d, dd] = [light(c), dark(c), deep(c)];
  return (nx, ny) => {
    const s = nx * 0.55 + ny * 0.8;
    const r = Math.hypot(nx, ny);
    if (s > 0.62) return r > 0.93 ? d : dd;
    if (s > 0.3) return d;
    if (Math.hypot(nx + 0.42, ny + 0.52) < 0.2) return 0xffffff;
    return s < -0.5 ? l : c;
  };
}

/** Contorno que escurece a cor vizinha em vez de usar preto puro: o sprite fica nítido e mais suave. */
function softOutline(p: Px): Px {
  const src = p.clone();
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (src.get(x, y) >= 0) continue;
      const c = [src.get(x, y + 1), src.get(x + 1, y), src.get(x - 1, y), src.get(x, y - 1)].find((n) => n >= 0);
      if (c !== undefined) p.set(x, y, mix(c, 0x140c20, 0.84));
    }
  }
  return p;
}

/** Enfeite do capacete. `top` é a linha do topo da cabeça; `sway` balança com o passo. */
function drawCrest(p: Px, pal: BomberPalette, view: BomberView, cx: number, top: number, sway: number): void {
  const a = pal.accent;
  const side = view === 'side';
  switch (pal.crest) {
    case 'fuse': {
      // Pavio curvo com faísca.
      p.rect(cx - 2, top, 4, 2, dark(a)).rect(cx - 2, top, 3, 1, a);
      p.set(cx, top - 1, 0xc8a878).set(cx, top - 2, 0xa88458).set(cx + 1, top - 3, 0xc8a878);
      const x = cx + 2;
      const y = top - 4;
      p.set(x, y, 0xffffff).set(x + 1, y, 0xf8d838).set(x, y - 1, 0xf8d838);
      p.set(x + (sway < 0 ? 1 : 2), y - (sway < 0 ? 1 : 0), 0xf87820).set(x + 1, y + 1, 0xf87820);
      break;
    }
    case 'ninja': {
      // Nó da faixa, com pontas soltas.
      if (view === 'down') p.line(cx + 6, top + 5, cx + 9, top + 3 + sway, a).line(cx + 6, top + 6, cx + 9, top + 7 + sway, dark(a));
      else if (side) p.line(cx - 7, top + 5, cx - 11, top + 4 + sway, a).line(cx - 7, top + 6, cx - 10, top + 8 + sway, dark(a)).line(cx - 7, top + 5, cx - 10, top + 5 + sway, a);
      else p.rect(cx - 1, top + 4, 3, 3, light(a)).line(cx - 1, top + 7, cx - 4, top + 11 + sway, a).line(cx + 1, top + 7, cx + 3, top + 12 - sway, dark(a)).line(cx, top + 7, cx - 3, top + 11 + sway, a);
      break;
    }
    case 'horns':
      for (const s of side ? [0] : [-1, 1]) {
        const x = side ? cx + 1 : cx + s * 5 - (s > 0 ? 1 : 0);
        p.rect(x - 1, top + (side ? -1 : 0), 3, 3, a).rect(x + (side ? 1 : s), top - 2, 2, 2, light(a)).set(x + (side ? 2 : s * 2), top - 3, 0xffffff);
        p.set(x + 1, top + 1, dark(a));
      }
      break;
    case 'fin':
      if (side) {
        for (let i = 0; i < 5; i++) p.rect(cx - 5 + i, top - i + 1, 6 - i, 1, i > 2 ? light(a) : a);
        p.rect(cx - 5, top + 1, 2, 3, dark(a));
      } else {
        p.rect(cx - 1, top - 3, 2, view === 'up' ? 9 : 5, a).rect(cx - 1, top - 3, 1, 4, light(a));
        p.rect(cx + 1, top, 1, view === 'up' ? 6 : 2, dark(a));
      }
      break;
    case 'sprout': {
      const leaf = 0x90e058;
      p.rect(cx, top - 2, 1, 3, 0x387830);
      p.ellipse(cx - 2.5, top - 3 + sway * 0.5, 2.6, 1.5, leaf).ellipse(cx + 3.5, top - 3 - sway * 0.5, 2.6, 1.5, 0x58b840);
      p.set(cx - 3, top - 3, 0xd8f8a0).set(cx + 3, top - 3, 0xb0e880);
      break;
    }
    case 'bolt':
      // Duas antenas em raio.
      for (const s of side ? [1] : [-1, 1]) {
        const x = cx + (side ? -1 : s * 3);
        p.line(x, top, x + s, top - 2, a).line(x + s, top - 2, x + s * 3, top - 2, a).line(x + s * 3, top - 2, x + s * 3, top - 4, light(a));
      }
      break;
  }
}

function drawEyes(p: Px, pal: BomberPalette, xs: number[], y: number, pose: BomberPose): void {
  for (const x of xs) {
    if (pose === 'blink') p.rect(x, y + 3, 2, 1, EYE);
    else if (pose === 'win') p.set(x - 1, y + 3, EYE).rect(x, y + 2, 2, 1, EYE).set(x + 2, y + 3, EYE);
    else if (pose === 'dazed') p.set(x - 1, y + 1, EYE).set(x + 1, y + 1, EYE).set(x, y + 2, EYE).set(x - 1, y + 3, EYE).set(x + 1, y + 3, EYE);
    else p.rect(x, y, 2, 5, EYE).rect(x, y + 3, 2, 1, pal.iris).set(x, y + 4, light(pal.iris)).rect(x, y, 1, 2, 0xffffff);
  }
}

function drawFace(p: Px, pal: BomberPalette, view: BomberView, hy: number, pose: BomberPose): void {
  const { skin } = pal;
  const blush = mix(skin, 0xf05050, 0.42);
  const y = Math.floor(hy) - 2;
  const side = view === 'side';
  const x = side ? 12 : 6;
  const w = side ? 7 : 12;
  // Borda do capacete, abertura do rosto e sombra da aba.
  p.round(x - 1, y - 1, w + (side ? 1 : 2), 9, dark(pal.head));
  p.round(x, y, w, 7, skin);
  p.rect(x + 1, y, w - 2, 1, mix(skin, 0x903848, 0.36));
  p.rect(x + 1, y + 6, w - 2, 1, mix(skin, 0xc86848, 0.4));
  drawEyes(p, pal, side ? [15] : [8, 14], y + 1, pose);
  if (side) p.rect(12, y + 5, 2, 1, blush);
  else p.rect(6, y + 5, 2, 1, blush).rect(16, y + 5, 2, 1, blush);
  if (pose === 'win') p.rect(side ? 16 : 11, y + 4, 2, 2, 0xb03048).rect(side ? 16 : 11, y + 5, 2, 1, 0xf88890);
  else if (pose === 'dazed') p.rect(side ? 16 : 11, y + 5, 2, 1, 0xb03048);
  else if (!side) p.rect(11, y + 5, 2, 1, mix(skin, 0x902838, 0.5));
}

/** Desenha um quadro (24x32). A visão lateral olha para a direita. `step`: 0 parado, 1 e 2 passos. */
export function drawBomber(pal: BomberPalette, view: BomberView, step: number, pose: BomberPose = 'normal', seated = false): Px {
  const p = new Px(W, H);
  const bob = step === 0 ? 0 : -1;
  const sway = step === 1 ? -1 : step === 2 ? 1 : 0;
  const side = view === 'side';
  const boot = volume(pal.accent);

  if (!seated) {
    if (side) {
      const f = sway * 2.5;
      p.ellipse(11 + f, 28.4 - (step === 1 ? 1 : 0), 3, 1.9, dark(pal.accent));
      p.ellipse(12.5 - f, 28.6 - (step === 2 ? 1 : 0), 3.2, 2, boot);
    } else {
      p.ellipse(8.6, 28.6 - (step === 1 ? 2 : 0), 2.9, 2, boot);
      p.ellipse(15.4, 28.6 - (step === 2 ? 2 : 0), 2.9, 2, boot);
    }
  }

  // Ponta do cachecol esvoaçando atrás do corpo.
  const neck = 21 + bob;
  if (side) p.rect(3, neck + sway, 5, 2, pal.accent).rect(2, neck + 1 + sway, 4, 2, dark(pal.accent));

  // Macacão, com cinto e fivela.
  const by = 24 + bob;
  p.ellipse(12, by, side ? 4.2 : 5, 3.8, volume(pal.suit));
  p.rect(side ? 8 : 7, by + 1, side ? 8 : 10, 1, deep(pal.suit));
  if (view === 'down') p.rect(11, by, 2, 2, 0xf8d848).set(11, by, GLOW);
  else if (side) p.rect(14, by + 1, 2, 1, 0xf8d848);

  // Braços e luvas.
  const glove = volume(mix(pal.accent, 0xffffff, 0.12));
  if (pose === 'win') {
    // Braços erguidos: desenhados por último, à frente do capacete.
  } else if (side) {
    p.ellipse(12.5 + sway * 2.5, by + 0.5, 2.1, 2.1, glove);
  } else {
    p.ellipse(6.4, by + (step === 1 ? 1 : step === 2 ? -1 : 0), 2.1, 2.2, glove);
    p.ellipse(17.6, by + (step === 2 ? 1 : step === 1 ? -1 : 0), 2.1, 2.2, glove);
  }

  // Cachecol.
  p.rect(side ? 8 : 7, neck, side ? 8 : 10, 2, pal.accent).rect(side ? 8 : 7, neck + 1, side ? 8 : 10, 1, dark(pal.accent));

  // Capacete.
  const hy = 14 + bob;
  const top = 7 + bob;
  if (pal.crest === 'ninja' && view !== 'up') drawCrest(p, pal, view, 12, top, sway);
  p.ellipse(12, hy, 8.2, 7.2, volume(pal.head));
  if (view !== 'up') drawFace(p, pal, view, hy, pose);
  else {
    // Costura e placa na nuca.
    p.rect(11, hy + 1, 2, 4, dark(pal.head)).rect(9, hy + 5, 6, 1, deep(pal.head));
  }
  if (pal.crest === 'ninja') {
    p.rect(side ? 5 : 4, hy - 4, side ? 14 : 16, 2, pal.accent).rect(side ? 5 : 4, hy - 3, side ? 14 : 16, 1, dark(pal.accent));
    if (view === 'down') p.rect(10, hy - 5, 4, 3, 0xd8dce8).rect(10, hy - 3, 4, 1, 0x9094a8);
    if (view === 'up') drawCrest(p, pal, view, 12, top, sway);
  } else {
    drawCrest(p, pal, view, 12, top, sway);
    // Botão lateral do capacete.
    if (side) p.ellipse(8.5, hy + 1, 1.8, 1.8, volume(pal.accent));
  }
  if (pose === 'win') {
    for (const s of [-1, 1]) {
      const x = s < 0 ? 4 : 18;
      p.rect(x, by - 6, 2, 5, pal.suit).rect(x + (s < 0 ? 0 : 1), by - 6, 1, 5, dark(pal.suit));
      p.ellipse(12 + s * 8.2, by - 8 - (s === sway ? 1 : 0), 2.4, 2.4, glove);
    }
  }
  return softOutline(p);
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
  /** Piscada, parado: frente e lado. */
  blink: { down: 19, side: 20 },
};

/** Quantidade de quadros acima. Folhas maiores trazem em seguida a animação de morte. */
export const BOMBER_FRAME_COUNT = 21;

/** Distância do centro da bola (quadros `roll`) até a base do quadro. */
export const ROLL_CENTER = 9;

/** Bola encolhida em quatro ângulos: rosto, luvas, botas e enfeite giram em volta do capacete. */
function drawRoll(pal: BomberPalette, i: number): Px {
  const p = new Px(W, H);
  const cy = H - ROLL_CENTER;
  const a = (i / 4) * Math.PI * 2;
  const at = (offset: number, r: number) => ({ x: 12 + Math.cos(a + offset) * r, y: cy + Math.sin(a + offset) * r });
  const spot = (offset: number, r: number, size: number, c: number | Shader) => {
    const q = at(offset, r);
    p.ellipse(q.x, q.y, size, size, c);
  };
  spot(-Math.PI * 0.55, 7.6, 1.7, light(pal.accent));
  p.ellipse(12, cy, 7.4, 7.4, volume(pal.head));
  spot(Math.PI * 0.78, 4.2, 3.2, volume(pal.suit));
  spot(0, 3, 3.6, dark(pal.head));
  spot(0, 3, 3, pal.skin);
  for (const o of [-0.4, 0.4]) {
    const e = at(o, 3.8);
    p.rect(Math.round(e.x) - 1, Math.round(e.y) - 1, 1, 2, EYE);
  }
  for (const o of [0.5, 0.98]) spot(Math.PI * o, 6, 2, volume(pal.accent));
  return softOutline(p);
}

export function bomberSheet(pal: BomberPalette): Px[] {
  const views: BomberView[] = ['down', 'up', 'side'];
  return [
    ...views.flatMap((v) => [0, 1, 2].map((s) => drawBomber(pal, v, s))),
    drawBomber(pal, 'down', 0, 'win'),
    drawBomber(pal, 'down', 1, 'win'),
    drawBomber(pal, 'down', 0, 'dazed'),
    ...views.map((v) => drawBomber(pal, v, 0, 'normal', true)),
    ...[0, 1, 2, 3].map((i) => drawRoll(pal, i)),
    drawBomber(pal, 'down', 0, 'blink'),
    drawBomber(pal, 'side', 0, 'blink'),
  ];
}

/** Ícone de cabeça usado no HUD e nos menus: o próprio capacete do personagem, recortado. */
export function headIcon(pal: BomberPalette, dead = false): Px {
  const src = drawBomber(pal, 'down', 0, dead ? 'dazed' : 'normal');
  const p = new Px(20, 18);
  for (let y = 0; y < 18; y++) for (let x = 0; x < 20; x++) p.set(x, y, src.get(x + 2, y + 3));
  return dead ? grayscale(p) : p;
}

/** Tons de cinza escurecidos, para o ícone de quem já saiu do round. */
export function grayscale(p: Px): Px {
  return p.map((c) => {
    const g = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
    const v = Math.round(g * 0.7);
    return (v << 16) | (v << 8) | Math.min(255, v + 10);
  });
}

export function shadowPx(): Px {
  const p = new Px(16, 6);
  p.ellipse(8, 3, 7.5, 2.7, 0x101018);
  return p;
}
