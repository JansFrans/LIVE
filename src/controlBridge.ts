import { saveSettings } from './config/defaults';
import { TikTokWSConnector } from './connectors/tiktokWs';
import { GameEngine } from './engine/GameEngine';
import { AppSettings, IncomingLiveEvent, TrollType, TTSSpeakOptions } from './types';

type ControlMessage = {
  type: string;
  payload?: Record<string, unknown>;
};

function isAppSettings(value: unknown): value is AppSettings {
  if (!value || typeof value !== 'object') return false;
  const settings = value as Partial<AppSettings>;
  return Boolean(
    settings.llm &&
    settings.tts &&
    settings.ws &&
    settings.luck &&
    settings.rhythm &&
    settings.giftPanel
  );
}

export class GameControlBridge {
  private events: EventSource | null = null;
  private publishTimer: number | null = null;

  constructor(
    private engine: GameEngine,
    private ws: TikTokWSConnector
  ) {
    // HTTP/SSE bridge works even when Chrome and TikTok LIVE Studio use
    // separate browser processes or profiles.
    this.events = new EventSource('/__mancing/game-events');
    this.events.onmessage = (event: MessageEvent<string>) => {
      try {
        const message = JSON.parse(event.data) as ControlMessage;
        void this.handleMessage(message);
      } catch (error) {
        console.warn('[GameControlBridge] Perintah remote tidak valid:', error);
      }
    };
    this.events.onerror = () => {
      console.warn('[GameControlBridge] Sambungan Control Center sedang mencoba ulang.');
    };

    this.publishState();
    this.publishTimer = window.setInterval(() => this.publishState(), 1000);
  }

  public async publishState(): Promise<void> {
    const state = this.engine.getControlState();
    try {
      await fetch('/__mancing/game-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'game:state',
          payload: {
            ...state,
            wsStatus: this.ws.getStatus(),
            timestamp: Date.now(),
          },
        }),
      });
    } catch (error) {
      console.warn('[GameControlBridge] Gagal mengirim status ke Control Center:', error);
    }
  }

  private async sendResult(type: string, payload: Record<string, unknown>): Promise<void> {
    try {
      await fetch('/__mancing/game-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, payload }),
      });
    } catch (error) {
      console.warn('[GameControlBridge] Gagal mengirim hasil aksi remote:', error);
    }
  }

  private async handleMessage(message: ControlMessage): Promise<void> {
    if (!message || typeof message.type !== 'string') return;
    const payload = message.payload || {};

    switch (message.type) {
      case 'settings:update': {
        const next = payload.settings;
        if (!isAppSettings(next)) {
          await this.sendResult('game:action-result', {
            action: 'settings:update',
            ok: false,
            message: 'Format pengaturan tidak valid.',
          });
          return;
        }

        const previous = this.engine.getControlState().settings;
        this.engine.updateSettings(next);
        saveSettings(next);

        if (next.ws.url !== previous.ws.url) {
          if (this.ws.getStatus() !== 'disconnected' || next.ws.autoConnect) {
            this.ws.connect(next.ws.url);
          }
        } else if (next.ws.autoConnect && this.ws.getStatus() === 'disconnected') {
          this.ws.connect(next.ws.url);
        }

        await this.publishState();
        await this.sendResult('game:action-result', {
          action: 'settings:update',
          ok: true,
          message: 'Pengaturan berhasil diterapkan ke game LIVE.',
        });
        return;
      }

      case 'ws:connect': {
        const url = String(payload.url || this.engine.getControlState().settings.ws.url);
        this.ws.connect(url);
        await this.publishState();
        return;
      }

      case 'ws:disconnect':
        this.ws.disconnect();
        await this.publishState();
        return;

      case 'simulation:add-dummy': {
        const count = Math.max(1, Math.min(40, Math.floor(Number(payload.count) || 5)));
        this.engine.addDummyViewers(count);
        await this.publishState();
        return;
      }

      case 'simulation:send-chat': {
        const username = String(payload.username || 'tester').trim() || 'tester';
        const comment = String(payload.comment || 'Gas mancing bos!').trim();
        if (!comment) return;
        this.engine.handleLiveEvent({
          type: 'chat',
          username,
          nickname: username,
          comment,
        });
        await this.publishState();
        return;
      }

      case 'simulation:live-event': {
        const event = payload.event as IncomingLiveEvent | undefined;
        if (!event || !['chat', 'gift', 'like'].includes(event.type)) return;
        this.engine.handleLiveEvent(event);
        await this.publishState();
        return;
      }

      case 'simulation:start-demo':
        void this.engine.startDemo().finally(() => this.publishState());
        await this.publishState();
        return;

      case 'simulation:stop-demo':
        this.engine.stopDemo();
        await this.publishState();
        return;

      case 'simulation:test-troll': {
        const allowed: TrollType[] = [
          'meteor', 'wave', 'lightning', 'ufo', 'shark_frenzy',
          'tornado', 'mutation', 'akamsi_prank', 'dock_trap', 'zombie_fish',
        ];
        const kind = String(payload.kind || '') as TrollType;
        if (!allowed.includes(kind)) return;
        this.engine.triggerTrollGiftTest(kind, String(payload.username || 'control_tester'));
        await this.publishState();
        return;
      }

      case 'simulation:test-mystery':
        this.engine.triggerMysteryFishingTest(String(payload.username || 'mystery_hunter'));
        await this.publishState();
        return;

      case 'simulation:test-shark':
        this.engine.triggerSharkRejectionTest(
          String(payload.username || 'bocil_aneh'),
          String(payload.comment || 'asdfghjkl alien kesurupan lele!')
        );
        await this.publishState();
        return;

      case 'simulation:skip-afk':
        this.engine.forceSkipAfk();
        await this.publishState();
        return;

      case 'simulation:reset':
        this.engine.resetAll();
        await this.publishState();
        return;

      case 'simulation:counters': {
        const queue = Math.max(0, Math.floor(Number(payload.queue) || 0));
        const boats = Math.max(0, Math.floor(Number(payload.boats) || 0));
        this.engine.setInitialCounters(queue, boats);
        await this.publishState();
        return;
      }

      case 'tts:test': {
        const speech = String(payload.text || 'Tes suara Akamsi! Warga dermaga, siap mancing malam ini?');
        void this.engine.tts.speak(speech, { character: 'akamsi', priority: 'high' });
        return;
      }

      case 'tts:speak': {
        const speech = String(payload.text || '').trim();
        if (!speech) return;
        const options = payload.options && typeof payload.options === 'object'
          ? payload.options as TTSSpeakOptions
          : {};
        void this.engine.tts.speak(speech, options);
        return;
      }

      case 'llm:test': {
        const result = await this.engine.llm.testConnection();
        await this.sendResult('game:llm-test-result', result);
        return;
      }
    }
  }

  public destroy(): void {
    if (this.publishTimer !== null) {
      window.clearInterval(this.publishTimer);
      this.publishTimer = null;
    }
    this.events?.close();
    this.events = null;
  }
}
