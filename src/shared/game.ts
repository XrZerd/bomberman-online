import {
  bombsInFlames,
  detonate,
  finishBreaking,
  kickBomb,
  placeBomb,
  throwBomb,
  tickBombTimers,
  updateBombMotion,
  updatePassable,
} from './bombs';
import { ARENA_HEIGHT, ARENA_WIDTH, DEFAULT_RULES, DT, GameRules } from './config';
import { bombAt, cellOf, idx, isSolid, itemAt } from './grid';
import { scatterPowerUps } from './drops';
import { applyWarp, beltUnder, openWarps, updateFuses } from './floor';
import { advanceMotion, isAirborne } from './motion';
import { updatePushed, useMount } from './mounts';
import { movePlayer } from './movement';
import { generateArena, getStage, SPAWNS } from './stages';
import { randomInt } from './rng';
import { applyItem, canPlaceBombs, effectiveSpeed, initialStats } from './stats';
import { Dir, GameState, NO_INPUT, OPPOSITE, Player, PlayerInput, Tile } from './types';

export interface PlayerSetup {
  id: number;
  colorIndex: number;
  isBot: boolean;
}

export interface GameOptions {
  stageId: string;
  players: PlayerSetup[];
  seed: number;
  rules?: GameRules;
}

export function createGame(opts: GameOptions): GameState {
  const rules = opts.rules ?? DEFAULT_RULES;
  const holder = { rng: opts.seed | 0 };
  const arena = generateArena(getStage(opts.stageId), holder);
  const players: Player[] = opts.players.map((p, i) => {
    const spawn = SPAWNS[i % SPAWNS.length];
    return {
      id: p.id,
      colorIndex: p.colorIndex,
      isBot: p.isBot,
      x: spawn.x + 0.5,
      y: spawn.y + 0.5,
      facing: 'down',
      moving: false,
      alive: true,
      dyingTimer: 0,
      stats: initialStats(rules),
      vestTimer: 0,
      disease: null,
      diseaseTimer: 0,
      warpLock: -1,
      mount: null,
      motion: null,
      invulnTimer: 0,
      collected: [],
    };
  });
  return {
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    stageId: opts.stageId,
    tiles: arena.tiles,
    floor: arena.floor,
    fuses: [],
    pushed: [],
    hidden: arena.hidden,
    players,
    bombs: [],
    flames: [],
    breaking: [],
    items: [],
    timeLeft: rules.roundTime,
    tick: 0,
    phase: 'playing',
    winner: null,
    rng: holder.rng,
    nextId: 1,
    pressureIndex: 0,
    pressureTimer: 0,
    hurryAnnounced: false,
    events: [],
  };
}

/** Ordem em espiral (de fora para dentro) das células internas, usada pelos blocos de pressão. */
export function pressureOrder(width: number, height: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let left = 1;
  let top = 1;
  let right = width - 2;
  let bottom = height - 2;
  while (left <= right && top <= bottom) {
    for (let x = left; x <= right; x++) out.push({ x, y: top });
    for (let y = top + 1; y <= bottom; y++) out.push({ x: right, y });
    if (top < bottom) for (let x = right - 1; x >= left; x--) out.push({ x, y: bottom });
    if (left < right) for (let y = bottom - 1; y > top; y--) out.push({ x: left, y });
    left++;
    top++;
    right--;
    bottom--;
  }
  return out;
}

const PRESSURE_CACHE = pressureOrder(ARENA_WIDTH, ARENA_HEIGHT);

function applyDisease(player: Player, input: PlayerInput): PlayerInput {
  if (!player.disease) return input;
  const out = { ...input };
  if (player.disease === 'reverse' && out.dir) out.dir = OPPOSITE[out.dir];
  if (player.disease === 'diarrhea') out.bomb = true;
  return out;
}

function killPlayer(state: GameState, player: Player, rules: GameRules): void {
  if (!player.alive || player.dyingTimer > 0) return;
  player.dyingTimer = rules.dyingTime;
  player.moving = false;
  player.mount = null;
  player.motion = null;
  state.events.push({ type: 'playerDied', player: player.id });
  scatterPowerUps(state, player, rules);
}

/** Atingido pelo fogo: montado, perde só a montaria e ganha um instante de proteção. */
function hitPlayer(state: GameState, player: Player, rules: GameRules): void {
  if (player.vestTimer > 0 || player.invulnTimer > 0 || isAirborne(player)) return;
  if (!player.mount) {
    killPlayer(state, player, rules);
    return;
  }
  state.events.push({ type: 'mountLost', player: player.id, mount: player.mount, x: player.x, y: player.y });
  player.mount = null;
  player.motion = null;
  player.invulnTimer = rules.mountLossInvuln;
}

/** Elimina um jogador por motivo externo (ex.: desconexão no online). Usa a mesma animação de morte. */
export function eliminatePlayer(state: GameState, playerId: number, rules: GameRules = DEFAULT_RULES): void {
  const p = state.players.find((pp) => pp.id === playerId);
  if (p && state.phase === 'playing') killPlayer(state, p, rules);
}

function handleActions(state: GameState, player: Player, input: PlayerInput, rules: GameRules): void {
  const cell = cellOf(player);
  if (input.bomb && canPlaceBombs(player)) {
    const under = bombAt(state, cell.x, cell.y);
    if (!under) placeBomb(state, player, cell.x, cell.y, rules);
  }
  if (input.action) {
    const under = bombAt(state, cell.x, cell.y);
    if (player.stats.glove && under) {
      throwBomb(state, under, player.facing, rules);
    } else if (player.stats.remote) {
      const mine = state.bombs.filter((b) => b.owner === player.id && b.remote && !b.flight);
      if (mine.length > 0) detonate(state, [mine[0]], rules);
    }
  }
  if (input.mount) useMount(state, player, input.dir ?? player.facing, rules);
}

function handleMovement(state: GameState, player: Player, dir: Dir | null, rules: GameRules): void {
  player.moving = false;
  if (!dir) return;
  player.facing = dir;
  const result = movePlayer(state, player, dir, effectiveSpeed(player, rules) * DT, rules);
  player.moving = result.moved;
  if (result.blockedByBomb && player.stats.kick) {
    const bomb = bombAt(state, result.blockedByBomb.x, result.blockedByBomb.y);
    if (bomb) kickBomb(state, bomb, dir);
  }
}

/** Esteira empurra o jogador (mesma regra usada na predição do cliente). */
export function applyBelt(state: GameState, player: Player, rules: GameRules): void {
  const belt = beltUnder(state, player);
  if (belt) movePlayer(state, player, belt, rules.beltSpeed * DT, rules);
}

function collectItems(state: GameState, player: Player, rules: GameRules): void {
  const cell = cellOf(player);
  const item = itemAt(state, cell.x, cell.y);
  if (!item) return;
  // Já montado: o ovo fica no chão para outro jogador.
  if (item.type === 'egg' && player.mount) return;
  state.items.splice(state.items.indexOf(item), 1);
  const disease = applyItem(player, item.type, rules, state);
  state.events.push({ type: 'itemCollected', player: player.id, item: item.type, disease });
  if (item.type === 'egg' && player.mount) state.events.push({ type: 'mounted', player: player.id, mount: player.mount });
}

/** Fim do túnel ou do pulo: resolve o que mudou no destino durante o trajeto. */
function land(state: GameState, player: Player, how: 'tunnel' | 'hop', rules: GameRules): void {
  let c = cellOf(player);
  if (isSolid(state, c.x, c.y) && how === 'tunnel') {
    // A saída foi soterrada: sai por outro buraco ainda aberto.
    const options = openWarps(state, -1);
    if (options.length > 0) {
      const k = options[randomInt(state, options.length)];
      player.x = (k % state.width) + 0.5;
      player.y = Math.floor(k / state.width) + 0.5;
      player.warpLock = k;
      c = cellOf(player);
    }
  }
  if (isSolid(state, c.x, c.y)) {
    killPlayer(state, player, rules);
    return;
  }
  const bomb = bombAt(state, c.x, c.y);
  if (bomb && !bomb.passable.includes(player.id)) bomb.passable.push(player.id);
  if (how === 'tunnel') state.events.push({ type: 'warped', player: player.id, x: player.x, y: player.y });
}

/** Movimento do tick: deslocamento especial em andamento ou caminhada normal. */
function movePhase(state: GameState, player: Player, input: PlayerInput, rules: GameRules): void {
  if (!isAirborne(player)) handleActions(state, player, input, rules);
  if (player.motion) {
    const r = advanceMotion(state, player, rules);
    if (r.landed) land(state, player, r.landed, rules);
    else if (r.move?.blockedByBomb && player.stats.kick) {
      const bomb = bombAt(state, r.move.blockedByBomb.x, r.move.blockedByBomb.y);
      if (bomb) kickBomb(state, bomb, player.facing);
    }
  } else {
    handleMovement(state, player, input.dir, rules);
    applyBelt(state, player, rules);
  }
  if (isAirborne(player) || player.dyingTimer > 0) return;
  applyWarp(state, player, rules);
  if (!isAirborne(player)) collectItems(state, player, rules);
}

function updatePressure(state: GameState, rules: GameRules): void {
  if (state.timeLeft > rules.pressureStartsAt) return;
  if (!state.hurryAnnounced) {
    state.hurryAnnounced = true;
    state.events.push({ type: 'hurryUp' });
  }
  state.pressureTimer -= DT;
  while (state.pressureTimer <= 0 && state.pressureIndex < PRESSURE_CACHE.length) {
    state.pressureTimer += rules.pressureInterval;
    const c = PRESSURE_CACHE[state.pressureIndex++];
    const k = idx(state, c.x, c.y);
    if (state.tiles[k] === Tile.Wall) continue;
    state.tiles[k] = Tile.Wall;
    state.hidden[k] = null;
    state.bombs = state.bombs.filter((b) => !(b.x === c.x && b.y === c.y && !b.flight));
    state.items = state.items.filter((it) => !(it.x === c.x && it.y === c.y));
    state.breaking = state.breaking.filter((b) => !(b.x === c.x && b.y === c.y));
    state.flames = state.flames.filter((f) => !(f.x === c.x && f.y === c.y));
    state.events.push({ type: 'pressureBlock', x: c.x, y: c.y });
    for (const p of state.players) {
      const pc = cellOf(p);
      if (p.alive && !isAirborne(p) && pc.x === c.x && pc.y === c.y) killPlayer(state, p, rules);
    }
  }
}

function checkRoundEnd(state: GameState): void {
  const standing = state.players.filter((p) => p.alive);
  const dying = standing.some((p) => p.dyingTimer > 0);
  const healthy = standing.filter((p) => p.dyingTimer <= 0);
  if (state.timeLeft <= 0) {
    state.phase = 'ended';
    state.winner = null;
  } else if (healthy.length <= 1 && !dying) {
    state.phase = 'ended';
    state.winner = healthy.length === 1 ? healthy[0].id : null;
  }
  if (state.phase === 'ended') state.events.push({ type: 'roundEnd', winner: state.winner });
}

/**
 * Avança a simulação em um tick fixo. Usado tanto no singleplayer quanto no servidor online.
 * `inputs` é indexado pelo id do jogador.
 */
export function step(state: GameState, inputs: Record<number, PlayerInput>, rules: GameRules = DEFAULT_RULES): void {
  state.events = [];
  if (state.phase !== 'playing') return;
  state.tick++;
  state.timeLeft = Math.max(0, state.timeLeft - DT);

  for (const player of state.players) {
    if (!player.alive || player.dyingTimer > 0) continue;
    const input = applyDisease(player, inputs[player.id] ?? NO_INPUT);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - DT);
    movePhase(state, player, input, rules);
    if (player.vestTimer > 0) player.vestTimer = Math.max(0, player.vestTimer - DT);
    if (player.disease) {
      player.diseaseTimer -= DT;
      if (player.diseaseTimer <= 0) {
        player.disease = null;
        player.diseaseTimer = 0;
      }
    }
  }

  updatePushed(state, rules);
  updatePassable(state);
  updateBombMotion(state, rules);
  detonate(state, [...tickBombTimers(state), ...bombsInFlames(state)], rules);
  updateFuses(state, rules);

  for (let i = state.flames.length - 1; i >= 0; i--) {
    state.flames[i].timer -= DT;
    if (state.flames[i].timer <= 0) state.flames.splice(i, 1);
  }
  finishBreaking(state);
  for (const item of state.items) if (item.protect > 0) item.protect -= DT;

  for (const p of state.players) {
    if (!p.alive || p.dyingTimer > 0) continue;
    const c = cellOf(p);
    if (state.flames.some((f) => f.x === c.x && f.y === c.y)) hitPlayer(state, p, rules);
  }

  updatePressure(state, rules);

  for (const p of state.players) {
    if (p.dyingTimer > 0) {
      p.dyingTimer -= DT;
      if (p.dyingTimer <= 0) {
        p.dyingTimer = 0;
        p.alive = false;
      }
    }
  }
  checkRoundEnd(state);
}
