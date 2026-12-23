// Punto d'ingresso: per ora solo una scena vuota e la schermata del titolo.
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { detectLang } from './core/lang';
import { GAME_TITLE, t } from './i18n/strings';
import './ui/ui.css';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const root = document.getElementById('ui-root') as HTMLDivElement;

const lang = detectLang(navigator.language);
document.documentElement.lang = lang;

const logo = document.createElement('img');
logo.src = './seedxy.svg';
logo.alt = 'SeedXY Games';
const title = document.createElement('h1');
title.textContent = GAME_TITLE;
const status = document.createElement('p');
status.textContent = t(lang, 'title.status');
root.append(logo, title, status);

const engine = new Engine(canvas, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.03, 0.04, 0.05, 1);
new UniversalCamera('camera', new Vector3(0, 1.7, 0), scene);

engine.runRenderLoop(() => scene.render());
window.addEventListener('resize', () => engine.resize());
