import Phaser from 'phaser';
import { generateArena, STAGES } from '../../shared';
import { boardTexture } from '../art';
import { pixelText, setPixelText } from '../art/font';
import { addImage } from '../art/pixel';
import { buildTheme, stageThumb } from '../art/tiles';
import { playSfx } from '../audio/sound';
import { onMenuNav } from '../input/controls';
import { match, resetProgress } from '../match';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';

/** Seleção de cenário com miniatura gerada a partir do próprio gerador de arenas. */
export class StageScene extends Phaser.Scene {
  private index = 0;
  private thumb!: Phaser.GameObjects.Image;
  private nameText!: Phaser.GameObjects.BitmapText;
  private numText!: Phaser.GameObjects.BitmapText;
  private hintText!: Phaser.GameObjects.BitmapText;

  constructor() {
    super('Stage');
  }

  create(): void {
    fadeIn(this);
    concreteBackdrop(this, match.config.colorIndex, (match.config.colorIndex + 2) % 6);
    this.index = Math.max(0, STAGES.findIndex((s) => s.id === match.config.stageId));
    pixelText(this, 128, 14, 'ESCOLHA A ARENA', 'big-orange').setOrigin(0.5);
    this.add.image(16, 28, boardTexture(this, 224, 140)).setOrigin(0);

    STAGES.forEach((stage, i) => {
      const key = `thumb-${stage.id}`;
      if (!this.textures.exists(key)) {
        const arena = generateArena(stage, { rng: 1234 + i });
        addImage(this.textures, key, stageThumb(buildTheme(stage.theme), arena.tiles, 15, 13, 6, arena.floor));
      }
    });
    this.thumb = this.add.image(26, 40, `thumb-${STAGES[0].id}`).setOrigin(0);
    pixelText(this, 176, 48, 'ARENA', 'big-orange').setOrigin(0.5);
    const left = pixelText(this, 150, 74, '<', 'big-blue').setOrigin(0.5).setInteractive({ useHandCursor: true });
    const right = pixelText(this, 202, 74, '>', 'big-blue').setOrigin(0.5).setInteractive({ useHandCursor: true });
    left.on('pointerdown', () => this.change(-1));
    right.on('pointerdown', () => this.change(1));
    this.numText = pixelText(this, 176, 74, '1', 'big-white').setOrigin(0.5).setScale(2);
    this.nameText = pixelText(this, 128, 144, '', 'big-white').setOrigin(0.5);
    this.hintText = pixelText(this, 128, 158, '', 'small').setOrigin(0.5);
    const go = pixelText(this, 176, 110, 'JOGAR!', 'big-green').setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.tweens.add({ targets: go, scale: 1.1, duration: 400, yoyo: true, repeat: -1 });
    go.on('pointerdown', () => this.confirm());
    this.thumb.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.confirm());
    pixelText(this, 128, 178, '< > ESCOLHE - ENTER JOGA', 'small').setOrigin(0.5);
    this.show();

    onMenuNav(this, (a) => {
      if (a === 'left') this.change(-1);
      if (a === 'right') this.change(1);
      if (a === 'confirm') this.confirm();
      if (a === 'back') {
        playSfx('back');
        goTo(this, 'Character');
      }
    });
  }

  private change(d: number): void {
    playSfx('move');
    this.index = (this.index + d + STAGES.length) % STAGES.length;
    this.show();
  }

  private show(): void {
    const s = STAGES[this.index];
    this.thumb.setTexture(`thumb-${s.id}`);
    setPixelText(this.numText, String(this.index + 1));
    setPixelText(this.nameText, s.name);
    setPixelText(this.hintText, s.hint);
    match.config.stageId = s.id;
  }

  private confirm(): void {
    playSfx('select');
    resetProgress();
    goTo(this, 'Game');
  }
}
