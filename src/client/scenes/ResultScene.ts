import Phaser from 'phaser';
import { boardTexture } from '../art';
import { pixelText } from '../art/font';
import { addImage, OUTLINE, Px } from '../art/pixel';
import { playMusic, playSfx } from '../audio/sound';
import { LOCAL_PLAYER_ID, match, matchWinner, resetProgress } from '../match';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';
import { MenuBoard } from '../ui/menu';

export function trophyPx(): Px {
  const p = new Px(10, 11);
  p.rect(1, 0, 8, 1, 0xfff0a0);
  p.rect(1, 1, 8, 4, 0xf8c830);
  p.rect(2, 5, 6, 1, 0xd89818);
  p.rect(3, 6, 4, 1, 0xd89818);
  p.rect(4, 7, 2, 2, 0xb87810);
  p.rect(2, 9, 6, 2, 0xa06808);
  p.set(0, 1, 0xf8c830).set(0, 2, 0xf8c830).set(9, 1, 0xf8c830).set(9, 2, 0xf8c830);
  p.set(2, 1, 0xffffff).set(2, 2, 0xfff0a0);
  return p.outline(OUTLINE);
}

/** Placar entre rounds e resultado final da partida. */
export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(): void {
    fadeIn(this);
    if (!this.textures.exists('trophy')) addImage(this.textures, 'trophy', trophyPx());
    const champion = matchWinner();
    const finished = champion !== null;
    playMusic('result');
    concreteBackdrop(this, match.progress.colors[LOCAL_PLAYER_ID] ?? 0, match.progress.colors[champion ?? 2] ?? 1);

    const title = finished
      ? champion === LOCAL_PLAYER_ID ? 'CAMPEÃO!' : 'FIM DE JOGO'
      : match.progress.lastWinner === null ? 'EMPATE' : `VENCEDOR DO ROUND ${match.progress.round}`;
    pixelText(this, 128, 14, title, finished && champion === LOCAL_PLAYER_ID ? 'big-orange' : 'big-white').setOrigin(0.5);

    const ids = Object.keys(match.progress.colors).map(Number).sort((a, b) => a - b);
    const rowH = 26;
    this.add.image(24, 28, boardTexture(this, 208, ids.length * rowH + 10)).setOrigin(0);
    ids.forEach((id, i) => {
      const y = 33 + i * rowH + rowH / 2;
      const color = match.progress.colors[id];
      const highlight = id === (finished ? champion : match.progress.lastWinner);
      const s = this.add.sprite(46, y + 10, `bomber-${color}`, 0).setOrigin(0.5, 1);
      if (highlight) {
        s.play(`b${color}-win`);
        this.tweens.add({ targets: s, y: y + 6, duration: 200, yoyo: true, repeat: -1 });
      }
      pixelText(this, 62, y, id === LOCAL_PLAYER_ID ? 'VOCÊ' : `COM ${id - 1}`, id === LOCAL_PLAYER_ID ? 'small-yellow' : 'small').setOrigin(0, 0.5);
      const wins = match.progress.wins[id] ?? 0;
      for (let k = 0; k < match.config.winsToWin; k++) {
        const t = this.add.image(120 + k * 18, y, 'trophy').setAlpha(k < wins ? 1 : 0.2);
        if (k === wins - 1 && highlight) this.tweens.add({ targets: t, scale: { from: 2.2, to: 1 }, duration: 400, ease: 'Bounce.easeOut', delay: 300 });
      }
    });

    const menuY = 28 + ids.length * rowH + 18;
    if (finished) {
      playSfx(champion === LOCAL_PLAYER_ID ? 'win' : 'lose');
      new MenuBoard(
        this,
        [
          { label: 'REVANCHE', onSelect: () => (resetProgress(), goTo(this, 'Game')) },
          { label: 'MENU PRINCIPAL', onSelect: () => goTo(this, 'Title', { skipIntro: true }) },
        ],
        { x: 48, y: Math.min(menuY, 150), width: 160, onBack: () => goTo(this, 'Title', { skipIntro: true }) },
      );
    } else {
      new MenuBoard(
        this,
        [
          { label: 'PRÓXIMO ROUND', labelStyle: 'big-green', onSelect: () => goTo(this, 'Game') },
          { label: 'DESISTIR', onSelect: () => goTo(this, 'Title', { skipIntro: true }) },
        ],
        { x: 48, y: Math.min(menuY, 150), width: 160 },
      );
    }
  }
}
