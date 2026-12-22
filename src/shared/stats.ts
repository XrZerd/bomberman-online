import { GameRules } from './config';
import { randomInt } from './rng';
import { Disease, ItemType, MOUNT_KINDS, Player, Stats } from './types';

/** Sistema de atributos: tudo que altera bombas, alcance, velocidade e habilidades passa por aqui. */

export function initialStats(rules: GameRules): Stats {
  return {
    maxBombs: rules.startBombs,
    fire: rules.startFire,
    speedLevel: rules.startSpeedLevel,
    kick: false,
    glove: false,
    remote: false,
    pierce: false,
  };
}

export const DISEASES: readonly Disease[] = ['slow', 'fast', 'reverse', 'diarrhea', 'constipation', 'shortFuse'];

/** Guarda o item em `collected` só quando ele de fato melhora o jogador. */
function track(player: Player, item: ItemType, improved: boolean): void {
  if (improved) player.collected.push(item);
}

/**
 * Aplica o efeito de um item ao jogador. Retorna a doença sorteada, quando houver.
 * Remote e Pierce são exclusivos entre si (como nas referências), o último coletado prevalece.
 */
export function applyItem(player: Player, item: ItemType, rules: GameRules, holder: { rng: number }): Disease | undefined {
  const s = player.stats;
  const L = rules.limits;
  switch (item) {
    case 'bombUp':
      track(player, item, s.maxBombs < L.maxBombs);
      s.maxBombs = Math.min(L.maxBombs, s.maxBombs + 1);
      break;
    case 'fireUp':
      track(player, item, s.fire < L.maxFire);
      s.fire = Math.min(L.maxFire, s.fire + 1);
      break;
    case 'fullFire':
      track(player, item, s.fire < L.maxFire);
      s.fire = L.maxFire;
      break;
    case 'speedUp':
      track(player, item, s.speedLevel < L.maxSpeedLevel);
      s.speedLevel = Math.min(L.maxSpeedLevel, s.speedLevel + 1);
      break;
    case 'kick':
      track(player, item, !s.kick);
      s.kick = true;
      break;
    case 'glove':
      track(player, item, !s.glove);
      s.glove = true;
      break;
    case 'remote':
      track(player, item, !s.remote);
      player.collected = player.collected.filter((c) => c !== 'pierce');
      s.remote = true;
      s.pierce = false;
      break;
    case 'pierce':
      track(player, item, !s.pierce);
      player.collected = player.collected.filter((c) => c !== 'remote');
      s.pierce = true;
      s.remote = false;
      break;
    case 'egg':
      player.mount = MOUNT_KINDS[randomInt(holder, MOUNT_KINDS.length)];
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
