import Phaser from 'phaser';
import { pixelText } from '../art/font';
import { SCREEN_H, SCREEN_W } from '../art/scenery';

/** Texto grande que aparece com "pulo", fica `hold` ms e some. Usado em rounds, avisos e resultados. */
export function banner(scene: Phaser.Scene, text: string, style: string, hold: number, scale = 2): Phaser.GameObjects.BitmapText {
  const t = pixelText(scene, SCREEN_W / 2, SCREEN_H / 2 - 8, text, style).setOrigin(0.5).setScale(0).setDepth(2000);
  scene.tweens.add({
    targets: t,
    scale,
    duration: 180,
    ease: 'Back.easeOut',
    onComplete: () => {
      if (!t.active) return;
      scene.tweens.add({ targets: t, scale: 0, alpha: 0, delay: hold, duration: 160, ease: 'Quad.easeIn', onComplete: () => t.destroy() });
    },
  });
  return t;
}
