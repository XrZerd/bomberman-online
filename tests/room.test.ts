import { describe, expect, it } from 'vitest';
import { RECONNECT_GRACE, ServerToClientEvents, SnapshotMessage, TICK_RATE, Tile } from '../src/shared';
import { MAX_INPUT_QUEUE, COUNTDOWN_LOBBY, COUNTDOWN_ROUND, ROUND_END_DELAY, Room, RoomTransport } from '../src/server/Room';

interface Sent {
  to: 'room' | number;
  event: keyof ServerToClientEvents;
  payload: unknown;
}

function makeRoom(): { room: Room; sent: Sent[] } {
  const sent: Sent[] = [];
  const transport: RoomTransport = {
    toRoom: (event, ...args) => sent.push({ to: 'room', event, payload: args[0] }),
    toPlayer: (id, event, ...args) => sent.push({ to: id, event, payload: args[0] }),
  };
  return { room: new Room('ABCD', transport, 42), sent };
}

function ticks(room: Room, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds * TICK_RATE); i++) room.tick();
}

function startedRoom(): { room: Room; sent: Sent[] } {
  const r = makeRoom();
  r.room.addPlayer('ANA', 0, 't1');
  r.room.addPlayer('BIA', 0, 't2');
  r.room.setReady(2, true);
  expect(r.room.startMatch(1)).toBeNull();
  ticks(r.room, COUNTDOWN_LOBBY + COUNTDOWN_ROUND + 0.1);
  expect(r.room.phase).toBe('playing');
  return r;
}

describe('sala online', () => {
  it('distribui vagas, cores únicas e anfitrião', () => {
    const { room } = makeRoom();
    const a = room.addPlayer('ANA', 2, 't1');
    const b = room.addPlayer('BIA', 2, 't2');
    expect(typeof a).toBe('object');
    expect(typeof b).toBe('object');
    if (typeof a === 'string' || typeof b === 'string') return;
    expect(a.id).toBe(1);
    expect(b.id).toBe(2);
    expect(a.colorIndex).toBe(2);
    expect(b.colorIndex).not.toBe(2);
    expect(room.hostId).toBe(1);
    room.addPlayer('C', 0, 't3');
    room.addPlayer('D', 0, 't4');
    expect(room.addPlayer('E', 0, 't5')).toBe('full');
  });

  it('só inicia com todos prontos e pelo menos 2 participantes', () => {
    const { room } = makeRoom();
    room.addPlayer('ANA', 0, 't1');
    expect(room.startMatch(1)).toMatch(/2 JOGADORES/);
    room.updateSettings(1, { bots: 1 });
    expect(room.startMatch(1)).toBeNull();

    const r2 = makeRoom();
    r2.room.addPlayer('ANA', 0, 't1');
    r2.room.addPlayer('BIA', 1, 't2');
    expect(r2.room.startMatch(2)).toMatch(/ANFITRIÃO/);
    expect(r2.room.startMatch(1)).toMatch(/PRONTOS/);
    r2.room.setReady(2, true);
    expect(r2.room.startMatch(1)).toBeNull();
    expect(r2.room.addPlayer('C', 0, 't3')).toBe('inGame');
  });

  it('mudar configurações exige nova confirmação e valida valores', () => {
    const { room } = makeRoom();
    room.addPlayer('ANA', 0, 't1');
    room.addPlayer('BIA', 1, 't2');
    room.setReady(2, true);
    room.updateSettings(2, { winsToWin: 5 });
    expect(room.settings.winsToWin).toBe(3);
    room.updateSettings(1, { winsToWin: 99, stageId: 'nope', bots: 9, roundTime: 120 });
    expect(room.settings.winsToWin).toBe(5);
    expect(room.settings.stageId).toBe('classic');
    expect(room.settings.bots).toBe(2);
    expect(room.settings.roundTime).toBe(120);
    expect(room.members.get(2)!.ready).toBe(false);
  });

  it('sincroniza montaria, bloco empurrado, túnel e itens espalhados na morte', () => {
    const { room, sent } = startedRoom();
    const st = room.state!;
    // Cada jogador recebe a sua cópia do snapshot: observa pelo jogador 2.
    const snaps = () => sent.filter((s) => s.event === 'snapshot' && s.to === 2);
    const last = () => (snaps().at(-1)!.payload as SnapshotMessage).state;
    const seen = () => snaps().flatMap((s) => (s.payload as SnapshotMessage).events.map((e) => e.type));
    const p1 = st.players[0];
    p1.mount = 'push';
    st.tiles[1 * st.width + 2] = Tile.Block;
    st.tiles[1 * st.width + 3] = Tile.Floor;
    st.tiles[1 * st.width + 4] = Tile.Floor;
    room.receiveInput(1, { seq: 1, dir: 'right', bomb: false, action: false, mount: true });
    ticks(room, 0.08);
    expect(last().players[0].mount).toBe('push');
    expect(last().pushed).toHaveLength(1);
    room.receiveInput(1, { seq: 2, dir: null, bomb: false, action: false });
    ticks(room, 1);
    expect(last().pushed).toHaveLength(0);
    expect(seen()).toContain('mountUsed');

    p1.motion = { kind: 'tunnel', from: { x: 1.5, y: 1.5 }, to: { x: 3.5, y: 1.5 }, t: 0, dur: 0.8 };
    ticks(room, 0.2);
    expect(last().players[0].motion?.kind).toBe('tunnel');
    ticks(room, 1);
    expect(last().players[0].motion).toBeNull();

    p1.mount = null;
    p1.invulnTimer = 0;
    p1.collected = ['bombUp', 'bombUp', 'bombUp'];
    st.items = [];
    st.flames = [{ x: Math.floor(p1.x), y: Math.floor(p1.y), timer: 0.3, mask: 0, center: true }];
    ticks(room, 0.1);
    expect(last().items.map((i) => i.type)).toEqual(['bombUp', 'bombUp', 'bombUp']);
    expect(seen().filter((t) => t === 'itemScattered')).toHaveLength(3);
  });

  it('aplica inputs do jogador na simulação e envia snapshots', () => {
    const { room, sent } = startedRoom();
    const p1 = room.state!.players.find((p) => p.id === 1)!;
    const x0 = p1.x;
    room.receiveInput(1, { seq: 1, dir: 'right', bomb: false, action: false });
    ticks(room, 0.3);
    expect(p1.x).toBeGreaterThan(x0);
    // Bomba enviada em um único input é aplicada mesmo entre ticks.
    room.receiveInput(1, { seq: 2, dir: null, bomb: true, action: false });
    room.tick();
    expect(room.state!.bombs.length).toBe(1);
    // Input antigo (seq repetido) é ignorado.
    room.receiveInput(1, { seq: 2, dir: 'down', bomb: false, action: false });
    expect(room.members.get(1)!.dir).toBe(null);
    room.tick();
    room.tick();
    const snaps = sent.filter((s) => s.event === 'snapshot' && s.to === 1);
    expect(snaps.length).toBeGreaterThan(5);
    const last = snaps[snaps.length - 1].payload as { state: Record<string, unknown>; ack: number };
    expect(last.ack).toBe(2);
    expect('hidden' in last.state).toBe(false);
  });

  it('desconexão no meio da partida espera reconexão e depois elimina', () => {
    const { room } = startedRoom();
    room.disconnect(2);
    expect(room.members.get(2)!.connected).toBe(false);
    ticks(room, 1);
    expect(room.state!.players.find((p) => p.id === 2)!.dyingTimer).toBe(0);
    // Volta a tempo.
    expect(room.reconnect('t2')?.id).toBe(2);
    room.disconnect(2);
    ticks(room, RECONNECT_GRACE + 0.1);
    const p2 = room.state!.players.find((p) => p.id === 2)!;
    expect(p2.dyingTimer > 0 || !p2.alive || room.phase === 'roundEnd').toBe(true);
  });

  it('anfitrião que sai do lobby passa o posto para outro jogador', () => {
    const { room } = makeRoom();
    room.addPlayer('ANA', 0, 't1');
    room.addPlayer('BIA', 1, 't2');
    room.disconnect(1);
    expect(room.members.has(1)).toBe(false);
    expect(room.hostId).toBe(2);
  });

  it('fim de round soma vitória, campeão encerra a partida e todos voltam ao lobby', () => {
    const { room, sent } = startedRoom();
    room.updateSettings(1, { winsToWin: 1 }); // ignorado fora do lobby
    expect(room.settings.winsToWin).toBe(3);
    room.settings.winsToWin = 1;
    room.leave(2);
    ticks(room, 2);
    expect(room.phase).toBe('roundEnd');
    expect(room.lastWinner).toBe(1);
    expect(room.members.get(1)!.wins).toBe(1);
    expect(sent.some((s) => s.event === 'roundEnd')).toBe(true);
    ticks(room, ROUND_END_DELAY + 0.1);
    expect(room.phase).toBe('matchEnd');
    expect(room.champion).toBe(1);
    room.backToLobby(1);
    expect(room.phase).toBe('lobby');
    // Quem saiu foi removido da sala.
    expect(room.members.has(2)).toBe(false);
  });

  it('bots preenchem vagas e jogam a partida', () => {
    const { room } = makeRoom();
    room.addPlayer('ANA', 0, 't1');
    room.updateSettings(1, { bots: 3 });
    room.startMatch(1);
    ticks(room, COUNTDOWN_LOBBY + COUNTDOWN_ROUND + 6);
    expect(room.state!.players.length).toBe(4);
    expect(room.state!.players.filter((p) => p.isBot).length).toBe(3);
    const moved = room.state!.players.filter((p) => p.isBot && p.moving).length + room.state!.bombs.length;
    expect(moved).toBeGreaterThan(0);
  });

  it('sala sem humanos conectados é descartável', () => {
    const { room } = startedRoom();
    room.disconnect(1);
    room.disconnect(2);
    expect(room.isDead).toBe(false);
    ticks(room, RECONNECT_GRACE + 0.1);
    expect(room.isDead).toBe(true);
  });

  it('consome um input por tick, confirma o seq aplicado e não perde bombas ao enxugar a fila', () => {
    const { room } = startedRoom();
    const m = room.members.get(1)!;
    for (let k = 1; k <= 3; k++) room.receiveInput(1, { seq: k, dir: 'down', bomb: false, action: false });
    room.tick();
    expect(m.ackSeq).toBe(1);
    expect(m.queue.length).toBe(2);
    room.tick();
    room.tick();
    expect(m.ackSeq).toBe(3);
    // Fila estourada: a bomba do input descartado passa adiante.
    room.receiveInput(1, { seq: 4, dir: null, bomb: true, action: false });
    for (let k = 5; k <= 4 + MAX_INPUT_QUEUE; k++) room.receiveInput(1, { seq: k, dir: null, bomb: false, action: false });
    expect(m.queue.length).toBe(MAX_INPUT_QUEUE);
    expect(m.queue[0].bomb).toBe(true);
    room.tick();
    expect(room.state!.bombs.length).toBe(1);
  });

  it('reconexão reinicia a numeração de inputs do cliente', () => {
    const { room } = startedRoom();
    room.receiveInput(2, { seq: 500, dir: 'left', bomb: false, action: false });
    room.tick();
    room.disconnect(2);
    room.reconnect('t2');
    room.receiveInput(2, { seq: 1, dir: 'up', bomb: false, action: false });
    room.tick();
    expect(room.members.get(2)!.ackSeq).toBe(1);
  });
});
