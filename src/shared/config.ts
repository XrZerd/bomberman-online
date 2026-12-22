/** Regras e limites configuráveis da partida. */

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

export const ARENA_WIDTH = 15;
export const ARENA_HEIGHT = 13;

export interface StatLimits {
  maxBombs: number;
  maxFire: number;
  maxSpeedLevel: number;
}

export interface GameRules {
  /** Segundos até a bomba explodir. */
  fuseTime: number;
  shortFuseTime: number;
  /** Duração das chamas na tela. */
  flameTime: number;
  /** Duração da animação de quebra do bloco antes de revelar o item. */
  blockBreakTime: number;
  /** Velocidade base em células por segundo. */
  baseSpeed: number;
  /** Ganho de velocidade por nível de Speed Up. */
  speedStep: number;
  startBombs: number;
  startFire: number;
  startSpeedLevel: number;
  limits: StatLimits;
  /** Duração do round em segundos. */
  roundTime: number;
  /** Com quanto tempo restante os blocos de pressão começam a cair. */
  pressureStartsAt: number;
  pressureInterval: number;
  /** Velocidade das bombas chutadas (células/s). */
  kickSpeed: number;
  /** Distância do arremesso da luva em células. */
  throwDistance: number;
  /** Segundos por célula durante o voo. */
  throwHopTime: number;
  dyingTime: number;
  vestTime: number;
  diseaseTime: number;
  /** Tolerância para contornar quinas (fração de célula). */
  cornerAssist: number;
  /** Velocidade das esteiras (células por segundo). */
  beltSpeed: number;
  /** Segundos para o fogo andar uma célula na trincheira. */
  fuseStep: number;
  /** Tempo em que um trecho de trincheira não reacende. */
  fuseCooldown: number;
  /** Túneis de gelo: tempo para entrar (e sair) e velocidade do percurso (células/s). */
  tunnelGate: number;
  tunnelSpeed: number;
  /** Proteção depois de perder a montaria. */
  mountLossInvuln: number;
  dashSpeed: number;
  dashMaxTime: number;
  hopTime: number;
  /** Distância do chute alto da montaria, em células. */
  puntDistance: number;
  pushSpeed: number;
  /** Tempo em que itens espalhados na morte ignoram o fogo. */
  scatterProtect: number;
}

export const DEFAULT_RULES: GameRules = {
  fuseTime: 2.5,
  shortFuseTime: 1.0,
  flameTime: 0.5,
  blockBreakTime: 0.5,
  baseSpeed: 3.4,
  speedStep: 0.5,
  startBombs: 1,
  startFire: 2,
  startSpeedLevel: 0,
  limits: { maxBombs: 8, maxFire: 8, maxSpeedLevel: 6 },
  roundTime: 180,
  pressureStartsAt: 60,
  pressureInterval: 0.35,
  kickSpeed: 9,
  throwDistance: 4,
  throwHopTime: 0.09,
  dyingTime: 1.1,
  vestTime: 10,
  diseaseTime: 12,
  cornerAssist: 0.42,
  beltSpeed: 1.6,
  fuseStep: 0.05,
  fuseCooldown: 2.5,
  tunnelGate: 0.3,
  tunnelSpeed: 9,
  mountLossInvuln: 1,
  dashSpeed: 9,
  dashMaxTime: 3,
  hopTime: 0.42,
  puntDistance: 3,
  pushSpeed: 8,
  scatterProtect: 1,
};

export function withRules(overrides: Partial<GameRules>): GameRules {
  return {
    ...DEFAULT_RULES,
    ...overrides,
    limits: { ...DEFAULT_RULES.limits, ...(overrides.limits ?? {}) },
  };
}
