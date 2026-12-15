import { AppSettings } from '../types';

interface QueuedSpeech {
  text: string;
  resolve: () => void;
}

export class TTSConnector {
  private getSettings: () => AppSettings;
  private queue: QueuedSpeech[] = [];
  private isSpeaking = false;
  private currentAudio: HTMLAudioElement | null = null;
  private onSpeakingChange?: (speaking: boolean) => void;

  constructor(getSettings: () => AppSettings, onSpeakingChange?: (speaking: boolean) => void) {
    this.getSettings = getSettings;
    this.onSpeakingChange = onSpeakingChange;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    return window.speechSynthesis.getVoices();
  }

  public speak(text: string): Promise<void> {
    const clean = text.trim();
    if (!clean) return Promise.resolve();

    return new Promise((resolve) => {
      this.queue.push({ text: clean, resolve });
      this.processQueue();
    });
  }

  public clearQueue(): void {
    while (this.queue.length > 0) {
      const item = this.queue.shift();
      item?.resolve();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    this.isSpeaking = false;
    this.onSpeakingChange?.(false);
  }

  private async processQueue(): Promise<void> {
    if (this.isSpeaking) return;
    const next = this.queue.shift();
    if (!next) return;

    this.isSpeaking = true;
    this.onSpeakingChange?.(true);

    try {
      const settings = this.getSettings();
      if (settings.tts.mode === 'custom_api' && settings.tts.customEndpoint.trim()) {
        await this.speakViaCustomApi(next.text, settings);
      } else {
        await this.speakViaBrowser(next.text, settings);
      }
    } catch (err) {
      console.warn('[TTSConnector] Gagal memutar TTS, lanjut antrean:', err);
      // Fallback to browser TTS if custom API fails
      try {
        await this.speakViaBrowser(next.text, this.getSettings());
      } catch {
        // ignore
      }
    } finally {
      this.isSpeaking = false;
      this.onSpeakingChange?.(false);
      next.resolve();
      if (this.queue.length > 0) {
        this.processQueue();
      }
    }
  }

  private speakViaBrowser(text: string, settings: AppSettings): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }

      const synth = window.speechSynthesis;
      const utter = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();

      let chosen: SpeechSynthesisVoice | undefined;
      if (settings.tts.voiceName) {
        chosen = voices.find((v) => v.name === settings.tts.voiceName);
      }
      if (!chosen) {
        chosen =
          voices.find((v) => /^id[-_]ID/i.test(v.lang)) ||
          voices.find((v) => v.lang.toLowerCase().includes('id')) ||
          voices.find((v) => v.lang.toLowerCase().includes('ms')) ||
          voices[0];
      }

      if (chosen) {
        utter.voice = chosen;
        utter.lang = chosen.lang;
      } else {
        utter.lang = 'id-ID';
      }

      utter.rate = Math.min(2, Math.max(0.5, settings.tts.rate));
      utter.pitch = Math.min(2, Math.max(0.5, settings.tts.pitch));
      utter.volume = Math.min(1, Math.max(0, settings.tts.volume));

      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(safetyTimer);
        resolve();
      };

      // Safety timeout so broken speechSynthesis never deadlocks the game loop
      const safetyTimer = window.setTimeout(done, Math.max(3500, text.length * 140));
      utter.onend = done;
      utter.onerror = done;

      synth.speak(utter);
    });
  }

  private async speakViaCustomApi(text: string, settings: AppSettings): Promise<void> {
    const { customEndpoint, customApiKey, customModel, customVoiceId, volume, rate } = settings.tts;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (customApiKey.trim()) {
      headers.Authorization = `Bearer ${customApiKey.trim()}`;
      headers['xi-api-key'] = customApiKey.trim();
    }

    const body = JSON.stringify({
      model: customModel || 'tts-1',
      voice: customVoiceId || 'alloy',
      voice_id: customVoiceId || 'alloy',
      input: text,
      text,
      speed: rate,
    });

    const res = await fetch(customEndpoint.trim(), {
      method: 'POST',
      headers,
      body,
    });

    if (!res.ok) {
      throw new Error(`TTS API HTTP ${res.status}`);
    }

    const contentType = res.headers.get('content-type') || '';
    let audioSrc = '';
    let revokeUrl = false;

    if (contentType.includes('application/json')) {
      const json = await res.json();
      const b64 = json.audio || json.audio_base64 || json.data;
      if (typeof b64 === 'string') {
        audioSrc = b64.startsWith('data:') ? b64 : `data:audio/mpeg;base64,${b64}`;
      } else if (typeof json.url === 'string') {
        audioSrc = json.url;
      } else {
        throw new Error('JSON TTS tidak mengandung field audio/url');
      }
    } else {
      const blob = await res.blob();
      audioSrc = URL.createObjectURL(blob);
      revokeUrl = true;
    }

    await new Promise<void>((resolve, reject) => {
      const audio = new Audio(audioSrc);
      audio.volume = Math.min(1, Math.max(0, volume));
      this.currentAudio = audio;

      const cleanup = () => {
        if (revokeUrl) URL.revokeObjectURL(audioSrc);
        if (this.currentAudio === audio) this.currentAudio = null;
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('Gagal memutar audio TTS'));
      };
      audio.play().catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }
}
