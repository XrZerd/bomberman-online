import { Px } from '../pixel';

/** Lê uma imagem servida pelo Vite como pixels. `key` é a cor de fundo tratada como transparente. */
export async function loadSheet(url: string, key = -1): Promise<Px> {
  const res = await fetch(url);
  // Para arquivo ausente o Vite devolve o index.html com status 200, por isso o tipo também é conferido.
  if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw new Error(`imagem não encontrada: ${url}`);
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  const { data } = ctx.getImageData(0, 0, bmp.width, bmp.height);
  const p = new Px(bmp.width, bmp.height);
  for (let i = 0; i < p.buf.length; i++) {
    const c = (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2];
    if (data[i * 4 + 3] >= 128 && c !== key) p.buf[i] = c;
  }
  return p;
}

/** Troca exata de cores (paleta). */
export function recolor(p: Px, table: Map<number, number>): Px {
  return p.clone().map((c) => table.get(c) ?? c);
}

/** Recentraliza o desenho do quadro em (cx, cy). */
export function centered(src: Px, w: number, h: number, cx: number, cy: number): Px {
  let [x0, y0, x1, y1] = [src.w, src.h, -1, -1];
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      if (src.get(x, y) < 0) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return new Px(w, h).blit(src, Math.round(cx - (x0 + x1 + 1) / 2), Math.round(cy - (y0 + y1 + 1) / 2));
}
