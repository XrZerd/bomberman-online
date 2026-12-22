import { DEFAULT_RULES } from '../config';
import { computeBlast } from '../explosion';
import { Bomb, DIRS, DIR_VEC, Floor, GameState } from '../types';

/** Tempo considerado para bombas remotas de outros jogadores (podem explodir a qualquer momento). */
const REMOTE_ASSUMED = 1;
/** A própria bomba remota só explode quando o dono quiser: há tempo de sobra para sair da área. */
const REMOTE_OWN = 3;

/**
 * Mapa de perigo: para cada célula, em quantos segundos ela será atingida por fogo.
 * Infinity = segura; 0 = chama ativa. Considera reações em cadeia.
 * `controllerId`: jogador que faz a pergunta, dono das próprias bombas remotas.
 * `ignoreForeignRemote`: arrisca atravessar a área de bombas remotas alheias, que podem nunca explodir.
 */
export function computeDanger(state: GameState, extraBombs: Bomb[] = [], controllerId = -1, ignoreForeignRemote = false): Float32Array {
  const danger = new Float32Array(state.width * state.height).fill(Infinity);
  for (const f of state.flames) danger[f.y * state.width + f.x] = 0;
  for (const b of state.breaking) danger[b.y * state.width + b.x] = 0;

  const bombs = [
    ...state.bombs.filter((b) => !b.flight && !(ignoreForeignRemote && b.remote && b.owner !== controllerId)),
    ...extraBombs,
  ];
  const time = new Map<Bomb, number>();
  for (const b of bombs) time.set(b, b.remote ? (b.owner === controllerId ? REMOTE_OWN : REMOTE_ASSUMED) : b.timer);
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
  spreadAlongFuses(state, danger);
  return danger;
}

/** Todas as células atingidas se `first` explodir agora, incluindo a cadeia e a trincheira. */
export function chainCells(state: GameState, first: Bomb): Set<number> {
  const cells = new Set<number>();
  const done = new Set<number>([first.id]);
  const queue = [first];
  let fuse = false;
  while (queue.length > 0) {
    const b = queue.pop()!;
    const blast = computeBlast(state, b.x, b.y, b.fire, b.pierce);
    for (const c of blast.cells) {
      const k = c.y * state.width + c.x;
      cells.add(k);
      fuse ||= state.floor[k] === Floor.Fuse;
    }
    for (const id of blast.bombIds) {
      const other = state.bombs.find((o) => o.id === id);
      if (!other || done.has(id)) continue;
      done.add(id);
      queue.push(other);
    }
  }
  if (fuse) state.floor.forEach((f, i) => f === Floor.Fuse && cells.add(i));
  return cells;
}

/** Trincheira: fogo que chega a um trecho corre pelo anel; o perigo se propaga com o atraso do pavio. */
function spreadAlongFuses(state: GameState, danger: Float32Array): void {
  if (!state.floor.includes(Floor.Fuse)) return;
  const step = DEFAULT_RULES.fuseStep;
  const cooling = new Set(state.fuses.filter((f) => f.next < 0).map((f) => f.i));
  const queue: number[] = [];
  state.floor.forEach((f, i) => {
    if (f === Floor.Fuse && danger[i] !== Infinity && !cooling.has(i)) queue.push(i);
  });
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi];
    const x = i % state.width;
    const y = Math.floor(i / state.width);
    for (const d of DIRS) {
      const nx = x + DIR_VEC[d].x;
      const ny = y + DIR_VEC[d].y;
      const ni = ny * state.width + nx;
      if (state.floor[ni] !== Floor.Fuse || cooling.has(ni)) continue;
      const t = danger[i] + step;
      if (t < danger[ni]) {
        danger[ni] = t;
        queue.push(ni);
      }
    }
  }
}
