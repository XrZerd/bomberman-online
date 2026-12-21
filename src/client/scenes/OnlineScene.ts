import Phaser from 'phaser';
import { boardTexture } from '../art';
import { pixelText } from '../art/font';
import { playSfx } from '../audio/sound';
import { onMenuNav } from '../input/controls';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';

/**
 * O modo online é a Etapa 2 do projeto (servidor autoritativo com Socket.IO).
 * Esta tela informa isso de forma honesta em vez de simular salas que não existem.
 */
export class OnlineScene extends Phaser.Scene {
  constructor() {
    super('Online');
  }

  create(): void {
    fadeIn(this);
    concreteBackdrop(this, 1, 3);
    pixelText(this, 128, 14, 'JOGAR ONLINE', 'big-orange').setOrigin(0.5);
    this.add.image(24, 32, boardTexture(this, 208, 120)).setOrigin(0);
    const lines = [
      ['EM CONSTRUÇÃO', 'big-white'],
      ['', 'small'],
      ['SALAS COM CÓDIGO, LOBBY E', 'small'],
      ['PARTIDAS DE 2 A 4 JOGADORES', 'small'],
      ['CHEGAM NA PRÓXIMA ETAPA.', 'small'],
      ['', 'small'],
      ['A SIMULAÇÃO JÁ ESTÁ PRONTA', 'small-yellow'],
      ['PARA RODAR NO SERVIDOR.', 'small-yellow'],
    ];
    lines.forEach(([t, s], i) => pixelText(this, 128, 50 + i * 12, t, s).setOrigin(0.5));
    pixelText(this, 128, 172, 'ENTER OU ESC PARA VOLTAR', 'small').setOrigin(0.5);
    const back = () => {
      playSfx('back');
      goTo(this, 'Title', { skipIntro: true });
    };
    onMenuNav(this, (a) => (a === 'confirm' || a === 'back') && back());
    this.input.on('pointerdown', back);
  }
}
