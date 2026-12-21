import { createServer, Server as HttpServer } from 'node:http';
import { Server, Socket } from 'socket.io';
import { ClientToServerEvents, ServerToClientEvents } from '../shared';
import { GameHub } from './hub';
import { RoomManager } from './RoomManager';

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export interface GameServer {
  http: HttpServer;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  manager: RoomManager;
  close(): Promise<void>;
}

/** Servidor dedicado: o hub de salas exposto por Socket.IO. */
export function createGameServer(opts: { tickMs?: number } = {}): GameServer {
  const http = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' });
    res.end('Bomber Online server');
  });
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    cors: { origin: true },
    maxHttpBufferSize: 16 * 1024,
  });
  const hub = new GameHub();

  io.on('connection', (socket: GameSocket) => {
    hub.attach({
      emit: (event, ...args) => socket.emit(event, ...args),
      on: (event, handler) => socket.on(event, handler as never),
      onClose: (handler) => socket.on('disconnect', handler),
    });
  });

  const loop = setInterval(() => hub.pump(performance.now()), opts.tickMs ?? 1000 / 120);

  return {
    http,
    io,
    manager: hub.manager,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(loop);
        void io.close(() => resolve());
      }),
  };
}
