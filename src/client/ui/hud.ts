import Phaser from 'phaser';
import { GameRules, GameState, ItemType, Player } from '../../shared';
import { pixelText, setPixelText } from '../art/font';
import { SCREEN_W } from '../art/scenery';

const SLOT_X = [24, 68, 156, 200];

/**
 * HUD superior (rostos, vitórias e relógio) e barra inferior com os atributos do jogador local.
 */
export class Hud {
  private heads = new Map<number, Phaser.GameObjects.Image>();
  private clock: Phaser.GameObjects.BitmapText;
  private stats: { bombs: Phaser.GameObjects.BitmapText; fire: Phaser.GameObjects.BitmapText; speed: Phaser.GameObjects.BitmapText };
  private abilities = new Map<string, Phaser.GameObjects.Image>();
  private statusText: Phaser.GameObjects.BitmapText;
  private lastAlive = new Map<number, boolean>();

  constructor(
    private readonly scene: Phaser.Scene,
    state: GameState,
    private readonly colors: Record<number, number>,
    wins: Record<number, number>,
    private readonly localId: number,
    private readonly rules: GameRules,
  ) {
    const depth = 1000;
    scene.add.image(0, 0, 'hudbar').setOrigin(0).setDepth(depth);
    state.players.forEach((p, i) => {
      const x = SLOT_X[i];
      const head = scene.add.image(x, 12, `head-${colors[p.id] ?? 0}`).setDepth(depth + 1);
      this.heads.set(p.id, head);
      scene.add.image(x + 18, 12, 'hudbox-20').setDepth(depth + 1);
      pixelText(scene, x + 18, 12, String(wins[p.id] ?? 0), 'small').setOrigin(0.5).setDepth(depth + 2);
    });
    scene.add.image(SCREEN_W / 2, 12, 'hudbox-36').setDepth(depth + 1);
    this.clock = pixelText(scene, SCREEN_W / 2, 12, '', 'small').setOrigin(0.5).setDepth(depth + 2);

    const y0 = 232;
    scene.add.image(0, y0, 'statusbar').setOrigin(0).setDepth(depth);
    const icon = (x: number, key: string) => scene.add.image(x, y0 + 12, key, 0).setDepth(depth + 1);
    pixelText(scene, 6, y0 + 12, '1P', 'small-yellow').setOrigin(0, 0.5).setDepth(depth + 1);
    icon(28, 'item-bombUp');
    icon(60, 'item-fireUp');
    icon(92, 'item-speedUp');
    this.stats = {
      bombs: pixelText(scene, 38, y0 + 12, '', 'small').setOrigin(0, 0.5).setDepth(depth + 1),
      fire: pixelText(scene, 70, y0 + 12, '', 'small').setOrigin(0, 0.5).setDepth(depth + 1),
      speed: pixelText(scene, 102, y0 + 12, '', 'small').setOrigin(0, 0.5).setDepth(depth + 1),
    };
    const abilityOrder: ItemType[] = ['kick', 'glove', 'remote', 'pierce', 'lineBomb', 'vest', 'skull'];
    abilityOrder.forEach((type, i) => {
      const img = icon(124 + i * 16, `item-${type}`).setAlpha(0.18);
      this.abilities.set(type, img);
    });
    this.statusText = pixelText(scene, SCREEN_W - 4, y0 + 12, '', 'small-red').setOrigin(1, 0.5).setDepth(depth + 1);
  }

  update(state: GameState, timeMs: number): void {
    const t = Math.ceil(state.timeLeft);
    setPixelText(this.clock, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    const hurry = state.timeLeft <= this.rules.pressureStartsAt;
    this.clock.setFont(hurry && Math.floor(timeMs / 250) % 2 === 0 ? 'font-small-red' : 'font-small');

    for (const p of state.players) {
      const alive = p.alive && p.dyingTimer <= 0;
      if (this.lastAlive.get(p.id) !== alive) {
        this.lastAlive.set(p.id, alive);
        const head = this.heads.get(p.id);
        head?.setTexture(alive ? `head-${this.colors[p.id] ?? 0}` : `head-dead-${this.colors[p.id] ?? 0}`);
        if (!alive && head) this.scene.tweens.add({ targets: head, y: 14, duration: 90, yoyo: true, repeat: 2 });
      }
    }

    const me = state.players.find((p) => p.id === this.localId);
    if (!me) return;
    this.updateStats(me);
  }

  private updateStats(me: Player): void {
    const s = me.stats;
    setPixelText(this.stats.bombs, String(s.maxBombs));
    setPixelText(this.stats.fire, s.fire >= this.rules.limits.maxFire ? 'MAX' : String(s.fire));
    setPixelText(this.stats.speed, String(s.speedLevel + 1));
    const on: Record<string, boolean> = {
      kick: s.kick, glove: s.glove, remote: s.remote, pierce: s.pierce, lineBomb: s.lineBomb, vest: me.vestTimer > 0, skull: me.disease !== null,
    };
    for (const [k, img] of this.abilities) img.setAlpha(on[k] ? 1 : 0.18);
    setPixelText(this.statusText, me.vestTimer > 0 ? `${Math.ceil(me.vestTimer)}S` : '');
    this.statusText.setFont('font-small-yellow');
  }
}
