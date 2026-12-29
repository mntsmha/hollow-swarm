/// <reference types="vite/client" />
import './style.css';
import { Game } from './core/Game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Could not find #game-canvas element');
}

// Instantiate the game engine
const game = new Game(canvas);
if (import.meta.env.DEV) {
  (window as unknown as { __hollowSwarmGame?: Game }).__hollowSwarmGame = game;
}
