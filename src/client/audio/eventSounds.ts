import type { GameEvent } from '../../shared';
import { playSfx } from './sound';

/** Toca os efeitos sonoros dos eventos de um ou mais ticks (cada som no máximo uma vez). */
export function playEventSounds(events: GameEvent[], onHurry?: () => void): void {
  const played = new Set<string>();
  const once = (name: Parameters<typeof playSfx>[0]) => {
    if (played.has(name)) return;
    played.add(name);
    playSfx(name);
  };
  for (const e of events) {
    switch (e.type) {
      case 'bombPlaced': once('place'); break;
      case 'explosion': once('explode'); break;
      case 'itemCollected': once(e.item === 'skull' ? 'skull' : 'item'); break;
      case 'playerDied': once('die'); break;
      case 'bombKicked': once('kick'); break;
      case 'bombThrown': once('throw'); break;
      case 'pressureBlock': once('pressure'); break;
      case 'warped': once('warp'); break;
      case 'fuseLit': once('fuse'); break;
      case 'bombBounced': once('bounce'); break;
      case 'hurryUp':
        once('hurry');
        onHurry?.();
        break;
      default: break;
    }
  }
}
