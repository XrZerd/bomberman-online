import {
  DEFAULT_SERVER_PORT,
  Dir,
  JoinResult,
  LobbyState,
  RoomSettings,
  Snapshot,
  SnapshotMessage,
} from '../../shared';
import { ServerLink, socketLink } from './links';
import { HostSession, joinPeerRoom } from './p2p';

/** Onde a sala roda: servidor dedicado, navegador de outro jogador (convidado) ou o seu (anfitrião). */
export type NetMode = 'server' | 'peer' | 'host';

export interface RoundInfo {
  round: number;
  colors: Record<number, number>;
  state: Snapshot;
}

interface Session {
  code: string;
  token: string;
  playerId: number;
  mode: NetMode;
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
  private link: ServerLink | null = null;
  private closeExtra: (() => void) | null = null;
  private hosting: HostSession | null = null;
  mode: NetMode = 'server';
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
  private lostListeners = new Set<Listener<string>>();

  private delay(dirOut: boolean, fn: () => void): void {
    const { lag, jitter } = this.lag;
    if (lag === 0 && jitter === 0) return fn();
    const now = performance.now();
    let at = now + lag + Math.random() * jitter;
    if (dirOut) at = this.nextOut = Math.max(at, this.nextOut);
    else at = this.nextIn = Math.max(at, this.nextIn);
    setTimeout(fn, at - now);
  }

  /** Envia um evento (com a latência artificial, se ativa). */
  private send(fn: (s: ServerLink) => void): void {
    const link = this.link;
    this.delay(true, () => link && link === this.link && fn(link));
  }

  /** Embrulha um tratador de mensagem recebida com a latência artificial. */
  private recv<A extends unknown[]>(fn: (...a: A) => void): (...a: A) => void {
    return (...a: A) => this.delay(false, () => fn(...a));
  }

  get playerId(): number {
    return this.session?.playerId ?? 0;
  }

  get isHost(): boolean {
    return !!this.lobby && this.lobby.hostId === this.playerId;
  }

  /** Você está hospedando a sala no seu navegador (fechar a aba encerra a sala). */
  get isHosting(): boolean {
    return this.hosting !== null;
  }

  /** Troca a conexão ativa e registra os tratadores de mensagens. */
  private use(link: ServerLink, mode: NetMode, closeExtra: (() => void) | null = null): void {
    this.closeLink();
    this.link = link;
    this.mode = mode;
    this.closeExtra = closeExtra;
    link.on('lobby', this.recv((l: LobbyState) => this.setLobby(l)));
    link.on('roundStart', this.recv((r: RoundInfo) => {
      this.round = r;
      this.snapshots.length = 0;
      this.lastRoundEnd = null;
      for (const fn of this.roundListeners) fn(r);
    }));
    link.on('snapshot', this.recv((msg: SnapshotMessage) => {
      this.snapshots.push({ msg, at: performance.now() });
      if (this.snapshots.length > 30) this.snapshots.splice(0, this.snapshots.length - 30);
    }));
    link.on('roundEnd', this.recv((m: { winner: number | null; lobby: LobbyState }) => {
      this.lastRoundEnd = { winner: m.winner };
      this.setLobby(m.lobby);
    }));
    link.onDrop(() => {
      if (link !== this.link) return;
      for (const fn of this.dropListeners) fn('CONEXÃO PERDIDA');
      // Socket.IO reconecta sozinho (onReconnect); no P2P tentamos reabrir a conexão.
      if (mode === 'peer') void this.recover();
    });
    link.onReconnect(() => void this.recover());
  }

  private closeLink(): void {
    const link = this.link;
    this.link = null;
    link?.close();
    this.closeExtra?.();
    this.closeExtra = null;
  }

  private async recover(): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      await new Promise((r) => setTimeout(r, 1000 + attempt * 1500));
      try {
        const r = await this.tryRejoin();
        if (r?.ok) return;
        if (r && !r.ok) break;
      } catch {
        // tenta de novo
      }
    }
    this.forget();
    for (const fn of this.lostListeners) fn('A SALA FOI ENCERRADA');
  }

  private setLobby(l: LobbyState): void {
    this.lobby = l;
    for (const fn of this.lobbyListeners) fn(l);
  }

  private remember(r: JoinResult): JoinResult {
    if (r.ok && r.playerId && r.token && r.lobby) {
      this.session = { code: r.lobby.code, token: r.token, playerId: r.playerId, mode: this.mode };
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

  /** Cria uma sala no seu navegador ('host') ou no servidor dedicado ('server'). */
  async createRoom(name: string, colorIndex: number, where: 'host' | 'server'): Promise<JoinResult> {
    this.leaveRoom();
    if (where === 'host') {
      const host = await HostSession.start();
      this.hosting = host;
      this.use(host.localLink(), 'host');
    } else {
      this.use(await socketLink(serverUrl()), 'server');
    }
    return this.remember(await this.call<JoinResult>((cb) => this.link!.emit('createRoom', name, colorIndex, cb)));
  }

  /** Entra pelo código: tenta a sala hospedada por um jogador (P2P) e depois o servidor dedicado. */
  async joinRoom(code: string, name: string, colorIndex: number): Promise<JoinResult> {
    this.leaveRoom();
    let firstError = 'SALA NÃO ENCONTRADA';
    try {
      const p = await joinPeerRoom(code);
      this.use(p.link, 'peer', p.close);
      return this.remember(await this.call<JoinResult>((cb) => this.link!.emit('joinRoom', code, name, colorIndex, cb)));
    } catch (err) {
      if (err instanceof Error && err.message !== 'SALA NÃO ENCONTRADA') firstError = err.message;
    }
    try {
      this.use(await socketLink(serverUrl()), 'server');
      const r = await this.call<JoinResult>((cb) => this.link!.emit('joinRoom', code, name, colorIndex, cb));
      if (!r.ok && r.error === 'SALA NÃO ENCONTRADA') return { ok: false, error: firstError };
      return this.remember(r);
    } catch {
      return { ok: false, error: firstError };
    }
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
    // A sala do anfitrião vivia na própria página: depois de recarregar, ela não existe mais.
    if (saved.mode === 'host') {
      if (this.hosting && this.link) return { ok: true, playerId: saved.playerId, token: saved.token, lobby: this.lobby ?? undefined };
      this.forget();
      return { ok: false, error: 'A SALA FOI ENCERRADA' };
    }
    if (saved.mode === 'peer') {
      const p = await joinPeerRoom(saved.code);
      this.use(p.link, 'peer', p.close);
    } else if (!this.link || this.mode !== 'server') {
      this.use(await socketLink(serverUrl()), 'server');
    }
    // Volta a numerar os inputs do zero, como o servidor espera depois de reconectar.
    this.seq = 0;
    const r = await this.call<JoinResult>((cb) => this.link!.emit('rejoin', saved!.code, saved!.token, cb));
    if (!r.ok) this.forget();
    return this.remember(r);
  }

  leaveRoom(): void {
    const link = this.link;
    if (link && this.session) this.delay(true, () => link.emit('leaveRoom'));
    this.forget();
    // Dá tempo da mensagem sair antes de fechar a conexão (e a sala, se você for o anfitrião).
    const host = this.hosting;
    this.hosting = null;
    const close = this.closeExtra;
    this.link = null;
    this.closeExtra = null;
    setTimeout(() => {
      link?.close();
      close?.();
      host?.stop();
    }, 300 + this.lag.lag);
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
    return this.call((cb) => this.link!.emit('startMatch', cb));
  }

  backToLobby(): void {
    this.send((s) => s.emit('backToLobby'));
  }

  /** Envia o input de um tick e devolve seu número de sequência (para a predição). */
  sendInput(dir: Dir | null, bomb: boolean, action: boolean, mount = false): number {
    const msg = { seq: ++this.seq, dir, bomb, action, mount };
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

  /** A sala acabou ou não foi possível voltar a ela. */
  onLost(scene: { events: { once(e: string, fn: () => void): void } }, fn: Listener<string>): void {
    this.lostListeners.add(fn);
    scene.events.once('shutdown', () => this.lostListeners.delete(fn));
  }

  onDrop(scene: { events: { once(e: string, fn: () => void): void } }, fn: Listener<string>): void {
    this.dropListeners.add(fn);
    scene.events.once('shutdown', () => this.dropListeners.delete(fn));
  }
}

export const net = new NetClient();
