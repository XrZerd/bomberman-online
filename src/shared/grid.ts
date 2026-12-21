import { GameState, Tile } from './types';

export function idx(state: Pick<GameState, 'width'>, x: number, y: number): number {
  return y * state.width + x;
}

export function inBounds(state: Pick<GameState, 'width' | 'height'>, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < state.width && y < state.height;
}

export function tileAt(state: Pick<GameState, 'width' | 'height' | 'tiles'>, x: number, y: number): Tile {
  if (!inBounds(state, x, y)) return Tile.Wall;
  return state.tiles[idx(state, x, y)];
}

export function bombAt(state: GameState, x: number, y: number) {
  return state.bombs.find((b) => !b.flight && b.x === x && b.y === y);
}

export function itemAt(state: GameState, x: number, y: number) {
  return state.items.find((i) => i.x === x && i.y === y);
}

export function isBreaking(state: GameState, x: number, y: number): boolean {
  return state.breaking.some((b) => b.x === x && b.y === y);
}

export function flameAt(state: GameState, x: number, y: number) {
  return state.flames.find((f) => f.x === x && f.y === y);
}

/** Célula onde está o centro de uma entidade. */
export function cellOf(p: { x: number; y: number }): { x: number; y: number } {
  return { x: Math.floor(p.x), y: Math.floor(p.y) };
}

/** Célula sólida para movimento (desconsidera bombas). */
export function isSolid(state: GameState, x: number, y: number): boolean {
  const t = tileAt(state, x, y);
  return t !== Tile.Floor || isBreaking(state, x, y);
}
