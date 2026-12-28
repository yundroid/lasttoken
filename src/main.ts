import './ui/style.css';
import { Game } from './game';
import { text } from './i18n/strings';

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  const root = document.querySelector<HTMLElement>('#ui')!;
  const isDebug = params.get('debug') === '1';
  const seedText = params.get('seed');
  const seed = seedText !== null && Number.isFinite(Number(seedText)) ? Number(seedText) >>> 0 : null;

  const layerText = isDebug ? params.get('layer') : null; // 1 to 4
  const layer = layerText !== null && /^[1-4]$/.test(layerText) ? Number(layerText) - 1 : null;

  const debug = isDebug ? new (await import('./ui/debugPanel')).DebugPanel(root) : null;
  try {
    const game = new Game(canvas, root, seed, debug, layer);
    if (isDebug) Object.assign(window, { __game: game });
  } catch (error) {
    console.error(error);
    const message = document.createElement('p');
    message.className = 'fatal';
    message.textContent = text('noWebgl');
    root.replaceChildren(message);
  }
}

void boot();
