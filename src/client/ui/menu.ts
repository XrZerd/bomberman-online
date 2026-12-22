import Phaser from 'phaser';
import { boardTexture } from '../art';
import { pixelText, setPixelText } from '../art/font';
import { playSfx } from '../audio/sound';
import { NavAction, onMenuNav } from '../input/controls';

export interface MenuRow {
  label: string | (() => string);
  value?: () => string;
  onLeft?: () => void;
  onRight?: () => void;
  onSelect?: () => void;
  disabled?: () => boolean;
  labelStyle?: string;
  valueStyle?: () => string;
}

export interface MenuBoardOptions {
  x: number;
  y: number;
  width: number;
  rowHeight?: number;
  /** Largura da coluna de valores (0 = sem coluna). */
  valueWidth?: number;
  onBack?: () => void;
}

/** Início da área de texto, logo depois da coluna reservada ao cursor. */
const LABEL_X = 25;

/**
 * Painel de menu em forma de lousa verde, com linhas divididas e um cursor-bomba animado.
 * Funciona com teclado e mouse.
 */
export class MenuBoard {
  readonly container: Phaser.GameObjects.Container;
  private cursor = 0;
  private labelAreas: number[] = [];
  private labels: Phaser.GameObjects.BitmapText[] = [];
  private values: (Phaser.GameObjects.BitmapText | null)[] = [];
  private readonly pointer: Phaser.GameObjects.Sprite;
  private readonly rowH: number;
  private readonly valueW: number;
  enabled = true;

  constructor(scene: Phaser.Scene, private readonly rows: MenuRow[], private readonly opts: MenuBoardOptions) {
    this.rowH = opts.rowHeight ?? 22;
    this.valueW = opts.valueWidth ?? 0;
    const h = rows.length * this.rowH + 8;
    const w = opts.width;
    this.container = scene.add.container(opts.x, opts.y);
    this.container.add(scene.add.image(0, 0, boardTexture(scene, w, h)).setOrigin(0));

    const g = scene.add.graphics();
    g.fillStyle(0xe8e8ec, 1);
    g.fillRect(4, 4, w - 8, 1);
    for (let i = 0; i <= rows.length; i++) {
      const y = 4 + i * this.rowH;
      g.fillStyle(0xe8e8ec, 1).fillRect(4, y, w - 8, 1);
      g.fillStyle(0x1c4420, 1).fillRect(4, y + 1, w - 8, 1);
    }
    g.fillStyle(0xe8e8ec, 1).fillRect(22, 4, 1, rows.length * this.rowH);
    if (this.valueW > 0) {
      rows.forEach((row, i) => row.value && g.fillRect(w - 4 - this.valueW, 4 + i * this.rowH, 1, this.rowH));
    }
    this.container.add(g);

    rows.forEach((row, i) => {
      const cy = 4 + i * this.rowH + Math.floor(this.rowH / 2) + 1;
      const labelArea = w - 26 - (this.valueW > 0 ? this.valueW + 4 : 4);
      const label = pixelText(scene, 0, cy, this.text(row.label), row.labelStyle ?? 'big-orange').setOrigin(0.5);
      // Linhas sem valor usam a largura toda; as demais, só a coluna do rótulo.
      this.labelAreas.push(row.value ? labelArea : w - 30);
      this.labels.push(label);
      this.container.add(label);
      if (row.value) {
        const v = pixelText(scene, w - 4 - this.valueW / 2, cy, row.value(), row.valueStyle?.() ?? 'big-blue').setOrigin(0.5);
        this.values.push(v);
        this.container.add(v);
      } else {
        this.values.push(null);
      }
      const zone = scene.add.zone(4, 4 + i * this.rowH, w - 8, this.rowH).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => {
        if (!this.enabled || this.cursor === i) return;
        this.cursor = i;
        playSfx('move');
        this.refresh();
      });
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (!this.enabled) return;
        this.cursor = i;
        // Clique na metade direita de linhas com valor altera o valor; caso contrário, seleciona.
        const localX = p.x - opts.x;
        if (row.value && (row.onLeft || row.onRight) && !row.onSelect) {
          if (localX < w - this.valueW / 2 - 4 && row.onLeft) this.handle('left');
          else this.handle('right');
        } else this.handle('confirm');
      });
      this.container.add(zone);
    });

    this.pointer = scene.add.sprite(13, 0, 'bomb-normal').play('bomb-normal');
    this.container.add(this.pointer);
    scene.tweens.add({ targets: this.pointer, x: 11, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.refresh();
    onMenuNav(scene, (a) => this.enabled && this.handle(a));
  }

  private text(l: string | (() => string)): string {
    return typeof l === 'function' ? l() : l;
  }

  get height(): number {
    return this.rows.length * this.rowH + 8;
  }

  setCursor(i: number): void {
    this.cursor = i;
    this.refresh();
  }

  refresh(): void {
    this.rows.forEach((row, i) => {
      const disabled = row.disabled?.() ?? false;
      setPixelText(this.labels[i], this.text(row.label));
      this.placeLabel(i);
      this.labels[i].setAlpha(disabled ? 0.45 : 1);
      const v = this.values[i];
      if (v && row.value) {
        setPixelText(v, row.value());
        if (row.valueStyle) v.setFont(`font-${row.valueStyle()}`);
      }
    });
    this.pointer.y = 4 + this.cursor * this.rowH + Math.floor(this.rowH / 2) + 1;
  }

  /** Centraliza o rótulo na sua área sem nunca invadir a coluna do cursor. */
  private placeLabel(i: number): void {
    const label = this.labels[i];
    const area = this.labelAreas[i];
    label.setScale(1);
    label.setScale(Math.min(1, area / label.width));
    label.x = LABEL_X + area / 2;
  }

  handle(a: NavAction): void {
    const row = this.rows[this.cursor];
    switch (a) {
      case 'up':
        this.cursor = (this.cursor + this.rows.length - 1) % this.rows.length;
        playSfx('move');
        break;
      case 'down':
        this.cursor = (this.cursor + 1) % this.rows.length;
        playSfx('move');
        break;
      case 'left':
        if (row.onLeft && !row.disabled?.()) {
          row.onLeft();
          playSfx('move');
        }
        break;
      case 'right':
        if (row.onRight && !row.disabled?.()) {
          row.onRight();
          playSfx('move');
        }
        break;
      case 'confirm':
        if (row.disabled?.()) {
          playSfx('error');
        } else if (row.onSelect) {
          playSfx('select');
          row.onSelect();
        } else if (row.onRight) {
          row.onRight();
          playSfx('move');
        }
        break;
      case 'back':
        if (this.opts.onBack) {
          playSfx('back');
          this.opts.onBack();
        }
        break;
    }
    if (this.container.active) this.refresh();
  }
}
