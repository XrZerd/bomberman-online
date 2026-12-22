import Phaser from 'phaser';
import { ItemType, MOUNT_KINDS, StageTheme } from '../../shared';
import { BOMBER_FRAME_COUNT, BOMBERS, bomberSheet, headIcon, shadowPx } from './characters';
import { glyph, registerFonts } from './font';
import type { LocalArt } from './local';
import { MOUNT_FRAMES, mountSheet } from './mounts';
import { bombFrames, BombKind, flameFrame, itemFrames, puffFrames } from './objects';
import { addFrames, addImage, Px } from './pixel';
import { boardPx, cityPx, cloudPx, concretePx, hudBarPx, hudBoxPx, logoPx, skyPx, statusBarPx } from './scenery';
import { buildTheme } from './tiles';
import { beltFrames, bumperPx, fuseFrames, tunnelPx, warpFrames } from './floorArt';

export const ITEM_TYPES: ItemType[] = ['bombUp', 'fireUp', 'fullFire', 'speedUp', 'kick', 'glove', 'remote', 'pierce', 'vest', 'skull', 'egg'];
export const THEMES: StageTheme[] = ['classic', 'ice', 'canal', 'trench', 'garden', 'factory', 'forest'];
export const FLAME_FRAMES = 5;

export function flameFrameIndex(mask: number, center: boolean, frame: number): number {
  return ((center ? 16 : 0) + mask) * FLAME_FRAMES + frame;
}

/**
 * Gera todas as texturas do jogo e as animações básicas.
 * `local` substitui parte da arte do projeto pelos sprites locais, quando houver.
 */
export function registerArt(scene: Phaser.Scene, local: LocalArt = {}): void {
  const tx = scene.textures;
  registerFonts(scene);

  BOMBERS.forEach((pal, i) => {
    const own = local.bombers?.[i];
    const frames = own?.frames ?? bomberSheet(pal);
    addFrames(tx, `bomber-${i}`, frames);
    addImage(tx, `head-${i}`, own?.head ?? headIcon(pal));
    addImage(tx, `head-dead-${i}`, own?.deadHead ?? headIcon(pal, true));
    const a = scene.anims;
    const mk = (key: string, frames: number[], rate: number, repeat = -1) => {
      if (!a.exists(key)) a.create({ key, frames: frames.map((f) => ({ key: `bomber-${i}`, frame: f })), frameRate: rate, repeat });
    };
    mk(`b${i}-walk-down`, [1, 0, 2, 0], 9);
    mk(`b${i}-walk-up`, [4, 3, 5, 3], 9);
    mk(`b${i}-walk-side`, [7, 6, 8, 6], 9);
    mk(`b${i}-win`, [9, 10], 4);
    if (frames.length > BOMBER_FRAME_COUNT) mk(`b${i}-death`, frames.map((_, f) => f).slice(BOMBER_FRAME_COUNT), 9, 0);
  });
  for (const kind of MOUNT_KINDS) {
    addFrames(tx, `mount-${kind}`, local.mounts?.[kind] ?? mountSheet(kind));
    for (const v of ['down', 'up', 'side'] as const) {
      const key = `mount-${kind}-${v}`;
      const [idle, a, b] = MOUNT_FRAMES[v];
      if (!scene.anims.exists(key)) {
        scene.anims.create({ key, frames: [a, idle, b, idle].map((f) => ({ key: `mount-${kind}`, frame: f })), frameRate: 10, repeat: -1 });
      }
    }
  }
  addImage(tx, 'shadow', shadowPx());

  for (const theme of THEMES) {
    const t = buildTheme(theme);
    addFrames(tx, `${theme}-floor`, t.floor);
    addFrames(tx, `${theme}-floorS`, t.floorShadow);
    addImage(tx, `${theme}-wall`, t.wall);
    addImage(tx, `${theme}-pillar`, t.pillar);
    addImage(tx, `${theme}-block`, t.block);
    addFrames(tx, `${theme}-break`, t.breakFrames);
  }

  addFrames(tx, 'warp', warpFrames(0xd8f0ff));
  addFrames(tx, 'fuse', fuseFrames());
  addFrames(tx, 'belt', beltFrames());
  addImage(tx, 'tunnel', tunnelPx());
  addImage(tx, 'bumper', bumperPx());
  const anim = (key: string, frames: number, rate: number) => {
    if (!scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(key, { start: 0, end: frames - 1 }), frameRate: rate, repeat: -1 });
  };
  anim('warp', 4, 6);
  anim('belt', 4, 10);

  for (const kind of ['normal', 'remote', 'pierce'] as BombKind[]) {
    addFrames(tx, `bomb-${kind}`, local.bombs?.[kind] ?? bombFrames(kind));
    if (!scene.anims.exists(`bomb-${kind}`)) {
      scene.anims.create({ key: `bomb-${kind}`, frames: scene.anims.generateFrameNumbers(`bomb-${kind}`, { start: 0, end: 3 }), frameRate: local.bombs ? 6 : 12, repeat: -1 });
    }
  }

  const flame = local.flame ?? flameFrame;
  const flames: Px[] = [];
  for (const center of [false, true]) for (let mask = 0; mask < 16; mask++) for (let f = 0; f < FLAME_FRAMES; f++) flames.push(flame(mask, center, f));
  addFrames(tx, 'flames', flames);

  for (const type of ITEM_TYPES) {
    addFrames(tx, `item-${type}`, local.items?.[type] ?? itemFrames(type));
    if (!scene.anims.exists(`item-${type}`)) {
      scene.anims.create({ key: `item-${type}`, frames: scene.anims.generateFrameNumbers(`item-${type}`, { start: 0, end: 1 }), frameRate: 4, repeat: -1 });
    }
  }
  addFrames(tx, 'puff', puffFrames());

  addImage(tx, 'sky', skyPx());
  for (let i = 0; i < 3; i++) addImage(tx, `cloud-${i}`, cloudPx(i + 3, 48 + i * 16, 18 + i * 4));
  addImage(tx, 'city-far', cityPx(4, true));
  addImage(tx, 'city-near', cityPx(9, false));
  addImage(tx, 'concrete', concretePx());
  addImage(tx, 'hudbar', hudBarPx());
  addImage(tx, 'hudbox-20', hudBoxPx(20));
  addImage(tx, 'hudbox-36', hudBoxPx(36));
  addImage(tx, 'statusbar', statusBarPx());
  addImage(tx, 'logo', logoPx(glyph));
}

/** Painel verde com moldura no tamanho pedido (gerado sob demanda). */
export function boardTexture(scene: Phaser.Scene, w: number, h: number): string {
  const key = `board-${w}x${h}`;
  if (!scene.textures.exists(key)) addImage(scene.textures, key, boardPx(w, h));
  return key;
}
