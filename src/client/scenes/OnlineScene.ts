import Phaser from 'phaser';
import { NAME_MAX, ROOM_CODE_CHARS, ROOM_CODE_LENGTH, sanitizeName } from '../../shared';
import { BOMBERS } from '../art/characters';
import { pixelText, setPixelText } from '../art/font';
import { playMusic, playSfx } from '../audio/sound';
import { match } from '../match';
import { net } from '../net/connection';
import { saveSettings, settings } from '../settings';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';
import { MenuBoard } from '../ui/menu';
import { promptText } from '../ui/textEntry';

const NAME_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ';

/** Menu do modo online: nome, cor, criar sala ou entrar com código. */
export class OnlineScene extends Phaser.Scene {
  private menu!: MenuBoard;
  private status!: Phaser.GameObjects.BitmapText;
  private busy = false;

  constructor() {
    super('Online');
  }

  create(): void {
    fadeIn(this);
    playMusic('menu');
    this.busy = false;
    concreteBackdrop(this, match.config.colorIndex, (match.config.colorIndex + 3) % 6);
    pixelText(this, 128, 14, 'JOGAR ONLINE', 'big-orange').setOrigin(0.5);
    this.menu = new MenuBoard(
      this,
      [
        { label: 'NOME', value: () => settings.playerName, onSelect: () => void this.editName() },
        {
          label: 'COR',
          value: () => BOMBERS[match.config.colorIndex].name,
          onLeft: () => this.cycleColor(-1),
          onRight: () => this.cycleColor(1),
        },
        { label: 'HOSPEDAR SALA', labelStyle: 'big-green', onSelect: () => void this.create_('host') },
        { label: 'SALA NO SERVIDOR', onSelect: () => void this.create_('server') },
        { label: 'ENTRAR EM SALA', onSelect: () => void this.join() },
        { label: 'VOLTAR', onSelect: () => this.back() },
      ],
      { x: 20, y: 32, width: 216, valueWidth: 92, onBack: () => this.back() },
    );
    this.status = pixelText(this, 128, 180, '', 'small').setOrigin(0.5);
    this.setStatus('HOSPEDAR: A SALA RODA NO SEU PC', 'small');
    void this.resume();
  }

  /** Se a página foi recarregada no meio de uma sala, tenta voltar a ela. */
  private async resume(): Promise<void> {
    try {
      const r = await net.tryRejoin();
      if (r?.ok) this.enterRoom();
    } catch {
      // Servidor fora do ar: o erro aparece quando o jogador tentar criar/entrar.
    }
  }

  private setStatus(text: string, style: string): void {
    setPixelText(this.status, text);
    this.status.setFont(`font-${style}`);
  }

  private cycleColor(d: number): void {
    match.config.colorIndex = (match.config.colorIndex + d + BOMBERS.length) % BOMBERS.length;
  }

  private async editName(): Promise<void> {
    this.menu.enabled = false;
    const r = await promptText(this, { title: 'SEU NOME', initial: settings.playerName, maxLength: NAME_MAX, allowed: NAME_CHARS });
    if (r !== null) {
      settings.playerName = sanitizeName(r);
      saveSettings();
    }
    this.menu.enabled = true;
    this.menu.refresh();
  }

  private async create_(where: 'host' | 'server'): Promise<void> {
    if (this.busy) return;
    await this.attempt(() => net.createRoom(settings.playerName, match.config.colorIndex, where));
  }

  private async join(): Promise<void> {
    if (this.busy) return;
    this.menu.enabled = false;
    const code = await promptText(this, { title: 'CÓDIGO DA SALA', maxLength: ROOM_CODE_LENGTH, allowed: ROOM_CODE_CHARS, code: true });
    this.menu.enabled = true;
    if (code === null) return;
    if (code.length !== ROOM_CODE_LENGTH) {
      playSfx('error');
      this.setStatus(`O CÓDIGO TEM ${ROOM_CODE_LENGTH} CARACTERES`, 'small-red');
      return;
    }
    await this.attempt(() => net.joinRoom(code, settings.playerName, match.config.colorIndex));
  }

  private async attempt(fn: () => Promise<{ ok: boolean; error?: string }>): Promise<void> {
    this.busy = true;
    this.menu.enabled = false;
    this.setStatus('CONECTANDO...', 'small-yellow');
    try {
      const r = await fn();
      if (r.ok) {
        this.enterRoom();
        return;
      }
      playSfx('error');
      this.setStatus(r.error ?? 'ERRO', 'small-red');
    } catch (err) {
      playSfx('error');
      this.setStatus(err instanceof Error ? err.message : 'SERVIDOR INDISPONÍVEL', 'small-red');
    }
    this.busy = false;
    if (this.scene.isActive()) this.menu.enabled = true;
  }

  private enterRoom(): void {
    playSfx('select');
    goTo(this, 'Lobby');
  }

  private back(): void {
    goTo(this, 'Title', { skipIntro: true });
  }
}
