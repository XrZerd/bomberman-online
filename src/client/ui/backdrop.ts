import Phaser from 'phaser';
import { SCREEN_H, SCREEN_W } from '../art/scenery';

/** Cenário dos menus: muro de concreto e rua com dois bombardeiros e uma bomba acesa. */
export function concreteBackdrop(scene: Phaser.Scene, leftColor = 0, rightColor = 1): void {
  scene.add.image(0, 0, 'concrete').setOrigin(0);
  const y = 228;
  for (const [x, c, flip] of [[52, leftColor, false], [204, rightColor, true]] as const) {
    scene.add.image(x, y + 1, 'shadow').setAlpha(0.35);
    const b = scene.add.sprite(x, y + 3, `bomber-${c}`, 0).setOrigin(0.5, 1).setFlipX(flip);
    b.play(`b${c}-win`);
    b.anims.msPerFrame = 600 + c * 37;
  }
  const bomb = scene.add.sprite(128, y - 6, 'bomb-normal').play('bomb-normal');
  scene.tweens.add({ targets: bomb, scaleX: 1.08, scaleY: 0.94, duration: 300, yoyo: true, repeat: -1 });
}

/** Fade de entrada e helper de troca de cena com fade de saída. */
export function fadeIn(scene: Phaser.Scene): void {
  (scene as Phaser.Scene & { leaving?: boolean }).leaving = false;
  scene.input.enabled = true;
  scene.cameras.main.fadeIn(220, 0, 0, 0);
}

export function goTo(scene: Phaser.Scene, key: string, data?: object): void {
  const cam = scene.cameras.main;
  if ((scene as Phaser.Scene & { leaving?: boolean }).leaving) return;
  (scene as Phaser.Scene & { leaving?: boolean }).leaving = true;
  scene.input.enabled = false;
  cam.fadeOut(200, 0, 0, 0);
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start(key, data));
}

export function centerX(): number {
  return SCREEN_W / 2;
}

export function screenH(): number {
  return SCREEN_H;
}
