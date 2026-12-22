import Phaser from 'phaser';
import { Dir, DT, fromSnapshot, mergeSnapshot, GameRules, GameState, LobbyState, predictPlayer, SNAPSHOT_EVERY, Snapshot, TICK_RATE, withRules } from '../../shared';
import { pixelText, setPixelText } from '../art/font';
import { SCREEN_H, SCREEN_W } from '../art/scenery';
import { playEventSounds } from '../audio/eventSounds';
import { playMusic, playSfx, stopMusic } from '../audio/sound';
import { stageSong } from '../audio/songs';
import { GameControls } from '../input/controls';
import { net } from '../net/connection';
import { ArenaView } from '../render/ArenaView';
import { fadeIn, goTo } from '../ui/backdrop';
import { banner } from '../ui/banner';
import { Hud } from '../ui/hud';
import { MenuBoard } from '../ui/menu';

/** Intervalo esperado entre snapshots (ms). */
const SNAPSHOT_MS = (SNAPSHOT_EVERY / TICK_RATE) * 1000;

/**
 * Partida online. O servidor é a autoridade: esta cena só envia inputs e desenha os snapshots,
 * interpolando a posição dos jogadores entre os dois últimos para suavizar o movimento.
 */
export class OnlineGameScene extends Phaser.Scene {
  private view!: ArenaView;
  private hud!: Hud;
  private controls!: GameControls;
  private state!: GameState;
  private prev: Snapshot | null = null;
  private cur: Snapshot | null = null;
  private curAt = 0;
  private rules!: GameRules;
  /** Inputs enviados e ainda não confirmados pelo servidor (para a predição). */
  private pending: { seq: number; dir: Dir | null }[] = [];
  private ack = -1;
  private acc = 0;
  private pendingBomb = false;
  private pendingAction = false;
  private pendingMount = false;
  private menu: MenuBoard | null = null;
  private menuLayer: Phaser.GameObjects.GameObject[] = [];
  private notice!: Phaser.GameObjects.BitmapText;
  private phase = '';
  private ended = false;

  constructor() {
    super('OnlineGame');
  }

  create(): void {
    fadeIn(this);
    const round = net.round;
    const lobby = net.lobby;
    if (!round || !lobby) {
      goTo(this, 'Online');
      return;
    }
    this.prev = null;
    this.cur = round.state;
    this.curAt = performance.now();
    this.pending = [];
    this.ack = -1;
    this.acc = 0;
    this.pendingBomb = this.pendingAction = this.pendingMount = false;
    this.menu = null;
    this.menuLayer = [];
    this.ended = false;
    this.state = fromSnapshot(round.state);
    const rules = withRules({ roundTime: lobby.settings.roundTime });
    this.rules = rules;
    const wins: Record<number, number> = {};
    for (const s of lobby.seats) wins[s.id] = s.wins;
    this.cameras.main.setBackgroundColor(0x101018);
    this.view = new ArenaView(this, this.state, round.colors, rules);
    this.hud = new Hud(this, this.state, round.colors, wins, net.playerId, rules);
    this.controls = new GameControls(this);
    this.input.keyboard!.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');
    this.notice = pixelText(this, SCREEN_W / 2, 36, '', 'small-red').setOrigin(0.5).setDepth(2500);
    playMusic(stageSong(this.state.stageId));

    // O lobby do novo round pode chegar logo depois do roundStart: fora de 'playing', é contagem.
    this.phase = lobby.phase === 'playing' ? 'playing' : 'countdown';
    if (this.phase === 'countdown') {
      pixelText(this, SCREEN_W / 2, SCREEN_H / 2 - 34, `ROUND ${round.round}`, 'big-white').setOrigin(0.5).setDepth(2000).setName('roundLabel');
      banner(this, 'PRONTO?', 'big-orange', 900).setName('ready');
    }

    net.onLost(this, () => {
      playSfx('error');
      goTo(this, 'Online');
    });
    net.onLobby(this, (l) => this.onLobby(l));
    net.onRound(this, () => this.scene.restart());
    net.onDrop(this, () => setPixelText(this.notice, 'CONEXÃO PERDIDA - RECONECTANDO...'));
  }

  private onLobby(l: LobbyState): void {
    if (l.phase === 'playing' && this.phase === 'countdown') {
      this.children.getByName('roundLabel')?.destroy();
      const ready = this.children.getByName('ready');
      if (ready) {
        this.tweens.killTweensOf(ready);
        ready.destroy();
      }
      banner(this, 'VAI!', 'big-green', 250, 3);
      playSfx('select');
      this.controls.reset();
    }
    if (l.phase === 'roundEnd' && !this.ended && this.phase === 'playing') this.showRoundEnd(net.lastRoundEnd?.winner ?? l.lastWinner);
    if (l.phase === 'matchEnd') goTo(this, 'OnlineResult');
    if (l.phase === 'lobby') goTo(this, 'Lobby');
    const drops = l.seats.filter((s) => !s.isBot && !s.connected).map((s) => s.name);
    setPixelText(this.notice, drops.length > 0 ? `${drops.join(', ')} CAIU` : '');
    this.phase = l.phase;
  }

  private showRoundEnd(winner: number | null): void {
    this.ended = true;
    const me = net.playerId;
    if (winner !== null) this.view.celebrate(winner);
    stopMusic();
    playSfx(winner === me ? 'win' : 'lose');
    const name = net.lobby?.seats.find((s) => s.id === winner)?.name ?? '';
    const text = winner === me ? 'VOCÊ VENCEU!' : winner === null ? 'EMPATE!' : `${name} VENCEU`;
    banner(this, text, winner === me ? 'big-orange' : winner === null ? 'big-white' : 'big-blue', 2000);
  }

  /** Envia um input por tick de simulação (60 Hz), como o servidor consome. */
  private sendInputs(deltaMs: number): void {
    const menuOpen = this.menu !== null;
    this.pendingBomb ||= !menuOpen && this.controls.consume('bomb');
    this.pendingAction ||= !menuOpen && this.controls.consume('action');
    this.pendingMount ||= !menuOpen && this.controls.consume('mount');
    this.acc += Math.min(deltaMs / 1000, 0.1);
    while (this.acc >= DT) {
      this.acc -= DT;
      const dir = menuOpen ? null : this.controls.dir();
      const seq = net.sendInput(dir, this.pendingBomb, this.pendingAction, this.pendingMount);
      this.pendingBomb = this.pendingAction = this.pendingMount = false;
      this.pending.push({ seq, dir });
    }
    if (this.pending.length > 180) this.pending.splice(0, this.pending.length - 180);
  }

  update(time: number, deltaMs: number): void {
    const now = performance.now();
    if (this.controls.consume('pause') && !this.menu) this.openMenu();
    if (!this.ended && this.phase === 'playing') this.sendInputs(deltaMs);

    // Consome os snapshots que chegaram desde o último frame.
    const events = [];
    while (net.snapshots.length > 0) {
      const { msg, at } = net.snapshots.shift()!;
      this.prev = this.cur;
      this.cur = this.cur ? mergeSnapshot(this.cur, msg.state) : { ...msg.state, tiles: this.state.tiles, floor: this.state.floor };
      this.curAt = at;
      this.ack = msg.ack;
      events.push(...msg.events);
    }
    // Descarta o que o servidor já aplicou.
    while (this.pending.length > 0 && this.pending[0].seq <= this.ack) this.pending.shift();
    if (this.cur) {
      this.applySnapshot(this.cur, now);
      if (events.length > 0) {
        this.view.handleEvents(this.state, events);
        playEventSounds(events, () => banner(this, 'DEPRESSA!', 'big-red', 900, 2));
      }
    }
    this.view.update(this.state, time);
    this.hud.update(this.state, time);
  }

  /** Copia o snapshot atual para o estado renderizado, interpolando os jogadores. */
  private applySnapshot(cur: Snapshot, now: number): void {
    const t = Math.min(1, (now - this.curAt) / SNAPSHOT_MS);
    const prev = this.prev;
    const s = this.state;
    s.tiles = cur.tiles;
    s.bombs = cur.bombs;
    s.flames = cur.flames;
    s.breaking = cur.breaking;
    s.items = cur.items;
    s.pushed = cur.pushed;
    s.fuses = cur.fuses;
    s.timeLeft = cur.timeLeft;
    s.tick = cur.tick;
    s.phase = cur.phase;
    s.winner = cur.winner;
    const me = net.playerId;
    s.players = cur.players.map((p) => {
      if (p.id === me) return p;
      const old = prev?.players.find((o) => o.id === p.id);
      // Teleportes grandes (ex.: novo round) não são interpolados.
      if (!old || Math.abs(old.x - p.x) + Math.abs(old.y - p.y) > 1.5) return p;
      // Túnel e pulo também avançam entre snapshots.
      const motion = p.motion && old.motion?.kind === p.motion.kind && old.motion.t < p.motion.t
        ? { ...p.motion, t: old.motion.t + (p.motion.t - old.motion.t) * t } : p.motion;
      return { ...p, motion, x: old.x + (p.x - old.x) * t, y: old.y + (p.y - old.y) * t };
    });
    // Jogador local: posição confirmada + inputs ainda não processados (resposta imediata).
    if (this.phase === 'playing') {
      const predicted = predictPlayer(s, me, this.pending.map((i) => i.dir), this.rules);
      if (predicted) s.players = s.players.map((p) => (p.id === me ? predicted : p));
    }
  }

  private openMenu(): void {
    playSfx('pause');
    const shade = this.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x000000, 0.45).setOrigin(0).setDepth(3000);
    const title = pixelText(this, SCREEN_W / 2, 66, 'MENU', 'big-white').setOrigin(0.5).setScale(2).setDepth(3001);
    const note = pixelText(this, SCREEN_W / 2, 150, 'A PARTIDA CONTINUA ROLANDO!', 'small-yellow').setOrigin(0.5).setDepth(3001);
    this.menu = new MenuBoard(
      this,
      [
        { label: 'CONTINUAR', onSelect: () => this.closeMenu() },
        { label: 'SAIR DA SALA', onSelect: () => this.quit() },
      ],
      { x: 40, y: 90, width: 176, onBack: () => this.closeMenu() },
    );
    this.menu.container.setDepth(3001);
    this.menuLayer = [shade, title, note, this.menu.container];
  }

  private closeMenu(): void {
    if (!this.menu) return;
    playSfx('pause');
    this.menu.enabled = false;
    for (const o of this.menuLayer) o.destroy();
    this.menu = null;
    this.menuLayer = [];
    this.controls.reset();
  }

  private quit(): void {
    if (this.menu) this.menu.enabled = false;
    net.leaveRoom();
    stopMusic();
    goTo(this, 'Online');
  }
}
