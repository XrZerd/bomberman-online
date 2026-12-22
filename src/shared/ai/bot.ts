import { activeBombCount } from '../bombs';
import { GameRules } from '../config';
import { computeBlast } from '../explosion';
import { bombAt, cellOf, isSolid, tileAt } from '../grid';
import { nextRandom } from '../rng';
import { canPlaceBombs, effectiveSpeed } from '../stats';
import { isAirborne } from '../motion';
import { Bomb, DIRS, OPPOSITE, DIR_VEC, Dir, Floor, GameState, Player, PlayerInput, Tile } from '../types';
import { computeDanger } from './danger';
import { mountAttack, mountEscape, RemoteTrigger } from './tactics';

export interface BotProfile {
  /** Ticks entre decisões (menor = reage mais rápido). */
  reaction: number;
  /** Chance de atacar quando há oportunidade. */
  aggression: number;
  /** Margem de segurança extra ao calcular fugas (segundos). */
  caution: number;
  /** Ticks até perceber que está em perigo (reflexo). */
  panic: number;
  /** Chance de errar o cálculo (fuga apertada demais ou rota ruim). */
  blunder: number;
}

export function botProfile(level: number): BotProfile {
  const l = Math.max(1, Math.min(5, level));
  return {
    reaction: [14, 10, 6, 4, 2][l - 1],
    aggression: [0.35, 0.5, 0.65, 0.8, 0.95][l - 1],
    caution: [0.3, 0.22, 0.15, 0.1, 0.06][l - 1],
    panic: [16, 11, 7, 4, 2][l - 1],
    blunder: [0.3, 0.2, 0.12, 0.06, 0.02][l - 1],
  };
}

interface Search {
  dist: Int32Array;
  parent: Int32Array;
}

/**
 * BFS a partir do bot. Uma célula só é percorrida se o bot chegar a ela antes do fogo
 * (com margem) — ou, em modo estrito, se ela não estiver ameaçada.
 */
function search(state: GameState, start: number, danger: Float32Array, secPerCell: number, margin: number, strict: boolean): Search {
  const n = state.width * state.height;
  const dist = new Int32Array(n).fill(-1);
  const parent = new Int32Array(n).fill(-1);
  dist[start] = 0;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const cx = cur % state.width;
    const cy = Math.floor(cur / state.width);
    // Um buraco leva para longe: serve de destino, não de passagem.
    if (cur !== start && state.floor[cur] === Floor.Warp) continue;
    for (const d of DIRS) {
      const nx = cx + DIR_VEC[d].x;
      const ny = cy + DIR_VEC[d].y;
      const k = ny * state.width + nx;
      if (dist[k] !== -1 || isSolid(state, nx, ny) || bombAt(state, nx, ny)) continue;
      const arrive = (dist[cur] + 1) * secPerCell;
      const dz = danger[k];
      if (dz === 0 || (strict ? dz !== Infinity : dz <= arrive + margin)) continue;
      dist[k] = dist[cur] + 1;
      parent[k] = cur;
      queue.push(k);
    }
  }
  return { dist, parent };
}

function firstStep(s: Search, start: number, goal: number): number {
  let cur = goal;
  while (s.parent[cur] !== start && s.parent[cur] !== -1) cur = s.parent[cur];
  return s.parent[cur] === start ? cur : start;
}

function cellNoise(k: number, salt: number): number {
  let h = Math.imul(k ^ salt, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export class BotBrain {
  private cooldown = 0;
  private waypoint: number | null = null;
  private wantBomb = false;
  private wantMount: Dir | null = null;
  private triggerTimer = 0;
  /** Ticks parado, e ticks restantes ignorando bombas remotas alheias para sair do lugar. */
  private idle = 0;
  private daring = 0;
  private readonly remote = new RemoteTrigger();
  private stuck = 0;
  private lastPos = { x: 0, y: 0 };
  private panicTimer = -1;
  /** Sorteados uma vez por episódio de perigo, para a rota de fuga não oscilar. */
  private fleeSalt = 0;
  private fleeSloppy = false;
  private holder: { rng: number };

  constructor(public readonly playerId: number, public readonly profile: BotProfile, seed: number) {
    this.holder = { rng: seed };
  }

  think(state: GameState, rules: GameRules): PlayerInput {
    const me = state.players.find((p) => p.id === this.playerId);
    if (!me || !me.alive || me.dyingTimer > 0) return { dir: null, bomb: false, action: false };

    this.remote.track(state, me);
    // No túnel, no pulo ou na investida não há o que decidir.
    if (me.motion) {
      this.waypoint = null;
      this.stuck = 0;
      return { dir: null, bomb: false, action: false };
    }

    const moved = Math.abs(me.x - this.lastPos.x) + Math.abs(me.y - this.lastPos.y) > 1e-4;
    this.lastPos = { x: me.x, y: me.y };
    this.stuck = moved || this.waypoint === null ? 0 : this.stuck + 1;

    // Bombas remotas alheias podem nunca explodir: depois de esperar um pouco, arrisca passar.
    this.idle = moved ? 0 : this.idle + 1;
    if (this.idle > 75) {
      this.idle = 0;
      this.daring = 150;
    }
    if (this.daring > 0) this.daring--;
    const cell = cellOf(me);
    const here = cell.y * state.width + cell.x;
    const danger = this.assess(state, me, []);
    const threatened = danger[here] !== Infinity;

    // Reflexo: o perigo só é percebido depois de alguns ticks.
    let reactToDanger = false;
    if (threatened) {
      if (this.panicTimer < 0) {
        this.panicTimer = this.profile.panic;
        this.fleeSalt = Math.floor(nextRandom(this.holder) * 1e9);
        this.fleeSloppy = nextRandom(this.holder) < this.profile.blunder;
      }
      else if (this.panicTimer > 0) this.panicTimer--;
      reactToDanger = this.panicTimer === 0;
    } else this.panicTimer = -1;

    this.cooldown--;
    if (this.cooldown <= 0 || this.waypoint === null || reactToDanger || this.stuck > 20) {
      this.cooldown = this.profile.reaction;
      this.plan(state, me, danger, rules);
      if (this.stuck > 20) this.waypoint = null;
      this.stuck = 0;
    }

    // Contador próprio: `cooldown` é reiniciado a cada novo plano.
    let action = false;
    if (--this.triggerTimer <= 0) {
      this.triggerTimer = this.profile.reaction;
      action = !this.wantBomb && this.remote.shouldDetonate(state, me, this.waypoint);
    }
    // Controles invertidos: depois de um instante confuso, o bot compensa.
    let dir = this.wantMount ?? this.dirTo(state, me);
    if (dir && me.disease === 'reverse' && me.diseaseTimer < rules.diseaseTime - 1.5) dir = OPPOSITE[dir];
    const input: PlayerInput = { dir, bomb: this.wantBomb, action, mount: this.wantMount !== null };
    this.wantBomb = false;
    this.wantMount = null;
    return input;
  }

  /** Mapa de perigo do ponto de vista do bot: cair num buraco também é uma fuga. */
  private assess(state: GameState, me: Player, extra: Bomb[]): Float32Array {
    const danger = computeDanger(state, extra, me.id, this.daring > 0);
    const c = cellOf(me);
    const here = c.y * state.width + c.x;
    state.floor.forEach((f, i) => {
      if (f === Floor.Warp && i !== here && danger[i] !== 0) danger[i] = Infinity;
    });
    return danger;
  }

  private dirTo(state: GameState, me: Player): Dir | null {
    if (this.waypoint === null) return null;
    const c = cellOf(me);
    const wx = this.waypoint % state.width;
    const wy = Math.floor(this.waypoint / state.width);
    if (wx === c.x && wy === c.y) {
      // Chegou: centraliza para não ficar na borda da célula.
      const ox = me.x - (c.x + 0.5);
      const oy = me.y - (c.y + 0.5);
      if (Math.abs(ox) > 0.12) return ox > 0 ? 'left' : 'right';
      if (Math.abs(oy) > 0.12) return oy > 0 ? 'up' : 'down';
      this.waypoint = null;
      return null;
    }
    if (wx > c.x) return 'right';
    if (wx < c.x) return 'left';
    if (wy > c.y) return 'down';
    return 'up';
  }

  private plan(state: GameState, me: Player, danger: Float32Array, rules: GameRules): void {
    const cell = cellOf(me);
    const start = cell.y * state.width + cell.x;
    const secPerCell = 1 / effectiveSpeed(me, rules);
    const margin = this.profile.caution;

    // 1. Fugir do perigo.
    if (danger[start] !== Infinity) {
      let s = search(state, start, danger, secPerCell, margin, false);
      // Nenhuma saída a tempo: melhor arriscar do que ficar parado esperando.
      const safe = s.dist.some((d, k) => d >= 0 && danger[k] === Infinity);
      if (!safe) {
        this.wantMount = mountEscape(state, me, danger, rules);
        s = search(state, start, danger, secPerCell, -Infinity, false);
      }
      let best = -1;
      let bestScore = -Infinity;
      for (let k = 0; k < s.dist.length; k++) {
        if (s.dist[k] < 0) continue;
        let score = danger[k] === Infinity ? 1000 - s.dist[k] : danger[k] - s.dist[k] * secPerCell;
        // Evita fugir para perto de inimigos (senão dois bots fogem juntos para sempre).
        score -= this.enemyCrowd(state, me, k) * 6;
        score += cellNoise(k, this.fleeSalt) * (this.fleeSloppy ? 40 : 0.8);
        if (score > bestScore) {
          bestScore = score;
          best = k;
        }
      }
      this.waypoint = best >= 0 && best !== start ? firstStep(s, start, best) : null;
      return;
    }

    // 2. Atacar com a montaria.
    if (me.mount && nextRandom(this.holder) < this.profile.aggression * 0.5) {
      this.wantMount = mountAttack(state, me, rules, (d2) =>
        search(state, start, d2, secPerCell, margin, false).dist.some((d, k) => d > 0 && d2[k] === Infinity));
      if (this.wantMount) {
        this.waypoint = null;
        return;
      }
    }

    // 3. Colocar bomba se houver alvo e rota de fuga.
    let bombHere = true;
    if (this.shouldBomb(state, me, cell) && nextRandom(this.holder) < this.profile.aggression + this.boldness(state, rules) * 0.3) {
      const hyp: Bomb = {
        id: -1, owner: me.id, x: cell.x, y: cell.y, timer: rules.fuseTime, fire: me.stats.fire,
        pierce: me.stats.pierce, remote: false, passable: [me.id], slide: null, flight: null,
      };
      const d2 = this.assess(state, me, [hyp]);
      const s = search(state, start, d2, secPerCell, margin * (nextRandom(this.holder) < this.profile.blunder ? -1 : 1), false);
      let escape = -1;
      let bestDist = Infinity;
      for (let k = 0; k < s.dist.length; k++) {
        if (s.dist[k] > 0 && d2[k] === Infinity && s.dist[k] < bestDist) {
          bestDist = s.dist[k];
          escape = k;
        }
      }
      const reckless = nextRandom(this.holder) < this.profile.blunder;
      if (escape >= 0 && (reckless || bestDist * secPerCell < rules.fuseTime - margin)) {
        this.wantBomb = true;
        this.waypoint = firstStep(s, start, escape);
        return;
      }
      // Sem rota de fuga, ficar aqui não adianta: procura outro lugar.
      bombHere = false;
    }

    // 4. Procurar objetivo seguro: itens, blocos para quebrar ou inimigos.
    const s = search(state, start, danger, secPerCell, margin, true);
    let best = -1;
    let bestScore = Infinity;
    for (let k = 0; k < s.dist.length; k++) {
      if (s.dist[k] < 0) continue;
      const x = k % state.width;
      const y = Math.floor(k / state.width);
      let score = Infinity;
      const item = state.items.find((it) => it.x === x && it.y === y);
      if (item && item.type !== 'skull' && !(item.type === 'egg' && me.mount)) score = s.dist[k] - 8;
      else if (canPlaceBombs(me) && (k !== start || bombHere) && this.nearBlock(state, x, y)) score = s.dist[k] + 2 + (k === start ? 0 : 0.5);
      else if (state.floor[k] === Floor.Warp && k !== start) score = s.dist[k] + 12;
      const enemy = state.players.find((p) => p.id !== me.id && p.alive && p.dyingTimer <= 0 && !isAirborne(p) && Math.floor(p.x) === x && Math.floor(p.y) === y);
      if (enemy && k !== start) score = Math.min(score, s.dist[k] + 6 - this.profile.aggression * 4 - this.boldness(state, rules) * 10);
      if (state.items.some((it) => it.type === 'skull' && it.x === x && it.y === y)) score = Infinity;
      if (score < bestScore) {
        bestScore = score;
        best = k;
      }
    }
    if (best >= 0 && best !== start) {
      this.waypoint = firstStep(s, start, best);
      return;
    }
    // 5. Nada a fazer: vaga para uma célula vizinha segura aleatória.
    const options = DIRS.map((d) => (cell.y + DIR_VEC[d].y) * state.width + cell.x + DIR_VEC[d].x).filter((k) => s.dist[k] > 0);
    this.waypoint = options.length > 0 && best !== start ? options[Math.floor(nextRandom(this.holder) * options.length)] : null;
  }

  /** Quantos inimigos vivos estão a até 2 células de k. */
  private enemyCrowd(state: GameState, me: Player, k: number): number {
    const x = k % state.width;
    const y = Math.floor(k / state.width);
    let n = 0;
    for (const p of state.players) {
      if (p.id === me.id || !p.alive || p.dyingTimer > 0) continue;
      const d = Math.abs(Math.floor(p.x) - x) + Math.abs(Math.floor(p.y) - y);
      if (d <= 2) n += 3 - d;
    }
    return n;
  }

  /** 0..1: cresce com o tempo de round para evitar impasses entre bots. */
  private boldness(state: GameState, rules: GameRules): number {
    const elapsed = rules.roundTime - state.timeLeft;
    return Math.max(0, Math.min(1, (elapsed - 15) / 60));
  }

  private nearBlock(state: GameState, x: number, y: number): boolean {
    return DIRS.some((d) => {
      const nx = x + DIR_VEC[d].x;
      const ny = y + DIR_VEC[d].y;
      return tileAt(state, nx, ny) === Tile.Block && !state.breaking.some((b) => b.x === nx && b.y === ny);
    });
  }

  private shouldBomb(state: GameState, me: Player, cell: { x: number; y: number }): boolean {
    if (!canPlaceBombs(me) || activeBombCount(state, me.id) >= me.stats.maxBombs) return false;
    if (bombAt(state, cell.x, cell.y)) return false;
    if (this.nearBlock(state, cell.x, cell.y)) return true;
    const blast = computeBlast(state, cell.x, cell.y, me.stats.fire, me.stats.pierce);
    return state.players.some((p) => {
      if (p.id === me.id || !p.alive || p.dyingTimer > 0) return false;
      const px = Math.floor(p.x);
      const py = Math.floor(p.y);
      if (blast.cells.some((c) => c.x === px && c.y === py)) return true;
      return Math.abs(px - cell.x) + Math.abs(py - cell.y) <= 2;
    });
  }
}
