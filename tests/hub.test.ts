import { describe, expect, it } from 'vitest';
import { loopbackPair } from '../src/client/net/links';
import { GameHub } from '../src/server/hub';
import { JoinResult, LobbyState, SnapshotMessage, TICK_RATE } from '../src/shared';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('hub independente de transporte (modo anfitrião)', () => {
  it('anfitrião e convidado jogam pelo mesmo hub com código fixo', async () => {
    const hub = new GameHub({ fixedCode: 'HOST' });
    const a = loopbackPair();
    const b = loopbackPair();
    hub.attach(a.hub);
    hub.attach(b.hub);
    const lobbies: LobbyState[] = [];
    const snaps: SnapshotMessage[] = [];
    a.client.on('lobby', (l) => lobbies.push(l));
    b.client.on('snapshot', (m) => snaps.push(m));

    const created = await new Promise<JoinResult>((r) => a.client.emit('createRoom', 'ANA', 0, r));
    expect(created.lobby!.code).toBe('HOST');
    const joined = await new Promise<JoinResult>((r) => b.client.emit('joinRoom', 'host', 'BIA', 0, r));
    expect(joined.playerId).toBe(2);
    b.client.emit('setReady', true);
    await flush();
    const started = await new Promise<{ ok: boolean }>((r) => a.client.emit('startMatch', r));
    expect(started.ok).toBe(true);

    let t = 1000;
    for (let i = 0; i < 6 * TICK_RATE; i++) hub.pump((t += 1000 / TICK_RATE));
    await flush();
    expect(lobbies.some((l) => l.phase === 'playing')).toBe(true);
    expect(snaps.length).toBeGreaterThan(10);
    // O primeiro snapshot depois do início não repete o mapa (ele veio no roundStart).
    expect(snaps.some((s) => s.state.tiles === undefined)).toBe(true);

    // Convidado cai: o anfitrião vê a queda.
    b.client.close();
    await flush();
    expect(lobbies[lobbies.length - 1].seats.find((s) => s.id === 2)!.connected).toBe(false);
  });
});
