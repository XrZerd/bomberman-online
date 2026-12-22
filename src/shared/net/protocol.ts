import { Dir, GameEvent, GameState, PlayerInput } from '../types';

/** Porta padrão do servidor de jogo. */
export const DEFAULT_SERVER_PORT = 3001;
export const MAX_ROOM_PLAYERS = 4;
export const ROOM_CODE_LENGTH = 4;
/** Caracteres de código de sala (sem 0/O/1/I para evitar confusão). */
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** O servidor envia um snapshot a cada N ticks (60/2 = 30 por segundo). */
export const SNAPSHOT_EVERY = 2;
/** Tempo para um jogador desconectado voltar durante a partida (segundos). */
export const RECONNECT_GRACE = 15;
export const NAME_MAX = 10;

export interface RoomSettings {
  stageId: string;
  winsToWin: number;
  roundTime: number;
  /** Bots que preenchem vagas livres ao iniciar. */
  bots: number;
  comLevel: number;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  stageId: 'classic',
  winsToWin: 3,
  roundTime: 180,
  bots: 0,
  comLevel: 3,
};

export type RoomPhase = 'lobby' | 'countdown' | 'playing' | 'roundEnd' | 'matchEnd';

export interface SeatInfo {
  /** Id do jogador na simulação (1..4). */
  id: number;
  name: string;
  colorIndex: number;
  ready: boolean;
  connected: boolean;
  isBot: boolean;
  wins: number;
}

export interface LobbyState {
  code: string;
  hostId: number;
  phase: RoomPhase;
  settings: RoomSettings;
  seats: SeatInfo[];
  round: number;
  lastWinner: number | null;
  champion: number | null;
  /** Segundos restantes da contagem regressiva, quando houver. */
  countdown: number;
}

/** Estado enviado aos clientes: sem os itens escondidos nos blocos (evita trapaça). */
export type Snapshot = Omit<GameState, 'hidden' | 'events'>;

/** Snapshot de rede: o mapa de tiles só vai quando muda; números com 3 casas decimais. */
export type NetSnapshot = Omit<Snapshot, 'tiles' | 'floor'> & { tiles?: Snapshot['tiles'] };

export interface SnapshotMessage {
  state: NetSnapshot;
  events: GameEvent[];
  /** Último número de sequência de input processado para este cliente. */
  ack: number;
}

export interface JoinResult {
  ok: boolean;
  error?: string;
  /** Id do jogador nesta sala. */
  playerId?: number;
  /** Token para reconectar à mesma vaga. */
  token?: string;
  lobby?: LobbyState;
}

export interface InputMessage {
  seq: number;
  dir: Dir | null;
  bomb: boolean;
  action: boolean;
  mount?: boolean;
}

export interface ClientToServerEvents {
  createRoom: (name: string, colorIndex: number, cb: (r: JoinResult) => void) => void;
  joinRoom: (code: string, name: string, colorIndex: number, cb: (r: JoinResult) => void) => void;
  rejoin: (code: string, token: string, cb: (r: JoinResult) => void) => void;
  leaveRoom: () => void;
  setReady: (ready: boolean) => void;
  setColor: (colorIndex: number) => void;
  updateSettings: (settings: Partial<RoomSettings>) => void;
  startMatch: (cb: (r: { ok: boolean; error?: string }) => void) => void;
  input: (msg: InputMessage) => void;
  backToLobby: () => void;
}

export interface ServerToClientEvents {
  lobby: (lobby: LobbyState) => void;
  roundStart: (msg: { round: number; colors: Record<number, number>; state: Snapshot }) => void;
  snapshot: (msg: SnapshotMessage) => void;
  roundEnd: (msg: { winner: number | null; lobby: LobbyState }) => void;
  kicked: (reason: string) => void;
}

const DIR_SET = new Set<string>(['up', 'down', 'left', 'right']);

/** Valida e normaliza um input vindo da rede. Retorna null se o formato for inválido. */
export function sanitizeInput(raw: unknown): InputMessage | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.seq !== 'number' || !Number.isFinite(m.seq)) return null;
  const dir = m.dir === null || m.dir === undefined ? null : typeof m.dir === 'string' && DIR_SET.has(m.dir) ? (m.dir as Dir) : undefined;
  if (dir === undefined) return null;
  return { seq: Math.floor(m.seq), dir, bomb: m.bomb === true, action: m.action === true, mount: m.mount === true };
}

export function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw : '';
  const clean = s.toUpperCase().replace(/[^A-Z0-9 ÁÉÍÓÚÂÊÔÃÕÇ]/g, '').trim().slice(0, NAME_MAX);
  return clean || 'JOGADOR';
}

export function normalizeCode(raw: unknown): string {
  return (typeof raw === 'string' ? raw : '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export function toSnapshot(state: GameState): Snapshot {
  const { hidden, events, ...rest } = state;
  return rest;
}

function round3(v: unknown): unknown {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Math.round(v * 1000) / 1000;
  if (Array.isArray(v)) return v.map(round3);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = round3(x);
    return out;
  }
  return v;
}

/** Snapshot compacto para a rede. `withTiles` = incluir o mapa (mudou desde o último envio). */
export function toNetSnapshot(state: GameState, withTiles: boolean): NetSnapshot {
  // O piso é fixo no round: vai só no roundStart.
  const { hidden, events, tiles, floor, ...rest } = state;
  const out = round3(rest) as NetSnapshot;
  if (withTiles) out.tiles = tiles.slice();
  return out;
}

/** Junta um snapshot de rede ao anterior (reaproveitando o mapa se não veio). */
export function mergeSnapshot(prev: Snapshot, net: NetSnapshot): Snapshot {
  return { ...net, tiles: net.tiles ?? prev.tiles, floor: prev.floor };
}

/** Reconstrói um GameState renderizável a partir de um snapshot. */
export function fromSnapshot(s: Snapshot): GameState {
  return { ...s, hidden: s.tiles.map(() => null), events: [] };
}

export function inputOf(m: InputMessage): PlayerInput {
  return { dir: m.dir, bomb: m.bomb, action: m.action, mount: m.mount };
}
