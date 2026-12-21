import Phaser from 'phaser';
import { registerArt } from '../art';

/** Gera todas as texturas procedurais e segue para a tela-título. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    registerArt(this);
    this.scene.start('Title');
  }
}
