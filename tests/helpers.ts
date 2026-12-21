import { createGame, GameState, idx, NO_INPUT, PlayerInput, step, Tile, DEFAULT_RULES, GameRules, TICK_RATE } from '../src/shared';

/** Arena só com bordas (sem pilares, sem blocos, sem itens escondidos). */
export function emptyGame(playerCount = 2): GameState {
  const state = createGame({
    stageId: 'classic',
    seed: 1,
    players: Array.from({ length: playerCount }, (_, i) => ({ id: i + 1, colorIndex: i, isBot: false })),
  });
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const border = x === 0 || y === 0 || x === state.width - 1 || y === state.height - 1;
      state.tiles[idx(state, x, y)] = border ? Tile.Wall : Tile.Floor;
      state.hidden[idx(state, x, y)] = null;
    }
  }
  return state;
}

export function setTile(state: GameState, x: number, y: number, t: Tile): void {
  state.tiles[idx(state, x, y)] = t;
}

export function placeAt(state: GameState, id: number, x: number, y: number): void {
  const p = state.players.find((pl) => pl.id === id)!;
  p.x = x + 0.5;
  p.y = y + 0.5;
}

export function run(state: GameState, seconds: number, inputs: Record<number, PlayerInput> = {}, rules: GameRules = DEFAULT_RULES): void {
  const ticks = Math.round(seconds * TICK_RATE);
  for (let i = 0; i < ticks; i++) step(state, inputs, rules);
}

export function press(state: GameState, inputs: Record<number, PlayerInput>, rules: GameRules = DEFAULT_RULES): void {
  step(state, inputs, rules);
}

export const idle = NO_INPUT;
