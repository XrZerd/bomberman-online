import { DEFAULT_RULES, GameRules, withRules } from '../shared';

/** Configuração da partida singleplayer escolhida nos menus. */
export interface MatchConfig {
  colorIndex: number;
  opponents: number;
  comLevel: number;
  winsToWin: number;
  roundTime: number;
  stageId: string;
}

export interface MatchProgress {
  /** Vitórias por id de jogador. */
  wins: Record<number, number>;
  round: number;
  lastWinner: number | null;
  /** Cor de cada jogador por id. */
  colors: Record<number, number>;
}

export const LOCAL_PLAYER_ID = 1;

export const match: { config: MatchConfig; progress: MatchProgress } = {
  config: { colorIndex: 0, opponents: 3, comLevel: 3, winsToWin: 3, roundTime: 180, stageId: 'classic' },
  progress: { wins: {}, round: 0, lastWinner: null, colors: {} },
};

export function resetProgress(): void {
  const colors: Record<number, number> = { [LOCAL_PLAYER_ID]: match.config.colorIndex };
  let next = 0;
  for (let i = 0; i < match.config.opponents; i++) {
    while (next === match.config.colorIndex) next++;
    colors[LOCAL_PLAYER_ID + 1 + i] = next++;
  }
  const wins: Record<number, number> = {};
  for (const id of Object.keys(colors)) wins[Number(id)] = 0;
  match.progress = { wins, round: 0, lastWinner: null, colors };
}

export function matchRules(): GameRules {
  return withRules({ roundTime: match.config.roundTime, pressureStartsAt: Math.min(60, match.config.roundTime / 2) });
}

export function matchWinner(): number | null {
  for (const [id, w] of Object.entries(match.progress.wins)) if (w >= match.config.winsToWin) return Number(id);
  return null;
}

export { DEFAULT_RULES };
