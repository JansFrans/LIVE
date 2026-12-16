import './style.css';
import { loadSettings, loadStats } from './config/defaults';
import { TikTokWSConnector } from './connectors/tiktokWs';
import { GameEngine } from './engine/GameEngine';
import { MancingScene } from './scene/MancingScene';
import { HudController } from './ui/HudController';
import { SettingsDrawer } from './ui/SettingsDrawer';
import { GameControlBridge } from './controlBridge';

function getOutputPixelRatio(stageScale: number): number {
  // Match the canvas backing buffer to the stage's physical output size.
  // The 2x cap keeps GPU memory usage predictable for a live browser source.
  return Math.min(2, Math.max(0.5, stageScale * (window.devicePixelRatio || 1)));
}

function updateStageScale(): number {
  const app = document.getElementById('app');
  const wrapper = document.getElementById('stage-wrapper');
  if (!wrapper) return 1;

  const viewportWidth = app?.clientWidth || window.innerWidth;
  const viewportHeight = app?.clientHeight || window.innerHeight;
  const scale = Math.min(viewportWidth / 1080, viewportHeight / 1920);
  wrapper.style.transform = `scale(${scale})`;
  return scale;
}

function bootstrap(): void {
  const settings = loadSettings();
  const stats = loadStats();

  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
  const hud = new HudController();

  const scene = new MancingScene(canvas, (nameplates, akamsiPos) => {
    hud.updateProjections(nameplates, akamsiPos);
  });
  scene.setAnimationSpeed(settings.rhythm.animationSpeed);

  const updateViewport = (): void => {
    const stageScale = updateStageScale();
    const pixelRatio = getOutputPixelRatio(stageScale);
    scene.setOutputPixelRatio(pixelRatio);
    hud.setOutputPixelRatio(pixelRatio);
  };
  updateViewport();
  window.addEventListener('resize', updateViewport);
  window.visualViewport?.addEventListener('resize', updateViewport);

  let drawer: SettingsDrawer | null = null;

  const demoBtn = document.getElementById('btn-play-demo');
  const demoBtnLabel = document.getElementById('btn-play-demo-label');
  const demoStatusPill = document.getElementById('demo-status-pill');
  const demoStatusText = document.getElementById('demo-status-text');

  const engine = new GameEngine(
    settings,
    stats,
    scene,
    hud,
    (phase) => {
      drawer?.setGameStateLabel(phase);
    },
    (running, label) => {
      if (demoBtn) demoBtn.classList.toggle('running', running);
      if (demoBtnLabel) demoBtnLabel.textContent = running ? '⏹️ Stop Demo' : '🎬 Demo';
      if (demoStatusPill) demoStatusPill.classList.toggle('hidden', !running);
      if (demoStatusText && label) demoStatusText.textContent = label;
    }
  );

  demoBtn?.addEventListener('click', () => {
    if (engine.isDemoRunning()) {
      engine.stopDemo();
    } else {
      drawer?.close();
      void engine.startDemo();
    }
  });

  const wsMiniDot = document.getElementById('ws-mini-dot');
  const ws = new TikTokWSConnector(
    (ev) => engine.handleLiveEvent(ev),
    (status, detail) => {
      if (wsMiniDot) {
        wsMiniDot.className = `ws-mini-dot ${status}`;
      }
      drawer?.setWSStatus(status, detail);
    }
  );

  drawer = new SettingsDrawer(settings, engine, ws);

  // Only the game page owns TikFinity, Three.js and TTS. The separate Control Center
  // sends commands to this one live instance through the local Vite HTTP/SSE relay.
  const controlBridge = new GameControlBridge(engine, ws);
  window.addEventListener('pagehide', () => controlBridge.destroy(), { once: true });

  // Corner Hide UI Toggle (for 100% clean OBS capture)
  const cornerControls = document.getElementById('corner-controls')!;
  const toggleUiVisibility = (forceShow?: boolean) => {
    if (typeof forceShow === 'boolean') {
      cornerControls.classList.toggle('obs-hidden', !forceShow);
    } else {
      cornerControls.classList.toggle('obs-hidden');
    }
  };

  document.getElementById('btn-hide-ui')?.addEventListener('click', () => {
    toggleUiVisibility(false);
  });

  // Double-click top-left corner or press H to restore hidden UI buttons
  document.getElementById('stage')?.addEventListener('dblclick', (e) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    if (relX < 0.25 && relY < 0.12) {
      toggleUiVisibility(true);
    }
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (e.key === 'Escape') drawer?.close();
      return;
    }
    if (e.key === 'h' || e.key === 'H') {
      toggleUiVisibility();
    } else if (e.key === 's' || e.key === 'S') {
      if (drawer?.isOpen()) drawer.close();
      else drawer?.open();
    } else if (e.key === 'Escape') {
      drawer?.close();
    }
  });

  if (settings.ws.autoConnect) {
    ws.connect(settings.ws.url);
  }
}

bootstrap();
