import { DT, GameRules } from './config';
import { bombAt, idx, isSolid, itemAt, tileAt } from './grid';
import { computeBlast } from './explosion';
import { isAirborne } from './motion';
import { BELT_DIR, Bomb, DIR_VEC, Dir, Floor, GameState, OPPOSITE, Player, Tile } from './types';

export function activeBombCount(state: GameState, playerId: number): number {
  return state.bombs.filter((b) => b.owner === playerId).length;
}

function overlapsCell(p: Player, x: number, y: number): boolean {
  return Math.abs(p.x - (x + 0.5)) < 0.95 && Math.abs(p.y - (y + 0.5)) < 0.95;
}

function playersOverlapping(state: GameState, x: number, y: number): number[] {
  return state.players.filter((p) => p.alive && overlapsCell(p, x, y)).map((p) => p.id);
}

/** Célula onde uma bomba pode ser colocada ou parar. */
export function cellFreeForBomb(state: GameState, x: number, y: number): boolean {
  if (isSolid(state, x, y)) return false;
  if (bombAt(state, x, y)) return false;
  if (state.bombs.some((b) => b.flight && b.x === x && b.y === y)) return false;
  return true;
}

export function placeBomb(state: GameState, player: Player, x: number, y: number, rules: GameRules): Bomb | null {
  if (activeBombCount(state, player.id) >= player.stats.maxBombs) return null;
  if (!cellFreeForBomb(state, x, y)) return null;
  const bomb: Bomb = {
    id: state.nextId++,
    owner: player.id,
    x,
    y,
    timer: player.disease === 'shortFuse' ? rules.shortFuseTime : rules.fuseTime,
    fire: player.stats.fire,
    pierce: player.stats.pierce,
    remote: player.stats.remote,
    passable: playersOverlapping(state, x, y),
    slide: null,
    flight: null,
  };
  state.bombs.push(bomb);
  state.events.push({ type: 'bombPlaced', x, y, owner: player.id });
  return bomb;
}

/** Line Bomb: coloca todas as bombas disponíveis em linha, a partir da célula à frente. */
export function placeLine(state: GameState, player: Player, fromX: number, fromY: number, dir: Dir, rules: GameRules): number {
  const v = DIR_VEC[dir];
  let placed = 0;
  let cx = fromX + v.x;
  let cy = fromY + v.y;
  while (activeBombCount(state, player.id) < player.stats.maxBombs && cellFreeForBomb(state, cx, cy)) {
    if (state.players.some((p) => p.alive && p.id !== player.id && overlapsCell(p, cx, cy))) break;
    if (!placeBomb(state, player, cx, cy, rules)) break;
    placed++;
    cx += v.x;
    cy += v.y;
  }
  return placed;
}

export function kickBomb(state: GameState, bomb: Bomb, dir: Dir): boolean {
  if (bomb.slide || bomb.flight) return false;
  const v = DIR_VEC[dir];
  // Encostada num cogumelo, a bomba chutada volta (o rebote é tratado no movimento).
  const againstBumper = tileAt(state, bomb.x + v.x, bomb.y + v.y) === Tile.Bumper;
  if (!againstBumper && !canSlideInto(state, bomb, bomb.x + v.x, bomb.y + v.y)) return false;
  bomb.slide = { dir, progress: 0 };
  state.events.push({ type: 'bombKicked', x: bomb.x, y: bomb.y });
  return true;
}

/** `overItems`: bomba chutada passa por cima de itens (e os destrói); a esteira para diante deles. */
function canSlideInto(state: GameState, bomb: Bomb, x: number, y: number, overItems = true): boolean {
  if (!cellFreeForBomb(state, x, y)) return false;
  if (!overItems && itemAt(state, x, y)) return false;
  return !state.players.some((p) => p.alive && !isAirborne(p) && !bomb.passable.includes(p.id) && overlapsCell(p, x, y) &&
    Math.floor(p.x) === x && Math.floor(p.y) === y);
}

/** Power Glove: arremessa a bomba sobre a qual o jogador está. */
export function throwBomb(state: GameState, bomb: Bomb, dir: Dir, rules: GameRules, distance = rules.throwDistance): void {
  bomb.slide = null;
  bomb.flight = { dir, hopsLeft: distance, totalHops: distance, hopsDone: 0, progress: 0 };
  bomb.passable = [];
  state.events.push({ type: 'bombThrown', x: bomb.x, y: bomb.y });
}

/** Próxima célula do voo, dando a volta na arena (como nas referências). */
function wrapStep(state: GameState, x: number, y: number, dir: Dir): { x: number; y: number } {
  const v = DIR_VEC[dir];
  let nx = x + v.x;
  let ny = y + v.y;
  if (nx < 1) nx = state.width - 2;
  if (nx > state.width - 2) nx = 1;
  if (ny < 1) ny = state.height - 2;
  if (ny > state.height - 2) ny = 1;
  return { x: nx, y: ny };
}

export function updateBombMotion(state: GameState, rules: GameRules): void {
  for (const bomb of state.bombs) {
    if (bomb.flight) {
      const f = bomb.flight;
      f.progress += DT / rules.throwHopTime;
      while (f.progress >= 1 && bomb.flight) {
        f.progress -= 1;
        const next = wrapStep(state, bomb.x, bomb.y, f.dir);
        bomb.x = next.x;
        bomb.y = next.y;
        f.hopsLeft--;
        f.hopsDone++;
        if (f.hopsLeft <= 0) {
          const landingFree =
            tileAt(state, bomb.x, bomb.y) === Tile.Floor &&
            !state.breaking.some((b) => b.x === bomb.x && b.y === bomb.y) &&
            !state.bombs.some((o) => o !== bomb && !o.flight && o.x === bomb.x && o.y === bomb.y);
          if (tileAt(state, bomb.x, bomb.y) === Tile.Bumper) {
            // Cogumelo: a bomba quica mais longe.
            f.hopsLeft = 2;
            f.totalHops += 2;
            state.events.push({ type: 'bombBounced', x: bomb.x, y: bomb.y });
          } else if (landingFree) {
            bomb.flight = null;
            bomb.passable = playersOverlapping(state, bomb.x, bomb.y);
            state.events.push({ type: 'bombLanded', x: bomb.x, y: bomb.y });
          } else {
            // Quica uma célula adiante até achar chão livre.
            f.hopsLeft = 1;
            f.totalHops++;
          }
        }
      }
      continue;
    }
    // Esteira: bomba parada sobre ela anda uma célula por vez.
    if (!bomb.slide) {
      const belt = BELT_DIR[state.floor[bomb.y * state.width + bomb.x] ?? Floor.Plain];
      if (belt) {
        const bv = DIR_VEC[belt];
        if (canSlideInto(state, bomb, bomb.x + bv.x, bomb.y + bv.y, false)) bomb.slide = { dir: belt, progress: 0, belt: true };
      }
    }
    if (bomb.slide) {
      const s = bomb.slide;
      let v = DIR_VEC[s.dir];
      if (s.progress === 0 && !canSlideInto(state, bomb, bomb.x + v.x, bomb.y + v.y, !s.belt)) {
        if (!bounceOffBumper(state, bomb)) {
          bomb.slide = null;
          continue;
        }
        v = DIR_VEC[s.dir];
      }
      s.progress += (s.belt ? rules.beltSpeed : rules.kickSpeed) * DT;
      if (s.progress >= 1) {
        bomb.x += v.x;
        bomb.y += v.y;
        s.progress = 0;
        if (!s.belt) crushItem(state, bomb.x, bomb.y);
        bomb.passable = bomb.passable.filter((id) => {
          const p = state.players.find((pl) => pl.id === id);
          return p !== undefined && overlapsCell(p, bomb.x, bomb.y);
        });
        if (s.belt) bomb.slide = null;
        else if (!canSlideInto(state, bomb, bomb.x + v.x, bomb.y + v.y) && !bounceOffBumper(state, bomb)) bomb.slide = null;
      }
    }
  }
}

/** Item atropelado por uma bomba chutada desaparece. */
function crushItem(state: GameState, x: number, y: number): void {
  const item = itemAt(state, x, y);
  if (!item) return;
  state.items.splice(state.items.indexOf(item), 1);
  state.events.push({ type: 'itemBurned', x, y });
}

/** Bomba chutada que encontra um cogumelo volta na direção oposta (se houver espaço). */
function bounceOffBumper(state: GameState, bomb: Bomb): boolean {
  const s = bomb.slide;
  if (!s || s.belt) return false;
  const v = DIR_VEC[s.dir];
  if (tileAt(state, bomb.x + v.x, bomb.y + v.y) !== Tile.Bumper) return false;
  const back = OPPOSITE[s.dir];
  const bv = DIR_VEC[back];
  if (!canSlideInto(state, bomb, bomb.x + bv.x, bomb.y + bv.y)) return false;
  s.dir = back;
  state.events.push({ type: 'bombBounced', x: bomb.x, y: bomb.y });
  return true;
}

/** Atualiza a lista de jogadores que ainda podem atravessar cada bomba. */
export function updatePassable(state: GameState): void {
  for (const bomb of state.bombs) {
    if (bomb.flight || bomb.passable.length === 0) continue;
    bomb.passable = bomb.passable.filter((id) => {
      const p = state.players.find((pl) => pl.id === id);
      return p !== undefined && p.alive && overlapsCell(p, bomb.x, bomb.y);
    });
  }
}

export function tickBombTimers(state: GameState): Bomb[] {
  const due: Bomb[] = [];
  for (const bomb of state.bombs) {
    if (bomb.flight) continue;
    if (bomb.remote) {
      // Bombas remotas só explodem por comando ou atingidas por fogo. Se o dono perder o controle
      // (morte ou troca pela perfurante), o pavio volta a correr.
      const owner = state.players.find((p) => p.id === bomb.owner);
      if (owner && owner.alive && owner.dyingTimer <= 0 && owner.stats.remote) continue;
    }
    bomb.timer -= DT;
    if (bomb.timer <= 0) due.push(bomb);
  }
  return due;
}

/** Detona as bombas indicadas e todas as atingidas em cadeia. */
export function detonate(state: GameState, initial: Bomb[], rules: GameRules): void {
  const queue = [...initial];
  while (queue.length > 0) {
    const bomb = queue.shift()!;
    const i = state.bombs.indexOf(bomb);
    if (i < 0) continue;
    state.bombs.splice(i, 1);
    const blast = computeBlast(state, bomb.x, bomb.y, bomb.fire, bomb.pierce);
    state.events.push({ type: 'explosion', x: bomb.x, y: bomb.y });
    for (const c of blast.cells) {
      const existing = state.flames.find((f) => f.x === c.x && f.y === c.y);
      if (existing) {
        existing.mask |= c.mask;
        existing.center = existing.center || c.center;
        existing.timer = rules.flameTime;
      } else {
        state.flames.push({ x: c.x, y: c.y, mask: c.mask, center: c.center, timer: rules.flameTime });
      }
    }
    for (const b of blast.blocks) {
      if (!state.breaking.some((br) => br.x === b.x && br.y === b.y)) {
        state.breaking.push({ x: b.x, y: b.y, timer: rules.blockBreakTime });
        state.events.push({ type: 'blockBroken', x: b.x, y: b.y });
      }
    }
    for (const id of blast.itemIds) {
      const item = state.items.find((it) => it.id === id);
      if (item && item.protect <= 0) {
        state.items.splice(state.items.indexOf(item), 1);
        state.events.push({ type: 'itemBurned', x: item.x, y: item.y });
      }
    }
    for (const id of blast.bombIds) {
      const other = state.bombs.find((b) => b.id === id);
      if (other && !queue.includes(other)) queue.push(other);
    }
  }
}

/** Bombas paradas em células com chama explodem (inclui bombas que pousam ou deslizam para o fogo). */
export function bombsInFlames(state: GameState): Bomb[] {
  return state.bombs.filter((b) => !b.flight && state.flames.some((f) => f.x === b.x && f.y === b.y));
}

export function finishBreaking(state: GameState): void {
  for (let i = state.breaking.length - 1; i >= 0; i--) {
    const br = state.breaking[i];
    br.timer -= DT;
    if (br.timer > 0) continue;
    state.breaking.splice(i, 1);
    const k = idx(state, br.x, br.y);
    state.tiles[k] = Tile.Floor;
    const item = state.hidden[k];
    if (item) {
      state.hidden[k] = null;
      state.items.push({ id: state.nextId++, x: br.x, y: br.y, type: item, protect: 0.15 });
      state.events.push({ type: 'itemRevealed', x: br.x, y: br.y, item });
    }
  }
}
