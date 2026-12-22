/**
 * Pequena "tela de pixels" usada para desenhar todos os sprites do jogo em código.
 * Cores no formato 0xRRGGBB; -1 = transparente. Os desenhos são originais do projeto.
 */
export type Shader = (nx: number, ny: number, x: number, y: number) => number;

export const OUTLINE = 0x181018;

export class Px {
  readonly buf: Int32Array;

  constructor(readonly w: number, readonly h: number) {
    this.buf = new Int32Array(w * h).fill(-1);
  }

  set(x: number, y: number, c: number): this {
    x = Math.floor(x);
    y = Math.floor(y);
    if (c < 0 || x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.buf[y * this.w + x] = c;
    return this;
  }

  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    return this.buf[y * this.w + x];
  }

  clear(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.buf[y * this.w + x] = -1;
  }

  rect(x: number, y: number, w: number, h: number, c: number): this {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
    return this;
  }

  /** Preenche uma elipse; `shade` pode escolher a cor pela posição normalizada (-1..1). */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: number | Shader): this {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.set(x, y, typeof c === 'number' ? c : c(nx, ny, x, y));
      }
    }
    return this;
  }

  /** Retângulo de cantos arredondados (corta 1 pixel em cada canto). */
  round(x: number, y: number, w: number, h: number, c: number): this {
    this.rect(x + 1, y, w - 2, h, c);
    this.rect(x, y + 1, w, h - 2, c);
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, c: number): this {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) this.set(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), c);
    return this;
  }

  /** Contorno de 1 pixel ao redor de tudo que estiver desenhado. */
  outline(c = OUTLINE, diagonal = false): this {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y) !== -1) continue;
        const n =
          this.get(x - 1, y) >= 0 || this.get(x + 1, y) >= 0 || this.get(x, y - 1) >= 0 || this.get(x, y + 1) >= 0 ||
          (diagonal && (this.get(x - 1, y - 1) >= 0 || this.get(x + 1, y - 1) >= 0 || this.get(x - 1, y + 1) >= 0 || this.get(x + 1, y + 1) >= 0));
        if (n) add.push(y * this.w + x);
      }
    }
    for (const i of add) this.buf[i] = c;
    return this;
  }

  blit(src: Px, dx: number, dy: number): this {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) this.set(dx + x, dy + y, src.get(x, y));
    return this;
  }

  map(fn: (c: number, x: number, y: number) => number): this {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        if (c >= 0) this.buf[y * this.w + x] = fn(c, x, y);
      }
    }
    return this;
  }

  /** Copia um retângulo para uma nova tela. */
  crop(x: number, y: number, w: number, h: number): Px {
    const p = new Px(w, h);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) p.set(xx, yy, this.get(x + xx, y + yy));
    return p;
  }

  clone(): Px {
    const p = new Px(this.w, this.h);
    p.buf.set(this.buf);
    return p;
  }

  scaled(f: number): Px {
    const p = new Px(this.w * f, this.h * f);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) p.buf[y * p.w + x] = this.get(Math.floor(x / f), Math.floor(y / f));
    return p;
  }

  toCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    for (let i = 0; i < this.buf.length; i++) {
      const c = this.buf[i];
      if (c < 0) continue;
      img.data[i * 4] = (c >> 16) & 255;
      img.data[i * 4 + 1] = (c >> 8) & 255;
      img.data[i * 4 + 2] = c & 255;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }
}

/** Hash determinístico 0..1 para texturas "aleatórias" estáveis. */
export function hash(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function mix(a: number, b: number, t: number): number {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

/** Registra uma lista de quadros como uma textura com frames numerados (0..n-1). */
export function addFrames(textures: Phaser.Textures.TextureManager, key: string, frames: Px[]): void {
  if (textures.exists(key)) textures.remove(key);
  const fw = frames[0].w;
  const fh = frames[0].h;
  const sheet = new Px(fw * frames.length, fh);
  frames.forEach((f, i) => sheet.blit(f, i * fw, 0));
  const tex = textures.addCanvas(key, sheet.toCanvas())!;
  frames.forEach((_, i) => tex.add(i, 0, i * fw, 0, fw, fh));
}

export function addImage(textures: Phaser.Textures.TextureManager, key: string, px: Px): void {
  if (textures.exists(key)) textures.remove(key);
  textures.addCanvas(key, px.toCanvas());
}
