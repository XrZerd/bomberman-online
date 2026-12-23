import type { ItemType, MountKind } from '../../../shared';
import { artSet } from '../artSet';
import type { BombKind } from '../objects';
import type { Px } from '../pixel';
import { AnimationTable, BomberArt, localBombers } from './bombers';
import { localLouies, LOUIE_HURT_FRAME, LOUIE_NAMES } from './louies';
import { localBombs, localFlame, localItems } from './objects';
import { loadSheet } from './sheet';

/**
 * Sprites das folhas em `references/`, para uso em desenvolvimento. Este módulo é importado apenas no
 * servidor de desenvolvimento (ver BootScene): nem ele nem as imagens entram no build publicado.
 */
export interface LocalArt {
  bombers?: BomberArt[];
  mounts?: Record<MountKind, Px[]>;
  bombs?: Record<BombKind, Px[]>;
  flame?: (mask: number, center: boolean, frame: number) => Px;
  items?: Partial<Record<ItemType, Px[]>>;
}

const ROOT = '/references/visual';
const BOMB_KEY = 0x0acb0a;
const LOUIE_KEY = 0x22b14c;

async function animations(url: string): Promise<AnimationTable> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`arquivo não encontrado: ${url}`);
  return ((await res.json()) as { animacoes: AnimationTable }).animacoes;
}

/** Carrega o que existir; cada folha ausente ou inválida mantém a arte do projeto. */
export async function loadLocalArt(): Promise<LocalArt> {
  const art: LocalArt = {};
  const parts: Record<string, () => Promise<void>> = {
    personagens: async () => {
      const [sheet, anims] = await Promise.all([
        loadSheet(`${ROOT}/super-bomberman-2/sprites_recolorivel.png`),
        animations(`${ROOT}/super-bomberman-2/sprites.json`),
      ]);
      art.bombers = localBombers(sheet, anims);
    },
    montarias: async () => {
      art.mounts = localLouies(await loadSheet(`${ROOT}/super-bomberman-3/louies.png`, LOUIE_KEY));
      artSet.seat = { down: 17, up: 11, side: 11 };
      artSet.riderBack = 5;
      artSet.mountNames = LOUIE_NAMES;
      artSet.mountLostFrame = LOUIE_HURT_FRAME;
    },
    bombas: async () => {
      const sheet = await loadSheet(`${ROOT}/super-bomberman-2/bombs.png`, BOMB_KEY);
      art.bombs = localBombs(sheet);
      art.flame = (mask, center, frame) => localFlame(sheet, mask, center, frame);
      artSet.bombPulse = false;
    },
    itens: async () => {
      art.items = localItems(await loadSheet(`${ROOT}/super-bomberman-2/items.png`));
    },
  };
  await Promise.all(Object.entries(parts).map(([name, load]) =>
    load().catch((err: unknown) => console.warn(`[sprites locais] ${name}: usando a arte do projeto.`, err))));
  return art;
}
