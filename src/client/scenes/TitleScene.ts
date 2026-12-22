import Phaser from 'phaser';
import { pixelText } from '../art/font';
import { SCREEN_H, SCREEN_W } from '../art/scenery';
import { playMusic, playSfx, unlockAudio } from '../audio/sound';
import { onMenuNav } from '../input/controls';
import { fadeIn, goTo } from '../ui/backdrop';

interface TitleItem {
  label: string;
  scene: string;
}

const MENU_Y = 124;
const MENU_ROW = 18;

const ITEMS: TitleItem[] = [
  { label: 'JOGAR SOLO', scene: 'SoloSetup' },
  { label: 'JOGAR ONLINE', scene: 'Online' },
  { label: 'OPÇÕES', scene: 'Options' },
  { label: 'CRÉDITOS', scene: 'Credits' },
];

/** Tela-título com céu animado, cidade em parallax, logotipo e menu principal. */
export class TitleScene extends Phaser.Scene {
  private started = false;
  private cursor = 0;
  private items: Phaser.GameObjects.BitmapText[] = [];
  /** Meia largura do item mais longo: o cursor fica numa coluna fixa, fora de todos os textos. */
  private pointerX = 0;
  private pointer!: Phaser.GameObjects.Sprite;
  private prompt!: Phaser.GameObjects.BitmapText;
  private clouds: Phaser.GameObjects.Image[] = [];
  private cityFar!: Phaser.GameObjects.TileSprite;
  private cityNear!: Phaser.GameObjects.TileSprite;

  constructor() {
    super('Title');
  }

  init(data: { skipIntro?: boolean }): void {
    this.started = data.skipIntro === true;
    this.items = [];
    this.clouds = [];
  }

  create(): void {
    fadeIn(this);
    this.add.image(0, 0, 'sky').setOrigin(0);
    for (let i = 0; i < 6; i++) {
      const c = this.add.image(Phaser.Math.Between(0, SCREEN_W), 14 + i * 26, `cloud-${i % 3}`).setAlpha(0.95);
      c.setData('speed', 4 + (i % 3) * 5);
      this.clouds.push(c);
    }
    this.cityFar = this.add.tileSprite(0, SCREEN_H - 70, SCREEN_W, 70, 'city-far').setOrigin(0);
    this.cityNear = this.add.tileSprite(0, SCREEN_H - 60, SCREEN_W, 60, 'city-near').setOrigin(0);

    const logo = this.add.image(SCREEN_W / 2, 52, 'logo');
    this.tweens.add({ targets: logo, y: 56, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const shine = this.add.rectangle(-20, 52, 6, 90, 0xffffff, 0.35).setAngle(20).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: shine, x: SCREEN_W + 30, duration: 1100, delay: 2400, repeat: -1, repeatDelay: 2600 });

    this.spawnRunners();

    this.prompt = pixelText(this, SCREEN_W / 2, 168, 'PRESSIONE ENTER', 'big-white').setOrigin(0.5);
    this.tweens.add({ targets: this.prompt, alpha: 0.15, duration: 500, yoyo: true, repeat: -1 });
    pixelText(this, SCREEN_W / 2, SCREEN_H - 10, '(C) 2026 PROJETO BOMBER ONLINE', 'small').setOrigin(0.5);

    ITEMS.forEach((item, i) => {
      const t = pixelText(this, SCREEN_W / 2 + 8, MENU_Y + i * MENU_ROW, item.label, 'big-orange').setOrigin(0.5).setVisible(false);
      t.setInteractive({ useHandCursor: true });
      t.on('pointerover', () => this.started && this.moveTo(i));
      t.on('pointerdown', () => (this.started ? (this.moveTo(i), this.choose()) : this.start()));
      this.items.push(t);
    });
    this.pointerX = SCREEN_W / 2 + 8 - Math.max(...this.items.map((t) => t.width)) / 2 - 16;
    this.pointer = this.add.sprite(this.pointerX, MENU_Y, 'bomb-normal').play('bomb-normal').setVisible(false);

    onMenuNav(this, (a) => {
      unlockAudio();
      if (!this.started) {
        if (a === 'confirm') this.start();
        return;
      }
      if (a === 'up') this.moveTo((this.cursor + ITEMS.length - 1) % ITEMS.length);
      if (a === 'down') this.moveTo((this.cursor + 1) % ITEMS.length);
      if (a === 'confirm') this.choose();
    });
    this.input.on('pointerdown', () => {
      unlockAudio();
      if (!this.started) this.start();
    });
    if (this.started) this.showMenu();
  }

  private spawnRunners(): void {
    // Bombardeiros correndo pela rua da cidade, de tempos em tempos.
    this.time.addEvent({
      delay: 2600,
      loop: true,
      callback: () => {
        const c = Phaser.Math.Between(0, 5);
        const fromLeft = Math.random() < 0.5;
        const y = SCREEN_H - 6;
        const s = this.add.sprite(fromLeft ? -12 : SCREEN_W + 12, y, `bomber-${c}`, 6).setOrigin(0.5, 1).setFlipX(!fromLeft);
        s.play(`b${c}-walk-side`);
        this.tweens.add({ targets: s, x: fromLeft ? SCREEN_W + 12 : -12, duration: 3600, onComplete: () => s.destroy() });
      },
    });
  }

  private start(): void {
    if (this.started) return;
    unlockAudio();
    this.started = true;
    playSfx('select');
    this.cameras.main.flash(180, 255, 255, 255);
    this.showMenu();
  }

  private showMenu(): void {
    playMusic('title');
    this.prompt.setVisible(false);
    this.items.forEach((t, i) => {
      t.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, x: { from: t.x + 30, to: t.x }, duration: 220, delay: i * 60 });
    });
    this.pointer.setVisible(true);
    this.tweens.add({ targets: this.pointer, x: this.pointerX - 2, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.moveTo(this.cursor, true);
  }

  private moveTo(i: number, silent = false): void {
    if (i !== this.cursor && !silent) playSfx('move');
    this.cursor = i;
    this.items.forEach((t, k) => t.setFont(k === i ? 'font-big-orange' : 'font-big-white'));
    // Posição pela grade do menu, não pelo texto: ele ainda pode estar animando a entrada.
    this.pointer.setY(MENU_Y + i * MENU_ROW);
  }

  private choose(): void {
    playSfx('select');
    const t = this.items[this.cursor];
    this.tweens.add({ targets: t, scale: 1.15, duration: 80, yoyo: true });
    goTo(this, ITEMS[this.cursor].scene);
  }

  update(_t: number, dms: number): void {
    const dt = dms / 1000;
    for (const c of this.clouds) {
      c.x -= (c.getData('speed') as number) * dt;
      if (c.x < -50) c.x = SCREEN_W + 50;
    }
    this.cityFar.tilePositionX += 6 * dt;
    this.cityNear.tilePositionX += 14 * dt;
  }
}
