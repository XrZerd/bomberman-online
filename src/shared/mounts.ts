import { placeBomb, placeLine, throwBomb } from './bombs';
import { DT, GameRules } from './config';
import { floorAt } from './floor';
import { bombAt, cellOf, idx, isBreaking, isSolid, itemAt, tileAt } from './grid';
import { isAirborne } from './motion';
import { canPlaceBombs } from './stats';
import { DIR_VEC, Dir, Floor, GameState, Player, Tile } from './types';

/**
 * Habilidades das montarias. As mecânicas seguem as cinco montarias de Super Bomberman 3
 * (investida, chute alto de bomba, linha de bombas, pulo e empurrão de bloco);
 * os animais, nomes e desenhos são próprios do projeto.
 */

/** Destino do pulo: até uma célula de obstáculo. Sem espaço para pousar, pula no lugar. */
export function hopTarget(state: GameState, p: Player, dir: Dir): { x: number; y: number } {
  const c = cellOf(p);
  const v = DIR_VEC[dir];
  const canLand = (x: number, y: number) =>
    x > 0 && y > 0 && x < state.width - 1 && y < state.height - 1 && !isSolid(state, x, y) && !bombAt(state, x, y);
  for (const n of [2, 1]) {
    const x = c.x + v.x * n;
    const y = c.y + v.y * n;
    if (canLand(x, y)) return { x, y };
  }
  return c;
}

function pushTargetFree(state: GameState, x: number, y: number): boolean {
  if (tileAt(state, x, y) !== Tile.Floor || isBreaking(state, x, y) || bombAt(state, x, y) || itemAt(state, x, y)) return false;
  const f = floorAt(state, x, y);
  if (f === Floor.Warp || f === Floor.Tunnel) return false;
  return !state.players.some((p) => p.alive && !isAirborne(p) && Math.abs(p.x - x - 0.5) < 0.9 && Math.abs(p.y - y - 0.5) < 0.9);
}

/** O bloco à frente pode ser empurrado nesta direção? */
export function canPush(state: GameState, p: Player, dir: Dir): boolean {
  const c = cellOf(p);
  const v = DIR_VEC[dir];
  const x = c.x + v.x;
  const y = c.y + v.y;
  return tileAt(state, x, y) === Tile.Block && !isBreaking(state, x, y) &&
    !state.pushed.some((b) => b.x === x && b.y === y) && pushTargetFree(state, x + v.x, y + v.y);
}

/** Usa a habilidade da montaria. Retorna false se não houve efeito. */
export function useMount(state: GameState, p: Player, dir: Dir, rules: GameRules): boolean {
  if (!p.mount || isAirborne(p)) return false;
  const c = cellOf(p);
  const v = DIR_VEC[dir];
  p.facing = dir;
  let used = false;
  switch (p.mount) {
    case 'dash':
      // Um segundo toque interrompe a corrida.
      p.motion = p.motion ? null : { kind: 'dash', dir, t: 0 };
      used = p.motion !== null;
      break;
    case 'hop': {
      const to = hopTarget(state, p, dir);
      p.motion = { kind: 'hop', from: { x: p.x, y: p.y }, to: { x: to.x + 0.5, y: to.y + 0.5 }, t: 0, dur: rules.hopTime };
      used = true;
      break;
    }
    case 'punt': {
      const bomb = bombAt(state, c.x + v.x, c.y + v.y);
      if (bomb) {
        throwBomb(state, bomb, dir, rules, rules.puntDistance);
        used = true;
      }
      break;
    }
    case 'line':
      if (canPlaceBombs(p)) {
        const first = placeBomb(state, p, c.x, c.y, rules) !== null;
        used = placeLine(state, p, c.x, c.y, dir, rules) > 0 || first;
      }
      break;
    case 'push':
      if (canPush(state, p, dir)) {
        state.pushed.push({ x: c.x + v.x, y: c.y + v.y, dir, progress: 0 });
        used = true;
      }
      break;
  }
  if (used) state.events.push({ type: 'mountUsed', player: p.id, mount: p.mount });
  return used;
}

/** Blocos empurrados deslizam até encontrar um obstáculo, levando o item escondido junto. */
export function updatePushed(state: GameState, rules: GameRules): void {
  state.pushed = state.pushed.filter((b) => {
    const v = DIR_VEC[b.dir];
    const nx = b.x + v.x;
    const ny = b.y + v.y;
    if (tileAt(state, b.x, b.y) !== Tile.Block || isBreaking(state, b.x, b.y) || !pushTargetFree(state, nx, ny)) return false;
    b.progress += rules.pushSpeed * DT;
    if (b.progress < 1) return true;
    b.progress = 0;
    const from = idx(state, b.x, b.y);
    const to = idx(state, nx, ny);
    state.tiles[from] = Tile.Floor;
    state.tiles[to] = Tile.Block;
    state.hidden[to] = state.hidden[from];
    state.hidden[from] = null;
    b.x = nx;
    b.y = ny;
    return true;
  });
}
