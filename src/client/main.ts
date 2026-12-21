import Phaser from 'phaser';
import { SCREEN_H, SCREEN_W } from './art/scenery';
import { BootScene } from './scenes/BootScene';
import { CharacterScene } from './scenes/CharacterScene';
import { ControlsScene } from './scenes/ControlsScene';
import { CreditsScene } from './scenes/CreditsScene';
import { GameScene } from './scenes/GameScene';
import { LobbyScene } from './scenes/LobbyScene';
import { OnlineGameScene } from './scenes/OnlineGameScene';
import { OnlineResultScene } from './scenes/OnlineResultScene';
import { OnlineScene } from './scenes/OnlineScene';
import { OptionsScene } from './scenes/OptionsScene';
import { ResultScene } from './scenes/ResultScene';
import { SoloSetupScene } from './scenes/SoloSetupScene';
import { StageScene } from './scenes/StageScene';
import { TitleScene } from './scenes/TitleScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: SCREEN_W,
  height: SCREEN_H,
  pixelArt: true,
  roundPixels: true,
  backgroundColor: '#0c0814',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { keyboard: true, mouse: true, touch: true },
  scene: [BootScene, TitleScene, SoloSetupScene, CharacterScene, StageScene, GameScene, ResultScene, OptionsScene, ControlsScene, CreditsScene, OnlineScene, LobbyScene, OnlineGameScene, OnlineResultScene],
});

// Exposto apenas para depuração no console do navegador.
(window as unknown as { __game?: Phaser.Game }).__game = game;
