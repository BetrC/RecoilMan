import './style.css';
import { RecoilEngine } from '@/game/recoilEngine';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Missing #game canvas element');
}

const engine = new RecoilEngine(canvas);
engine.start();
