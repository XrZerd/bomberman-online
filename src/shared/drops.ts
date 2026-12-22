import { GameRules } from './config';
import { floorAt } from './floor';
import { bombAt, cellOf, flameAt, idx, isBreaking, itemAt } from './grid';
import { shuffle } from './rng';
import { initialStats } from './stats';
import { DIRS, DIR_VEC, Floor, GameState, Player, Tile } from './types';

/** Células alcançáveis pelos sobreviventes, contando que blocos comuns podem ser quebrados. */
function reachable(state: GameState, deadId: number): Set<number> {
  const seen = new Set<number>();
  const queue: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= state.width || y >= state.height) return;
    const k = idx(state, x, y);
    const t = state.tiles[k];
    if (seen.has(k) || t === Tile.Wall || t === Tile.Bumper) return;
    seen.add(k);
    queue.push(k);
  };
  for (const p of state.players) {
    if (p.id === deadId || !p.alive || p.dyingTimer > 0) continue;
    const c = cellOf(p);
    visit(c.x, c.y);
  }
  while (queue.length > 0) {
    const k = queue.pop()!;
    for (const d of DIRS) visit((k % state.width) + DIR_VEC[d].x, Math.floor(k / state.width) + DIR_VEC[d].y);
  }
  return seen;
}

/**
 * Morte: cada power-up que o jogador acumulou volta para a arena como um item próprio, em células
 * livres sorteadas, e os atributos dele voltam ao inicial.
 */
export function scatterPowerUps(state: GameState, player: Player, rules: GameRules): void {
  const lost = player.collected;
  player.collected = [];
  player.stats = initialStats(rules);
  player.disease = null;
  player.diseaseTimer = 0;
  if (lost.length === 0) return;
  const free: number[] = [];
  for (const k of reachable(state, player.id)) {
    const x = k % state.width;
    const y = Math.floor(k / state.width);
    if (state.tiles[k] !== Tile.Floor || isBreaking(state, x, y) || bombAt(state, x, y) || itemAt(state, x, y) || flameAt(state, x, y)) continue;
    const f = floorAt(state, x, y);
    if (f === Floor.Warp || f === Floor.Tunnel) continue;
    if (state.players.some((p) => p.id !== player.id && p.alive && Math.floor(p.x) === x && Math.floor(p.y) === y)) continue;
    free.push(k);
  }
  free.sort((a, b) => a - b);
  shuffle(state, free);
  for (const type of lost) {
    const k = free.pop();
    // Arena lotada: uma célula nunca recebe dois itens.
    if (k === undefined) break;
    const x = k % state.width;
    const y = Math.floor(k / state.width);
    state.items.push({ id: state.nextId++, x, y, type, protect: rules.scatterProtect });
    state.events.push({ type: 'itemScattered', fromX: player.x, fromY: player.y, x, y, item: type });
  }
}
