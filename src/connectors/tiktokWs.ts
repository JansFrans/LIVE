import { IncomingLiveEvent, WSStatus } from '../types';

export class TikTokWSConnector {
  private ws: WebSocket | null = null;
  private url = 'ws://localhost:8080';
  private status: WSStatus = 'disconnected';
  private manualDisconnect = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;

  private onEvent: (ev: IncomingLiveEvent) => void;
  private onStatusChange: (status: WSStatus, detail?: string) => void;

  constructor(
    onEvent: (ev: IncomingLiveEvent) => void,
    onStatusChange: (status: WSStatus, detail?: string) => void
  ) {
    this.onEvent = onEvent;
    this.onStatusChange = onStatusChange;
  }

  public getStatus(): WSStatus {
    return this.status;
  }

  public connect(url: string): void {
    this.url = url.trim() || 'ws://localhost:8080';
    this.manualDisconnect = false;
    this.clearReconnect();
    this.closeSocket();
    this.openSocket();
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.clearReconnect();
    this.closeSocket();
    this.setStatus('disconnected', 'Terputus oleh pengguna');
  }

  private openSocket(): void {
    try {
      this.setStatus('connecting', `Menghubungkan ke ${this.url}...`);
      const socket = new WebSocket(this.url);
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.setStatus('connected', `Terhubung ke ${this.url}`);
      };

      socket.onmessage = (msg) => {
        this.handleRawMessage(String(msg.data || ''));
      };

      socket.onerror = () => {
        // onclose will fire next
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
        if (this.manualDisconnect) {
          this.setStatus('disconnected', 'Terputus');
          return;
        }
        this.setStatus('disconnected', 'Koneksi terputus, mencoba ulang...');
        this.scheduleReconnect();
      };
    } catch (err) {
      this.setStatus(
        'disconnected',
        `URL WebSocket tidak valid: ${err instanceof Error ? err.message : String(err)}`
      );
      if (!this.manualDisconnect) {
        this.scheduleReconnect();
      }
    }
  }

  private handleRawMessage(raw: string): void {
    if (!raw) return;

    try {
      const payload = JSON.parse(raw) as Record<string, any>;
      if (!payload || typeof payload !== 'object') return;

      // TikFinity sends { event: 'chat' | 'gift' | 'like', data: {...} }.
      // Keep backward compatibility with the app's older flat { type: ... } format.
      const eventType = String(payload.event || payload.type || '').toLowerCase();
      const data = (payload.data && typeof payload.data === 'object'
        ? payload.data
        : payload) as Record<string, any>;
      const user = data.user && typeof data.user === 'object' ? data.user : {};
      const gift = data.gift && typeof data.gift === 'object' ? data.gift : {};
      const extendedGift = data.extendedGiftInfo && typeof data.extendedGiftInfo === 'object'
        ? data.extendedGiftInfo
        : {};

      const readString = (...values: unknown[]): string => {
        for (const value of values) {
          if (typeof value === 'string' && value.trim()) return value.trim();
          if (typeof value === 'number' && Number.isFinite(value)) return String(value);
        }
        return '';
      };

      const readPositiveNumber = (...values: unknown[]): number => {
        for (const value of values) {
          const number = Number(value);
          if (Number.isFinite(number) && number > 0) return number;
        }
        return 1;
      };

      const username = readString(
        data.uniqueId,
        user.uniqueId,
        data.username,
        user.username,
        data.userId,
        user.userId,
        user.id
      ).replace(/^@+/, '') || 'penonton';
      const nickname = readString(data.nickname, user.nickname, username);
      const avatarUrl = readString(
        data.avatarUrl,
        data.profilePictureUrl,
        user.avatarUrl,
        user.profilePictureUrl
      ) || undefined;

      if (eventType === 'chat' || eventType === 'comment') {
        const comment = readString(data.comment, data.message, data.text);
        if (!comment) return;
        this.onEvent({ type: 'chat', username, nickname, comment, avatarUrl });
        return;
      }

      if (eventType === 'gift') {
        const giftType = Number(data.giftType ?? gift.gift_type ?? gift.giftType);
        const repeatEndValue = data.repeatEnd ?? gift.repeat_end ?? gift.repeatEnd;
        const repeatEnd =
          repeatEndValue === true || repeatEndValue === 1 || repeatEndValue === '1';

        // Streakable TikTok gifts are emitted repeatedly while the streak is active.
        // Process the final event only, so one streak does not trigger VIP/chaos multiple times.
        if (giftType === 1 && repeatEndValue !== undefined && !repeatEnd) return;

        const giftName = readString(
          data.giftName,
          gift.name,
          extendedGift.name,
          data.describe
        ) || 'Gift';
        const repeatCount = readPositiveNumber(
          data.repeatCount,
          gift.repeat_count,
          gift.repeatCount
        );
        const diamondValue = readPositiveNumber(
          data.diamondCount,
          gift.diamondCount,
          gift.diamond_count,
          extendedGift.diamond_count,
          extendedGift.diamondCount
        );

        this.onEvent({
          type: 'gift',
          username,
          nickname,
          giftName,
          repeatCount,
          diamondValue,
          avatarUrl,
        });
        return;
      }

      if (eventType === 'like') {
        this.onEvent({
          type: 'like',
          username,
          nickname,
          likeCount: readPositiveNumber(data.likeCount, data.count),
          avatarUrl,
        });
      }
    } catch {
      // Ignore malformed JSON payloads and non-event handshake messages (e.g. config).
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnect();
    this.reconnectAttempts += 1;
    const delayMs = Math.min(15000, 1500 * Math.pow(1.4, Math.min(6, this.reconnectAttempts - 1)));
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.manualDisconnect) {
        this.openSocket();
      }
    }, delayMs);
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocket(): void {
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private setStatus(status: WSStatus, detail?: string): void {
    this.status = status;
    this.onStatusChange(status, detail);
  }
}
