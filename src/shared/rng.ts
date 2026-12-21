/** PRNG determinístico (mulberry32). O estado fica no GameState para permitir reprodução no servidor. */

export function nextRandom(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(holder: { rng: number }, maxExclusive: number): number {
  return Math.floor(nextRandom(holder) * maxExclusive);
}

export function shuffle<T>(holder: { rng: number }, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(holder, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
