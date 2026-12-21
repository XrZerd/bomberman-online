import type { DataConnection } from 'peerjs';
import { io, Socket } from 'socket.io-client';
import { ClientToServerEvents, ServerToClientEvents } from '../../shared';
import type { ClientLink } from '../../server/hub';

/** Conexão do cliente com quem hospeda a sala (servidor dedicado ou navegador do anfitrião). */
export interface ServerLink {
  emit<E extends keyof ClientToServerEvents>(event: E, ...args: Parameters<ClientToServerEvents[E]>): void;
  on<E extends keyof ServerToClientEvents>(event: E, handler: ServerToClientEvents[E]): void;
  /** Chamado quando a conexão cai (não quando o próprio cliente fecha). */
  onDrop(handler: () => void): void;
  /** Chamado quando uma conexão que caiu volta sozinha (Socket.IO reconecta). */
  onReconnect(handler: () => void): void;
  close(): void;
}

type AnyFn = (...a: unknown[]) => void;

// ---------- Socket.IO (servidor dedicado) ----------

export function socketLink(url: string): Promise<ServerLink> {
  const s: Socket<ServerToClientEvents, ClientToServerEvents> = io(url, {
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: 5,
    timeout: 5000,
  });
  let closing = false;
  const link: ServerLink = {
    emit: (event, ...args) => (s.emit as unknown as AnyFn)(event, ...args),
    on: (event, handler) => (s.on as unknown as AnyFn)(event, handler),
    onDrop: (h) => s.on('disconnect', () => !closing && h()),
    onReconnect: (h) => s.io.on('reconnect', h),
    close: () => {
      closing = true;
      s.disconnect();
    },
  };
  return new Promise((resolve, reject) => {
    s.once('connect', () => resolve(link));
    s.once('connect_error', () => {
      s.disconnect();
      reject(new Error('SERVIDOR INDISPONÍVEL'));
    });
  });
}

// ---------- Mensagens com callback por cima de um canal de dados ----------

interface WireEvent {
  e: string;
  a: unknown[];
  /** Id de callback, quando o último argumento era uma função. */
  cb?: number;
}
interface WireReply {
  r: number;
  a: unknown[];
}
type Wire = WireEvent | WireReply;

/** Lado que recebe eventos com callbacks: transforma ids de callback em funções de resposta. */
class Endpoint {
  private handlers = new Map<string, AnyFn>();
  private pending = new Map<number, AnyFn>();
  private nextCb = 1;

  constructor(private readonly send: (w: Wire) => void) {}

  emit(event: string, args: unknown[]): void {
    const last = args[args.length - 1];
    if (typeof last === 'function') {
      const id = this.nextCb++;
      this.pending.set(id, last as AnyFn);
      this.send({ e: event, a: args.slice(0, -1), cb: id });
    } else this.send({ e: event, a: args });
  }

  on(event: string, h: AnyFn): void {
    this.handlers.set(event, h);
  }

  receive(raw: unknown): void {
    if (typeof raw !== 'object' || raw === null) return;
    const w = raw as Partial<WireEvent & WireReply>;
    if (typeof w.r === 'number') {
      const fn = this.pending.get(w.r);
      this.pending.delete(w.r);
      fn?.(...(Array.isArray(w.a) ? w.a : []));
      return;
    }
    if (typeof w.e !== 'string' || !Array.isArray(w.a)) return;
    const h = this.handlers.get(w.e);
    if (!h) return;
    const args = [...w.a];
    if (typeof w.cb === 'number') {
      const id = w.cb;
      args.push((...res: unknown[]) => this.send({ r: id, a: res }));
    }
    try {
      h(...args);
    } catch (err) {
      console.error('Erro tratando mensagem', w.e, err);
    }
  }
}

// ---------- WebRTC (PeerJS) ----------

/** Cliente convidado falando com o navegador do anfitrião. */
export function peerServerLink(conn: DataConnection): ServerLink {
  let closing = false;
  const ep = new Endpoint((w) => conn.open && conn.send(w));
  conn.on('data', (d) => ep.receive(d));
  return {
    emit: (event, ...args) => ep.emit(event, args),
    on: (event, handler) => ep.on(event, handler as AnyFn),
    onDrop: (h) => {
      conn.on('close', () => !closing && h());
      conn.on('error', () => !closing && h());
    },
    onReconnect: () => undefined,
    close: () => {
      closing = true;
      conn.close();
    },
  };
}

/** Lado do anfitrião para um convidado conectado por WebRTC. */
export function peerClientLink(conn: DataConnection): ClientLink {
  const ep = new Endpoint((w) => conn.open && conn.send(w));
  conn.on('data', (d) => ep.receive(d));
  let closed = false;
  const closers: (() => void)[] = [];
  const fire = () => {
    if (closed) return;
    closed = true;
    for (const c of closers) c();
  };
  conn.on('close', fire);
  conn.on('error', fire);
  return {
    emit: (event, ...args) => ep.emit(event, args),
    on: (event, handler) => ep.on(event, handler as AnyFn),
    onClose: (h) => closers.push(h),
  };
}

// ---------- Loopback (o próprio anfitrião) ----------

/** Par de pontas em memória. As mensagens são entregues de forma assíncrona, como na rede. */
export function loopbackPair(): { client: ServerLink; hub: ClientLink } {
  const toHub = new Map<string, AnyFn>();
  const toClient = new Map<string, AnyFn>();
  const closers: (() => void)[] = [];
  const deliver = (map: Map<string, AnyFn>, event: string, args: unknown[]) =>
    queueMicrotask(() => map.get(event)?.(...args));
  return {
    client: {
      emit: (event, ...args) => deliver(toHub, event, args),
      on: (event, handler) => toClient.set(event, handler as AnyFn),
      onDrop: () => undefined,
      onReconnect: () => undefined,
      close: () => closers.forEach((c) => c()),
    },
    hub: {
      emit: (event, ...args) => deliver(toClient, event, args),
      on: (event, handler) => toHub.set(event, handler as AnyFn),
      onClose: (h) => closers.push(h),
    },
  };
}
