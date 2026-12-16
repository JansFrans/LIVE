import './style.css';
import { loadSettings, saveSettings } from './config/defaults';
import { SettingsDrawer } from './ui/SettingsDrawer';
import type { GameEngine } from './engine/GameEngine';
import type { TikTokWSConnector } from './connectors/tiktokWs';
import type { AppSettings, IncomingLiveEvent, TTSSpeakOptions, TrollType, WSStatus } from './types';

const events = new EventSource('/__mancing/control-events');

let settings: AppSettings = loadSettings();
let gameOnline = false;
let lastGameSeen = 0;
let demoRunning = false;
let receivedGameSettings = false;
let lastWSStatus: WSStatus | null = null;
let drawer: SettingsDrawer | null = null;
let pendingLLMResolve: ((result: { ok: boolean; message: string }) => void) | null = null;
let pendingLLMTimeout = 0;

function send(type: string, payload: Record<string, unknown> = {}): void {
  void fetch('/__mancing/control-command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, payload }),
  }).then((response) => {
    if (!response.ok) throw new Error('Relay Control Center tidak merespons.');
  }).catch((error) => {
    gameOnline = false;
    drawer?.setGameStateLabel('GAME OFFLINE');
    drawer?.setWSStatus('disconnected', error instanceof Error ? error.message : 'Gagal mengirim perintah.');
  });
}

function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices();
}

function loadAvailableVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!('speechSynthesis' in window)) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const current = synth.getVoices();
  if (current.length > 0) return Promise.resolve(current);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      synth.removeEventListener('voiceschanged', onVoicesChanged);
      resolve(synth.getVoices());
    };
    const onVoicesChanged = (): void => {
      if (synth.getVoices().length > 0) finish();
    };
    let timer = window.setTimeout(finish, 1800);
    synth.addEventListener('voiceschanged', onVoicesChanged);
    synth.getVoices();
  });
}

// This adapter deliberately has no GameEngine, Three.js or TikFinity instance.
// It sends the same SettingsDrawer actions to the one game page running in LIVE Studio.
const remoteEngine = {
  updateSettings(next: AppSettings): void {
    settings = next;
    send('settings:update', { settings: next });
  },
  isDemoRunning(): boolean {
    return demoRunning;
  },
  startDemo(): Promise<void> {
    send('simulation:start-demo');
    return Promise.resolve();
  },
  stopDemo(): void {
    send('simulation:stop-demo');
  },
  handleLiveEvent(event: IncomingLiveEvent): void {
    send('simulation:live-event', { event });
  },
  addDummyViewers(count: number): void {
    send('simulation:add-dummy', { count });
  },
  triggerMysteryFishingTest(username: string): void {
    send('simulation:test-mystery', { username });
  },
  triggerSharkRejectionTest(username: string, comment: string): void {
    send('simulation:test-shark', { username, comment });
  },
  triggerTrollGiftTest(kind: TrollType, username: string): void {
    send('simulation:test-troll', { kind, username });
  },
  forceSkipAfk(): void {
    send('simulation:skip-afk');
  },
  resetAll(): void {
    send('simulation:reset');
  },
  setInitialCounters(queue: number, boats: number): void {
    send('simulation:counters', { queue, boats });
  },
  tts: {
    getAvailableVoices,
    loadAvailableVoices,
    speak(speech: string, options: TTSSpeakOptions = {}): Promise<void> {
      send('tts:speak', { text: speech, options });
      return Promise.resolve();
    },
  },
  llm: {
    testConnection(): Promise<{ ok: boolean; message: string }> {
      return new Promise((resolve) => {
        if (pendingLLMTimeout) window.clearTimeout(pendingLLMTimeout);
        pendingLLMResolve = resolve;
        send('llm:test');
        pendingLLMTimeout = window.setTimeout(() => {
          if (!pendingLLMResolve) return;
          const finish = pendingLLMResolve;
          pendingLLMResolve = null;
          finish({ ok: false, message: 'Tidak ada jawaban dari game LIVE. Pastikan game terhubung.' });
        }, 20000);
      });
    },
  },
} as unknown as GameEngine;

const remoteWS = {
  connect(url: string): void {
    send('ws:connect', { url });
  },
  disconnect(): void {
    send('ws:disconnect');
  },
} as unknown as TikTokWSConnector;

drawer = new SettingsDrawer(settings, remoteEngine, remoteWS);

events.onmessage = (event: MessageEvent<string>) => {
  let message: { type?: string; payload?: Record<string, unknown> };
  try {
    message = JSON.parse(event.data);
  } catch {
    return;
  }
  if (!message || typeof message.type !== 'string') return;

  const payload = message.payload || {};

  if (message.type === 'game:state') {
    gameOnline = true;
    lastGameSeen = Date.now();
    demoRunning = Boolean(payload.demoRunning);
    drawer?.setGameStateLabel(String(payload.phase || 'IDLE_WAITING'));

    if (payload.settings && typeof payload.settings === 'object') {
      const wsStatus = String(payload.wsStatus || 'disconnected') as WSStatus;
      if (lastWSStatus !== wsStatus) {
        lastWSStatus = wsStatus;
        drawer?.setWSStatus(
          wsStatus,
          wsStatus === 'connected'
            ? 'Terhubung ke TikTok LIVE.'
            : wsStatus === 'connecting'
              ? 'Sedang menghubungkan TikTok LIVE…'
              : 'Belum terhubung ke TikTok LIVE.'
        );
      }

      if (!receivedGameSettings) {
        settings = payload.settings as AppSettings;
        receivedGameSettings = true;
        saveSettings(settings);
        drawer?.setSettings(settings);
      }
    }
    return;
  }

  if (message.type === 'game:llm-test-result') {
    if (pendingLLMTimeout) window.clearTimeout(pendingLLMTimeout);
    pendingLLMTimeout = 0;
    const finish = pendingLLMResolve;
    pendingLLMResolve = null;
    finish?.({
      ok: Boolean(payload.ok),
      message: String(payload.message || (payload.ok ? 'Koneksi berhasil.' : 'Koneksi gagal.')),
    });
    return;
  }
};

const statusTimer = window.setInterval(() => {
  if (gameOnline && Date.now() - lastGameSeen > 3500) {
    gameOnline = false;
    drawer?.setGameStateLabel('GAME OFFLINE');
    drawer?.setWSStatus('disconnected', 'Game LIVE tidak terdeteksi.');
  }
}, 1500);

// Keep the familiar S / Esc shortcuts from the in-game settings drawer.
window.addEventListener('keydown', (event) => {
  const tag = (event.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (event.key === 'Escape') drawer?.close();
    return;
  }
  if (event.key === 's' || event.key === 'S') {
    if (drawer?.isOpen()) drawer.close();
    else drawer?.open();
  } else if (event.key === 'Escape') {
    drawer?.close();
  }
});

window.addEventListener('pagehide', () => {
  window.clearInterval(statusTimer);
  if (pendingLLMTimeout) window.clearTimeout(pendingLLMTimeout);
  events.close();
}, { once: true });

drawer.setGameStateLabel('MENUNGGU GAME');
