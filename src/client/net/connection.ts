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

/**
 * Latência artificial para testes: `?lag=100` atrasa 100 ms cada sentido (ida e volta = 200 ms).
 * `?jitter=20` soma uma variação aleatória de até 20 ms, preservando a ordem das mensagens.
 */
function readLag(): { lag: number; jitter: number } {
  const q = new URLSearchParams(location.search);
  const n = (k: string) => Math.max(0, Math.min(1000, Number(q.get(k)) || 0));
  return { lag: n('lag'), jitter: n('jitter') };
}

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
  readonly lag = readLag();
  /** Momento mínimo da próxima entrega em cada sentido (mantém a ordem com jitter). */
  private nextOut = 0;
  private nextIn = 0;
  private lobbyListeners = new Set<Listener<LobbyState>>();
  private roundListeners = new Set<Listener<RoundInfo>>();
  private dropListeners = new Set<Listener<string>>();

  private delay(dirOut: boolean, fn: () => void): void {
    const { lag, jitter } = this.lag;
    if (lag === 0 && jitter === 0) return fn();
    const now = performance.now();
    let at = now + lag + Math.random() * jitter;
    if (dirOut) at = this.nextOut = Math.max(at, this.nextOut);
    else at = this.nextIn = Math.max(at, this.nextIn);
    setTimeout(fn, at - now);
  }

  /** Envia um evento ao servidor (com a latência artificial, se ativa). */
  private send(fn: (s: GameSocket) => void): void {
    this.delay(true, () => this.socket && fn(this.socket));
  }

  /** Embrulha um tratador de mensagem recebida com a latência artificial. */
  private recv<A extends unknown[]>(fn: (...a: A) => void): (...a: A) => void {
    return (...a: A) => this.delay(false, () => fn(...a));
  }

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
      s.on('lobby', this.recv((l: LobbyState) => this.setLobby(l)));
      s.on('roundStart', this.recv((r: RoundInfo) => {
        this.round = r;
        this.snapshots.length = 0;
        this.lastRoundEnd = null;
        for (const fn of this.roundListeners) fn(r);
      }));
      s.on('snapshot', this.recv((msg: SnapshotMessage) => {
        this.snapshots.push({ msg, at: performance.now() });
        if (this.snapshots.length > 30) this.snapshots.splice(0, this.snapshots.length - 30);
      }));
      s.on('roundEnd', this.recv((m: { winner: number | null; lobby: LobbyState }) => {
        this.lastRoundEnd = { winner: m.winner };
        this.setLobby(m.lobby);
      }));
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
      this.delay(true, () =>
        fn((r) =>
          this.delay(false, () => {
            clearTimeout(timer);
            resolve(r);
          }),
        ),
      );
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
    this.send((s) => s.emit('leaveRoom'));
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
    this.send((s) => s.emit('setReady', ready));
  }

  setColor(colorIndex: number): void {
    this.send((s) => s.emit('setColor', colorIndex));
  }

  updateSettings(patch: Partial<RoomSettings>): void {
    this.send((s) => s.emit('updateSettings', patch));
  }

  startMatch(): Promise<{ ok: boolean; error?: string }> {
    return this.call((cb) => this.socket!.emit('startMatch', cb));
  }

  backToLobby(): void {
    this.send((s) => s.emit('backToLobby'));
  }

  /** Envia o input de um tick e devolve seu número de sequência (para a predição). */
  sendInput(dir: Dir | null, bomb: boolean, action: boolean): number {
    const msg = { seq: ++this.seq, dir, bomb, action };
    this.send((s) => s.emit('input', msg));
    return msg.seq;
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
