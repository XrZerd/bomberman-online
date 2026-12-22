import { activeBombCount } from '../bombs';
import { GameRules } from '../config';
import { computeBlast } from '../explosion';
import { bombAt, cellOf, isSolid } from '../grid';
import { isAirborne } from '../motion';
import { canPush, hopTarget } from '../mounts';
import { canPlaceBombs } from '../stats';
import { Bomb, DIRS, DIR_VEC, Dir, GameState, Player } from '../types';
import { chainCells, computeDanger } from './danger';

/** Decisões táticas dos bots que não dependem da busca de caminho: controle remoto e montarias. */

function enemies(state: GameState, me: Player): Player[] {
  return state.players.filter((p) => p.id !== me.id && p.alive && p.dyingTimer <= 0 && !isAirborne(p));
}

/** Sem alvo na área, a bomba espera até este tempo por um adversário (em ticks). */
const PATIENCE = 120;
const PATIENCE_NEAR = 210;
/** Preso pela própria bomba, sem rota de saída: último recurso, para não travar a partida. */
const PATIENCE_TRAPPED = 240;

/**
 * Controle remoto: decide se vale detonar agora a bomba mais antiga (a que o botão detona).
 * Só detona com o bot fora de toda a reação em cadeia, e nunca espera indefinidamente.
 */
export class RemoteTrigger {
  private age = new Map<number, number>();

  /** Chamado a cada tick, para medir há quanto tempo cada bomba está armada. */
  track(state: GameState, me: Player): void {
    const next = new Map<number, number>();
    for (const b of state.bombs) if (b.owner === me.id && b.remote) next.set(b.id, (this.age.get(b.id) ?? 0) + 1);
    this.age = next;
  }

  shouldDetonate(state: GameState, me: Player, waypoint: number | null): boolean {
    if (!me.stats.remote) return false;
    const bomb = state.bombs.find((b) => b.owner === me.id && b.remote && !b.flight);
    if (!bomb) return false;
    const c = cellOf(me);
    // Com a luva, o mesmo botão arremessaria a bomba sob os pés.
    if (me.stats.glove && bombAt(state, c.x, c.y)) return false;
    const cells = chainCells(state, bomb);
    const age = this.age.get(bomb.id) ?? 0;
    if (cells.has(c.y * state.width + c.x) || (waypoint !== null && cells.has(waypoint))) return waypoint === null && age > PATIENCE_TRAPPED;
    const foes = enemies(state, me).map(cellOf);
    if (foes.some((f) => cells.has(f.y * state.width + f.x))) return true;
    // Abrir caminho não precisa esperar ninguém.
    if (computeBlast(state, bomb.x, bomb.y, bomb.fire, bomb.pierce).blocks.length > 0) return age > 20;
    const near = foes.some((f) => Math.abs(f.x - bomb.x) + Math.abs(f.y - bomb.y) <= bomb.fire + 2);
    return age > (near ? PATIENCE_NEAR : PATIENCE);
  }
}

/** Distância em linha reta até um inimigo na direção `d` (0 = nenhum dentro do alcance). */
function foeAhead(state: GameState, me: Player, d: Dir, reach: number): number {
  const c = cellOf(me);
  const foes = enemies(state, me).map(cellOf);
  for (let i = 1; i <= reach; i++) {
    if (foes.some((f) => f.x === c.x + DIR_VEC[d].x * i && f.y === c.y + DIR_VEC[d].y * i)) return i;
  }
  return 0;
}

/** Célula onde uma investida terminaria, ou null se o caminho passar pelo fogo. */
function dashEnd(state: GameState, me: Player, d: Dir, danger: Float32Array, rules: GameRules): number | null {
  const c = cellOf(me);
  let end: number | null = null;
  for (let i = 1; i < state.width; i++) {
    const x = c.x + DIR_VEC[d].x * i;
    const y = c.y + DIR_VEC[d].y * i;
    if (isSolid(state, x, y) || bombAt(state, x, y)) break;
    const k = y * state.width + x;
    if (danger[k] <= i / rules.dashSpeed + 0.1) return null;
    end = k;
  }
  return end;
}

/** Fuga usando a montaria, quando andar não resolve. */
export function mountEscape(state: GameState, me: Player, danger: Float32Array, rules: GameRules): Dir | null {
  const c = cellOf(me);
  for (const d of DIRS) {
    if (me.mount === 'hop') {
      const t = hopTarget(state, me, d);
      if ((t.x !== c.x || t.y !== c.y) && danger[t.y * state.width + t.x] === Infinity) return d;
    } else if (me.mount === 'dash') {
      const end = dashEnd(state, me, d, danger, rules);
      if (end !== null && danger[end] === Infinity) return d;
    } else if (me.mount === 'punt') {
      if (bombAt(state, c.x + DIR_VEC[d].x, c.y + DIR_VEC[d].y)) return d;
    } else if (me.mount === 'push' && canPush(state, me, d)) return d;
  }
  return null;
}

/** Ataque com a montaria: chutar bomba ou bloco no inimigo, ou cercá-lo com uma linha de bombas. */
export function mountAttack(state: GameState, me: Player, rules: GameRules, canEscape: (danger: Float32Array) => boolean): Dir | null {
  const c = cellOf(me);
  for (const d of DIRS) {
    const v = DIR_VEC[d];
    if (me.mount === 'punt') {
      if (bombAt(state, c.x + v.x, c.y + v.y) && foeAhead(state, me, d, rules.puntDistance + 3) >= 2) return d;
    } else if (me.mount === 'push') {
      if (canPush(state, me, d) && foeAhead(state, me, d, 7) > 0) return d;
    } else if (me.mount === 'line' && canPlaceBombs(me)) {
      const left = me.stats.maxBombs - activeBombCount(state, me.id);
      const dist = foeAhead(state, me, d, left + me.stats.fire);
      if (left < 2 || dist < 2) continue;
      const line: Bomb[] = [];
      for (let i = 0; i < left; i++) {
        const x = c.x + v.x * i;
        const y = c.y + v.y * i;
        if (isSolid(state, x, y) || bombAt(state, x, y) || i === dist) break;
        line.push({
          id: -1 - i, owner: me.id, x, y, timer: rules.fuseTime, fire: me.stats.fire, pierce: me.stats.pierce,
          remote: false, passable: [me.id], slide: null, flight: null,
        });
      }
      if (line.length >= 2 && canEscape(computeDanger(state, line, me.id))) return d;
    }
  }
  return null;
}
