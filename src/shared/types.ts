/** Tipos centrais da simulação. Sem dependências de Phaser ou de rede. */

export type Dir = 'up' | 'down' | 'left' | 'right';

export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

export const DIR_VEC: Record<Dir, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

/** Bits usados para descrever as ligações de uma célula de chama. */
export const DIR_BIT: Record<Dir, number> = { up: 1, down: 2, left: 4, right: 8 };

export enum Tile {
  Floor = 0,
  /** Indestrutível (bordas e pilares). */
  Wall = 1,
  /** Destrutível. */
  Block = 2,
  /** Cogumelo: indestrutível, rebate bombas chutadas e faz bombas arremessadas quicarem. */
  Bumper = 3,
}

/** Mecânicas de piso de cada célula (fixas durante o round). */
export enum Floor {
  Plain = 0,
  /** Buraco de teletransporte: leva a outro buraco sorteado. */
  Warp = 1,
  /** Trincheira-pavio: o fogo corre por ela inteira. */
  Fuse = 2,
  BeltUp = 3,
  BeltDown = 4,
  BeltLeft = 5,
  BeltRight = 6,
  /** Túnel na borda: sai do outro lado da arena. */
  Tunnel = 7,
}

export const BELT_DIR: Partial<Record<Floor, Dir>> = {
  [Floor.BeltUp]: 'up',
  [Floor.BeltDown]: 'down',
  [Floor.BeltLeft]: 'left',
  [Floor.BeltRight]: 'right',
};

/** Trecho de trincheira aceso: espalha o fogo aos vizinhos e não reacende durante o resfriamento. */
export interface FuseCell {
  i: number;
  /** Segundos até espalhar (negativo = já espalhou). */
  next: number;
  cooldown: number;
}

export type ItemType =
  | 'bombUp'
  | 'fireUp'
  | 'fullFire'
  | 'speedUp'
  | 'kick'
  | 'glove'
  | 'remote'
  | 'pierce'
  | 'vest'
  | 'skull'
  | 'egg';

export type Disease = 'slow' | 'fast' | 'reverse' | 'diarrhea' | 'constipation' | 'shortFuse';

export interface PlayerInput {
  dir: Dir | null;
  /** Verdadeiro apenas no tick em que o botão foi pressionado. */
  bomb: boolean;
  /** Verdadeiro apenas no tick em que o botão foi pressionado. */
  action: boolean;
  /** Habilidade da montaria, no tick em que o botão foi pressionado. */
  mount?: boolean;
}

export const NO_INPUT: PlayerInput = { dir: null, bomb: false, action: false };

export interface Stats {
  maxBombs: number;
  fire: number;
  speedLevel: number;
  kick: boolean;
  glove: boolean;
  remote: boolean;
  pierce: boolean;
}

/** Montarias, nomeadas pela habilidade: investida, chute alto, linha de bombas, pulo e empurrão. */
export type MountKind = 'dash' | 'punt' | 'line' | 'hop' | 'push';

export const MOUNT_KINDS: readonly MountKind[] = ['dash', 'punt', 'line', 'hop', 'push'];

interface Point {
  x: number;
  y: number;
}

export interface TunnelMotion {
  kind: 'tunnel';
  from: Point;
  to: Point;
  t: number;
  dur: number;
}

export interface HopMotion {
  kind: 'hop';
  from: Point;
  to: Point;
  t: number;
  dur: number;
}

export interface DashMotion {
  kind: 'dash';
  dir: Dir;
  t: number;
}

export type Motion = TunnelMotion | HopMotion | DashMotion;

export interface Player {
  id: number;
  colorIndex: number;
  isBot: boolean;
  /** Centro do jogador em unidades de célula (célula c vai de c a c+1). */
  x: number;
  y: number;
  facing: Dir;
  moving: boolean;
  alive: boolean;
  /** > 0 enquanto a animação de morte acontece. */
  dyingTimer: number;
  stats: Stats;
  vestTimer: number;
  disease: Disease | null;
  /** Buraco de onde o jogador acabou de sair (não teleporta de novo até sair dele). -1 = nenhum. */
  warpLock: number;
  diseaseTimer: number;
  mount: MountKind | null;
  /** Deslocamento especial em andamento (túnel, pulo ou investida). */
  motion: Motion | null;
  /** Proteção curta depois de perder a montaria. */
  invulnTimer: number;
  /** Power-ups acumulados, um por item, devolvidos à arena na morte. */
  collected: ItemType[];
}

/** Bloco destrutível deslizando depois de empurrado. */
export interface PushedBlock {
  x: number;
  y: number;
  dir: Dir;
  progress: number;
}

export interface BombSlide {
  dir: Dir;
  progress: number;
  /** Movida por esteira: anda uma célula na velocidade da esteira. */
  belt?: boolean;
}

export interface BombFlight {
  dir: Dir;
  /** Saltos de célula ainda restantes, incluindo o atual. */
  hopsLeft: number;
  totalHops: number;
  hopsDone: number;
  /** Progresso do salto atual, 0..1. */
  progress: number;
}

export interface Bomb {
  id: number;
  owner: number;
  x: number;
  y: number;
  timer: number;
  fire: number;
  pierce: boolean;
  remote: boolean;
  /** Jogadores que ainda estão sobre a bomba e podem sair dela. */
  passable: number[];
  slide: BombSlide | null;
  flight: BombFlight | null;
}

export interface Flame {
  x: number;
  y: number;
  timer: number;
  /** Bits DIR_BIT indicando para onde a chama se conecta. */
  mask: number;
  center: boolean;
}

export interface BreakingBlock {
  x: number;
  y: number;
  timer: number;
}

export interface ItemDrop {
  id: number;
  x: number;
  y: number;
  type: ItemType;
  /** Tempo em que o item ainda ignora chamas (logo após surgir). */
  protect: number;
}

export type GameEvent =
  | { type: 'bombPlaced'; x: number; y: number; owner: number }
  | { type: 'explosion'; x: number; y: number }
  | { type: 'blockBroken'; x: number; y: number }
  | { type: 'itemRevealed'; x: number; y: number; item: ItemType }
  | { type: 'itemCollected'; player: number; item: ItemType; disease?: Disease }
  | { type: 'itemBurned'; x: number; y: number }
  | { type: 'playerDied'; player: number }
  | { type: 'bombKicked'; x: number; y: number }
  | { type: 'bombThrown'; x: number; y: number }
  | { type: 'bombLanded'; x: number; y: number }
  | { type: 'pressureBlock'; x: number; y: number }
  | { type: 'hurryUp' }
  | { type: 'warpEntered'; player: number; x: number; y: number }
  | { type: 'warped'; player: number; x: number; y: number }
  | { type: 'itemScattered'; fromX: number; fromY: number; x: number; y: number; item: ItemType }
  | { type: 'mounted'; player: number; mount: MountKind }
  | { type: 'mountLost'; player: number; mount: MountKind; x: number; y: number }
  | { type: 'mountUsed'; player: number; mount: MountKind }
  | { type: 'fuseLit'; x: number; y: number }
  | { type: 'bombBounced'; x: number; y: number }
  | { type: 'roundEnd'; winner: number | null };

export type Phase = 'playing' | 'ended';

export interface GameState {
  width: number;
  height: number;
  stageId: string;
  tiles: Tile[];
  /** Mecânica de piso por célula (fixa no round). */
  floor: Floor[];
  fuses: FuseCell[];
  pushed: PushedBlock[];
  /** Item escondido em cada célula (índice y*width+x), revelado quando o bloco quebra. */
  hidden: (ItemType | null)[];
  players: Player[];
  bombs: Bomb[];
  flames: Flame[];
  breaking: BreakingBlock[];
  items: ItemDrop[];
  /** Tempo restante do round em segundos. */
  timeLeft: number;
  tick: number;
  phase: Phase;
  /** Id do vencedor, ou null para empate. Válido quando phase === 'ended'. */
  winner: number | null;
  rng: number;
  nextId: number;
  pressureIndex: number;
  pressureTimer: number;
  hurryAnnounced: boolean;
  events: GameEvent[];
}
