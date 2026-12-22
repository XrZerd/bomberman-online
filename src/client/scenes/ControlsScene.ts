import Phaser from 'phaser';
import { pixelText } from '../art/font';
import { playSfx } from '../audio/sound';
import { CONTROL_LABELS, ControlAction, DEFAULT_KEYS, keyLabel, saveSettings, settings } from '../settings';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';
import { MenuBoard, MenuRow } from '../ui/menu';

const ACTIONS: ControlAction[] = ['up', 'down', 'left', 'right', 'bomb', 'action', 'mount', 'pause'];

/** Redefinição das teclas: selecione uma ação e pressione a nova tecla. */
export class ControlsScene extends Phaser.Scene {
  private waiting: ControlAction | null = null;
  private board!: MenuBoard;
  private hint!: Phaser.GameObjects.BitmapText;

  constructor() {
    super('Controls');
  }

  create(): void {
    this.waiting = null;
    fadeIn(this);
    concreteBackdrop(this, 5, 0);
    pixelText(this, 128, 10, 'CONTROLES', 'big-orange').setOrigin(0.5);
    const rows: MenuRow[] = ACTIONS.map((a) => ({
      label: CONTROL_LABELS[a],
      value: () => (this.waiting === a ? '...' : keyLabel(settings.keys[a])),
      valueStyle: () => (this.waiting === a ? 'small-yellow' : 'small'),
      onSelect: () => this.listen(a),
    }));
    rows.push({ label: 'PADRÃO', labelStyle: 'big-blue', onSelect: () => this.restoreDefaults() });
    rows.push({ label: 'VOLTAR', onSelect: () => goTo(this, 'Options') });
    this.board = new MenuBoard(this, rows, { x: 16, y: 22, width: 224, rowHeight: 15, valueWidth: 88, onBack: () => goTo(this, 'Options') });
    this.hint = pixelText(this, 128, 196, 'ENTER PARA MUDAR UMA TECLA', 'small').setOrigin(0.5).setDepth(10);

    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (!this.waiting) return;
      e.preventDefault();
      const action = this.waiting;
      // Troca de lugar se a tecla já estiver em uso por outra ação.
      const clash = ACTIONS.find((a) => a !== action && settings.keys[a] === e.code);
      if (clash) settings.keys[clash] = settings.keys[action];
      settings.keys[action] = e.code;
      saveSettings();
      playSfx('select');
      this.time.delayedCall(0, () => {
        this.waiting = null;
        this.board.enabled = true;
        this.hint.setText('ENTER PARA MUDAR UMA TECLA');
        this.board.refresh();
      });
    });
  }

  private listen(a: ControlAction): void {
    this.board.enabled = false;
    // Aguarda o próximo quadro para não capturar o próprio ENTER que abriu a escuta.
    this.time.delayedCall(0, () => {
      this.waiting = a;
      this.board.refresh();
    });
    this.hint.setText(`PRESSIONE A TECLA: ${CONTROL_LABELS[a]}`);
    this.board.refresh();
  }

  private restoreDefaults(): void {
    settings.keys = { ...DEFAULT_KEYS };
    saveSettings();
    this.board.refresh();
  }
}
