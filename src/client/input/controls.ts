import Phaser from 'phaser';
import type { Dir } from '../../shared';
import { ControlAction, keysFor } from '../settings';

/**
 * Cria um filtro que descarta o mesmo evento de tecla entregue em duplicidade
 * (mesma tecla e mesmo timestamp). Cada ouvinte tem o seu filtro.
 */
function makeDedupe(): (e: KeyboardEvent) => boolean {
  const recent: string[] = [];
  return (e) => {
    const key = `${e.type}|${e.code}|${e.timeStamp}`;
    if (recent.includes(key)) return true;
    recent.push(key);
    if (recent.length > 16) recent.shift();
    return false;
  };
}

/** Teclado da partida: guarda direções na ordem em que foram pressionadas (a última vale). */
export class GameControls {
  private held: Dir[] = [];
  private pressed = new Set<ControlAction>();
  private readonly dedupe = makeDedupe();
  private readonly onDown = (e: KeyboardEvent) => this.handle(e, true);
  private readonly onUp = (e: KeyboardEvent) => this.handle(e, false);
  private readonly onBlur = () => this.reset();

  constructor(private readonly scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    kb.on('keydown', this.onDown);
    kb.on('keyup', this.onUp);
    window.addEventListener('blur', this.onBlur);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  private actionOf(code: string): ControlAction | null {
    for (const a of ['up', 'down', 'left', 'right', 'bomb', 'action', 'mount', 'pause'] as ControlAction[]) {
      if (keysFor(a).includes(code)) return a;
    }
    return null;
  }

  private handle(e: KeyboardEvent, down: boolean): void {
    if (this.dedupe(e)) return;
    const a = this.actionOf(e.code);
    if (!a) return;
    e.preventDefault();
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right') {
      this.held = this.held.filter((d) => d !== a);
      if (down) this.held.push(a);
    } else if (down && !e.repeat) {
      this.pressed.add(a);
    }
  }

  dir(): Dir | null {
    return this.held.length > 0 ? this.held[this.held.length - 1] : null;
  }

  consume(a: ControlAction): boolean {
    const had = this.pressed.has(a);
    this.pressed.delete(a);
    return had;
  }

  reset(): void {
    this.held = [];
    this.pressed.clear();
  }

  destroy(): void {
    const kb = this.scene.input.keyboard;
    kb?.off('keydown', this.onDown);
    kb?.off('keyup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export type NavAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

/** Navegação de menus (setas/WASD, Enter/Espaço/Z confirmam, Esc/Backspace voltam). */
export function onMenuNav(scene: Phaser.Scene, handler: (a: NavAction) => void): void {
  const map: Record<string, NavAction> = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', KeyZ: 'confirm', Escape: 'back', Backspace: 'back', KeyX: 'back',
  };
  const dedupe = makeDedupe();
  const listener = (e: KeyboardEvent) => {
    const a = map[e.code];
    if (!a) return;
    e.preventDefault();
    if (e.repeat || dedupe(e)) return;
    handler(a);
  };
  scene.input.keyboard!.on('keydown', listener);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.input.keyboard?.off('keydown', listener));
}
