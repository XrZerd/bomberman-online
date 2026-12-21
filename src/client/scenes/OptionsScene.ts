import Phaser from 'phaser';
import { pixelText } from '../art/font';
import { applyVolumes, playMusic, playSfx } from '../audio/sound';
import { saveSettings, settings } from '../settings';
import { concreteBackdrop, fadeIn, goTo } from '../ui/backdrop';
import { MenuBoard } from '../ui/menu';

const bar = (v: number) => '#'.repeat(v) + '-'.repeat(10 - v);

/** Volume de música/efeitos e acesso à configuração de controles. */
export class OptionsScene extends Phaser.Scene {
  constructor() {
    super('Options');
  }

  create(): void {
    fadeIn(this);
    playMusic('menu');
    concreteBackdrop(this, 3, 4);
    pixelText(this, 128, 14, 'OPÇÕES', 'big-orange').setOrigin(0.5);
    const change = (key: 'musicVolume' | 'sfxVolume', d: number) => {
      settings[key] = Math.max(0, Math.min(10, settings[key] + d));
      applyVolumes();
      saveSettings();
      if (key === 'sfxVolume') playSfx('item');
    };
    new MenuBoard(
      this,
      [
        { label: 'MÚSICA', value: () => bar(settings.musicVolume), valueStyle: () => 'small', onLeft: () => change('musicVolume', -1), onRight: () => change('musicVolume', 1) },
        { label: 'EFEITOS', value: () => bar(settings.sfxVolume), valueStyle: () => 'small', onLeft: () => change('sfxVolume', -1), onRight: () => change('sfxVolume', 1) },
        { label: 'CONTROLES', onSelect: () => goTo(this, 'Controls') },
        { label: 'VOLTAR', onSelect: () => goTo(this, 'Title', { skipIntro: true }) },
      ],
      { x: 16, y: 34, width: 224, valueWidth: 84, onBack: () => goTo(this, 'Title', { skipIntro: true }) },
    );
    pixelText(this, 128, 150, 'AS OPÇÕES SÃO SALVAS NESTE', 'small').setOrigin(0.5);
    pixelText(this, 128, 162, 'NAVEGADOR AUTOMATICAMENTE', 'small').setOrigin(0.5);
  }
}
