import {
  AppSettings,
  TTSCharacterId,
  TTSEmotion,
  TTSPriority,
  TTSSpeakOptions,
} from '../types';

interface QueuedSpeech {
  text: string;
  options: TTSSpeakOptions;
  sequence: number;
  expiresAt: number;
  resolve: () => void;
}

const PRIORITY_WEIGHT: Record<TTSPriority, number> = {
  low: 0,
  normal: 1,
  high: 2,
  critical: 3,
};

const EMOTION_TUNING: Record<TTSEmotion, { rate: number; pitch: number }> = {
  neutral: { rate: 1.0, pitch: 1.0 },
  friendly: { rate: 1.02, pitch: 1.06 },
  mischievous: { rate: 1.08, pitch: 1.12 },
  shocked: { rate: 1.16, pitch: 1.24 },
  excited: { rate: 1.18, pitch: 1.18 },
  dramatic: { rate: 0.88, pitch: 0.96 },
  sleepy: { rate: 0.84, pitch: 0.88 },
  dry: { rate: 0.92, pitch: 0.94 },
};

const CHARACTER_AUTO_VOICE_INDEX: Record<TTSCharacterId, number> = {
  akamsi: 0,
  announcer: 1,
  pak_tua: 2,
  bocil: 3,
  viewer: 1,
};

export class TTSConnector {
  private getSettings: () => AppSettings;
  private queue: QueuedSpeech[] = [];
  private workerRunning = false;
  private sequence = 0;
  private cancelVersion = 0;
  private currentAudio: HTMLAudioElement | null = null;
  private activeCancel?: () => void;
  private onSpeakingChange?: (speaking: boolean, character?: TTSCharacterId) => void;
  private voicesCache: SpeechSynthesisVoice[] = [];

  constructor(getSettings: () => AppSettings, onSpeakingChange?: (speaking: boolean, character?: TTSCharacterId) => void) {
    this.getSettings = getSettings;
    this.onSpeakingChange = onSpeakingChange;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      this.voicesCache = synth.getVoices();
      synth.addEventListener('voiceschanged', () => {
        this.voicesCache = synth.getVoices();
      });
    }
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    this.voicesCache = window.speechSynthesis.getVoices();
    return this.voicesCache;
  }

  public loadAvailableVoices(): Promise<SpeechSynthesisVoice[]> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.resolve([]);
    }

    const current = this.getAvailableVoices();
    if (current.length > 0) return Promise.resolve(current);

    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      let settled = false;
      let timer = 0;

      const finish = () => {
        if (settled) return;
        const voices = synth.getVoices();
        if (voices.length > 0) this.voicesCache = voices;
        settled = true;
        window.clearTimeout(timer);
        synth.removeEventListener('voiceschanged', onVoicesChanged);
        resolve(this.voicesCache);
      };

      const onVoicesChanged = () => {
        if (synth.getVoices().length > 0) finish();
      };

      synth.addEventListener('voiceschanged', onVoicesChanged);
      timer = window.setTimeout(finish, 1800);
      synth.getVoices();
    });
  }

  public speak(text: string, options: TTSSpeakOptions = {}): Promise<void> {
    const clean = text.trim();
    if (!clean) return Promise.resolve();

    return new Promise((resolve) => {
      this.queue.push({
        text: clean,
        options,
        sequence: this.sequence++,
        expiresAt: Date.now() + Math.max(5000, options.maxQueueAgeMs || 45000),
        resolve,
      });

      this.queue.sort((a, b) => {
        const priorityDifference =
          PRIORITY_WEIGHT[b.options.priority || 'normal'] -
          PRIORITY_WEIGHT[a.options.priority || 'normal'];
        return priorityDifference || a.sequence - b.sequence;
      });

      this.processQueue();
    });
  }

  public clearQueue(): void {
    this.cancelVersion += 1;

    while (this.queue.length > 0) {
      this.queue.shift()?.resolve();
    }

    // The active item's own cancel callback resolves its promise. The worker remains
    // the only playback owner, so a new item cannot overlap the audio being stopped.
    this.activeCancel?.();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.removeAttribute('src');
      this.currentAudio.load();
      this.currentAudio = null;
    }
  }

  private processQueue(): void {
    if (this.workerRunning) return;
    this.workerRunning = true;
    void this.drainQueue();
  }

  private async drainQueue(): Promise<void> {
    try {
      while (this.queue.length > 0) {
        const next = this.queue.shift();
        if (!next) continue;

        if (Date.now() > next.expiresAt) {
          next.resolve();
          continue;
        }

        const itemCharacter = next.options.character || 'akamsi';
        this.onSpeakingChange?.(true, itemCharacter);
        const itemCancelVersion = this.cancelVersion;
        try {
          const settings = this.getSettings();
          if (settings.tts.mode === 'custom_api' && settings.tts.customEndpoint.trim()) {
            await this.speakViaCustomApi(next.text, settings);
          } else {
            await this.speakViaBrowser(next.text, settings, next.options);
          }
        } catch (err) {
          // A deliberate clear/reset must never trigger a fallback that starts speaking again.
          if (itemCancelVersion === this.cancelVersion) {
            console.warn('[TTSConnector] Gagal memutar TTS, mencoba Browser TTS:', err);
            try {
              await this.speakViaBrowser(next.text, this.getSettings(), next.options);
            } catch (fallbackError) {
              console.warn('[TTSConnector] Browser TTS juga gagal:', fallbackError);
            }
          }
        } finally {
          this.activeCancel = undefined;
          next.resolve();
          this.onSpeakingChange?.(false, itemCharacter);
        }
      }
    } finally {
      this.activeCancel = undefined;
      this.workerRunning = false;
      // Covers a new item added as the current worker is finishing.
      if (this.queue.length > 0) this.processQueue();
    }
  }

  private inferEmotion(text: string): TTSEmotion {
    const lower = text.toLowerCase();
    const uppercase = text.replace(/[^A-Z]/g, '').length;
    const letters = text.replace(/[^A-Za-z]/g, '').length;
    const isLoud = letters >= 5 && uppercase / letters > 0.65;

    if (
      /(wkwk|hahaha|hehe|ngakak|roasting|otak|maintenance|ngaco|dilempar|dimakan hiu)/i.test(lower)
    ) {
      return 'mischievous';
    }

    if (/(wooo|woohoo|mantap|selamat|sultan|juragan|secret|naga laut|berhasil)/i.test(lower)) {
      return 'excited';
    }

    if (/(waduh|lah|astaga|serius|kok bisa|gila|buset|apaan)/i.test(lower) || /[!?]{2,}/.test(text) || isLoud) {
      return 'shocked';
    }

    return 'neutral';
  }

  private prepareBrowserText(text: string): string {
    return text
      .replace(/\[(?:laughs?|laughter)\]/gi, ' hahaha ')
      .replace(/\bwk{2,}\b/gi, 'hahaha')
      .replace(/\b(?:lol|lmao)\b/gi, 'haha')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private chooseVoice(
    voices: SpeechSynthesisVoice[],
    settings: AppSettings,
    character: TTSCharacterId
  ): SpeechSynthesisVoice | undefined {
    const profile = settings.tts.profiles?.[character];
    const preferredName =
      profile?.voiceName || (character === 'akamsi' ? settings.tts.voiceName : '');

    if (preferredName) {
      const preferred = voices.find((voice) => voice.name === preferredName);
      if (preferred) return preferred;
    }

    const indonesianVoices = voices.filter((voice) => /^id([_-]|$)/i.test(voice.lang));
    const candidates = indonesianVoices.length > 0 ? indonesianVoices : voices;
    if (candidates.length === 0) return undefined;

    const index = CHARACTER_AUTO_VOICE_INDEX[character] % candidates.length;
    return candidates[index];
  }

  private async speakViaBrowser(
    text: string,
    settings: AppSettings,
    options: TTSSpeakOptions = {}
  ): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const synth = window.speechSynthesis;
    const voices = this.getAvailableVoices();
    const character = options.character || 'akamsi';
    const emotion = options.emotion || this.inferEmotion(text);
    const profile = settings.tts.profiles?.[character];
    const tuning = EMOTION_TUNING[emotion];
    const chosen = this.chooseVoice(voices, settings, character);
    const utter = new SpeechSynthesisUtterance(
      options.preserveText ? text : this.prepareBrowserText(text)
    );

    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang;
    } else {
      utter.lang = 'id-ID';
    }

    const baseRate = settings.tts.rate * (profile?.rate ?? 1);
    const basePitch = settings.tts.pitch * (profile?.pitch ?? 1);
    utter.rate = Math.min(2, Math.max(0.5, baseRate * tuning.rate));
    utter.pitch = Math.min(2, Math.max(0.5, basePitch * tuning.pitch));
    utter.volume = Math.min(1, Math.max(0, settings.tts.volume));

    await new Promise<void>((resolve) => {
      let finished = false;
      let safetyTimer = 0;

      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(safetyTimer);
        if (this.activeCancel === cancelSpeech) this.activeCancel = undefined;
        resolve();
      };

      const cancelSpeech = () => {
        synth.cancel();
        finish();
      };

      this.activeCancel = cancelSpeech;

      safetyTimer = window.setTimeout(() => {
        // Prevent a broken browser voice from holding the entire game queue forever.
        synth.cancel();
        finish();
      }, Math.min(90000, Math.max(12000, text.length * 260)));

      utter.onend = finish;
      utter.onerror = (event) => {
        if (event.error !== 'canceled' && event.error !== 'interrupted') {
          console.warn('[TTSConnector] Browser TTS error:', event.error);
        }
        finish();
      };

      synth.speak(utter);
    });
  }

  private async speakViaCustomApi(text: string, settings: AppSettings): Promise<void> {
    const { customEndpoint, customApiKey, customModel, customVoiceId, volume, rate } = settings.tts;
    const controller = new AbortController();
    let cancelPlayback = () => {
      controller.abort();
    };

    this.activeCancel = () => {
      controller.abort();
      cancelPlayback();
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (customApiKey.trim()) {
      headers.Authorization = 'Bearer ' + customApiKey.trim();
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
      signal: controller.signal,
    });

    if (!res.ok) throw new Error('TTS API HTTP ' + res.status);

    const contentType = res.headers.get('content-type') || '';
    let audioSrc = '';
    let revokeUrl = false;

    if (contentType.includes('application/json')) {
      const json = await res.json();
      const b64 = json.audio || json.audio_base64 || json.data;
      if (typeof b64 === 'string') {
        audioSrc = b64.startsWith('data:') ? b64 : 'data:audio/mpeg;base64,' + b64;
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

    if (controller.signal.aborted) {
      if (revokeUrl) URL.revokeObjectURL(audioSrc);
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const audio = new Audio(audioSrc);
      let finished = false;
      this.currentAudio = audio;
      audio.volume = Math.min(1, Math.max(0, volume));

      const cleanup = () => {
        if (revokeUrl) URL.revokeObjectURL(audioSrc);
        if (this.currentAudio === audio) this.currentAudio = null;
      };

      const finish = () => {
        if (finished) return;
        finished = true;
        cleanup();
        resolve();
      };

      cancelPlayback = () => {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        finish();
      };
      this.activeCancel = () => {
        controller.abort();
        cancelPlayback();
      };

      audio.onended = finish;
      audio.onerror = () => {
        if (finished) return;
        cleanup();
        finished = true;
        reject(new Error('Gagal memutar audio TTS'));
      };
      audio.play().catch((err) => {
        if (finished) return;
        cleanup();
        finished = true;
        reject(err);
      });
    });
  }
}
