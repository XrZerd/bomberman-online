import Phaser from 'phaser';
import { BotBrain, botProfile, createGame, DT, GameEvent, GameRules, GameState, PlayerInput, step } from '../../shared';
import { pixelText } from '../art/font';
import { SCREEN_H, SCREEN_W } from '../art/scenery';
import { playMusic, playSfx, stopMusic } from '../audio/sound';
import { GameControls } from '../input/controls';
import { LOCAL_PLAYER_ID, match, matchRules } from '../match';
import { ArenaView } from '../render/ArenaView';
import { fadeIn, goTo } from '../ui/backdrop';
import { Hud } from '../ui/hud';
import { MenuBoard } from '../ui/menu';

type Flow = 'intro' | 'playing' | 'paused' | 'ending';

/** Partida singleplayer: roda a simulação compartilhada em passo fixo, com bots e jogador local. */
export class GameScene extends Phaser.Scene {
  private state!: GameState;
  private rules!: GameRules;
  private view!: ArenaView;
  private hud!: Hud;
  private controls!: GameControls;
  private bots: BotBrain[] = [];
  private accumulator = 0;
  private flow: Flow = 'intro';
  private pauseMenu: MenuBoard | null = null;
  private pauseLayer: Phaser.GameObjects.GameObject[] = [];
  private pendingBomb = false;
  private pendingAction = false;

  constructor() {
    super('Game');
  }

  create(): void {
    fadeIn(this);
    this.rules = matchRules();
    const ids = Object.keys(match.progress.colors).map(Number).sort((a, b) => a - b);
    this.state = createGame({
      stageId: match.config.stageId,
      seed: (Date.now() ^ (match.progress.round * 7919)) | 0,
      rules: this.rules,
      players: ids.map((id) => ({ id, colorIndex: match.progress.colors[id], isBot: id !== LOCAL_PLAYER_ID })),
    });
    this.bots = this.state.players
      .filter((p) => p.isBot)
      .map((p) => new BotBrain(p.id, botProfile(match.config.comLevel), (Date.now() + p.id * 101) | 0));
    this.cameras.main.setBackgroundColor(0x101018);
    this.view = new ArenaView(this, this.state, match.progress.colors, this.rules);
    this.hud = new Hud(this, this.state, match.progress.colors, match.progress.wins, LOCAL_PLAYER_ID, this.rules);
    this.controls = new GameControls(this);
    this.accumulator = 0;
    this.flow = 'intro';
    this.pauseMenu = null;
    this.pauseLayer = [];
    this.input.keyboard!.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');
    playMusic('battle');
    this.intro();
  }

  private banner(text: string, style: string, hold: number, scale = 2): Phaser.GameObjects.BitmapText {
    const t = pixelText(this, SCREEN_W / 2, SCREEN_H / 2 - 8, text, style).setOrigin(0.5).setScale(0).setDepth(2000);
    this.tweens.add({
      targets: t,
      scale,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!t.active) return;
        this.tweens.add({ targets: t, scale: 0, alpha: 0, delay: hold, duration: 160, ease: 'Quad.easeIn', onComplete: () => t.destroy() });
      },
    });
    return t;
  }

  private intro(): void {
    match.progress.round++;
    pixelText(this, SCREEN_W / 2, SCREEN_H / 2 - 34, `ROUND ${match.progress.round}`, 'big-white').setOrigin(0.5).setDepth(2000).setName('roundLabel');
    const ready = this.banner('PRONTO?', 'big-orange', 600);
    this.time.delayedCall(1100, () => {
      this.tweens.killTweensOf(ready);
      ready.destroy();
      this.children.getByName('roundLabel')?.destroy();
      this.banner('VAI!', 'big-green', 250, 3);
      playSfx('select');
      this.flow = 'playing';
      this.controls.reset();
    });
  }

  private localInput(): PlayerInput {
    return { dir: this.controls.dir(), bomb: this.pendingBomb, action: this.pendingAction };
  }

  update(time: number, deltaMs: number): void {
    // Durante a pausa, o próprio menu trata o Esc (voltar = continuar).
    if (this.controls.consume('pause') && this.flow === 'playing') this.openPause();
    if (this.flow === 'playing') {
      // Bomba/ação pressionadas entre frames valem para o próximo tick da simulação.
      this.pendingBomb ||= this.controls.consume('bomb');
      this.pendingAction ||= this.controls.consume('action');
      this.accumulator += Math.min(deltaMs / 1000, 0.1);
      const events: GameEvent[] = [];
      while (this.accumulator >= DT && this.state.phase === 'playing') {
        this.accumulator -= DT;
        const inputs: Record<number, PlayerInput> = { [LOCAL_PLAYER_ID]: this.localInput() };
        this.pendingBomb = false;
        this.pendingAction = false;
        for (const bot of this.bots) inputs[bot.playerId] = bot.think(this.state, this.rules);
        step(this.state, inputs, this.rules);
        events.push(...this.state.events);
      }
      this.view.handleEvents(this.state, events);
      this.playEventSounds(events);
      if (this.state.phase === 'ended') this.endRound();
    }
    this.view.update(this.state, time);
    this.hud.update(this.state, time);
  }

  private playEventSounds(events: GameEvent[]): void {
    const played = new Set<string>();
    const once = (name: Parameters<typeof playSfx>[0]) => {
      if (played.has(name)) return;
      played.add(name);
      playSfx(name);
    };
    for (const e of events) {
      switch (e.type) {
        case 'bombPlaced': once('place'); break;
        case 'explosion': once('explode'); break;
        case 'itemCollected': once(e.item === 'skull' ? 'skull' : 'item'); break;
        case 'playerDied': once('die'); break;
        case 'bombKicked': once('kick'); break;
        case 'bombThrown': once('throw'); break;
        case 'pressureBlock': once('pressure'); break;
        case 'hurryUp':
          once('hurry');
          this.banner('DEPRESSA!', 'big-red', 900, 2);
          break;
        default: break;
      }
    }
  }

  private endRound(): void {
    this.flow = 'ending';
    const winner = this.state.winner;
    if (winner !== null) {
      match.progress.wins[winner] = (match.progress.wins[winner] ?? 0) + 1;
      this.view.celebrate(winner);
    }
    match.progress.lastWinner = winner;
    const won = winner === LOCAL_PLAYER_ID;
    stopMusic();
    playSfx(won ? 'win' : 'lose');
    this.banner(won ? 'VOCÊ VENCEU!' : winner === null ? 'EMPATE!' : 'DERROTA...', won ? 'big-orange' : winner === null ? 'big-white' : 'big-blue', 1300);
    this.time.delayedCall(2200, () => goTo(this, 'Result'));
  }

  private openPause(): void {
    this.flow = 'paused';
    playSfx('pause');
    this.tweens.pauseAll();
    this.anims.pauseAll();
    const shade = this.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x000000, 0.55).setOrigin(0).setDepth(3000);
    const title = pixelText(this, SCREEN_W / 2, 66, 'PAUSA', 'big-white').setOrigin(0.5).setScale(2).setDepth(3001);
    this.pauseMenu = new MenuBoard(
      this,
      [
        { label: 'CONTINUAR', onSelect: () => this.closePause() },
        { label: 'REINICIAR', onSelect: () => this.restart() },
        { label: 'MENU PRINCIPAL', onSelect: () => this.quit() },
      ],
      { x: 40, y: 86, width: 176, onBack: () => this.closePause() },
    );
    this.pauseMenu.container.setDepth(3001);
    this.pauseLayer = [shade, title, this.pauseMenu.container];
  }

  private closePause(): void {
    if (this.flow !== 'paused') return;
    playSfx('pause');
    for (const o of this.pauseLayer) o.destroy();
    if (this.pauseMenu) this.pauseMenu.enabled = false;
    this.pauseMenu = null;
    this.pauseLayer = [];
    this.tweens.resumeAll();
    this.anims.resumeAll();
    this.controls.reset();
    this.flow = 'playing';
  }

  private restart(): void {
    // Reinicia a partida inteira (placar zerado), mantendo as escolhas.
    this.anims.resumeAll();
    this.tweens.resumeAll();
    for (const id of Object.keys(match.progress.wins)) match.progress.wins[Number(id)] = 0;
    match.progress.round = 0;
    if (this.pauseMenu) this.pauseMenu.enabled = false;
    goTo(this, 'Game');
  }

  private quit(): void {
    this.anims.resumeAll();
    this.tweens.resumeAll();
    if (this.pauseMenu) this.pauseMenu.enabled = false;
    stopMusic();
    goTo(this, 'Title', { skipIntro: true });
  }
}
