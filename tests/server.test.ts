import { AddressInfo } from 'node:net';
import { io as connect, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGameServer, GameServer } from '../src/server/server';
import { ClientToServerEvents, JoinResult, LobbyState, ServerToClientEvents, SnapshotMessage } from '../src/shared';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: GameServer;
let url = '';
const clients: Client[] = [];

beforeAll(async () => {
  server = createGameServer();
  await new Promise<void>((r) => server.http.listen(0, r));
  url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
});

afterAll(async () => {
  for (const c of clients) c.disconnect();
  await server.close();
});

function client(): Promise<Client> {
  const c: Client = connect(url, { transports: ['websocket'], forceNew: true });
  clients.push(c);
  return new Promise((resolve, reject) => {
    c.once('connect', () => resolve(c));
    c.once('connect_error', reject);
  });
}

function waitFor<E extends keyof ServerToClientEvents>(c: Client, event: E, pred: (...a: Parameters<ServerToClientEvents[E]>) => boolean, ms = 8000): Promise<Parameters<ServerToClientEvents[E]>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout esperando ${event}`)), ms);
    const handler = (...a: Parameters<ServerToClientEvents[E]>) => {
      if (!pred(...a)) return;
      clearTimeout(timer);
      (c.off as (e: string, h: unknown) => void)(event, handler);
      resolve(a);
    };
    (c.on as (e: string, h: unknown) => void)(event, handler);
  });
}

describe('servidor Socket.IO', () => {
  it('dois clientes criam/entram na sala, jogam e veem o mesmo estado', async () => {
    const a = await client();
    const b = await client();
    const created = await new Promise<JoinResult>((r) => a.emit('createRoom', 'ana', 0, r));
    expect(created.ok).toBe(true);
    expect(created.lobby!.code).toHaveLength(4);
    const code = created.lobby!.code;

    const bad = await new Promise<JoinResult>((r) => b.emit('joinRoom', 'ZZZZ', 'bia', 0, r));
    expect(bad.ok).toBe(false);
    const seenP = waitFor(a, 'lobby', (l: LobbyState) => l.seats.length === 2);
    const joined = await new Promise<JoinResult>((r) => b.emit('joinRoom', code.toLowerCase(), 'bia<script>', 0, r));
    expect(joined.ok).toBe(true);
    expect(joined.playerId).toBe(2);

    const seen = await seenP;
    expect(seen[0].seats[1].name).toBe('BIASCRIPT');
    expect(seen[0].seats[1].colorIndex).not.toBe(0);

    const notReady = await new Promise<{ ok: boolean; error?: string }>((r) => a.emit('startMatch', r));
    expect(notReady.ok).toBe(false);
    const readyP = waitFor(a, 'lobby', (l: LobbyState) => l.seats[1].ready);
    b.emit('setReady', true);
    await readyP;
    const roundP = waitFor(a, 'roundStart', () => true);
    const playingP = waitFor(a, 'lobby', (l: LobbyState) => l.phase === 'playing');
    const started = await new Promise<{ ok: boolean }>((r) => a.emit('startMatch', r));
    expect(started.ok).toBe(true);

    const [rsA] = await roundP;
    expect(rsA.state.players).toHaveLength(2);
    await playingP;

    // Jogador 1 anda para a direita; ambos os clientes devem ver o movimento.
    const x0 = rsA.state.players[0].x;
    a.emit('input', { seq: 1, dir: 'right', bomb: false, action: false });
    const [snapB] = await waitFor(b, 'snapshot', (m: SnapshotMessage) => m.state.players[0].x > x0 + 0.5);
    expect(snapB.state.players[0].x).toBeGreaterThan(x0);
    a.emit('input', { seq: 2, dir: null, bomb: true, action: false });
    const [withBomb] = await waitFor(b, 'snapshot', (m: SnapshotMessage) => m.state.bombs.length > 0);
    expect(withBomb.state.bombs[0].owner).toBe(1);
    // Input malformado é ignorado sem derrubar o servidor.
    (a.emit as (e: string, p: unknown) => void)('input', { seq: 'x', dir: 'diagonal' });

    // Cliente B cai: A recebe o lobby marcando B como desconectado.
    const dropP = waitFor(a, 'lobby', (l: LobbyState) => l.seats.some((s) => s.id === 2 && !s.connected));
    b.disconnect();
    const [afterDrop] = await dropP;
    expect(afterDrop.phase).toBe('playing');

    // B volta com o token e recebe o estado atual do round.
    const b2 = await client();
    const roundAgain = waitFor(b2, 'roundStart', () => true);
    const back = await new Promise<JoinResult>((r) => b2.emit('rejoin', code, joined.token!, r));
    expect(back.ok).toBe(true);
    expect(back.playerId).toBe(2);
    const [rs2] = await roundAgain;
    expect(rs2.state.bombs.length).toBeGreaterThanOrEqual(0);
    await waitFor(b2, 'snapshot', () => true);
  }, 20000);
});
