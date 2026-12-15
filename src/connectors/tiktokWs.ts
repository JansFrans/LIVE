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
      const payload = JSON.parse(raw);
      if (!payload || typeof payload !== 'object' || !payload.type) return;

      const username = String(payload.username || payload.uniqueId || 'penonton').replace(/^@+/, '');
      const nickname = String(payload.nickname || username);
      const avatarUrl = typeof payload.avatarUrl === 'string' ? payload.avatarUrl : undefined;

      if (payload.type === 'chat') {
        const comment = String(payload.comment || payload.message || '').trim();
        if (!comment) return;
        this.onEvent({
          type: 'chat',
          username,
          nickname,
          comment,
          avatarUrl,
        });
      } else if (payload.type === 'gift') {
        const giftName = String(payload.giftName || 'Gift');
        const repeatCount = Math.max(1, Number(payload.repeatCount) || 1);
        const diamondValue = Math.max(1, Number(payload.diamondValue) || 1);
        this.onEvent({
          type: 'gift',
          username,
          nickname,
          giftName,
          repeatCount,
          diamondValue,
          avatarUrl,
        });
      } else if (payload.type === 'like') {
        this.onEvent({
          type: 'like',
          username,
          likeCount: Math.max(1, Number(payload.likeCount) || 1),
          avatarUrl,
        });
      }
    } catch {
      // Ignore malformed JSON payloads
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
