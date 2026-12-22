import Phaser from 'phaser';
import { registerArt } from '../art';

/**
 * Gera todas as texturas e segue para a tela-título. Os sprites de `references/` só são lidos no servidor
 * de desenvolvimento: no build, `import.meta.env.DEV` é falso e o módulo que os carrega é descartado.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    void this.boot();
  }

  private async boot(): Promise<void> {
    const local = import.meta.env.DEV ? await (await import('../art/local')).loadLocalArt() : undefined;
    registerArt(this, local);
    this.scene.start('Title');
  }
}
