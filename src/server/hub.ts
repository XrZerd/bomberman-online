import {
  ClientToServerEvents,
  DT,
  JoinResult,
  sanitizeInput,
  sanitizeName,
  ServerToClientEvents,
  toSnapshot,
} from '../shared';
import { RoomTransport } from './Room';
import { RoomManager, Seat } from './RoomManager';

/**
 * Conexão de um cliente, independente do transporte (Socket.IO no servidor dedicado,
 * WebRTC ou loopback quando o próprio navegador do anfitrião hospeda a sala).
 */
export interface ClientLink {
  emit<E extends keyof ServerToClientEvents>(event: E, ...args: Parameters<ServerToClientEvents[E]>): void;
  on<E extends keyof ClientToServerEvents>(event: E, handler: ClientToServerEvents[E]): void;
  onClose(handler: () => void): void;
}

const JOIN_ERRORS: Record<string, string> = {
  full: 'SALA CHEIA',
  inGame: 'PARTIDA EM ANDAMENTO',
  notFound: 'SALA NÃO ENCONTRADA',
};

/** Limite simples de mensagens por segundo por cliente (proteção contra flood). */
const MAX_MESSAGES_PER_SECOND = 200;

/** Regras de conexão das salas: roda no Node e no navegador (sem dependências de plataforma). */
export class GameHub {
  /** Link de cada jogador, por sala. */
  private readonly links = new Map<string, Map<number, ClientLink>>();
  readonly manager: RoomManager;
  private acc = 0;
  private last = 0;

  constructor(opts: { fixedCode?: string } = {}) {
    this.manager = new RoomManager((code): RoomTransport => ({
      toRoom: (event, ...args) => {
        for (const l of this.links.get(code)?.values() ?? []) l.emit(event, ...args);
      },
      toPlayer: (playerId, event, ...args) => this.links.get(code)?.get(playerId)?.emit(event, ...args),
    }), opts.fixedCode);
  }

  attach(link: ClientLink): void {
    let seat: Seat | null = null;
    let budget = MAX_MESSAGES_PER_SECOND;
    const refill = setInterval(() => (budget = MAX_MESSAGES_PER_SECOND), 1000);
    const allow = (): boolean => budget-- > 0;

    const bind = (s: Seat, token: string): JoinResult => {
      seat = s;
      const code = s.room.code;
      if (!this.links.has(code)) this.links.set(code, new Map());
      this.links.get(code)!.set(s.playerId, link);
      // Quem reconecta no meio do round recebe o estado atual para voltar a renderizar.
      if (s.room.state && s.room.phase !== 'lobby' && s.room.phase !== 'matchEnd') {
        link.emit('roundStart', { round: s.room.round, colors: s.room.colors(), state: toSnapshot(s.room.state) });
      }
      return { ok: true, playerId: s.playerId, token, lobby: s.room.lobbyState() };
    };

    const unbind = (): void => {
      if (!seat) return;
      const map = this.links.get(seat.room.code);
      if (map?.get(seat.playerId) === link) map.delete(seat.playerId);
      seat = null;
    };

    const leaveCurrent = (): void => {
      if (!seat) return;
      const s = seat;
      unbind();
      s.room.leave(s.playerId);
    };

    const safeCb = <T>(cb: unknown): ((r: T) => void) => (typeof cb === 'function' ? (cb as (r: T) => void) : () => undefined);

    link.on('createRoom', (name, colorIndex, cb) => {
      const reply = safeCb<JoinResult>(cb);
      if (!allow()) return;
      if (seat) leaveCurrent();
      const token = RoomManager.newToken();
      try {
        const s = this.manager.create(sanitizeName(name), Number(colorIndex) | 0, token);
        reply(bind(s, token));
      } catch (err) {
        reply({ ok: false, error: 'ERRO AO CRIAR SALA' });
        console.error(err);
      }
    });

    link.on('joinRoom', (code, name, colorIndex, cb) => {
      const reply = safeCb<JoinResult>(cb);
      if (!allow()) return;
      if (seat) leaveCurrent();
      const token = RoomManager.newToken();
      const r = this.manager.join(String(code), sanitizeName(name), Number(colorIndex) | 0, token);
      if (typeof r === 'string') reply({ ok: false, error: JOIN_ERRORS[r] ?? 'ERRO' });
      else reply(bind(r, token));
    });

    link.on('rejoin', (code, token, cb) => {
      const reply = safeCb<JoinResult>(cb);
      if (!allow()) return;
      const s = this.manager.rejoin(String(code), String(token));
      if (!s) reply({ ok: false, error: 'NÃO FOI POSSÍVEL VOLTAR À SALA' });
      else reply(bind(s, String(token)));
    });

    link.on('leaveRoom', () => allow() && leaveCurrent());
    link.on('setReady', (ready) => allow() && seat?.room.setReady(seat.playerId, ready === true));
    link.on('setColor', (c) => allow() && seat?.room.setColor(seat.playerId, Number(c)));
    link.on('updateSettings', (patch) => allow() && seat?.room.updateSettings(seat.playerId, patch));
    link.on('backToLobby', () => allow() && seat?.room.backToLobby(seat.playerId));
    link.on('startMatch', (cb) => {
      const reply = safeCb<{ ok: boolean; error?: string }>(cb);
      if (!allow() || !seat) return reply({ ok: false, error: 'FORA DE UMA SALA' });
      const err = seat.room.startMatch(seat.playerId);
      reply(err ? { ok: false, error: err } : { ok: true });
    });
    link.on('input', (raw) => {
      if (!allow() || !seat) return;
      const msg = sanitizeInput(raw);
      if (msg) seat.room.receiveInput(seat.playerId, msg);
    });

    link.onClose(() => {
      clearInterval(refill);
      if (!seat) return;
      const s = seat;
      unbind();
      s.room.disconnect(s.playerId);
    });
  }

  /** Avança as salas pelo tempo real decorrido, em passos fixos de DT. */
  pump(nowMs: number): void {
    if (this.last === 0) this.last = nowMs;
    this.acc += Math.min((nowMs - this.last) / 1000, 0.25);
    this.last = nowMs;
    while (this.acc >= DT) {
      this.acc -= DT;
      this.manager.tick();
    }
    for (const code of this.links.keys()) if (!this.manager.rooms.has(code)) this.links.delete(code);
  }
}
