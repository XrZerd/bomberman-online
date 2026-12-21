import Phaser from 'phaser';
import { BELT_DIR, Bomb, DEFAULT_RULES, DIR_VEC, Floor, GameEvent, GameRules, GameState, getStage, Player, StageTheme, Tile } from '../../shared';
import { BOMBER_FRAMES } from '../art/characters';
import { flameFrameIndex, FLAME_FRAMES } from '../art';
import { pixelText, setPixelText } from '../art/font';

export const CELL = 16;
export const ARENA_X = 8;
export const ARENA_Y = 24;

const DEPTH = { floor: 0, floorFx: 0.5, wall: 1, shadow: 2, item: 3, bomb: 4, flame: 5, actor: 10, fx: 400 };

const DISEASE_NAMES: Record<string, string> = {
  slow: 'LENTO', fast: 'VELOZ', reverse: 'INVERTIDO', diarrhea: 'BOMBAS!', constipation: 'SEM BOMBA', shortFuse: 'PAVIO CURTO',
};

interface ActorView {
  label: Phaser.GameObjects.BitmapText;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  deathStarted: boolean;
}

/**
 * Desenha um GameState com sprites do Phaser. Não altera o estado: só lê e reage aos eventos.
 * A mesma classe servirá para o modo online, alimentada pelos snapshots do servidor.
 */
export class ArenaView {
  private readonly theme: StageTheme;
  private floors: Phaser.GameObjects.Image[] = [];
  private solids: (Phaser.GameObjects.Image | null)[] = [];
  private lastTiles: Tile[] = [];
  private actors = new Map<number, ActorView>();
  private bombs = new Map<number, Phaser.GameObjects.Sprite>();
  private items = new Map<number, Phaser.GameObjects.Sprite>();
  private breaking = new Map<string, Phaser.GameObjects.Sprite>();
  private flamePool: Phaser.GameObjects.Image[] = [];
  /** Células com bloco de pressão ainda caindo (o tile só aparece quando ele pousa). */
  private falling = new Set<number>();

  constructor(private readonly scene: Phaser.Scene, state: GameState, private readonly colors: Record<number, number>, private readonly rules: GameRules = DEFAULT_RULES) {
    this.theme = getStage(state.stageId).theme;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const f = scene.add.image(ARENA_X + x * CELL, ARENA_Y + y * CELL, `${this.theme}-floor`, (x * 7 + y * 3) % 3).setOrigin(0).setDepth(DEPTH.floor);
        this.floors.push(f);
        this.solids.push(null);
      }
    }
    this.addFloorFeatures(state);
    this.lastTiles = state.tiles.map(() => -1 as Tile);
    this.syncTiles(state);
    for (const p of state.players) {
      const color = colors[p.id] ?? 0;
      const shadow = scene.add.image(0, 0, 'shadow').setAlpha(0.35).setDepth(DEPTH.shadow);
      const sprite = scene.add.sprite(0, 0, `bomber-${color}`, 0).setOrigin(0.5, 1);
      const label = pixelText(scene, 0, 0, '', 'small-red').setOrigin(0.5, 1).setDepth(DEPTH.fx);
      this.actors.set(p.id, { sprite, shadow, label, deathStarted: false });
    }
    this.update(state, 0);
  }

  /** Piso especial: buracos, trincheira, esteiras e túneis (fixos durante o round). */
  private addFloorFeatures(state: GameState): void {
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < state.width && y < state.height ? state.floor[y * state.width + x] : Floor.Plain);
    const ANGLE: Record<string, number> = { right: 0, down: 90, left: 180, up: -90 };
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const f = at(x, y);
        const cx = ARENA_X + x * CELL + 8;
        const cy = ARENA_Y + y * CELL + 8;
        if (f === Floor.Warp) this.scene.add.sprite(cx, cy, 'warp', 0).setDepth(DEPTH.floorFx).play('warp');
        else if (f === Floor.Fuse) {
          const mask = (at(x, y - 1) === Floor.Fuse ? 1 : 0) | (at(x, y + 1) === Floor.Fuse ? 2 : 0) |
            (at(x - 1, y) === Floor.Fuse ? 4 : 0) | (at(x + 1, y) === Floor.Fuse ? 8 : 0);
          this.scene.add.image(cx, cy, 'fuse', mask).setDepth(DEPTH.floorFx);
        } else if (BELT_DIR[f]) {
          this.scene.add.sprite(cx, cy, 'belt', 0).setDepth(DEPTH.floorFx).setAngle(ANGLE[BELT_DIR[f]!]).play('belt');
        } else if (f === Floor.Tunnel) {
          const side = x === 0 || x === state.width - 1 ? 90 : 0;
          this.scene.add.image(cx, cy, 'tunnel').setDepth(DEPTH.floorFx).setAngle(side);
        }
      }
    }
  }

  private solidKey(state: GameState, x: number, y: number, t: Tile): string | null {
    if (t === Tile.Bumper) return 'bumper';
    if (t === Tile.Block) return `${this.theme}-block`;
    if (t === Tile.Wall) {
      const border = x === 0 || y === 0 || x === state.width - 1 || y === state.height - 1;
      return `${this.theme}-${border ? 'wall' : 'pillar'}`;
    }
    return null;
  }

  private syncTiles(state: GameState): void {
    for (let i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i] === this.lastTiles[i] || this.falling.has(i)) continue;
      this.lastTiles[i] = state.tiles[i];
      const x = i % state.width;
      const y = Math.floor(i / state.width);
      const key = this.solidKey(state, x, y, state.tiles[i]);
      this.solids[i]?.destroy();
      this.solids[i] = key
        ? this.scene.add.image(ARENA_X + x * CELL, ARENA_Y + y * CELL, key).setOrigin(0).setDepth(DEPTH.wall)
        : null;
      this.refreshFloor(state, x, y + 1);
      this.refreshFloor(state, x, y);
    }
  }

  /** Chão com sombra quando há algo sólido logo acima. */
  private refreshFloor(state: GameState, x: number, y: number): void {
    if (y >= state.height) return;
    const i = y * state.width + x;
    const above = y > 0 && state.tiles[i - state.width] !== Tile.Floor && !this.falling.has(i - state.width);
    this.floors[i].setTexture(`${this.theme}-${above ? 'floorS' : 'floor'}`, (x * 7 + y * 3) % 3);
  }

  handleEvents(state: GameState, events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'pressureBlock') this.dropPressureBlock(state, e.x, e.y);
      if (e.type === 'itemRevealed') {
        // Aparecimento do item com um pequeno "pulo".
        const s = this.items.get(state.items.find((it) => it.x === e.x && it.y === e.y)?.id ?? -1);
        if (s) this.scene.tweens.add({ targets: s, scale: { from: 0.2, to: 1 }, duration: 180, ease: 'Back.easeOut' });
      }
      if (e.type === 'itemBurned' || e.type === 'playerDied') this.puff(e.type === 'itemBurned' ? e.x + 0.5 : NaN, e.type === 'itemBurned' ? e.y + 0.5 : NaN);
      if (e.type === 'explosion') this.scene.cameras.main.shake(90, 0.004);
      if (e.type === 'warped') this.puff(e.x, e.y);
      if (e.type === 'bombBounced') {
        const m = this.solids.find((_s, i) => state.tiles[i] === Tile.Bumper && Math.abs((i % state.width) - e.x) + Math.abs(Math.floor(i / state.width) - e.y) <= 1);
        if (m) this.scene.tweens.add({ targets: m, scaleY: 0.8, duration: 70, yoyo: true });
      }
    }
  }

  private puff(cx: number, cy: number): void {
    if (Number.isNaN(cx)) return;
    const s = this.scene.add.sprite(ARENA_X + cx * CELL, ARENA_Y + cy * CELL, 'puff', 0).setDepth(DEPTH.fx);
    this.scene.tweens.addCounter({
      from: 0, to: 3, duration: 320,
      onUpdate: (tw) => s.setFrame(Math.floor(tw.getValue() ?? 0)),
      onComplete: () => s.destroy(),
    });
  }

  private dropPressureBlock(state: GameState, x: number, y: number): void {
    const i = y * state.width + x;
    this.falling.add(i);
    const key = this.solidKey(state, x, y, Tile.Wall) ?? `${this.theme}-pillar`;
    const block = this.scene.add.image(ARENA_X + x * CELL, ARENA_Y + y * CELL - 48, key).setOrigin(0).setDepth(DEPTH.actor + y + 1);
    this.scene.tweens.add({
      targets: block,
      y: ARENA_Y + y * CELL,
      duration: 180,
      ease: 'Quad.easeIn',
      onComplete: () => {
        block.destroy();
        this.falling.delete(i);
        this.lastTiles[i] = -1 as Tile;
        this.syncTiles(state);
        this.puff(x + 0.5, y + 0.7);
      },
    });
  }

  update(state: GameState, timeMs: number): void {
    this.syncTiles(state);
    this.syncBreaking(state);
    this.syncItems(state);
    this.syncBombs(state, timeMs);
    this.syncFlames(state);
    for (const p of state.players) this.syncActor(p, timeMs);
  }

  private syncBreaking(state: GameState): void {
    const seen = new Set<string>();
    for (const b of state.breaking) {
      const k = `${b.x},${b.y}`;
      seen.add(k);
      let s = this.breaking.get(k);
      if (!s) {
        s = this.scene.add.sprite(ARENA_X + b.x * CELL, ARENA_Y + b.y * CELL, `${this.theme}-break`, 0).setOrigin(0).setDepth(DEPTH.wall + 0.5);
        this.breaking.set(k, s);
        this.solids[b.y * state.width + b.x]?.setVisible(false);
      }
      const t = 1 - b.timer / this.rules.blockBreakTime;
      s.setFrame(Math.min(5, Math.floor(t * 6)));
    }
    for (const [k, s] of this.breaking) {
      if (!seen.has(k)) {
        s.destroy();
        this.breaking.delete(k);
      }
    }
  }

  private syncItems(state: GameState): void {
    const seen = new Set<number>();
    for (const it of state.items) {
      seen.add(it.id);
      if (!this.items.has(it.id)) {
        const s = this.scene.add.sprite(ARENA_X + it.x * CELL + 8, ARENA_Y + it.y * CELL + 8, `item-${it.type}`, 0).setDepth(DEPTH.item);
        s.play(`item-${it.type}`);
        this.items.set(it.id, s);
      }
    }
    for (const [id, s] of this.items) {
      if (!seen.has(id)) {
        s.destroy();
        this.items.delete(id);
      }
    }
  }

  private bombPos(b: Bomb): { x: number; y: number; lift: number } {
    if (b.slide) {
      const v = DIR_VEC[b.slide.dir];
      return { x: b.x + v.x * b.slide.progress, y: b.y + v.y * b.slide.progress, lift: 0 };
    }
    if (b.flight) {
      const v = DIR_VEC[b.flight.dir];
      const t = (b.flight.hopsDone + b.flight.progress) / b.flight.totalHops;
      return { x: b.x + v.x * b.flight.progress, y: b.y + v.y * b.flight.progress, lift: Math.sin(Math.PI * t) * 20 + 2 };
    }
    return { x: b.x, y: b.y, lift: 0 };
  }

  private syncBombs(state: GameState, timeMs: number): void {
    const seen = new Set<number>();
    for (const b of state.bombs) {
      seen.add(b.id);
      let s = this.bombs.get(b.id);
      const kind = b.remote ? 'remote' : b.pierce ? 'pierce' : 'normal';
      if (!s) {
        s = this.scene.add.sprite(0, 0, `bomb-${kind}`).play(`bomb-${kind}`);
        this.bombs.set(b.id, s);
        this.scene.tweens.add({ targets: s, scale: { from: 1.4, to: 1 }, duration: 120 });
      }
      const pos = this.bombPos(b);
      s.setPosition(ARENA_X + pos.x * CELL + 8, ARENA_Y + pos.y * CELL + 8 - pos.lift);
      s.setDepth(b.flight ? DEPTH.actor + 50 : DEPTH.bomb);
      if (!b.flight && !this.scene.tweens.isTweening(s)) {
        // Pulsa mais rápido conforme o pavio acaba.
        const urgency = b.remote ? 0.3 : 1 - Math.max(0, b.timer) / this.rules.fuseTime;
        const pulse = Math.sin(timeMs * (0.008 + urgency * 0.03));
        s.setScale(1 + pulse * 0.07, 1 - pulse * 0.07);
        s.setTint(urgency > 0.8 && Math.floor(timeMs / 60) % 2 === 0 ? 0xff9090 : 0xffffff);
      }
    }
    for (const [id, s] of this.bombs) {
      if (!seen.has(id)) {
        s.destroy();
        this.bombs.delete(id);
      }
    }
  }

  private syncFlames(state: GameState): void {
    while (this.flamePool.length < state.flames.length) {
      this.flamePool.push(this.scene.add.image(0, 0, 'flames', 0).setOrigin(0).setDepth(DEPTH.flame));
    }
    this.flamePool.forEach((img, i) => {
      const f = state.flames[i];
      if (!f) {
        img.setVisible(false);
        return;
      }
      const phase = 1 - f.timer / this.rules.flameTime;
      const frame = Math.min(FLAME_FRAMES - 1, Math.floor(phase * FLAME_FRAMES));
      img.setVisible(true).setPosition(ARENA_X + f.x * CELL, ARENA_Y + f.y * CELL).setFrame(flameFrameIndex(f.mask, f.center, frame));
    });
  }

  private syncActor(p: Player, timeMs: number): void {
    const view = this.actors.get(p.id);
    if (!view) return;
    const { sprite, shadow, label } = view;
    const showLabel = p.alive && p.dyingTimer <= 0 && p.disease !== null;
    label.setVisible(showLabel);
    if (showLabel) {
      setPixelText(label, DISEASE_NAMES[p.disease!]);
      label.setPosition(Math.round(ARENA_X + p.x * CELL), Math.round(ARENA_Y + p.y * CELL - 16));
    }
    const color = this.colors[p.id] ?? 0;
    const px = ARENA_X + p.x * CELL;
    const py = ARENA_Y + p.y * CELL;
    if (!p.alive) {
      sprite.setVisible(false);
      shadow.setVisible(false);
      return;
    }
    sprite.setPosition(px, py + 7).setDepth(DEPTH.actor + p.y);
    shadow.setPosition(px, py + 6);

    if (p.dyingTimer > 0) {
      if (!view.deathStarted) {
        view.deathStarted = true;
        sprite.anims.stop();
        sprite.setFrame(BOMBER_FRAMES.dazed).setFlipX(false);
        const tl = this.scene.tweens.chain({
          targets: sprite,
          tweens: [
            { scaleX: 1.25, scaleY: 0.8, duration: 160, yoyo: true, repeat: 1 },
            { angle: 360, duration: 380 },
            { scaleX: 0.2, scaleY: 1.6, alpha: 0, duration: 260 },
          ],
        });
        tl.play();
        this.puff(p.x, p.y);
      }
      sprite.setTint(Math.floor(timeMs / 70) % 2 ? 0xffffff : 0xff6060);
      return;
    }

    if (p.moving) {
      const view3 = p.facing === 'left' || p.facing === 'right' ? 'side' : p.facing;
      const key = `b${color}-walk-${view3}`;
      if (sprite.anims.currentAnim?.key !== key || !sprite.anims.isPlaying) sprite.play(key);
    } else {
      sprite.anims.stop();
      const f = p.facing === 'up' ? BOMBER_FRAMES.up[0] : p.facing === 'down' ? BOMBER_FRAMES.down[0] : BOMBER_FRAMES.side[0];
      sprite.setFrame(f);
    }
    sprite.setFlipX(p.facing === 'left');

    // Efeitos de estado: colete pisca branco, doença pisca roxo.
    if (p.vestTimer > 0) {
      const blink = p.vestTimer < 2 ? 50 : 110;
      sprite.setTintFill(Math.floor(timeMs / blink) % 2 ? 0xffffff : 0x80d0ff);
      if (Math.floor(timeMs / blink) % 3 !== 0) sprite.clearTint();
    } else if (p.disease) {
      if (Math.floor(timeMs / 120) % 2) sprite.setTint(0xc070ff);
      else sprite.clearTint();
    } else {
      sprite.clearTint();
    }
  }

  /** Pose de vitória para o vencedor do round. */
  celebrate(playerId: number): void {
    const view = this.actors.get(playerId);
    if (!view) return;
    const color = this.colors[playerId] ?? 0;
    view.sprite.clearTint().setFlipX(false).play(`b${color}-win`);
    this.scene.tweens.add({ targets: view.sprite, y: view.sprite.y - 6, duration: 180, yoyo: true, repeat: -1, ease: 'Quad.easeOut' });
  }
}
