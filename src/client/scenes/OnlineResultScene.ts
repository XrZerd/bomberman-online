import Phaser from 'phaser';
import { boardTexture } from '../art';
import { pixelText, setPixelText } from '../art/font';
import { addImage } from '../art/pixel';
import { playMusic, playSfx } from '../audio/sound';
import { net } from '../net/connection';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';
import { MenuBoard } from '../ui/menu';
import { trophyPx } from './ResultScene';

/** Resultado final da partida online: o mesmo placar vindo do servidor para todos. */
export class OnlineResultScene extends Phaser.Scene {
  constructor() {
    super('OnlineResult');
  }

  create(): void {
    fadeIn(this);
    const lobby = net.lobby;
    if (!lobby) {
      goTo(this, 'Online');
      return;
    }
    if (!this.textures.exists('trophy')) addImage(this.textures, 'trophy', trophyPx());
    playMusic('result');
    const champ = lobby.seats.find((s) => s.id === lobby.champion);
    const iWon = lobby.champion === net.playerId;
    playSfx(iWon ? 'win' : 'lose');
    const me = lobby.seats.find((s) => s.id === net.playerId);
    // À direita, o campeão; se o campeão for você, um adversário.
    const other = iWon ? lobby.seats.find((x) => x.id !== net.playerId) : champ;
    concreteBackdrop(this, me?.colorIndex ?? 0, other?.colorIndex ?? 1);
    pixelText(this, 128, 14, iWon ? 'CAMPEÃO!' : champ ? `${champ.name} É O CAMPEÃO` : 'FIM DE JOGO', iWon ? 'big-orange' : 'big-white').setOrigin(0.5);

    const rowH = 26;
    this.add.image(24, 28, boardTexture(this, 208, lobby.seats.length * rowH + 10)).setOrigin(0);
    lobby.seats.forEach((seat, i) => {
      const y = 33 + i * rowH + rowH / 2;
      const s = this.add.sprite(46, y + 10, `bomber-${seat.colorIndex}`, 0).setOrigin(0.5, 1).setAlpha(seat.connected ? 1 : 0.4);
      if (seat.id === lobby.champion) {
        s.play(`b${seat.colorIndex}-win`);
        this.tweens.add({ targets: s, y: y + 6, duration: 200, yoyo: true, repeat: -1 });
      }
      pixelText(this, 62, y, seat.name, seat.id === net.playerId ? 'small-yellow' : 'small').setOrigin(0, 0.5);
      for (let k = 0; k < lobby.settings.winsToWin; k++) this.add.image(130 + k * 18, y, 'trophy').setAlpha(k < seat.wins ? 1 : 0.2);
    });

    const info = pixelText(this, 128, 200, '', 'small-yellow').setOrigin(0.5);
    const menuY = Math.min(28 + lobby.seats.length * rowH + 18, 150);
    new MenuBoard(
      this,
      [
        {
          label: 'VOLTAR AO LOBBY',
          labelStyle: 'big-green',
          disabled: () => !net.isHost,
          onSelect: () => net.backToLobby(),
        },
        { label: 'SAIR DA SALA', onSelect: () => (net.leaveRoom(), goTo(this, 'Online')) },
      ],
      { x: 40, y: menuY, width: 176 },
    );
    const refreshInfo = () => setPixelText(info, net.isHost ? '' : 'ESPERANDO O ANFITRIÃO');
    refreshInfo();
    net.onLost(this, () => {
      playSfx('error');
      goTo(this, 'Online');
    });
    net.onLobby(this, (l) => {
      if (l.phase === 'lobby') goTo(this, 'Lobby');
      refreshInfo();
    });
  }
}
