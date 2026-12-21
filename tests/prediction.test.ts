import { describe, expect, it } from 'vitest';
import { createGame, Dir, PlayerInput, predictPlayer, step, toSnapshot, fromSnapshot } from '../src/shared';

describe('predição do cliente', () => {
  it('reproduz exatamente o movimento do servidor, inclusive curvas com ajuda de quina', () => {
    const server = createGame({ stageId: 'classic', seed: 5, players: [1, 2].map((id, i) => ({ id, colorIndex: i, isBot: false })) });
    const confirmed = fromSnapshot(JSON.parse(JSON.stringify(toSnapshot(server))));
    const dirs: (Dir | null)[] = [
      ...Array(20).fill('down'), ...Array(25).fill('right'), null, ...Array(10).fill('up'),
    ];
    for (const dir of dirs) step(server, { 1: { dir, bomb: false, action: false } as PlayerInput });
    const predicted = predictPlayer(confirmed, 1, dirs)!;
    const real = server.players[0];
    expect(predicted.x).toBeCloseTo(real.x, 6);
    expect(predicted.y).toBeCloseTo(real.y, 6);
    expect(predicted.facing).toBe(real.facing);
    // O estado de origem não foi alterado.
    expect(confirmed.players[0].x).toBe(1.5);
  });

  it('respeita doença de controle invertido e não move jogador morto', () => {
    const s = createGame({ stageId: 'classic', seed: 5, players: [{ id: 1, colorIndex: 0, isBot: false }] });
    s.players[0].disease = 'reverse';
    const p = predictPlayer(s, 1, Array(10).fill('up'))!;
    expect(p.y).toBeGreaterThan(1.5);
    s.players[0].alive = false;
    expect(predictPlayer(s, 1, ['down'])).toBeNull();
  });
});
