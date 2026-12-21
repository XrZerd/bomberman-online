import { createServer, Server as HttpServer } from 'node:http';
import { Server, Socket } from 'socket.io';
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

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const JOIN_ERRORS: Record<string, string> = {
  full: 'SALA CHEIA',
  inGame: 'PARTIDA EM ANDAMENTO',
  notFound: 'SALA NÃO ENCONTRADA',
};

/** Limite simples de mensagens por segundo por socket (proteção contra flood). */
const MAX_MESSAGES_PER_SECOND = 200;

export interface GameServer {
  http: HttpServer;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  manager: RoomManager;
  close(): Promise<void>;
}

export function createGameServer(opts: { tickMs?: number } = {}): GameServer {
  const http = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Bomber Online server');
  });
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    cors: { origin: true },
    maxHttpBufferSize: 16 * 1024,
  });

  /** Socket de cada jogador, por sala. */
  const sockets = new Map<string, Map<number, GameSocket>>();

  const manager = new RoomManager((code): RoomTransport => ({
    toRoom: (event, ...args) => io.to(`room:${code}`).emit(event, ...args),
    toPlayer: (playerId, event, ...args) => sockets.get(code)?.get(playerId)?.emit(event, ...args),
  }));

  io.on('connection', (socket: GameSocket) => {
    let seat: Seat | null = null;
    let budget = MAX_MESSAGES_PER_SECOND;
    const refill = setInterval(() => (budget = MAX_MESSAGES_PER_SECOND), 1000);

    const allow = (): boolean => budget-- > 0;

    const bind = (s: Seat, token: string): JoinResult => {
      seat = s;
      const code = s.room.code;
      if (!sockets.has(code)) sockets.set(code, new Map());
      sockets.get(code)!.set(s.playerId, socket);
      void socket.join(`room:${code}`);
      // Quem reconecta no meio do round recebe o estado atual para voltar a renderizar.
      if (s.room.state && s.room.phase !== 'lobby' && s.room.phase !== 'matchEnd') {
        socket.emit('roundStart', { round: s.room.round, colors: s.room.colors(), state: toSnapshot(s.room.state) });
      }
      return { ok: true, playerId: s.playerId, token, lobby: s.room.lobbyState() };
    };

    const unbind = (): void => {
      if (!seat) return;
      const code = seat.room.code;
      const map = sockets.get(code);
      if (map?.get(seat.playerId) === socket) map.delete(seat.playerId);
      void socket.leave(`room:${code}`);
      seat = null;
    };

    const safeCb = <T>(cb: unknown): ((r: T) => void) => (typeof cb === 'function' ? (cb as (r: T) => void) : () => undefined);

    socket.on('createRoom', (name, colorIndex, cb) => {
      const reply = safeCb<JoinResult>(cb);
      if (!allow()) return;
      if (seat) leaveCurrent();
      const token = RoomManager.newToken();
      try {
        const s = manager.create(sanitizeName(name), Number(colorIndex) | 0, token);
        reply(bind(s, token));
      } catch (err) {
        reply({ ok: false, error: 'ERRO AO CRIAR SALA' });
        console.error(err);
      }
    });

    socket.on('joinRoom', (code, name, colorIndex, cb) => {
      const reply = safeCb<JoinResult>(cb);
      if (!allow()) return;
      if (seat) leaveCurrent();
      const token = RoomManager.newToken();
      const r = manager.join(String(code), sanitizeName(name), Number(colorIndex) | 0, token);
      if (typeof r === 'string') reply({ ok: false, error: JOIN_ERRORS[r] ?? 'ERRO' });
      else reply(bind(r, token));
    });

    socket.on('rejoin', (code, token, cb) => {
      const reply = safeCb<JoinResult>(cb);
      if (!allow()) return;
      const s = manager.rejoin(String(code), String(token));
      if (!s) reply({ ok: false, error: 'NÃO FOI POSSÍVEL VOLTAR À SALA' });
      else reply(bind(s, String(token)));
    });

    const leaveCurrent = (): void => {
      if (!seat) return;
      const s = seat;
      unbind();
      s.room.leave(s.playerId);
    };

    socket.on('leaveRoom', () => allow() && leaveCurrent());
    socket.on('setReady', (ready) => allow() && seat?.room.setReady(seat.playerId, ready === true));
    socket.on('setColor', (c) => allow() && seat?.room.setColor(seat.playerId, Number(c)));
    socket.on('updateSettings', (patch) => allow() && seat?.room.updateSettings(seat.playerId, patch));
    socket.on('backToLobby', () => allow() && seat?.room.backToLobby(seat.playerId));
    socket.on('startMatch', (cb) => {
      const reply = safeCb<{ ok: boolean; error?: string }>(cb);
      if (!allow() || !seat) return reply({ ok: false, error: 'FORA DE UMA SALA' });
      const err = seat.room.startMatch(seat.playerId);
      reply(err ? { ok: false, error: err } : { ok: true });
    });
    socket.on('input', (raw) => {
      if (!allow() || !seat) return;
      const msg = sanitizeInput(raw);
      if (msg) seat.room.receiveInput(seat.playerId, msg);
    });

    socket.on('disconnect', () => {
      clearInterval(refill);
      if (!seat) return;
      const s = seat;
      unbind();
      s.room.disconnect(s.playerId);
    });
  });

  // Loop fixo: acumula tempo real e avança as salas em passos de DT.
  const tickMs = opts.tickMs ?? 1000 / 120;
  let last = performance.now();
  let acc = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    acc += Math.min((now - last) / 1000, 0.25);
    last = now;
    while (acc >= DT) {
      acc -= DT;
      manager.tick();
    }
    for (const code of sockets.keys()) if (!manager.rooms.has(code)) sockets.delete(code);
  }, tickMs);

  return {
    http,
    io,
    manager,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(loop);
        void io.close(() => resolve());
      }),
  };
}
