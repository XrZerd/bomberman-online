/** Preferências persistidas no navegador (volume, controles e nome online). */

export type ControlAction = 'up' | 'down' | 'left' | 'right' | 'bomb' | 'action' | 'mount' | 'pause';

export const CONTROL_LABELS: Record<ControlAction, string> = {
  up: 'CIMA',
  down: 'BAIXO',
  left: 'ESQUERDA',
  right: 'DIREITA',
  bomb: 'BOMBA',
  action: 'AÇÃO',
  mount: 'MONTARIA',
  pause: 'PAUSA',
};

/** Cada ação aceita uma tecla principal configurável e alternativas fixas. */
export const DEFAULT_KEYS: Record<ControlAction, string> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  bomb: 'Space',
  action: 'KeyX',
  mount: 'KeyC',
  pause: 'Escape',
};

export const ALT_KEYS: Record<ControlAction, string[]> = {
  up: ['KeyW'],
  down: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  bomb: ['KeyZ', 'KeyJ'],
  action: ['KeyK', 'ShiftLeft'],
  mount: ['KeyL'],
  pause: ['KeyP'],
};

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  keys: Record<ControlAction, string>;
  /** Nome exibido no online. */
  playerName: string;
}

const STORAGE_KEY = 'bomber-online-settings';

function load(): Settings {
  const fallback: Settings = { musicVolume: 6, sfxVolume: 8, keys: { ...DEFAULT_KEYS }, playerName: 'JOGADOR' };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      musicVolume: typeof parsed.musicVolume === 'number' ? parsed.musicVolume : fallback.musicVolume,
      sfxVolume: typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : fallback.sfxVolume,
      keys: { ...DEFAULT_KEYS, ...(parsed.keys ?? {}) },
      playerName: typeof parsed.playerName === 'string' && parsed.playerName ? parsed.playerName : fallback.playerName,
    };
  } catch {
    return fallback;
  }
}

export const settings: Settings = load();

export function saveSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Armazenamento indisponível (modo privado): as preferências valem só nesta sessão.
  }
}

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    ArrowUp: 'SETA CIMA', ArrowDown: 'SETA BAIXO', ArrowLeft: 'SETA ESQ', ArrowRight: 'SETA DIR',
    Space: 'ESPAÇO', Escape: 'ESC', Enter: 'ENTER', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT DIR',
    ControlLeft: 'CTRL', ControlRight: 'CTRL DIR', AltLeft: 'ALT', Tab: 'TAB', Backspace: 'BACKSPACE',
  };
  return map[code] ?? code.toUpperCase();
}

/** Todas as teclas que disparam uma ação. */
export function keysFor(action: ControlAction): string[] {
  const main = settings.keys[action];
  const taken = new Set(Object.values(settings.keys));
  return [main, ...ALT_KEYS[action].filter((k) => !taken.has(k) || k === main)];
}
