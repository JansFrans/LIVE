import { saveSettings } from './config/defaults';
import { TikTokWSConnector } from './connectors/tiktokWs';
import { GameEngine } from './engine/GameEngine';
import { AppSettings, TrollType } from './types';

const CHANNEL_NAME = 'mancing-malam-control';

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
  private channel: BroadcastChannel | null = null;
  private publishTimer: number | null = null;

  constructor(
    private engine: GameEngine,
    private ws: TikTokWSConnector
  ) {
    if (typeof BroadcastChannel === 'undefined') {
      console.warn('[GameControlBridge] BroadcastChannel tidak tersedia.');
      return;
    }

    this.channel = new BroadcastChannel(CHANNEL_NAME);
    this.channel.onmessage = (event: MessageEvent<ControlMessage>) => {
      void this.handleMessage(event.data);
    };

    this.publishState();
    this.publishTimer = window.setInterval(() => this.publishState(), 1000);
  }

  public publishState(): void {
    if (!this.channel) return;

    const state = this.engine.getControlState();
    this.channel.postMessage({
      type: 'game:state',
      payload: {
        ...state,
        wsStatus: this.ws.getStatus(),
        timestamp: Date.now(),
      },
    });
  }

  private sendResult(type: string, payload: Record<string, unknown>): void {
    this.channel?.postMessage({ type, payload });
  }

  private async handleMessage(message: ControlMessage): Promise<void> {
    if (!message || typeof message.type !== 'string') return;
    const payload = message.payload || {};

    switch (message.type) {
      case 'control:hello':
      case 'control:request-state':
        this.publishState();
        return;

      case 'settings:update': {
        const next = payload.settings;
        if (!isAppSettings(next)) {
          this.sendResult('game:action-result', {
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

        this.publishState();
        this.sendResult('game:action-result', {
          action: 'settings:update',
          ok: true,
          message: 'Pengaturan berhasil diterapkan ke game LIVE.',
        });
        return;
      }

      case 'ws:connect': {
        const url = String(payload.url || this.engine.getControlState().settings.ws.url);
        this.ws.connect(url);
        this.publishState();
        return;
      }

      case 'ws:disconnect':
        this.ws.disconnect();
        this.publishState();
        return;

      case 'simulation:add-dummy': {
        const count = Math.max(1, Math.min(40, Math.floor(Number(payload.count) || 5)));
        this.engine.addDummyViewers(count);
        this.publishState();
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
        this.publishState();
        return;
      }

      case 'simulation:start-demo':
        void this.engine.startDemo().finally(() => this.publishState());
        this.publishState();
        return;

      case 'simulation:stop-demo':
        this.engine.stopDemo();
        this.publishState();
        return;

      case 'simulation:test-troll': {
        const allowed: TrollType[] = [
          'meteor', 'wave', 'lightning', 'ufo', 'shark_frenzy',
          'tornado', 'mutation', 'akamsi_prank', 'dock_trap', 'zombie_fish',
        ];
        const kind = String(payload.kind || '') as TrollType;
        if (!allowed.includes(kind)) return;
        this.engine.triggerTrollGiftTest(kind, String(payload.username || 'control_tester'));
        this.publishState();
        return;
      }

      case 'simulation:test-mystery':
        this.engine.triggerMysteryFishingTest(String(payload.username || 'mystery_hunter'));
        this.publishState();
        return;

      case 'simulation:test-shark':
        this.engine.triggerSharkRejectionTest(
          String(payload.username || 'bocil_aneh'),
          String(payload.comment || 'asdfghjkl alien kesurupan lele!')
        );
        this.publishState();
        return;

      case 'simulation:skip-afk':
        this.engine.forceSkipAfk();
        this.publishState();
        return;

      case 'simulation:reset':
        this.engine.resetAll();
        this.publishState();
        return;

      case 'simulation:counters': {
        const queue = Math.max(0, Math.floor(Number(payload.queue) || 0));
        const boats = Math.max(0, Math.floor(Number(payload.boats) || 0));
        this.engine.setInitialCounters(queue, boats);
        this.publishState();
        return;
      }

      case 'tts:test': {
        const text = String(payload.text || 'Tes suara Akamsi! Warga dermaga, siap mancing malam ini?');
        void this.engine.tts.speak(text, { character: 'akamsi', priority: 'high' });
        return;
      }

      case 'llm:test': {
        const result = await this.engine.llm.testConnection();
        this.sendResult('game:llm-test-result', result);
        return;
      }
    }
  }

  public destroy(): void {
    if (this.publishTimer !== null) {
      window.clearInterval(this.publishTimer);
      this.publishTimer = null;
    }
    this.channel?.close();
    this.channel = null;
  }
}
