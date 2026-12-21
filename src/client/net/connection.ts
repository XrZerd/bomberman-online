import { io, Socket } from 'socket.io-client';
import {
  ClientToServerEvents,
  DEFAULT_SERVER_PORT,
  Dir,
  JoinResult,
  LobbyState,
  RoomSettings,
  ServerToClientEvents,
  Snapshot,
  SnapshotMessage,
} from '../../shared';

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface RoundInfo {
  round: number;
  colors: Record<number, number>;
  state: Snapshot;
}

interface Session {
  code: string;
  token: string;
  playerId: number;
}

type Listener<T> = (v: T) => void;

const SESSION_KEY = 'bomber-online-session';

/** Endereço do servidor: VITE_SERVER_URL ou o mesmo host da página na porta padrão. */
export function serverUrl(): string {
  const env = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (env) return env;
  return `${location.protocol}//${location.hostname}:${DEFAULT_SERVER_PORT}`;
}

/**
 * Conexão com o servidor de jogo. Mantém a sessão (sala, vaga e token), o último lobby recebido,
 * a rodada atual e uma fila de snapshots para a cena de partida consumir.
 */
class NetClient {
  private socket: GameSocket | null = null;
  session: Session | null = null;
  lobby: LobbyState | null = null;
  round: RoundInfo | null = null;
  /** Snapshots recebidos ainda não consumidos pela cena. */
  readonly snapshots: { msg: SnapshotMessage; at: number }[] = [];
  lastRoundEnd: { winner: number | null } | null = null;
  private seq = 0;
  private lobbyListeners = new Set<Listener<LobbyState>>();
  private roundListeners = new Set<Listener<RoundInfo>>();
  private dropListeners = new Set<Listener<string>>();

  get connected(): boolean {
    return this.socket?.connected ?? false;
  }

  get playerId(): number {
    return this.session?.playerId ?? 0;
  }

  get isHost(): boolean {
    return !!this.lobby && this.lobby.hostId === this.playerId;
  }

  /** Conecta (se necessário) e resolve quando o socket estiver pronto. */
  connect(): Promise<void> {
    if (this.socket?.connected) return Promise.resolve();
    if (!this.socket) {
      const s: GameSocket = io(serverUrl(), { transports: ['websocket'], reconnection: true, reconnectionAttempts: 5, timeout: 5000 });
      this.socket = s;
      s.on('lobby', (l) => this.setLobby(l));
      s.on('roundStart', (r) => {
        this.round = r;
        this.snapshots.length = 0;
        this.lastRoundEnd = null;
        for (const fn of this.roundListeners) fn(r);
      });
      s.on('snapshot', (msg) => {
        this.snapshots.push({ msg, at: performance.now() });
        if (this.snapshots.length > 30) this.snapshots.splice(0, this.snapshots.length - 30);
      });
      s.on('roundEnd', (m) => {
        this.lastRoundEnd = { winner: m.winner };
        this.setLobby(m.lobby);
      });
      s.on('disconnect', (reason) => {
        if (reason === 'io client disconnect') return;
        for (const fn of this.dropListeners) fn('CONEXÃO PERDIDA');
      });
      s.io.on('reconnect', () => void this.tryRejoin());
    }
    const s = this.socket;
    return new Promise((resolve, reject) => {
      if (s.connected) return resolve();
      const ok = () => {
        s.off('connect_error', fail);
        resolve();
      };
      const fail = () => {
        s.off('connect', ok);
        reject(new Error('SERVIDOR INDISPONÍVEL'));
      };
      s.once('connect', ok);
      s.once('connect_error', fail);
      s.connect();
    });
  }

  private setLobby(l: LobbyState): void {
    this.lobby = l;
    for (const fn of this.lobbyListeners) fn(l);
  }

  private remember(r: JoinResult): JoinResult {
    if (r.ok && r.playerId && r.token && r.lobby) {
      this.session = { code: r.lobby.code, token: r.token, playerId: r.playerId };
      this.lobby = r.lobby;
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
      } catch {
        // Sem sessionStorage: só não será possível voltar após recarregar a página.
      }
    }
    return r;
  }

  private call<T>(fn: (cb: (r: T) => void) => void, ms = 6000): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('SEM RESPOSTA DO SERVIDOR')), ms);
      fn((r) => {
        clearTimeout(timer);
        resolve(r);
      });
    });
  }

  async createRoom(name: string, colorIndex: number): Promise<JoinResult> {
    await this.connect();
    return this.remember(await this.call<JoinResult>((cb) => this.socket!.emit('createRoom', name, colorIndex, cb)));
  }

  async joinRoom(code: string, name: string, colorIndex: number): Promise<JoinResult> {
    await this.connect();
    return this.remember(await this.call<JoinResult>((cb) => this.socket!.emit('joinRoom', code, name, colorIndex, cb)));
  }

  /** Tenta voltar à sala salva (queda de conexão ou página recarregada). */
  async tryRejoin(): Promise<JoinResult | null> {
    let saved = this.session;
    if (!saved) {
      try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        saved = raw ? (JSON.parse(raw) as Session) : null;
      } catch {
        saved = null;
      }
    }
    if (!saved) return null;
    await this.connect();
    const r = await this.call<JoinResult>((cb) => this.socket!.emit('rejoin', saved!.code, saved!.token, cb));
    if (!r.ok) this.forget();
    return this.remember(r);
  }

  leaveRoom(): void {
    this.socket?.emit('leaveRoom');
    this.forget();
  }

  private forget(): void {
    this.session = null;
    this.lobby = null;
    this.round = null;
    this.snapshots.length = 0;
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignorado
    }
  }

  setReady(ready: boolean): void {
    this.socket?.emit('setReady', ready);
  }

  setColor(colorIndex: number): void {
    this.socket?.emit('setColor', colorIndex);
  }

  updateSettings(patch: Partial<RoomSettings>): void {
    this.socket?.emit('updateSettings', patch);
  }

  startMatch(): Promise<{ ok: boolean; error?: string }> {
    return this.call((cb) => this.socket!.emit('startMatch', cb));
  }

  backToLobby(): void {
    this.socket?.emit('backToLobby');
  }

  sendInput(dir: Dir | null, bomb: boolean, action: boolean): void {
    this.socket?.emit('input', { seq: ++this.seq, dir, bomb, action });
  }

  onLobby(scene: { events: { once(e: string, fn: () => void): void } }, fn: Listener<LobbyState>): void {
    this.lobbyListeners.add(fn);
    scene.events.once('shutdown', () => this.lobbyListeners.delete(fn));
  }

  onRound(scene: { events: { once(e: string, fn: () => void): void } }, fn: Listener<RoundInfo>): void {
    this.roundListeners.add(fn);
    scene.events.once('shutdown', () => this.roundListeners.delete(fn));
  }

  onDrop(scene: { events: { once(e: string, fn: () => void): void } }, fn: Listener<string>): void {
    this.dropListeners.add(fn);
    scene.events.once('shutdown', () => this.dropListeners.delete(fn));
  }
}

export const net = new NetClient();
