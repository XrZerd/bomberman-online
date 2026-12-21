import { randomBytes } from 'node:crypto';
import { normalizeCode, ROOM_CODE_CHARS, ROOM_CODE_LENGTH, ServerToClientEvents } from '../shared';
import { JoinError, Room, RoomTransport } from './Room';

export interface Seat {
  room: Room;
  playerId: number;
}

/** Cria salas com código curto e encaminha mensagens de transporte para elas. */
export class RoomManager {
  readonly rooms = new Map<string, Room>();

  constructor(private readonly makeTransport: (code: string) => RoomTransport) {}

  private newCode(): string {
    for (let attempt = 0; attempt < 1000; attempt++) {
      const bytes = randomBytes(ROOM_CODE_LENGTH);
      let code = '';
      for (const b of bytes) code += ROOM_CODE_CHARS[b % ROOM_CODE_CHARS.length];
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Sem códigos de sala disponíveis');
  }

  static newToken(): string {
    return randomBytes(16).toString('hex');
  }

  create(name: string, colorIndex: number, token: string): Seat {
    const code = this.newCode();
    const room = new Room(code, this.makeTransport(code));
    this.rooms.set(code, room);
    const m = room.addPlayer(name, colorIndex, token);
    if (typeof m === 'string') throw new Error(`Falha ao entrar na sala nova: ${m}`);
    return { room, playerId: m.id };
  }

  join(rawCode: string, name: string, colorIndex: number, token: string): Seat | JoinError | 'notFound' {
    const room = this.rooms.get(normalizeCode(rawCode));
    if (!room) return 'notFound';
    const m = room.addPlayer(name, colorIndex, token);
    if (typeof m === 'string') return m;
    return { room, playerId: m.id };
  }

  rejoin(rawCode: string, token: string): Seat | null {
    const room = this.rooms.get(normalizeCode(rawCode));
    const m = room?.reconnect(token);
    return room && m ? { room, playerId: m.id } : null;
  }

  /** Avança todas as salas um tick e descarta as abandonadas. */
  tick(): void {
    for (const [code, room] of this.rooms) {
      room.tick();
      if (room.isDead) this.rooms.delete(code);
    }
  }
}

export type { ServerToClientEvents };
