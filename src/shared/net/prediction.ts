import { DEFAULT_RULES, DT, GameRules } from '../config';
import { applyBelt } from '../game';
import { movePlayer } from '../movement';
import { effectiveSpeed } from '../stats';
import { Dir, GameState, OPPOSITE, Player } from '../types';

/**
 * Predição do jogador local: parte da posição confirmada pelo servidor e reaplica as direções
 * dos inputs que o servidor ainda não processou, usando a mesma movimentação da simulação.
 * Retorna uma cópia do jogador (o estado não é alterado) ou null se ele não puder se mover.
 */
export function predictPlayer(state: GameState, playerId: number, pendingDirs: (Dir | null)[], rules: GameRules = DEFAULT_RULES): Player | null {
  const base = state.players.find((p) => p.id === playerId);
  if (!base || !base.alive || base.dyingTimer > 0) return null;
  const p: Player = { ...base, stats: { ...base.stats } };
  for (const raw of pendingDirs) {
    const dir = raw && p.disease === 'reverse' ? OPPOSITE[raw] : raw;
    p.moving = false;
    if (dir) {
      p.facing = dir;
      p.moving = movePlayer(state, p, dir, effectiveSpeed(p, rules) * DT, rules).moved;
    }
    applyBelt(state, p, rules);
  }
  return p;
}
