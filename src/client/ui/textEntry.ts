import Phaser from 'phaser';
import { boardTexture } from '../art';
import { pixelText, setPixelText } from '../art/font';
import { SCREEN_H, SCREEN_W } from '../art/scenery';
import { playSfx } from '../audio/sound';

export interface TextEntryOptions {
  title: string;
  initial?: string;
  maxLength: number;
  /** Caracteres aceitos (já em maiúsculas). */
  allowed: string;
  /** Mostra o texto com a fonte de código, com um traço por caractere que falta. */
  code?: boolean;
}

/**
 * Caixa de digitação modal no estilo dos menus. Enter confirma, Esc cancela.
 * Resolve com o texto ou null se cancelado.
 */
export function promptText(scene: Phaser.Scene, opts: TextEntryOptions): Promise<string | null> {
  return new Promise((resolve) => {
    let text = (opts.initial ?? '').slice(0, opts.maxLength);
    const depth = 4000;
    const shade = scene.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x000000, 0.6).setOrigin(0).setDepth(depth).setInteractive();
    const w = 224;
    const h = 74;
    const x = (SCREEN_W - w) / 2;
    const y = 80;
    const board = scene.add.image(x, y, boardTexture(scene, w, h)).setOrigin(0).setDepth(depth + 1);
    const title = pixelText(scene, SCREEN_W / 2, y + 14, opts.title, 'big-orange').setOrigin(0.5).setDepth(depth + 2);
    const field = scene.add.rectangle(x + 16, y + 28, w - 32, 20, 0x0c1c10).setOrigin(0).setStrokeStyle(1, 0xe8e8ec).setDepth(depth + 2);
    const value = pixelText(scene, SCREEN_W / 2, y + (opts.code ? 40 : 38), '', opts.code ? 'code' : 'big-white', opts.code ? 2 : 1).setOrigin(0.5).setDepth(depth + 3);
    const hint = pixelText(scene, SCREEN_W / 2, y + 62, 'ENTER CONFIRMA - ESC CANCELA', 'small').setOrigin(0.5).setDepth(depth + 2);
    const objects: Phaser.GameObjects.GameObject[] = [shade, board, title, field, value, hint];
    let blink = true;
    const render = () => setPixelText(value, opts.code ? text.padEnd(opts.maxLength, blink ? '-' : ' ') : text + (blink ? '-' : ' '));
    render();
    const blinker = scene.time.addEvent({ delay: 300, loop: true, callback: () => ((blink = !blink), render()) });

    const kb = scene.input.keyboard!;
    const finish = (result: string | null) => {
      kb.off('keydown', onKey);
      blinker.remove();
      for (const o of objects) o.destroy();
      // Adia a resolução para a tecla Enter/Esc não ser lida também pelo menu de trás.
      scene.time.delayedCall(0, () => resolve(result));
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        playSfx('select');
        finish(text);
      } else if (e.code === 'Escape') {
        playSfx('back');
        finish(null);
      } else if (e.code === 'Backspace') {
        text = text.slice(0, -1);
        playSfx('move');
        render();
      } else if (e.key.length === 1) {
        const ch = e.key.toUpperCase();
        if (opts.allowed.includes(ch) && text.length < opts.maxLength) {
          text += ch;
          playSfx('move');
          render();
        } else playSfx('error');
      }
    };
    // Registra no próximo frame para não capturar a tecla que abriu a caixa.
    scene.time.delayedCall(0, () => kb.on('keydown', onKey));
  });
}
