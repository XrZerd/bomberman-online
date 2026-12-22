import { DT, GameRules } from './config';
import { bombAt, cellOf, inBounds, isSolid, itemAt } from './grid';
import { tunnelDuration } from './motion';
import { randomInt } from './rng';
import { BELT_DIR, DIR_BIT, DIRS, DIR_VEC, Dir, Floor, GameState, OPPOSITE, Player, Tile } from './types';

/** Mecânicas de piso das fases: túneis, teletransporte, esteiras e trincheira-pavio. */

export function floorAt(state: GameState, x: number, y: number): Floor {
  if (!inBounds(state, x, y)) return Floor.Plain;
  return state.floor[y * state.width + x] ?? Floor.Plain;
}

/**
 * Célula do outro lado de um túnel: se (x, y) está fora da arena e a célula correspondente
 * do lado oposto é um túnel, devolve essa célula; senão, null.
 */
export function tunnelExit(state: GameState, x: number, y: number): { x: number; y: number } | null {
  if (inBounds(state, x, y)) return null;
  const wx = (x + state.width) % state.width;
  const wy = (y + state.height) % state.height;
  return floorAt(state, wx, wy) === Floor.Tunnel ? { x: wx, y: wy } : null;
}

/** Recoloca dentro da arena quem saiu por um túnel. */
export function wrapPosition(state: GameState, p: { x: number; y: number }): void {
  if (p.x < 0) p.x += state.width;
  else if (p.x >= state.width) p.x -= state.width;
  if (p.y < 0) p.y += state.height;
  else if (p.y >= state.height) p.y -= state.height;
}

/** Direção da esteira sob o jogador, se houver. */
export function beltUnder(state: GameState, p: { x: number; y: number }): Dir | null {
  const c = cellOf(p);
  return BELT_DIR[floorAt(state, c.x, c.y)] ?? null;
}

/** O jogador está sobre um buraco pronto para ser usado? */
export function atWarp(state: GameState, player: Player): boolean {
  const c = cellOf(player);
  const here = c.y * state.width + c.x;
  return state.floor[here] === Floor.Warp && player.warpLock !== here &&
    Math.abs(player.x - (c.x + 0.5)) <= 0.2 && Math.abs(player.y - (c.y + 0.5)) <= 0.2;
}

/** Outros buracos por onde dá para sair agora. */
export function openWarps(state: GameState, except: number): number[] {
  const out: number[] = [];
  state.floor.forEach((f, i) => {
    if (f !== Floor.Warp || i === except) return;
    const x = i % state.width;
    const y = Math.floor(i / state.width);
    if (!isSolid(state, x, y) && !bombAt(state, x, y)) out.push(i);
  });
  return out;
}

/**
 * Túnel de gelo: quem chega ao centro de um buraco escorrega por baixo do gelo até outro buraco
 * livre, sorteado (como na fase de referência). A saída só volta a funcionar depois que ele sair dela.
 */
export function applyWarp(state: GameState, player: Player, rules: GameRules): void {
  const c = cellOf(player);
  const here = c.y * state.width + c.x;
  if (player.warpLock !== -1 && player.warpLock !== here) player.warpLock = -1;
  if (!atWarp(state, player)) return;
  const options = openWarps(state, here);
  if (options.length === 0) return;
  const target = options[randomInt(state, options.length)];
  const from = { x: c.x + 0.5, y: c.y + 0.5 };
  const to = { x: (target % state.width) + 0.5, y: Math.floor(target / state.width) + 0.5 };
  player.motion = { kind: 'tunnel', from, to, t: 0, dur: tunnelDuration(from, to, rules) };
  player.x = from.x;
  player.y = from.y;
  state.events.push({ type: 'warpEntered', player: player.id, x: c.x, y: c.y });
}

/** Trincheira: o fogo que toca um trecho acende os vizinhos, célula a célula. */
export function updateFuses(state: GameState, rules: GameRules): void {
  const lit = new Set(state.fuses.map((f) => f.i));
  const light = (i: number) => {
    if (lit.has(i)) return;
    lit.add(i);
    state.fuses.push({ i, next: rules.fuseStep, cooldown: rules.fuseCooldown });
  };
  for (const f of state.flames) {
    const i = f.y * state.width + f.x;
    if (state.floor[i] === Floor.Fuse && !lit.has(i)) {
      if (state.fuses.length === 0) state.events.push({ type: 'fuseLit', x: f.x, y: f.y });
      light(i);
    }
  }
  for (const fc of [...state.fuses]) {
    fc.cooldown -= DT;
    if (fc.next < 0) continue;
    fc.next -= DT;
    if (fc.next > 0) continue;
    fc.next = -1;
    const x = fc.i % state.width;
    const y = Math.floor(fc.i / state.width);
    for (const d of DIRS) {
      const nx = x + DIR_VEC[d].x;
      const ny = y + DIR_VEC[d].y;
      const ni = ny * state.width + nx;
      if (floorAt(state, nx, ny) !== Floor.Fuse || lit.has(ni) || state.tiles[ni] !== Tile.Floor) continue;
      light(ni);
      addFlame(state, nx, ny, DIR_BIT[OPPOSITE[d]], rules);
      addFlame(state, x, y, DIR_BIT[d], rules);
    }
  }
  state.fuses = state.fuses.filter((f) => f.cooldown > 0);
}

function addFlame(state: GameState, x: number, y: number, mask: number, rules: GameRules): void {
  const f = state.flames.find((ff) => ff.x === x && ff.y === y);
  if (f) {
    f.mask |= mask;
    f.timer = Math.max(f.timer, rules.flameTime);
  } else state.flames.push({ x, y, timer: rules.flameTime, mask, center: false });
  // O fogo da trincheira também queima itens no caminho.
  const item = itemAt(state, x, y);
  if (item && item.protect <= 0) {
    state.items.splice(state.items.indexOf(item), 1);
    state.events.push({ type: 'itemBurned', x, y });
  }
}
