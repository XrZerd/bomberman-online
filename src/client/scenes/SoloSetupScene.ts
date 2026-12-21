import Phaser from 'phaser';
import { pixelText } from '../art/font';
import { playMusic } from '../audio/sound';
import { match } from '../match';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';
import { MenuBoard } from '../ui/menu';

const TIMES = [120, 180, 240, 300];

function fmtTime(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Regras da partida solo: adversários, nível dos bots, vitórias e tempo. */
export class SoloSetupScene extends Phaser.Scene {
  constructor() {
    super('SoloSetup');
  }

  create(): void {
    fadeIn(this);
    playMusic('menu');
    concreteBackdrop(this);
    pixelText(this, 128, 14, 'PARTIDA SOLO', 'big-orange').setOrigin(0.5).setScale(1);
    const c = match.config;
    const cycle = (v: number, d: number, min: number, max: number) => (v + d < min ? max : v + d > max ? min : v + d);
    new MenuBoard(
      this,
      [
        { label: 'ADVERSÁRIOS', value: () => String(c.opponents), onLeft: () => (c.opponents = cycle(c.opponents, -1, 1, 3)), onRight: () => (c.opponents = cycle(c.opponents, 1, 1, 3)) },
        { label: 'NÍVEL COM', value: () => String(c.comLevel), onLeft: () => (c.comLevel = cycle(c.comLevel, -1, 1, 5)), onRight: () => (c.comLevel = cycle(c.comLevel, 1, 1, 5)) },
        { label: 'VITÓRIAS', value: () => String(c.winsToWin), onLeft: () => (c.winsToWin = cycle(c.winsToWin, -1, 1, 5)), onRight: () => (c.winsToWin = cycle(c.winsToWin, 1, 1, 5)) },
        {
          label: 'TEMPO',
          value: () => fmtTime(c.roundTime),
          onLeft: () => (c.roundTime = TIMES[(TIMES.indexOf(c.roundTime) + TIMES.length - 1) % TIMES.length]),
          onRight: () => (c.roundTime = TIMES[(TIMES.indexOf(c.roundTime) + 1) % TIMES.length]),
        },
        { label: 'AVANÇAR', labelStyle: 'big-green', onSelect: () => goTo(this, 'Character') },
      ],
      { x: 24, y: 30, width: 208, valueWidth: 56, onBack: () => goTo(this, 'Title', { skipIntro: true }) },
    );
    pixelText(this, 128, 158, '< > ALTERAM OS VALORES', 'small-yellow').setOrigin(0.5);
    pixelText(this, 128, 170, 'ENTER CONFIRMA - ESC VOLTA', 'small').setOrigin(0.5);
  }
}
