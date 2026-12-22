import {
  BotBrain,
  botProfile,
  createGame,
  DEFAULT_ROOM_SETTINGS,
  DT,
  eliminatePlayer,
  GameEvent,
  GameRules,
  GameState,
  getStage,
  InputMessage,
  LobbyState,
  MAX_ROOM_PLAYERS,
  NO_INPUT,
  PlayerInput,
  RECONNECT_GRACE,
  RoomPhase,
  RoomSettings,
  SeatInfo,
  SNAPSHOT_EVERY,
  STAGES,
  step,
  toSnapshot,
  toNetSnapshot,
  withRules,
} from '../shared';
import type { ServerToClientEvents } from '../shared';

/** Como a sala fala com o mundo externo (Socket.IO no servidor real, um fake nos testes). */
export interface RoomTransport {
  toRoom<E extends keyof ServerToClientEvents>(event: E, ...args: Parameters<ServerToClientEvents[E]>): void;
  toPlayer<E extends keyof ServerToClientEvents>(playerId: number, event: E, ...args: Parameters<ServerToClientEvents[E]>): void;
}

interface Member {
  id: number;
  token: string;
  name: string;
  colorIndex: number;
  ready: boolean;
  connected: boolean;
  isBot: boolean;
  wins: number;
  /** Segundos restantes para reconectar (durante a partida). */
  graceLeft: number;
  lastSeq: number;
  dir: PlayerInput['dir'];
  /** Inputs por tick ainda não aplicados (o cliente envia um por tick). */
  queue: InputMessage[];
  /** Último seq aplicado pela simulação (vai no snapshot para a reconciliação do cliente). */
  ackSeq: number;
}

/** Máximo de inputs enfileirados; acima disso os mais antigos são fundidos (cliente adiantado). */
export const MAX_INPUT_QUEUE = 8;

export const COUNTDOWN_LOBBY = 3;
export const COUNTDOWN_ROUND = 2;
export const ROUND_END_DELAY = 3;
const COLOR_COUNT = 6;

export type JoinError = 'full' | 'inGame';

export class Room {
  readonly members = new Map<number, Member>();
  hostId = 0;
  phase: RoomPhase = 'lobby';
  settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS };
  state: GameState | null = null;
  rules: GameRules = withRules({});
  round = 0;
  lastWinner: number | null = null;
  champion: number | null = null;
  private timer = 0;
  private bots: BotBrain[] = [];
  private ticksSinceSnapshot = 0;
  /** Mapa enviado no último snapshot (para mandar só quando muda). */
  private sentTiles = '';
  private pendingEvents: GameEvent[] = [];
  private seedBase: number;

  constructor(readonly code: string, private readonly transport: RoomTransport, seed = Date.now()) {
    this.seedBase = seed | 0;
  }

  get humans(): Member[] {
    return [...this.members.values()].filter((m) => !m.isBot);
  }

  /** Nenhum humano conectado nem esperando reconexão: a sala pode ser descartada. */
  get isDead(): boolean {
    return this.humans.every((m) => !m.connected && m.graceLeft <= 0);
  }

  private freeId(): number {
    for (let id = 1; id <= MAX_ROOM_PLAYERS; id++) if (!this.members.has(id)) return id;
    return -1;
  }

  private freeColor(wanted: number): number {
    const used = new Set([...this.members.values()].map((m) => m.colorIndex));
    if (wanted >= 0 && wanted < COLOR_COUNT && !used.has(wanted)) return wanted;
    for (let c = 0; c < COLOR_COUNT; c++) if (!used.has(c)) return c;
    return 0;
  }

  /** Adiciona um jogador humano. Só é possível no lobby. */
  addPlayer(name: string, colorIndex: number, token: string): Member | JoinError {
    if (this.phase !== 'lobby') return 'inGame';
    const id = this.freeId();
    if (id < 0) return 'full';
    const m: Member = {
      id, token, name, colorIndex: this.freeColor(colorIndex), ready: false, connected: true, isBot: false, wins: 0,
      graceLeft: 0, lastSeq: -1, dir: null, queue: [], ackSeq: -1,
    };
    this.members.set(id, m);
    if (!this.members.has(this.hostId) || this.members.get(this.hostId)!.isBot) this.hostId = id;
    this.clampBots();
    this.broadcastLobby();
    return m;
  }

  findByToken(token: string): Member | undefined {
    return this.humans.find((m) => m.token === token);
  }

  /** Reconexão de um jogador que caiu durante a partida (ou no lobby, antes de ser removido). */
  reconnect(token: string): Member | undefined {
    const m = this.findByToken(token);
    if (!m) return undefined;
    m.connected = true;
    m.graceLeft = 0;
    // O cliente pode ter recarregado a página: a numeração dos inputs recomeça.
    m.lastSeq = -1;
    m.ackSeq = -1;
    m.queue = [];
    this.broadcastLobby();
    return m;
  }

  /** O socket do jogador caiu. No lobby ele sai; durante a partida tem um tempo para voltar. */
  disconnect(id: number): void {
    const m = this.members.get(id);
    if (!m || m.isBot) return;
    if (this.phase === 'lobby') {
      this.remove(id);
      return;
    }
    m.connected = false;
    m.graceLeft = RECONNECT_GRACE;
    m.dir = null;
    m.queue = [];
    this.migrateHost();
    this.broadcastLobby();
  }

  /** Saída voluntária: no meio da partida, o personagem é eliminado. */
  leave(id: number): void {
    const m = this.members.get(id);
    if (!m) return;
    if (this.phase === 'lobby' || this.phase === 'matchEnd') {
      this.remove(id);
      return;
    }
    m.connected = false;
    m.graceLeft = 0;
    if (this.state && this.phase === 'playing') {
      this.state.events = [];
      eliminatePlayer(this.state, id, this.rules);
      this.pendingEvents.push(...this.state.events);
    }
    this.migrateHost();
    this.broadcastLobby();
  }

  private remove(id: number): void {
    this.members.delete(id);
    this.migrateHost();
    this.clampBots();
    this.broadcastLobby();
  }

  private migrateHost(): void {
    const host = this.members.get(this.hostId);
    if (host && !host.isBot && host.connected) return;
    const next = this.humans.find((m) => m.connected);
    if (next) this.hostId = next.id;
  }

  private clampBots(): void {
    const max = MAX_ROOM_PLAYERS - this.humans.length;
    this.settings.bots = Math.max(0, Math.min(this.settings.bots, max));
  }

  setReady(id: number, ready: boolean): void {
    const m = this.members.get(id);
    if (!m || this.phase !== 'lobby') return;
    m.ready = ready;
    this.broadcastLobby();
  }

  setColor(id: number, colorIndex: number): void {
    const m = this.members.get(id);
    if (!m || this.phase !== 'lobby' || !Number.isInteger(colorIndex)) return;
    const c = ((colorIndex % COLOR_COUNT) + COLOR_COUNT) % COLOR_COUNT;
    if ([...this.members.values()].some((o) => o !== m && o.colorIndex === c)) return;
    m.colorIndex = c;
    this.broadcastLobby();
  }

  updateSettings(id: number, patch: Partial<RoomSettings>): void {
    if (id !== this.hostId || this.phase !== 'lobby' || typeof patch !== 'object' || patch === null) return;
    const s = { ...this.settings };
    if (typeof patch.stageId === 'string' && STAGES.some((st) => st.id === patch.stageId)) s.stageId = patch.stageId;
    if (Number.isInteger(patch.winsToWin)) s.winsToWin = Math.max(1, Math.min(5, patch.winsToWin!));
    if (Number.isInteger(patch.roundTime)) s.roundTime = Math.max(60, Math.min(300, patch.roundTime!));
    if (Number.isInteger(patch.bots)) s.bots = patch.bots!;
    if (Number.isInteger(patch.comLevel)) s.comLevel = Math.max(1, Math.min(5, patch.comLevel!));
    this.settings = s;
    this.clampBots();
    // Mudou a regra: todos confirmam de novo.
    for (const m of this.humans) if (m.id !== this.hostId) m.ready = false;
    this.broadcastLobby();
  }

  /** Motivo pelo qual a partida não pode começar, ou null se pode. */
  startBlocker(id: number): string | null {
    if (id !== this.hostId) return 'SÓ O ANFITRIÃO PODE INICIAR';
    if (this.phase !== 'lobby') return 'A PARTIDA JÁ COMEÇOU';
    const humans = this.humans;
    if (humans.length + this.settings.bots < 2) return 'PRECISA DE PELO MENOS 2 JOGADORES';
    if (humans.some((m) => m.id !== this.hostId && !m.ready)) return 'NEM TODOS ESTÃO PRONTOS';
    return null;
  }

  startMatch(id: number): string | null {
    const blocker = this.startBlocker(id);
    if (blocker) return blocker;
    // Remove bots antigos e cria os novos nas vagas livres.
    for (const m of [...this.members.values()]) if (m.isBot) this.members.delete(m.id);
    for (let i = 0; i < this.settings.bots; i++) {
      const bid = this.freeId();
      if (bid < 0) break;
      this.members.set(bid, {
        id: bid, token: '', name: `COM ${i + 1}`, colorIndex: this.freeColor(-1), ready: true, connected: true, isBot: true, wins: 0,
        graceLeft: 0, lastSeq: -1, dir: null, queue: [], ackSeq: -1,
      });
    }
    for (const m of this.members.values()) m.wins = 0;
    this.round = 0;
    this.champion = null;
    this.lastWinner = null;
    this.rules = withRules({ roundTime: this.settings.roundTime, pressureStartsAt: Math.min(60, this.settings.roundTime / 2) });
    this.phase = 'countdown';
    this.timer = COUNTDOWN_LOBBY;
    this.state = null;
    this.broadcastLobby();
    return null;
  }

  private beginRound(): void {
    this.round++;
    const members = [...this.members.values()].sort((a, b) => a.id - b.id);
    this.state = createGame({
      stageId: getStage(this.settings.stageId).id,
      seed: (this.seedBase ^ (this.round * 7919)) | 0,
      rules: this.rules,
      players: members.map((m) => ({ id: m.id, colorIndex: m.colorIndex, isBot: m.isBot })),
    });
    this.bots = members.filter((m) => m.isBot).map((m) => new BotBrain(m.id, botProfile(this.settings.comLevel), (this.seedBase + m.id * 101 + this.round) | 0));
    for (const m of members) {
      m.dir = null;
        m.queue = [];
      // Quem saiu de vez começa o round já eliminado.
      if (!m.isBot && !m.connected && m.graceLeft <= 0) {
        const p = this.state.players.find((pp) => pp.id === m.id)!;
        p.alive = false;
      }
    }
    this.pendingEvents = [];
    this.ticksSinceSnapshot = 0;
    this.sentTiles = this.state.tiles.join(',');
    this.phase = 'countdown';
    this.timer = COUNTDOWN_ROUND;
    this.transport.toRoom('roundStart', { round: this.round, colors: this.colors(), state: toSnapshot(this.state) });
    this.broadcastLobby();
  }

  colors(): Record<number, number> {
    const out: Record<number, number> = {};
    for (const m of this.members.values()) out[m.id] = m.colorIndex;
    return out;
  }

  receiveInput(id: number, msg: InputMessage): void {
    const m = this.members.get(id);
    if (!m || m.isBot || !m.connected) return;
    if (msg.seq <= m.lastSeq) return;
    m.lastSeq = msg.seq;
    m.queue.push(msg);
    while (m.queue.length > MAX_INPUT_QUEUE) {
      // Funde o mais antigo no seguinte sem perder bomba/ação.
      const old = m.queue.shift()!;
      m.queue[0] = { ...m.queue[0], bomb: m.queue[0].bomb || old.bomb, action: m.queue[0].action || old.action, mount: m.queue[0].mount || old.mount };
    }
  }

  backToLobby(id: number): void {
    if (this.phase !== 'matchEnd') return;
    if (id !== this.hostId && this.members.get(id)?.isBot !== false) return;
    this.resetToLobby();
  }

  private resetToLobby(): void {
    for (const m of [...this.members.values()]) {
      if (m.isBot || !m.connected) this.members.delete(m.id);
      else m.ready = false;
    }
    this.phase = 'lobby';
    this.state = null;
    this.migrateHost();
    this.clampBots();
    this.broadcastLobby();
  }

  /** Avança a sala em um tick fixo (DT). */
  tick(): void {
    this.updateGrace();
    switch (this.phase) {
      case 'countdown':
        this.timer -= DT;
        if (this.timer <= 0) {
          if (!this.state) this.beginRound();
          else {
            this.phase = 'playing';
            this.broadcastLobby();
          }
        }
        break;
      case 'playing':
        this.stepMatch();
        break;
      case 'roundEnd':
        this.timer -= DT;
        if (this.timer <= 0) {
          if (this.champion !== null) {
            this.phase = 'matchEnd';
            this.broadcastLobby();
          } else this.beginRound();
        }
        break;
      default:
        break;
    }
  }

  private updateGrace(): void {
    for (const m of this.humans) {
      if (m.connected || m.graceLeft <= 0) continue;
      m.graceLeft -= DT;
      if (m.graceLeft <= 0) {
        m.graceLeft = 0;
        if (this.phase === 'lobby' || this.phase === 'matchEnd') this.remove(m.id);
        else this.broadcastLobby();
      }
    }
  }

  private stepMatch(): void {
    const state = this.state!;
    const inputs: Record<number, PlayerInput> = {};
    for (const m of this.members.values()) {
      if (m.isBot) continue;
      if (!m.connected) {
        inputs[m.id] = NO_INPUT;
        continue;
      }
      // Um input por tick; sem input novo, mantém a última direção (rede atrasou).
      const next = m.queue.shift();
      if (next) {
        m.dir = next.dir;
        m.ackSeq = next.seq;
      }
      inputs[m.id] = { dir: m.dir, bomb: next?.bomb ?? false, action: next?.action ?? false, mount: next?.mount ?? false };
    }
    for (const b of this.bots) inputs[b.playerId] = b.think(state, this.rules);
    // step() zera state.events; eventos externos (ex.: saída voluntária) ficam em pendingEvents.
    step(state, inputs, this.rules);
    let events = this.pendingEvents.concat(state.events);
    // Jogadores sem tempo de reconexão restante são eliminados.
    for (const m of this.humans) {
      if (m.connected || m.graceLeft > 0) continue;
      const p = state.players.find((pp) => pp.id === m.id);
      if (p && p.alive && p.dyingTimer <= 0 && state.phase === 'playing') {
        state.events = [];
        eliminatePlayer(state, m.id, this.rules);
        events = events.concat(state.events);
      }
    }
    this.pendingEvents = events;
    this.ticksSinceSnapshot++;
    if (this.ticksSinceSnapshot >= SNAPSHOT_EVERY || state.phase === 'ended') this.flushSnapshot();
    if (state.phase === 'ended') this.endRound(state.winner);
  }

  private flushSnapshot(): void {
    const state = this.state!;
    const key = state.tiles.join(',');
    const snap = toNetSnapshot(state, key !== this.sentTiles);
    this.sentTiles = key;
    const events = this.pendingEvents;
    this.pendingEvents = [];
    this.ticksSinceSnapshot = 0;
    for (const m of this.humans) {
      if (!m.connected) continue;
      this.transport.toPlayer(m.id, 'snapshot', { state: snap, events, ack: m.ackSeq });
    }
  }

  private endRound(winner: number | null): void {
    this.lastWinner = winner;
    if (winner !== null) {
      const w = this.members.get(winner);
      if (w) {
        w.wins++;
        if (w.wins >= this.settings.winsToWin) this.champion = w.id;
      }
    }
    this.phase = 'roundEnd';
    this.timer = ROUND_END_DELAY;
    this.transport.toRoom('roundEnd', { winner, lobby: this.lobbyState() });
  }

  lobbyState(): LobbyState {
    const seats: SeatInfo[] = [...this.members.values()]
      .sort((a, b) => a.id - b.id)
      .map((m) => ({ id: m.id, name: m.name, colorIndex: m.colorIndex, ready: m.ready, connected: m.connected, isBot: m.isBot, wins: m.wins }));
    return {
      code: this.code,
      hostId: this.hostId,
      phase: this.phase,
      settings: { ...this.settings },
      seats,
      round: this.round,
      lastWinner: this.lastWinner,
      champion: this.champion,
      countdown: this.phase === 'countdown' ? Math.max(0, this.timer) : 0,
    };
  }

  broadcastLobby(): void {
    this.transport.toRoom('lobby', this.lobbyState());
  }
}
