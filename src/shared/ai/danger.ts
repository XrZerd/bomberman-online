import { computeBlast } from '../explosion';
import { Bomb, GameState } from '../types';

/** Tempo considerado para bombas remotas (podem ser detonadas a qualquer momento). */
const REMOTE_ASSUMED = 0.4;

/**
 * Mapa de perigo: para cada célula, em quantos segundos ela será atingida por fogo.
 * Infinity = segura; 0 = chama ativa. Considera reações em cadeia.
 */
export function computeDanger(state: GameState, extraBombs: Bomb[] = []): Float32Array {
  const danger = new Float32Array(state.width * state.height).fill(Infinity);
  for (const f of state.flames) danger[f.y * state.width + f.x] = 0;
  for (const b of state.breaking) danger[b.y * state.width + b.x] = 0;

  const bombs = [...state.bombs.filter((b) => !b.flight), ...extraBombs];
  const time = new Map<Bomb, number>();
  for (const b of bombs) time.set(b, b.remote ? Math.min(b.timer, REMOTE_ASSUMED) : b.timer);
  const blasts = new Map(bombs.map((b) => [b, computeBlast(state, b.x, b.y, b.fire, b.pierce)]));

  // Propaga os tempos de detonação pela cadeia até estabilizar.
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 64) {
    changed = false;
    for (const b of bombs) {
      const tb = time.get(b)!;
      for (const c of blasts.get(b)!.cells) {
        for (const o of bombs) {
          if (o !== b && o.x === c.x && o.y === c.y && time.get(o)! > tb) {
            time.set(o, tb);
            changed = true;
          }
        }
      }
    }
  }
  for (const b of bombs) {
    const tb = time.get(b)!;
    for (const c of blasts.get(b)!.cells) {
      const k = c.y * state.width + c.x;
      if (tb < danger[k]) danger[k] = tb;
    }
  }
  return danger;
}
