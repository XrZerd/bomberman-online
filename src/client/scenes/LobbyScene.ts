import Phaser from 'phaser';
import { getStage, LobbyState, MAX_ROOM_PLAYERS, STAGES } from '../../shared';
import { boardTexture } from '../art';
import { BOMBERS } from '../art/characters';
import { pixelText, setPixelText } from '../art/font';
import { playMusic, playSfx } from '../audio/sound';
import { net } from '../net/connection';
import { fadeIn, goTo } from '../ui/backdrop';
import { MenuBoard } from '../ui/menu';

const ROW_H = 16;

interface SeatRow {
  head: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.BitmapText;
  status: Phaser.GameObjects.BitmapText;
}

/** Sala de espera: jogadores, configurações do anfitrião, pronto e início da partida. */
export class LobbyScene extends Phaser.Scene {
  private rows: SeatRow[] = [];
  private menu!: MenuBoard;
  private info!: Phaser.GameObjects.BitmapText;
  private countdownEnd = 0;
  private lastPhase = '';

  constructor() {
    super('Lobby');
  }

  create(): void {
    fadeIn(this);
    playMusic('menu');
    this.rows = [];
    this.countdownEnd = 0;
    this.lastPhase = '';
    const lobby = net.lobby;
    if (!lobby) {
      goTo(this, 'Online');
      return;
    }
    // Voltou para uma sala com round em andamento (reconexão): vai direto para a arena.
    if (net.round && lobby.phase !== 'lobby' && lobby.phase !== 'matchEnd') {
      this.scene.start('OnlineGame');
      return;
    }

    this.add.image(0, 0, 'concrete').setOrigin(0);
    pixelText(this, 8, 12, 'SALA', 'big-orange').setOrigin(0, 0.5);
    this.add.rectangle(43, 1, 62, 20, 0x101828).setOrigin(0).setStrokeStyle(1, 0xe8e8ec);
    pixelText(this, 46, 13, lobby.code, 'code', 2).setOrigin(0, 0.5);
    const where = net.mode === 'host' ? 'NO SEU PC' : net.mode === 'peer' ? 'PC DO ANFITRIÃO' : 'SERVIDOR';
    pixelText(this, 250, 12, where, net.mode === 'host' ? 'small-yellow' : 'small').setOrigin(1, 0.5);
    this.add.image(8, 22, boardTexture(this, 240, MAX_ROOM_PLAYERS * ROW_H + 8)).setOrigin(0);
    for (let i = 0; i < MAX_ROOM_PLAYERS; i++) {
      const y = 26 + i * ROW_H + ROW_H / 2;
      this.rows.push({
        head: this.add.image(24, y, 'head-0'),
        name: pixelText(this, 40, y, '', 'small').setOrigin(0, 0.5),
        status: pixelText(this, 240, y, '', 'small').setOrigin(1, 0.5),
      });
    }

    const host = () => !net.isHost;
    const s = () => net.lobby!.settings;
    const stageIdx = () => Math.max(0, STAGES.findIndex((st) => st.id === s().stageId));
    const me = () => net.lobby!.seats.find((x) => x.id === net.playerId);
    this.menu = new MenuBoard(
      this,
      [
        {
          label: 'ARENA', value: () => getStage(s().stageId).name, valueStyle: () => 'small', disabled: host,
          onLeft: () => net.updateSettings({ stageId: STAGES[(stageIdx() + STAGES.length - 1) % STAGES.length].id }),
          onRight: () => net.updateSettings({ stageId: STAGES[(stageIdx() + 1) % STAGES.length].id }),
        },
        {
          label: 'VITÓRIAS', value: () => String(s().winsToWin), disabled: host,
          onLeft: () => net.updateSettings({ winsToWin: Math.max(1, s().winsToWin - 1) }),
          onRight: () => net.updateSettings({ winsToWin: Math.min(5, s().winsToWin + 1) }),
        },
        {
          label: 'TEMPO', value: () => `${Math.floor(s().roundTime / 60)}:${String(s().roundTime % 60).padStart(2, '0')}`, disabled: host,
          onLeft: () => net.updateSettings({ roundTime: Math.max(60, s().roundTime - 30) }),
          onRight: () => net.updateSettings({ roundTime: Math.min(300, s().roundTime + 30) }),
        },
        {
          label: 'BOTS', value: () => String(s().bots), disabled: host,
          onLeft: () => net.updateSettings({ bots: Math.max(0, s().bots - 1) }),
          onRight: () => net.updateSettings({ bots: s().bots + 1 }),
        },
        {
          label: 'NÍVEL COM', value: () => String(s().comLevel), disabled: host,
          onLeft: () => net.updateSettings({ comLevel: Math.max(1, s().comLevel - 1) }),
          onRight: () => net.updateSettings({ comLevel: Math.min(5, s().comLevel + 1) }),
        },
        {
          label: 'SUA COR', value: () => BOMBERS[me()?.colorIndex ?? 0].name,
          onLeft: () => this.cycleColor(-1),
          onRight: () => this.cycleColor(1),
        },
        {
          label: () => (net.isHost ? 'INICIAR!' : me()?.ready ? 'PRONTO!' : 'FICAR PRONTO'),
          labelStyle: 'big-green',
          onSelect: () => void this.primary(),
        },
        { label: 'SAIR', onSelect: () => this.leave() },
      ],
      { x: 8, y: 98, width: 240, rowHeight: 14, valueWidth: 108, onBack: () => this.leave() },
    );
    this.info = pixelText(this, 128, 236, '', 'small-yellow').setOrigin(0.5);

    net.onLost(this, () => {
      playSfx('error');
      goTo(this, 'Online');
    });
    net.onLobby(this, (l) => this.sync(l));
    net.onRound(this, () => goTo(this, 'OnlineGame'));
    net.onDrop(this, () => {
      playSfx('error');
      setPixelText(this.info, 'CONEXÃO PERDIDA - TENTANDO VOLTAR...');
    });
    this.sync(lobby);
  }

  private cycleColor(d: number): void {
    const l = net.lobby!;
    const mine = l.seats.find((x) => x.id === net.playerId)?.colorIndex ?? 0;
    const used = new Set(l.seats.filter((x) => x.id !== net.playerId).map((x) => x.colorIndex));
    let c = mine;
    for (let i = 0; i < BOMBERS.length; i++) {
      c = (c + d + BOMBERS.length) % BOMBERS.length;
      if (!used.has(c)) break;
    }
    net.setColor(c);
  }

  private async primary(): Promise<void> {
    const l = net.lobby!;
    if (!net.isHost) {
      const me = l.seats.find((x) => x.id === net.playerId);
      net.setReady(!me?.ready);
      return;
    }
    try {
      const r = await net.startMatch();
      if (!r.ok) {
        playSfx('error');
        setPixelText(this.info, r.error ?? 'ERRO');
      }
    } catch (err) {
      playSfx('error');
      setPixelText(this.info, err instanceof Error ? err.message : 'ERRO');
    }
  }

  private leave(): void {
    net.leaveRoom();
    goTo(this, 'Online');
  }

  private sync(l: LobbyState): void {
    if (l.phase === 'matchEnd' && this.lastPhase !== 'matchEnd') {
      goTo(this, 'OnlineResult');
      return;
    }
    for (let i = 0; i < MAX_ROOM_PLAYERS; i++) {
      const row = this.rows[i];
      const seat = l.seats[i];
      if (!seat) {
        row.head.setVisible(false);
        setPixelText(row.name, '- VAGA LIVRE -');
        row.name.setFont('font-small-gray');
        setPixelText(row.status, l.phase === 'lobby' && i - l.seats.length < l.settings.bots ? 'BOT' : '');
        row.status.setFont('font-small-gray');
        continue;
      }
      row.head.setVisible(true).setTexture(`head-${seat.colorIndex}`).setAlpha(seat.connected ? 1 : 0.4);
      setPixelText(row.name, seat.name + (seat.id === net.playerId ? ' (VOCÊ)' : ''));
      row.name.setFont(seat.id === net.playerId ? 'font-small-yellow' : 'font-small');
      const status = !seat.connected ? 'CAIU' : seat.isBot ? 'COM' : seat.id === l.hostId ? 'ANFITRIÃO' : seat.ready ? 'PRONTO' : 'ESPERANDO';
      setPixelText(row.status, status);
      row.status.setFont(status === 'PRONTO' || status === 'ANFITRIÃO' ? 'font-small-yellow' : status === 'CAIU' ? 'font-small-red' : 'font-small');
    }
    if (l.phase === 'countdown' && this.lastPhase !== 'countdown') {
      this.countdownEnd = performance.now() + l.countdown * 1000;
      playSfx('select');
    }
    if (l.phase === 'lobby') {
      const waiting = l.seats.filter((x) => !x.isBot && x.id !== l.hostId && !x.ready).length;
      const total = l.seats.length + l.settings.bots;
      setPixelText(
        this.info,
        net.isHosting && total < 2 ? 'NÃO FECHE ESTA ABA: A SALA ESTÁ AQUI'
          : total < 2 ? 'ESPERANDO JOGADORES OU ADICIONE BOTS' : waiting > 0 ? `ESPERANDO ${waiting} FICAR PRONTO` : net.isHost ? 'TUDO PRONTO! INICIE A PARTIDA' : 'ESPERANDO O ANFITRIÃO INICIAR',
      );
    }
    this.lastPhase = l.phase;
    this.menu.refresh();
  }

  update(): void {
    if (this.lastPhase === 'countdown' && this.countdownEnd > 0) {
      const left = Math.max(0, Math.ceil((this.countdownEnd - performance.now()) / 1000));
      setPixelText(this.info, left > 0 ? `A PARTIDA COMEÇA EM ${left}` : 'PREPARANDO ARENA...');
    }
  }
}
