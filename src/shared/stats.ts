import { GameRules } from './config';
import { randomInt } from './rng';
import { Disease, ItemType, Player, Stats } from './types';

/** Sistema de atributos: tudo que altera bombas, alcance, velocidade e habilidades passa por aqui. */

export function initialStats(rules: GameRules): Stats {
  return {
    maxBombs: rules.startBombs,
    fire: rules.startFire,
    speedLevel: rules.startSpeedLevel,
    kick: false,
    glove: false,
    remote: false,
    lineBomb: false,
    pierce: false,
  };
}

export const DISEASES: readonly Disease[] = ['slow', 'fast', 'reverse', 'diarrhea', 'constipation', 'shortFuse'];

/**
 * Aplica o efeito de um item ao jogador. Retorna a doença sorteada, quando houver.
 * Remote e Pierce são exclusivos entre si (como nas referências), o último coletado prevalece.
 */
export function applyItem(player: Player, item: ItemType, rules: GameRules, holder: { rng: number }): Disease | undefined {
  const s = player.stats;
  const L = rules.limits;
  switch (item) {
    case 'bombUp':
      s.maxBombs = Math.min(L.maxBombs, s.maxBombs + 1);
      break;
    case 'fireUp':
      s.fire = Math.min(L.maxFire, s.fire + 1);
      break;
    case 'fullFire':
      s.fire = L.maxFire;
      break;
    case 'speedUp':
      s.speedLevel = Math.min(L.maxSpeedLevel, s.speedLevel + 1);
      break;
    case 'kick':
      s.kick = true;
      break;
    case 'glove':
      s.glove = true;
      break;
    case 'remote':
      s.remote = true;
      s.pierce = false;
      break;
    case 'pierce':
      s.pierce = true;
      s.remote = false;
      break;
    case 'lineBomb':
      s.lineBomb = true;
      break;
    case 'vest':
      player.vestTimer = rules.vestTime;
      break;
    case 'skull': {
      const d = DISEASES[randomInt(holder, DISEASES.length)];
      player.disease = d;
      player.diseaseTimer = rules.diseaseTime;
      return d;
    }
  }
  return undefined;
}

/** Velocidade efetiva em células por segundo, considerando doenças. */
export function effectiveSpeed(player: Player, rules: GameRules): number {
  let level = player.stats.speedLevel;
  if (player.disease === 'slow') return rules.baseSpeed * 0.55;
  if (player.disease === 'fast') level = rules.limits.maxSpeedLevel + 3;
  return rules.baseSpeed + level * rules.speedStep;
}

export function canPlaceBombs(player: Player): boolean {
  return player.disease !== 'constipation';
}
