import { DT, GameRules } from './config';
import { movePlayer, MoveResult } from './movement';
import { GameState, Player, TunnelMotion } from './types';

/**
 * Deslocamentos especiais em que o jogador não anda normalmente: viagem pelo túnel de gelo,
 * pulo e investida das montarias. Usado pela simulação e pela predição do cliente.
 */

/** Dentro do túnel ou no ar: não toca o chão, não é atingido e não interage com nada. */
export function isAirborne(p: Player): boolean {
  return p.motion !== null && p.motion.kind !== 'dash';
}

export interface TunnelPose {
  x: number;
  y: number;
  phase: 'enter' | 'ride' | 'exit';
  /** Progresso da fase, 0..1. */
  u: number;
}

export function tunnelDuration(from: { x: number; y: number }, to: { x: number; y: number }, rules: GameRules): number {
  return rules.tunnelGate * 2 + (Math.abs(to.x - from.x) + Math.abs(to.y - from.y)) / rules.tunnelSpeed;
}

/** Posição ao longo do túnel: entra, corre na horizontal, depois na vertical, e sai. */
export function tunnelPose(m: TunnelMotion, rules: GameRules): TunnelPose {
  const gate = rules.tunnelGate;
  if (m.t < gate) return { x: m.from.x, y: m.from.y, phase: 'enter', u: m.t / gate };
  if (m.t >= m.dur - gate) return { x: m.to.x, y: m.to.y, phase: 'exit', u: Math.min(1, (m.t - (m.dur - gate)) / gate) };
  const dx = m.to.x - m.from.x;
  const dy = m.to.y - m.from.y;
  const len = Math.abs(dx) + Math.abs(dy);
  const u = (m.t - gate) / (m.dur - 2 * gate);
  const walked = u * len;
  const h = Math.min(walked, Math.abs(dx));
  const v = Math.max(0, walked - Math.abs(dx));
  return { x: m.from.x + Math.sign(dx) * h, y: m.from.y + Math.sign(dy) * v, phase: 'ride', u };
}

export interface MotionResult {
  /** Terminou neste tick um deslocamento aéreo/subterrâneo. */
  landed: 'tunnel' | 'hop' | null;
  move: MoveResult | null;
}

/** Avança um tick do deslocamento especial. Não emite eventos nem usa sorteio (seguro na predição). */
export function advanceMotion(state: GameState, p: Player, rules: GameRules): MotionResult {
  const m = p.motion;
  if (!m) return { landed: null, move: null };
  m.t += DT;
  p.moving = true;
  if (m.kind === 'dash') {
    p.facing = m.dir;
    const move = movePlayer(state, p, m.dir, rules.dashSpeed * DT, rules);
    if (!move.moved || m.t >= rules.dashMaxTime) p.motion = null;
    return { landed: null, move };
  }
  if (m.t >= m.dur - 1e-6) {
    p.x = m.to.x;
    p.y = m.to.y;
    p.motion = null;
    p.moving = false;
    if (m.kind === 'tunnel') {
      p.warpLock = Math.floor(m.to.y) * state.width + Math.floor(m.to.x);
      p.facing = 'down';
    }
    return { landed: m.kind, move: null };
  }
  if (m.kind === 'tunnel') {
    const pose = tunnelPose(m, rules);
    p.x = pose.x;
    p.y = pose.y;
  } else {
    const u = m.t / m.dur;
    p.x = m.from.x + (m.to.x - m.from.x) * u;
    p.y = m.from.y + (m.to.y - m.from.y) * u;
  }
  return { landed: null, move: null };
}
