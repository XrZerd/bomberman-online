import Phaser from 'phaser';
import { boardTexture } from '../art';
import { pixelText } from '../art/font';
import { playMusic, playSfx } from '../audio/sound';
import { onMenuNav } from '../input/controls';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';

const LINES: [string, string][] = [
  ['BOMBER ONLINE', 'big-orange'],
  ['', 'small'],
  ['DESENVOLVIMENTO', 'small-yellow'],
  ['PROJETO BOMBER ONLINE', 'small'],
  ['COM ASSISTÊNCIA DO CLAUDE', 'small'],
  ['', 'small'],
  ['ARTE, SONS E MÚSICAS', 'small-yellow'],
  ['ORIGINAIS, GERADOS EM CÓDIGO', 'small'],
  ['', 'small'],
  ['TECNOLOGIA', 'small-yellow'],
  ['TYPESCRIPT - PHASER 3 - VITE', 'small'],
  ['', 'small'],
  ['INSPIRADO NOS CLÁSSICOS', 'small-yellow'],
  ['JOGOS DE ARENA COM BOMBAS', 'small'],
  ['DA ERA 16 BITS', 'small'],
];

/** Créditos com rolagem. */
export class CreditsScene extends Phaser.Scene {
  constructor() {
    super('Credits');
  }

  create(): void {
    fadeIn(this);
    playMusic('menu');
    concreteBackdrop(this, 2, 3);
    this.add.image(24, 12, boardTexture(this, 208, 164)).setOrigin(0);
    const container = this.add.container(0, 0);
    LINES.forEach(([text, style], i) => container.add(pixelText(this, 128, 180 + i * 13, text, style).setOrigin(0.5)));
    const mask = this.make.graphics({}).fillRect(27, 15, 202, 158).createGeometryMask();
    container.setMask(mask);
    this.tweens.add({ targets: container, y: -LINES.length * 13 - 10, duration: 14000, repeat: -1 });
    pixelText(this, 128, 186, 'ENTER OU ESC PARA VOLTAR', 'small').setOrigin(0.5);
    const back = () => {
      playSfx('back');
      goTo(this, 'Title', { skipIntro: true });
    };
    onMenuNav(this, (a) => (a === 'confirm' || a === 'back') && back());
    this.input.on('pointerdown', back);
  }
}
