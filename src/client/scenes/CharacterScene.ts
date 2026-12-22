import Phaser from 'phaser';
import { boardTexture } from '../art';
import { BOMBERS } from '../art/characters';
import { pixelText, setPixelText } from '../art/font';
import { playSfx } from '../audio/sound';
import { onMenuNav } from '../input/controls';
import { match } from '../match';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';

/** Seleção de personagem: seis bombardeiros com cores próprias. */
export class CharacterScene extends Phaser.Scene {
  private sprites: Phaser.GameObjects.Sprite[] = [];
  private frame!: Phaser.GameObjects.Graphics;
  private nameText!: Phaser.GameObjects.BitmapText;

  constructor() {
    super('Character');
  }

  create(): void {
    this.sprites = [];
    fadeIn(this);
    concreteBackdrop(this, match.config.colorIndex, (match.config.colorIndex + 1) % BOMBERS.length);
    pixelText(this, 128, 14, 'ESCOLHA SEU BOMBER', 'big-orange').setOrigin(0.5);
    this.add.image(24, 30, boardTexture(this, 208, 128)).setOrigin(0);

    BOMBERS.forEach((_, i) => {
      const x = 24 + 22 + i * 33;
      const y = 92;
      this.add.image(x, y + 1, 'shadow').setAlpha(0.4);
      const s = this.add.sprite(x, y + 3, `bomber-${i}`, 0).setOrigin(0.5, 1).setInteractive({ useHandCursor: true });
      s.on('pointerover', () => this.select(i));
      s.on('pointerdown', () => (this.select(i), this.confirm()));
      this.sprites.push(s);
    });
    this.frame = this.add.graphics();
    this.nameText = pixelText(this, 128, 116, '', 'big-white').setOrigin(0.5).setScale(1);
    pixelText(this, 128, 140, 'ATRIBUTOS IGUAIS', 'small-yellow').setOrigin(0.5);
    pixelText(this, 128, 178, '< > ESCOLHE - ENTER CONFIRMA', 'small').setOrigin(0.5);
    this.select(match.config.colorIndex, true);

    onMenuNav(this, (a) => {
      if (a === 'left') this.select((match.config.colorIndex + BOMBERS.length - 1) % BOMBERS.length);
      if (a === 'right') this.select((match.config.colorIndex + 1) % BOMBERS.length);
      if (a === 'confirm') this.confirm();
      if (a === 'back') {
        playSfx('back');
        goTo(this, 'SoloSetup');
      }
    });
  }

  private select(i: number, silent = false): void {
    if (i !== match.config.colorIndex && !silent) playSfx('move');
    match.config.colorIndex = i;
    this.sprites.forEach((s, k) => {
      this.tweens.killTweensOf(s);
      s.y = 95;
      if (k === i) {
        s.play(`b${k}-walk-down`);
        this.tweens.add({ targets: s, y: 91, duration: 160, yoyo: true, repeat: -1, ease: 'Quad.easeOut' });
      } else {
        s.stop().setFrame(0);
      }
      s.setAlpha(k === i ? 1 : 0.7);
    });
    const s = this.sprites[i];
    this.frame.clear().lineStyle(1, 0xf8d848, 1).strokeRect(s.x - 14, 57, 28, 43);
    setPixelText(this.nameText, BOMBERS[i].name);
  }

  private confirm(): void {
    playSfx('select');
    const s = this.sprites[match.config.colorIndex];
    s.play(`b${match.config.colorIndex}-win`);
    goTo(this, 'Stage');
  }
}
