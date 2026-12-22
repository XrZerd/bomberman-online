import type { MountKind } from '../../shared';
import { MOUNT_FRAMES, MOUNT_NAMES } from './mounts';

/** Medidas e nomes que dependem do conjunto de sprites em uso; a cena da arena só lê estes valores. */
export interface ArtSet {
  /** Altura (pixels) em que o piloto senta, por vista da montaria. */
  seat: { down: number; up: number; side: number };
  /** De lado, quanto o piloto fica para trás do centro do animal (pixels). */
  riderBack: number;
  mountNames: Record<MountKind, string>;
  /** Quadro mostrado quando a montaria é perdida. */
  mountLostFrame: number;
  /** A bomba infla por escala; desligado quando os próprios quadros já pulsam. */
  bombPulse: boolean;
}

export const artSet: ArtSet = {
  seat: { down: 7, up: 7, side: 7 },
  riderBack: 3,
  mountNames: MOUNT_NAMES,
  mountLostFrame: MOUNT_FRAMES.act.down,
  bombPulse: true,
};
