import Phaser from 'phaser';
import { BELT_DIR, Bomb, DEFAULT_RULES, DIR_VEC, Floor, tunnelPose, GameEvent, GameRules, GameState, getStage, MountKind, Player, StageTheme, Tile } from '../../shared';
import { BOMBER_FRAMES, ROLL_CENTER } from '../art/characters';
import { artSet } from '../art/artSet';
import { MOUNT_FRAMES } from '../art/mounts';
import { flameFrameIndex, FLAME_FRAMES } from '../art';
import { pixelText, setPixelText } from '../art/font';
import { SCREEN_W } from '../art/scenery';

export const CELL = 16;
export const ARENA_X = 8;
export const ARENA_Y = 24;

const DEPTH = { floor: 0, tunnel: 0.3, floorFx: 0.5, wall: 1, shadow: 2, item: 3, bomb: 4, flame: 5, actor: 10, fx: 400 };

const DISEASE_NAMES: Record<string, string> = {
  slow: 'LENTO', fast: 'VELOZ', reverse: 'INVERTIDO', diarrhea: 'BOMBAS!', constipation: 'SEM BOMBA', shortFuse: 'PAVIO CURTO',
};

interface ActorView {
  label: Phaser.GameObjects.BitmapText;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  deathStarted: boolean;
  mount: Phaser.GameObjects.Sprite;
  /** Até quando mostrar o quadro de habilidade da montaria (ms). */
  actUntil: number;
  celebrating: boolean;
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
  /** Origem dos itens espalhados na morte, por célula, até o sprite nascer. */
  private scatterFrom = new Map<string, { x: number; y: number }>();
  private shifted = new Set<number>();
  private readonly tunnels: Phaser.GameObjects.Graphics;
  private now = 0;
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
    this.tunnels = scene.add.graphics().setDepth(DEPTH.tunnel);
    for (const p of state.players) {
      const color = colors[p.id] ?? 0;
      const shadow = scene.add.image(0, 0, 'shadow').setAlpha(0.35).setDepth(DEPTH.shadow);
      const sprite = scene.add.sprite(0, 0, `bomber-${color}`, 0).setOrigin(0.5, 1);
      const label = pixelText(scene, 0, 0, '', 'small-red').setOrigin(0.5, 1).setDepth(DEPTH.fx);
      const mount = scene.add.sprite(0, 0, 'mount-dash', 0).setOrigin(0.5, 1).setVisible(false);
      this.actors.set(p.id, { sprite, shadow, label, mount, deathStarted: false, actUntil: 0, celebrating: false });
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
      if (e.type === 'itemScattered') this.scatterFrom.set(`${e.x},${e.y}`, { x: e.fromX, y: e.fromY });
      if (e.type === 'mounted') {
        const p = state.players.find((pl) => pl.id === e.player);
        if (p) {
          this.puff(p.x, p.y);
          this.floatText(p.x, p.y, artSet.mountNames[e.mount]);
        }
      }
      if (e.type === 'mountUsed') {
        const v = this.actors.get(e.player);
        if (v) v.actUntil = this.now + 260;
      }
      if (e.type === 'mountLost') this.throwMount(e.x, e.y, e.mount);
      if (e.type === 'warpEntered') this.puff(e.x + 0.5, e.y + 0.5);
      if (e.type === 'itemBurned' || e.type === 'playerDied') this.puff(e.type === 'itemBurned' ? e.x + 0.5 : NaN, e.type === 'itemBurned' ? e.y + 0.5 : NaN);
      if (e.type === 'explosion') this.scene.cameras.main.shake(90, 0.004);
      if (e.type === 'warped') this.puff(e.x, e.y);
      if (e.type === 'bombBounced') {
        const m = this.solids.find((_s, i) => state.tiles[i] === Tile.Bumper && Math.abs((i % state.width) - e.x) + Math.abs(Math.floor(i / state.width) - e.y) <= 1);
        if (m) this.scene.tweens.add({ targets: m, scaleY: 0.8, duration: 70, yoyo: true });
      }
    }
  }

  private floatText(cx: number, cy: number, text: string): void {
    const t = pixelText(this.scene, ARENA_X + cx * CELL, ARENA_Y + cy * CELL - 22, text, 'small-yellow').setOrigin(0.5, 1).setDepth(DEPTH.fx);
    // Perto das bordas, o texto é deslocado para caber na tela.
    const half = Math.ceil(t.width / 2) + 2;
    t.x = Phaser.Math.Clamp(t.x, half, SCREEN_W - half);
    this.scene.tweens.add({ targets: t, y: t.y - 10, alpha: { from: 1, to: 0 }, duration: 900, ease: 'Quad.easeIn', onComplete: () => t.destroy() });
  }

  /** Montaria perdida: é lançada para cima e some. */
  private throwMount(cx: number, cy: number, kind: MountKind): void {
    const s = this.scene.add.sprite(ARENA_X + cx * CELL, ARENA_Y + cy * CELL + 7, `mount-${kind}`, artSet.mountLostFrame).setOrigin(0.5, 1).setDepth(DEPTH.fx);
    this.scene.tweens.add({ targets: s, y: s.y - 26, duration: 260, ease: 'Quad.easeOut' });
    this.scene.tweens.add({ targets: s, angle: 200, alpha: { from: 1, to: 0 }, duration: 520, onComplete: () => s.destroy() });
    this.puff(cx, cy);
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
    this.now = timeMs;
    this.syncTiles(state);
    this.syncPushed(state);
    this.syncBreaking(state);
    this.syncItems(state);
    this.syncBombs(state, timeMs);
    this.syncFlames(state);
    this.tunnels.clear();
    for (const p of state.players) this.syncActor(p, timeMs);
  }

  /** Blocos empurrados: desloca a imagem do tile conforme o progresso até a próxima célula. */
  private syncPushed(state: GameState): void {
    for (const i of this.shifted) this.solids[i]?.setPosition(ARENA_X + (i % state.width) * CELL, ARENA_Y + Math.floor(i / state.width) * CELL);
    this.shifted.clear();
    for (const b of state.pushed) {
      const i = b.y * state.width + b.x;
      const v = DIR_VEC[b.dir];
      this.solids[i]?.setPosition(ARENA_X + (b.x + v.x * b.progress) * CELL, ARENA_Y + (b.y + v.y * b.progress) * CELL);
      this.shifted.add(i);
    }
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
        const key = `${it.x},${it.y}`;
        const from = this.scatterFrom.get(key);
        this.scatterFrom.delete(key);
        if (from) this.tossItem(s, from);
        else this.scene.tweens.add({ targets: s, scale: { from: 0.2, to: 1 }, duration: 180, ease: 'Back.easeOut' });
      }
    }
    for (const [id, s] of this.items) {
      if (!seen.has(id)) {
        s.destroy();
        this.items.delete(id);
      }
    }
  }

  /** Item espalhado na morte: voa em arco do jogador até a célula sorteada. */
  private tossItem(s: Phaser.GameObjects.Sprite, from: { x: number; y: number }): void {
    const to = { x: s.x, y: s.y };
    const fx = ARENA_X + from.x * CELL;
    const fy = ARENA_Y + from.y * CELL;
    const height = 24 + Math.abs(to.x - fx) * 0.12;
    s.setPosition(fx, fy).setDepth(DEPTH.fx - 1);
    this.scene.tweens.addCounter({
      from: 0, to: 1, duration: 520,
      onUpdate: (tw) => {
        const u = tw.getValue() ?? 1;
        if (s.active) s.setPosition(fx + (to.x - fx) * u, fy + (to.y - fy) * u - Math.sin(Math.PI * u) * height);
      },
      onComplete: () => s.active && s.setPosition(to.x, to.y).setDepth(DEPTH.item),
    });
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
        if (artSet.bombPulse) s.setScale(1 + pulse * 0.07, 1 - pulse * 0.07);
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
    view.mount.setVisible(false);
    if (!p.alive) {
      sprite.setVisible(false);
      shadow.setVisible(false);
      return;
    }
    if (view.celebrating) return;
    if (p.motion?.kind === 'tunnel') {
      this.syncTunnel(p, view, timeMs);
      return;
    }
    const lift = p.motion?.kind === 'hop' ? Math.sin(Math.PI * Math.min(1, p.motion.t / p.motion.dur)) * 14 : 0;
    const look = p.facing === 'left' || p.facing === 'right' ? 'side' : p.facing;
    const seat = p.mount && p.dyingTimer <= 0 ? artSet.seat[look] : 0;
    const flip = p.facing === 'left';
    sprite.setVisible(true).setPosition(px, py + 7 - lift - seat).setDepth(DEPTH.actor + p.y + (lift > 0 ? 20 : 0));
    shadow.setVisible(true).setPosition(px, py + 6);

    if (p.dyingTimer > 0) {
      const deathAnim = `b${color}-death`;
      const drawnDeath = this.scene.anims.exists(deathAnim);
      if (!view.deathStarted) {
        view.deathStarted = true;
        sprite.anims.stop();
        sprite.setScale(1).setAlpha(1).setAngle(0).setFrame(BOMBER_FRAMES.dazed).setFlipX(false).clearTint();
        this.puff(p.x, p.y);
        if (drawnDeath) {
          sprite.play(deathAnim);
          return;
        }
        const tl = this.scene.tweens.chain({
          targets: sprite,
          tweens: [
            { scaleX: 1.25, scaleY: 0.8, duration: 160, yoyo: true, repeat: 1 },
            { angle: 360, duration: 380 },
            { scaleX: 0.2, scaleY: 1.6, alpha: 0, duration: 260 },
          ],
        });
        tl.play();
      }
      if (!drawnDeath) sprite.setTint(Math.floor(timeMs / 70) % 2 ? 0xffffff : 0xff6060);
      return;
    }

    sprite.setScale(1).setAngle(0);
    if (p.mount) {
      this.syncMount(p, view, look, lift, timeMs);
    } else if (p.moving) {
      const key = `b${color}-walk-${look}`;
      if (sprite.anims.currentAnim?.key !== key || !sprite.anims.isPlaying) sprite.play(key);
    } else {
      sprite.anims.stop();
      // Pisca os olhos de tempos em tempos, cada personagem no seu ritmo.
      const blinking = look !== 'up' && (timeMs + p.id * 830) % 2900 < 130;
      sprite.setFrame(blinking ? BOMBER_FRAMES.blink[look] : BOMBER_FRAMES[look][0]);
    }
    sprite.setFlipX(flip);
    // Recém-derrubado da montaria: pisca enquanto está protegido.
    sprite.setAlpha(p.invulnTimer > 0 && Math.floor(timeMs / 60) % 2 ? 0.35 : 1);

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

  /** Animal sob o piloto sentado. De frente, a cabeça do animal cobre as pernas do piloto. */
  private syncMount(p: Player, view: ActorView, look: 'down' | 'up' | 'side', lift: number, timeMs: number): void {
    const { sprite, mount } = view;
    const key = `mount-${p.mount}`;
    const acting = timeMs < view.actUntil || p.motion !== null;
    const bob = p.moving && Math.floor(timeMs / 100) % 2 ? 1 : 0;
    const back = look === 'side' ? (p.facing === 'left' ? artSet.riderBack : -artSet.riderBack) : 0;
    mount.setVisible(true).setPosition(sprite.x, sprite.y + artSet.seat[look]).setFlipX(p.facing === 'left');
    mount.setDepth(sprite.depth + (look === 'down' ? 0.01 : -0.01));
    if (acting) {
      mount.anims.stop();
      mount.setTexture(key, MOUNT_FRAMES.act[look]);
    } else if (p.moving) {
      const anim = `${key}-${look}`;
      if (mount.anims.currentAnim?.key !== anim || !mount.anims.isPlaying) mount.play(anim);
    } else {
      mount.anims.stop();
      mount.setTexture(key, MOUNT_FRAMES[look][0]);
    }
    sprite.anims.stop();
    sprite.setFrame(BOMBER_FRAMES.sit[look]).setPosition(sprite.x + back, sprite.y - (lift > 0 ? 0 : bob));
  }

  /**
   * Viagem sob o gelo: mergulha no buraco, rola por um túnel e salta pela outra abertura.
   * O túnel é translúcido e fica logo acima do piso, atrás de blocos, itens, bombas e personagens.
   */
  private syncTunnel(p: Player, view: ActorView, timeMs: number): void {
    if (p.motion?.kind !== 'tunnel') return;
    const m = p.motion;
    const { sprite, shadow } = view;
    const pose = tunnelPose(m, this.rules);
    const at = (q: { x: number; y: number }) => ({ x: ARENA_X + q.x * CELL, y: ARENA_Y + q.y * CELL });
    const a = at(m.from);
    const b = at(m.to);
    const g = this.tunnels;
    // O tubo aparece ao entrar e some ao sair.
    const alpha = pose.phase === 'enter' ? pose.u : pose.phase === 'exit' ? 1 - pose.u : 1;
    for (const [w, color, o] of [[13, 0x2a5c94, 0.22], [9, 0x17386a, 0.26]] as const) {
      g.fillStyle(color, o * alpha);
      const x0 = Math.min(a.x, b.x) - w / 2;
      g.fillRect(x0, a.y - w / 2, Math.abs(b.x - a.x) + w, w);
      if (Math.abs(b.y - a.y) > 1) {
        const down = b.y > a.y;
        g.fillRect(b.x - w / 2, down ? a.y + w / 2 : b.y - w / 2, w, Math.abs(b.y - a.y));
      }
    }
    const pos = at(pose);
    const roll = BOMBER_FRAMES.roll[Math.floor(timeMs / 55) % 4];
    shadow.setVisible(false);
    sprite.anims.stop();
    sprite.clearTint().setVisible(true).setFrame(roll).setFlipX(m.to.x < m.from.x).setDepth(pose.phase === 'ride' ? DEPTH.tunnel + 0.1 : DEPTH.actor + pose.y);
    // Entrada: gira e encolhe para dentro. Saída: cresce num salto para fora.
    const size = pose.phase === 'enter' ? 1 - 0.4 * pose.u : pose.phase === 'exit' ? 0.6 + 0.4 * pose.u : 0.6;
    const jump = pose.phase === 'enter' ? Math.sin(Math.PI * Math.min(1, pose.u * 1.2)) * 6 : pose.phase === 'exit' ? Math.sin(Math.PI * pose.u) * 14 : 0;
    sprite.setScale(size).setAlpha(pose.phase === 'ride' ? 0.75 : 1).setPosition(pos.x, pos.y + ROLL_CENTER * size - jump);
  }

  /** Pose de vitória para o vencedor do round. */
  celebrate(playerId: number): void {
    const view = this.actors.get(playerId);
    if (!view) return;
    const color = this.colors[playerId] ?? 0;
    view.celebrating = true;
    view.mount.setVisible(false);
    view.sprite.clearTint().setScale(1).setAlpha(1).setFlipX(false).play(`b${color}-win`);
    this.scene.tweens.add({ targets: view.sprite, y: view.sprite.y - 6, duration: 180, yoyo: true, repeat: -1, ease: 'Quad.easeOut' });
  }
}
