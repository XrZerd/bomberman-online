import { GameRules } from './config';
import { tunnelExit, wrapPosition } from './floor';
import { bombAt, cellOf, isSolid } from './grid';
import { getStage } from './stages';
import { DIR_VEC, Dir, GameState, Player } from './types';

/**
 * Movimento alinhado à grade com correção de quina.
 * O jogador anda em "trilhos" (linhas/colunas de células). Se estiver deslocado do centro
 * do trilho, a correção perpendicular acontece primeiro; se o caminho à frente estiver
 * bloqueado mas o trilho vizinho estiver livre e o jogador estiver perto dele, ele desliza
 * para o vizinho (evita ficar preso nas quinas).
 */

export interface MoveResult {
  /** Bomba que bloqueou o movimento (para o chute). */
  blockedByBomb: { x: number; y: number } | null;
  moved: boolean;
}

/** Célula atravessável pelo jogador (bombas só bloqueiam se ele não estiver sobre elas). */
export function walkableFor(state: GameState, player: Player, x: number, y: number): boolean {
  // Fora da arena só passa por túnel: vale a célula do outro lado.
  const exit = tunnelExit(state, x, y);
  if (exit) return walkableFor(state, player, exit.x, exit.y);
  if (isSolid(state, x, y)) return false;
  if (getStage(state.stageId).solidPlayers) {
    const mine = cellOf(player);
    const blocked = state.players.some((o) => {
      if (o.id === player.id || !o.alive || o.dyingTimer > 0) return false;
      const c = cellOf(o);
      return c.x === x && c.y === y && !(mine.x === x && mine.y === y);
    });
    if (blocked) return false;
  }
  const bomb = bombAt(state, x, y);
  if (bomb && !bomb.passable.includes(player.id)) return false;
  return true;
}

function approach(value: number, target: number, step: number): number {
  if (value < target) return Math.min(target, value + step);
  return Math.max(target, value - step);
}

export function movePlayer(state: GameState, player: Player, dir: Dir, distance: number, rules: GameRules): MoveResult {
  const v = DIR_VEC[dir];
  const horizontal = v.x !== 0;
  const sign = horizontal ? v.x : v.y;
  let main = horizontal ? player.x : player.y;
  let perp = horizontal ? player.y : player.x;
  const lane = Math.floor(perp);
  const cellMain = Math.floor(main);
  const cellAt = (laneIdx: number, mainIdx: number) =>
    horizontal ? { x: mainIdx, y: laneIdx } : { x: laneIdx, y: mainIdx };
  const free = (laneIdx: number, mainIdx: number) => {
    const c = cellAt(laneIdx, mainIdx);
    return walkableFor(state, player, c.x, c.y);
  };
  const startMain = main;
  const startPerp = perp;
  let blockedByBomb: { x: number; y: number } | null = null;

  const off = perp - (lane + 0.5);
  const aheadFree = free(lane, cellMain + sign);
  const mainCenter = cellMain + 0.5;
  const beforeCenter = sign > 0 ? main < mainCenter - 1e-6 : main > mainCenter + 1e-6;

  let remaining = distance;
  if (Math.abs(off) > 1e-6) {
    let targetLane = lane;
    if (!aheadFree) {
      const alt = lane + Math.sign(off);
      if (Math.abs(off) >= 0.5 - rules.cornerAssist && free(alt, cellMain) && free(alt, cellMain + sign)) {
        targetLane = alt;
      }
    }
    if (targetLane === lane && !aheadFree && !beforeCenter) {
      // Totalmente bloqueado: não corrige o trilho para não "puxar" o jogador sem propósito.
      remaining = 0;
    } else {
      const target = targetLane + 0.5;
      const step = Math.min(remaining, Math.abs(target - perp));
      perp = approach(perp, target, step);
      remaining -= step;
    }
  }

  if (remaining > 0 && Math.abs(perp - (Math.floor(perp) + 0.5)) < 1e-6) {
    const curLane = Math.floor(perp);
    if (free(curLane, cellMain + sign)) {
      main += sign * remaining;
      // Não deixa atravessar uma segunda célula inteira num único passo.
      const nextCell = Math.floor(main);
      if (nextCell !== cellMain && nextCell !== cellMain + sign) main = cellMain + sign + 0.5;
      if (Math.floor(main) === cellMain + sign && !free(curLane, cellMain + 2 * sign)) {
        main = sign > 0 ? Math.min(main, cellMain + sign + 0.5) : Math.max(main, cellMain + sign + 0.5);
      }
    } else {
      main = approach(main, mainCenter, remaining);
      const c = cellAt(curLane, cellMain + sign);
      if (bombAt(state, c.x, c.y)) blockedByBomb = c;
    }
  }

  if (horizontal) {
    player.x = main;
    player.y = perp;
  } else {
    player.y = main;
    player.x = perp;
  }
  wrapPosition(state, player);
  return { blockedByBomb, moved: main !== startMain || perp !== startPerp };
}
