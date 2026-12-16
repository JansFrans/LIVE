import {
  ABSURDITY_PRESETS,
  createDefaultSettings,
  DEFAULT_FISH_POOL,
  DEFAULT_MYSTERY_POOL,
  LEGACY_DEFAULT_TROLL_MIN_COINS,
  normalizeRates,
  PROVIDER_PRESETS,
  saveSettings,
} from '../config/defaults';
import { TikTokWSConnector } from '../connectors/tiktokWs';
import { GameEngine } from '../engine/GameEngine';
import {
  AbsurdityLevel,
  AppSettings,
  FishItem,
  FishRarity,
  LLMProviderPreset,
  TrollType,
  WSStatus,
} from '../types';

type TabKey = 'simulator' | 'connections' | 'luck' | 'absurdity' | 'tutorial';

export class SettingsDrawer {
  private settings: AppSettings;
  private engine: GameEngine;
  private ws: TikTokWSConnector;

  private backdropEl = document.getElementById('settings-backdrop')!;
  private drawerBodyEl = document.getElementById('drawer-body')!;
  private stateBadgeEl = document.getElementById('drawer-state-badge')!;
  private tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.drawer-tab'));

  private activeTab: TabKey = 'simulator';
  private showApiKey = false;
  private showTtsKey = false;
  private wsStatus: WSStatus = 'disconnected';
  private wsDetail = 'Belum terhubung';
  private llmTestStatus = '';
  private simUsername = 'juragan_lele';
  private simComment = 'Semoga hoki dapet naga laut malam ini!';

  constructor(settings: AppSettings, engine: GameEngine, ws: TikTokWSConnector) {
    this.settings = settings;
    this.engine = engine;
    this.ws = ws;

    this.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as TabKey;
        if (tab) this.switchTab(tab);
      });
    });

    document.getElementById('btn-open-settings')?.addEventListener('click', () => this.open());
    document.getElementById('btn-close-settings')?.addEventListener('click', () => this.close());
    this.backdropEl.addEventListener('click', (e) => {
      if (e.target === this.backdropEl) this.close();
    });

    this.render();
  }

  public open(): void {
    this.backdropEl.classList.remove('hidden');
    this.backdropEl.setAttribute('aria-hidden', 'false');
    this.render();
  }

  public close(): void {
    this.backdropEl.classList.add('hidden');
    this.backdropEl.setAttribute('aria-hidden', 'true');
  }

  public isOpen(): boolean {
    return !this.backdropEl.classList.contains('hidden');
  }

  public setGameStateLabel(state: string): void {
    this.stateBadgeEl.textContent = state;
  }

  // Allows the standalone Control Center to reuse this exact drawer UI while
  // receiving the active game's settings through the local relay.
  public setSettings(settings: AppSettings): void {
    this.settings = settings;
    this.render();
  }

  public setWSStatus(status: WSStatus, detail?: string): void {
    this.wsStatus = status;
    if (detail) this.wsDetail = detail;
    if (this.isOpen() && this.activeTab === 'connections') {
      this.render();
    }
  }

  private switchTab(tab: TabKey): void {
    this.activeTab = tab;
    this.tabButtons.forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    this.render();
  }

  private persist(): void {
    saveSettings(this.settings);
    this.engine.updateSettings(this.settings);
  }

  private render(): void {
    if (this.activeTab === 'simulator') {
      this.renderSimulatorTab();
    } else if (this.activeTab === 'connections') {
      this.renderConnectionsTab();
    } else if (this.activeTab === 'luck') {
      this.renderLuckTab();
    } else if (this.activeTab === 'absurdity') {
      this.renderAbsurdityTab();
    } else {
      this.renderTutorialTab();
    }
  }

  // =========================================================================
  // TAB 1: SIMULATOR & KONTROL LIVE
  // =========================================================================
  private renderSimulatorTab(): void {
    const demoActive = this.engine.isDemoRunning();
    const trollTestButtons = this.settings.luck.trollRules
      .map((rule) => `
        <button
          type="button"
          class="btn btn-secondary"
          data-sim-troll="${rule.id}"
          ${rule.enabled ? '' : 'disabled'}
        >${this.esc(rule.emoji)} ${this.esc(rule.name)} (${rule.minCoins}+ koin)${rule.enabled ? '' : ' — OFF'}</button>
      `)
      .join('');
    this.drawerBodyEl.innerHTML = `
      <div class="panel-section">
        <h3>🎬 Play Demo Otomatis (Coba Semua Fitur!)</h3>
        <p class="field-hint">Menjalankan showcase otomatis: Antrean &amp; Mancing → Tolakan Komen Aneh (Dimakan Hiu!) → Gift Kopi VIP → Ikan Secret → Tornado Sultan!</p>
        <div class="btn-row">
          <button id="btn-drawer-play-demo" class="btn ${demoActive ? 'btn-danger' : 'btn-demo'}">
            ${demoActive ? '⏹️ Hentikan Demo' : '🎬 Play Demo Semua Fitur'}
          </button>
        </div>
      </div>

      <div class="panel-section">
        <h3>💬 Simulasi Komentar &amp; Tolakan Hiu</h3>
        <div class="form-grid">
          <label class="field">
            <span>Username TikTok</span>
            <input id="sim-username" type="text" value="${this.esc(this.simUsername)}" placeholder="contoh: amirulraihan5" />
          </label>
          <label class="field">
            <span>Isi Komentar</span>
            <input id="sim-comment" type="text" value="${this.esc(this.simComment)}" placeholder="Tulis kata-kata hari ini..." />
          </label>
        </div>
        <div class="btn-row">
          <button id="btn-sim-send-chat" class="btn btn-primary">Kirim Komen</button>
          <button id="btn-sim-add-5" class="btn btn-secondary">+5 Dummy (Auto Komen)</button>
          <button id="btn-sim-mystery" class="btn btn-pink">🎁 Test Mystery Fishing</button>
          <button id="btn-sim-shark-reject" class="btn btn-danger">🦈 Test Tolakan (Dimakan Hiu)</button>
        </div>
        <p class="field-hint">Dummy akan menunggu dipanggil Akamsi, lalu mengirim komentar acak, dibacakan dengan suara penonton, dan dijawab Akamsi. Komentar dummy ini simulasi hiburan, bukan komentar LIVE sungguhan.</p>
      </div>

      <div class="panel-section">
        <h3>🎁 Simulasi Gift VIP &amp; Semua Troll</h3>
        <p class="field-hint">Tekan tombol untuk mencoba efek troll. Ambang koin mengikuti nilai yang kamu atur pada tab Keberuntungan.</p>
        <div class="btn-row">
          <button id="btn-sim-gift-coffee" class="btn btn-amber">☕ Kopi / Mawar (VIP Cut)</button>
          ${trollTestButtons}
        </div>
      </div>

      <div class="panel-section">
        <h3>⚡ Kontrol Alur Live</h3>
        <div class="btn-row">
          <button id="btn-sim-skip-afk" class="btn btn-secondary">⏭️ Paksa Skip AFK</button>
          <button id="btn-sim-test-tts" class="btn btn-secondary">🔊 Test Suara TTS</button>
          <button id="btn-sim-reset" class="btn btn-danger">🗑️ Reset Counter &amp; Antrean</button>
        </div>
      </div>
    `;

    const userInput = document.getElementById('sim-username') as HTMLInputElement;
    const commentInput = document.getElementById('sim-comment') as HTMLInputElement;

    userInput.addEventListener('input', () => (this.simUsername = userInput.value));
    commentInput.addEventListener('input', () => (this.simComment = commentInput.value));

    document.getElementById('btn-drawer-play-demo')?.addEventListener('click', () => {
      if (this.engine.isDemoRunning()) {
        this.engine.stopDemo();
      } else {
        this.close();
        void this.engine.startDemo();
      }
      this.render();
    });

    document.getElementById('btn-sim-send-chat')?.addEventListener('click', () => {
      const u = userInput.value.trim() || 'penonton_hoki';
      const c = commentInput.value.trim() || 'Gas mancing bos!';
      this.engine.handleLiveEvent({ type: 'chat', username: u, nickname: u, comment: c });
    });

    document.getElementById('btn-sim-add-5')?.addEventListener('click', () => {
      this.engine.addDummyViewers(5);
    });

    document.getElementById('btn-sim-mystery')?.addEventListener('click', () => {
      const u = userInput.value.trim() || 'mystery_hunter';
      this.engine.triggerMysteryFishingTest(u);
    });

    document.getElementById('btn-sim-shark-reject')?.addEventListener('click', () => {
      const u = userInput.value.trim() || 'bocil_aneh';
      const c = commentInput.value.trim() || 'asdfghjkl alien kesurupan lele!';
      this.engine.triggerSharkRejectionTest(u, c);
    });

    document.getElementById('btn-sim-gift-coffee')?.addEventListener('click', () => {
      const u = userInput.value.trim() || 'biyyuwtrrr0';
      const isCoffee = Math.random() > 0.45;
      this.engine.handleLiveEvent({
        type: 'gift',
        username: u,
        nickname: u,
        giftName: isCoffee ? 'Coffee' : 'Rose',
        repeatCount: 1,
        diamondValue: 10,
      });
    });

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('[data-sim-troll]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.simTroll as TrollType;
        const u = userInput.value.trim() || 'troll_tester';
        this.engine.triggerTrollGiftTest(kind, u);
      });
    });

    document.getElementById('btn-sim-skip-afk')?.addEventListener('click', () => {
      this.engine.forceSkipAfk();
    });

    document.getElementById('btn-sim-test-tts')?.addEventListener('click', () => {
      void this.engine.tts.speak('Tes suara Akamsi penjaga gerbang mancing malam! Mantap bosku!');
    });

    document.getElementById('btn-sim-reset')?.addEventListener('click', () => {
      this.engine.resetAll();
    });
  }

  // =========================================================================
  // TAB 2: KONEKSI API AI, TTS & TIKTOK LIVE
  // =========================================================================
  private renderConnectionsTab(): void {
    const voices = this.engine.tts.getAvailableVoices();
    const profileMeta = [
      { id: 'akamsi', label: '🎣 Akamsi (Host)' },
      { id: 'announcer', label: '📣 Announcer (Event Besar)' },
      { id: 'pak_tua', label: '👴 Pak Tua (AFK / Sindiran)' },
      { id: 'bocil', label: '🧒 Bocil (Komedi)' },
      { id: 'viewer', label: '💬 Penonton (Baca Komentar LIVE)' },
    ] as const;
    const voiceOptions = [
      `<option value="">Otomatis (Prioritas Bahasa Indonesia id-ID)</option>`,
      ...voices.map(
        (v) =>
          `<option value="${this.esc(v.name)}" ${
            this.settings.tts.voiceName === v.name ? 'selected' : ''
          }>${this.esc(v.name)} (${this.esc(v.lang)})</option>`
      ),
    ].join('');

    const presetOptions = (Object.keys(PROVIDER_PRESETS) as LLMProviderPreset[])
      .map(
        (key) =>
          `<option value="${key}" ${
            this.settings.llm.preset === key ? 'selected' : ''
          }>${PROVIDER_PRESETS[key].label}</option>`
      )
      .join('');

    this.drawerBodyEl.innerHTML = `
      <div class="panel-section">
        <div class="section-head-row">
          <h3>📡 WebSocket TikTok Live</h3>
          <span class="ws-pill ws-pill--${this.wsStatus}">${this.wsStatus.toUpperCase()}</span>
        </div>
        <label class="field">
          <span>WebSocket URL</span>
          <input id="ws-url" type="text" value="${this.esc(this.settings.ws.url)}" placeholder="ws://localhost:21213/" />
        </label>
        <div class="btn-row">
          <button id="btn-ws-connect" class="btn btn-primary">Connect</button>
          <button id="btn-ws-disconnect" class="btn btn-secondary">Disconnect</button>
          <label class="checkbox-inline">
            <input id="ws-auto" type="checkbox" ${this.settings.ws.autoConnect ? 'checked' : ''} />
            <span>Auto-connect saat dibuka</span>
          </label>
        </div>
        <p class="field-hint">${this.esc(this.wsDetail)}</p><p class="field-hint">Kompatibel dengan TikFinity Desktop Event API (<code>ws://localhost:21213/</code>) dan format JSON bridge lama MANCING MALAM.</p>
        <details class="payload-guide">
          <summary>📘 Panduan Format Payload JSON WebSocket</summary>
          <pre>{"type": "chat", "username": "user123", "nickname": "Nama", "comment": "isi komentar", "avatarUrl": "https://..."}
{"type": "gift", "username": "user123", "nickname": "Nama", "giftName": "Coffee", "repeatCount": 1, "diamondValue": 10, "avatarUrl": "https://..."}
{"type": "like", "username": "user123", "likeCount": 5, "avatarUrl": "https://..."}</pre>
        </details>
      </div>

      <div class="panel-section">
        <h3>🧠 Konektor AI / LLM (Multi-Provider)</h3>
        <p class="field-hint">Jika API Key kosong atau limit habis, game otomatis memakai Smart Local Fallback agar Live tidak pernah berhenti.</p>
        <div class="form-grid">
          <label class="field">
            <span>Provider Preset</span>
            <select id="llm-preset">${presetOptions}</select>
          </label>
          <label class="field">
            <span>Model Name</span>
            <input id="llm-model" type="text" value="${this.esc(this.settings.llm.model)}" />
          </label>
          <label class="field full-span">
            <span>Base URL</span>
            <input id="llm-base-url" type="text" value="${this.esc(this.settings.llm.baseUrl)}" />
          </label>
          <label class="field full-span">
            <span>API Key</span>
            <div class="input-with-btn">
              <input id="llm-api-key" type="${this.showApiKey ? 'text' : 'password'}" value="${this.esc(this.settings.llm.apiKey)}" placeholder="Kosongkan untuk Smart Local Fallback" />
              <button id="btn-toggle-llm-key" type="button" class="btn btn-mini">${this.showApiKey ? '🙈' : '👁️'}</button>
            </div>
          </label>
          <label class="field full-span">
            <span>Temperature: <strong id="llm-temp-val">${this.settings.llm.temperature.toFixed(2)}</strong></span>
            <input id="llm-temp" type="range" min="0" max="1.5" step="0.05" value="${this.settings.llm.temperature}" />
          </label>
          <label class="field full-span">
            <span>System Prompt Akamsi</span>
            <textarea id="llm-prompt" rows="5">${this.esc(this.settings.llm.systemPrompt)}</textarea>
          </label>
        </div>
        <div class="btn-row">
          <button id="btn-test-llm" class="btn btn-primary">🧪 Test Koneksi LLM</button>
        </div>
        ${this.llmTestStatus ? `<p class="status-note">${this.esc(this.llmTestStatus)}</p>` : ''}
      </div>

      <div class="panel-section">
        <h3>🔊 Konektor Suara AI (TTS)</h3>
        <div class="form-grid">
          <label class="field full-span">
            <span>Mode TTS</span>
            <select id="tts-mode">
              <option value="browser" ${this.settings.tts.mode === 'browser' ? 'selected' : ''}>Browser Web Speech API (Gratis / Offline)</option>
              <option value="custom_api" ${this.settings.tts.mode === 'custom_api' ? 'selected' : ''}>Custom HTTP TTS API (OpenAI / ElevenLabs / Edge-TTS)</option>
            </select>
          </label>
          ${
            this.settings.tts.mode === 'browser'
              ? `
            <p class="field-hint full-span">Gratis tanpa API key. Emosi menyesuaikan dialog; karakter mempertahankan profil suara masing-masing. Profil Penonton dipakai untuk membacakan komentar LIVE sebelum Akamsi menjawab.</p>
            ${profileMeta.map(({ id, label }) => `
              <label class="field full-span">
                <span>${label}</span>
                <select class="tts-profile-voice" data-character="${id}">
                  <option value="">Otomatis (suara Indonesia jika tersedia)</option>
                  ${voices.map((v) => `<option value="${this.esc(v.name)}" ${this.settings.tts.profiles?.[id]?.voiceName === v.name ? 'selected' : ''}>${this.esc(v.name)} (${this.esc(v.lang)})</option>`).join('')}
                </select>
              </label>
            `).join('')}
            <label class="field full-span">
              <span>Suara Akamsi (pengaturan lama)</span>
              <select id="tts-voice">${voiceOptions}</select>
            </label>
            <div class="btn-row">
              <button id="btn-tts-preview" class="btn btn-secondary">🔊 Preview Akamsi</button>
              <button id="btn-tts-preview-viewer" class="btn btn-secondary">💬 Preview Suara Penonton</button>
              <button id="btn-tts-refresh-voices" class="btn btn-secondary">↻ Muat Ulang Suara</button>
            </div>
          `
              : `
            <label class="field full-span">
              <span>Endpoint URL TTS</span>
              <input id="tts-endpoint" type="text" value="${this.esc(this.settings.tts.customEndpoint)}" placeholder="https://api.openai.com/v1/audio/speech" />
            </label>
            <label class="field full-span">
              <span>API Key / Bearer Token</span>
              <div class="input-with-btn">
                <input id="tts-api-key" type="${this.showTtsKey ? 'text' : 'password'}" value="${this.esc(this.settings.tts.customApiKey)}" />
                <button id="btn-toggle-tts-key" type="button" class="btn btn-mini">${this.showTtsKey ? '🙈' : '👁️'}</button>
              </div>
            </label>
            <label class="field">
              <span>Model</span>
              <input id="tts-model" type="text" value="${this.esc(this.settings.tts.customModel)}" />
            </label>
            <label class="field">
              <span>Voice ID</span>
              <input id="tts-voice-id" type="text" value="${this.esc(this.settings.tts.customVoiceId)}" />
            </label>
          `
          }
          <label class="field">
            <span>Volume: <strong id="tts-vol-val">${Math.round(this.settings.tts.volume * 100)}%</strong></span>
            <input id="tts-vol" type="range" min="0" max="1" step="0.05" value="${this.settings.tts.volume}" />
          </label>
          <label class="field">
            <span>Kecepatan (Rate): <strong id="tts-rate-val">${this.settings.tts.rate.toFixed(2)}x</strong></span>
            <input id="tts-rate" type="range" min="0.6" max="1.6" step="0.05" value="${this.settings.tts.rate}" />
          </label>
          <label class="field full-span">
            <span>Nada (Pitch): <strong id="tts-pitch-val">${this.settings.tts.pitch.toFixed(2)}</strong></span>
            <input id="tts-pitch" type="range" min="0.6" max="1.6" step="0.05" value="${this.settings.tts.pitch}" />
          </label>
        </div>
      </div>
    `;

    // Bind WS controls
    const wsUrlEl = document.getElementById('ws-url') as HTMLInputElement;
    wsUrlEl.addEventListener('input', () => {
      this.settings.ws.url = wsUrlEl.value;
      this.persist();
    });
    document.getElementById('ws-auto')?.addEventListener('change', (e) => {
      this.settings.ws.autoConnect = (e.target as HTMLInputElement).checked;
      this.persist();
    });
    document.getElementById('btn-ws-connect')?.addEventListener('click', () => {
      this.ws.connect(this.settings.ws.url);
    });
    document.getElementById('btn-ws-disconnect')?.addEventListener('click', () => {
      this.ws.disconnect();
    });

    // Bind LLM controls
    const presetEl = document.getElementById('llm-preset') as HTMLSelectElement;
    presetEl.addEventListener('change', () => {
      const p = presetEl.value as LLMProviderPreset;
      this.settings.llm.preset = p;
      if (PROVIDER_PRESETS[p].baseUrl) {
        this.settings.llm.baseUrl = PROVIDER_PRESETS[p].baseUrl;
      }
      this.settings.llm.model = PROVIDER_PRESETS[p].defaultModel;
      this.persist();
      this.render();
    });

    document.getElementById('llm-model')?.addEventListener('input', (e) => {
      this.settings.llm.model = (e.target as HTMLInputElement).value;
      this.persist();
    });
    document.getElementById('llm-base-url')?.addEventListener('input', (e) => {
      this.settings.llm.baseUrl = (e.target as HTMLInputElement).value;
      this.persist();
    });
    document.getElementById('llm-api-key')?.addEventListener('input', (e) => {
      this.settings.llm.apiKey = (e.target as HTMLInputElement).value;
      this.persist();
    });
    document.getElementById('btn-toggle-llm-key')?.addEventListener('click', () => {
      this.showApiKey = !this.showApiKey;
      this.render();
    });
    document.getElementById('llm-temp')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      this.settings.llm.temperature = val;
      document.getElementById('llm-temp-val')!.textContent = val.toFixed(2);
      this.persist();
    });
    document.getElementById('llm-prompt')?.addEventListener('input', (e) => {
      this.settings.llm.systemPrompt = (e.target as HTMLTextAreaElement).value;
      this.persist();
    });
    document.getElementById('btn-test-llm')?.addEventListener('click', async () => {
      this.llmTestStatus = 'Menguji koneksi LLM...';
      this.render();
      const res = await this.engine.llm.testConnection();
      this.llmTestStatus = res.message;
      this.render();
    });

    // Bind TTS controls
    document.getElementById('tts-mode')?.addEventListener('change', (e) => {
      this.settings.tts.mode = (e.target as HTMLSelectElement).value as AppSettings['tts']['mode'];
      this.persist();
      this.render();
    });
    document.getElementById('tts-voice')?.addEventListener('change', (e) => {
      this.settings.tts.voiceName = (e.target as HTMLSelectElement).value;
      this.settings.tts.profiles.akamsi.voiceName = this.settings.tts.voiceName;
      this.persist();
    });
    this.drawerBodyEl.querySelectorAll<HTMLSelectElement>('.tts-profile-voice').forEach((select) => {
      select.addEventListener('change', () => {
        const character = select.dataset.character as keyof AppSettings['tts']['profiles'];
        this.settings.tts.profiles[character].voiceName = select.value;
        if (character === 'akamsi') this.settings.tts.voiceName = select.value;
        this.persist();
      });
    });
    document.getElementById('btn-tts-preview')?.addEventListener('click', () => {
      void this.engine.tts.speak('Waduh bos! Kalau mancing jangan cuma modal gaya. Wkwkwk!', {
        character: 'akamsi',
        emotion: 'mischievous',
        priority: 'high',
      });
    });

    document.getElementById('btn-tts-preview-viewer')?.addEventListener('click', () => {
      void this.engine.tts.speak('Halo, ini suara pembaca komentar penonton.', {
        character: 'viewer',
        emotion: 'neutral',
        priority: 'high',
        preserveText: true,
      });
    });
    document.getElementById('btn-tts-refresh-voices')?.addEventListener('click', async () => {
      await this.engine.tts.loadAvailableVoices();
      this.render();
    });
    if (voices.length === 0) {
      void this.engine.tts.loadAvailableVoices().then((loaded) => {
        if (loaded.length > 0 && this.activeTab === 'connections') this.render();
      });
    }
    document.getElementById('tts-endpoint')?.addEventListener('input', (e) => {
      this.settings.tts.customEndpoint = (e.target as HTMLInputElement).value;
      this.persist();
    });
    document.getElementById('tts-api-key')?.addEventListener('input', (e) => {
      this.settings.tts.customApiKey = (e.target as HTMLInputElement).value;
      this.persist();
    });
    document.getElementById('btn-toggle-tts-key')?.addEventListener('click', () => {
      this.showTtsKey = !this.showTtsKey;
      this.render();
    });
    document.getElementById('tts-model')?.addEventListener('input', (e) => {
      this.settings.tts.customModel = (e.target as HTMLInputElement).value;
      this.persist();
    });
    document.getElementById('tts-voice-id')?.addEventListener('input', (e) => {
      this.settings.tts.customVoiceId = (e.target as HTMLInputElement).value;
      this.persist();
    });
    document.getElementById('tts-vol')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      this.settings.tts.volume = val;
      document.getElementById('tts-vol-val')!.textContent = `${Math.round(val * 100)}%`;
      this.persist();
    });
    document.getElementById('tts-rate')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      this.settings.tts.rate = val;
      document.getElementById('tts-rate-val')!.textContent = `${val.toFixed(2)}x`;
      this.persist();
    });
    document.getElementById('tts-pitch')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      this.settings.tts.pitch = val;
      document.getElementById('tts-pitch-val')!.textContent = val.toFixed(2);
      this.persist();
    });
  }

  // =========================================================================
  // TAB 3: ATURAN "KEHOKIAN" (LUCK & DROP RATE)
  // =========================================================================
  private renderLuckTab(): void {
    const r = this.settings.luck.rates;
    const sum = Math.round((r.zonk + r.common + r.rare + r.secret) * 10) / 10;

    const rarityMeta: { key: FishRarity; label: string }[] = [
      { key: 'zonk', label: '🥾 Zonk / Sampah' },
      { key: 'common', label: '🐟 Ikan Biasa (Common)' },
      { key: 'rare', label: '🐠 Ikan Langka (Rare)' },
      { key: 'secret', label: '✨ Ikan Secret' },
    ];

    const poolHtml = rarityMeta
      .map(({ key, label }) => {
        const items = this.settings.luck.fishPool[key]
          .map(
            (fish, idx) => `
            <span class="fish-tag">
              <span>${this.esc(fish.emoji)} ${this.esc(fish.name)}</span>
              <button type="button" class="fish-del" data-rarity="${key}" data-idx="${idx}" title="Hapus">×</button>
            </span>
          `
          )
          .join('');
        return `
          <div class="fish-category-box">
            <div class="fish-cat-title">${label}</div>
            <div class="fish-tags">${items}</div>
            <div class="fish-add-row">
              <input type="text" class="fish-add-emoji" data-rarity="${key}" value="🐟" maxlength="4" />
              <input type="text" class="fish-add-name" data-rarity="${key}" placeholder="Tambah nama item..." />
              <button type="button" class="btn btn-mini btn-add-fish" data-rarity="${key}">+ Tambah</button>
            </div>
          </div>
        `;
      })
      .join('');

    const mysteryItemsHtml = this.settings.luck.mysteryPool
      .map((item, idx) => `
        <span class="fish-tag">
          <span>${this.esc(item.emoji)} ${this.esc(item.name)} <small>(${item.rarity})</small></span>
          <button type="button" class="mystery-item-del" data-idx="${idx}" title="Hapus">×</button>
        </span>
      `)
      .join('');

    const trollRulesHtml = this.settings.luck.trollRules
      .map((rule) => {
        const keywordLower = (rule.keywords || '').toLowerCase();
        const selectedGiftPreset = keywordLower.includes('donut') || keywordLower.includes('doughnut')
          ? 'donut'
          : keywordLower.includes('rose')
            ? 'rose'
            : keywordLower.includes('coffee') || keywordLower.includes('kopi')
              ? 'coffee'
              : keywordLower.includes('finger heart')
                ? 'finger_heart'
                : keywordLower.includes('perfume')
                  ? 'perfume'
                  : keywordLower.includes('tiktok')
                    ? 'tiktok'
                    : 'custom';
        return `
          <div class="fish-category-box troll-rule-card">
            <div class="section-head-row">
              <strong>${this.esc(rule.emoji)} ${this.esc(rule.name)}</strong>
              <label class="field">
                <span><input type="checkbox" class="troll-enabled" data-troll-id="${rule.id}" ${rule.enabled ? 'checked' : ''} /> Aktif</span>
              </label>
            </div>
            <p class="field-hint">${this.esc(rule.description)}</p>
            <div class="form-grid">
              <label class="field">
                <span>Pemicu troll</span>
                <select class="troll-trigger-mode" data-troll-id="${rule.id}">
                  <option value="coins" ${rule.triggerMode === 'coins' ? 'selected' : ''}>Jumlah koin — gift apa saja</option>
                  <option value="gift" ${rule.triggerMode === 'gift' ? 'selected' : ''}>Gift tertentu — contoh Donut</option>
                </select>
              </label>
              <label class="field">
                <span>Minimal total koin</span>
                <input type="number" class="troll-min-coins" data-troll-id="${rule.id}" min="1" max="50000" value="${rule.minCoins}" />
              </label>
              <label class="field">
                <span>Pilih gift TikTok</span>
                <select class="troll-gift-preset" data-troll-id="${rule.id}" ${rule.triggerMode === 'gift' ? '' : 'disabled'}>
                  <option value="donut" ${selectedGiftPreset === 'donut' ? 'selected' : ''}>🍩 Donut / Doughnut</option>
                  <option value="rose" ${selectedGiftPreset === 'rose' ? 'selected' : ''}>🌹 Rose</option>
                  <option value="coffee" ${selectedGiftPreset === 'coffee' ? 'selected' : ''}>☕ Coffee</option>
                  <option value="finger_heart" ${selectedGiftPreset === 'finger_heart' ? 'selected' : ''}>🫰 Finger Heart</option>
                  <option value="perfume" ${selectedGiftPreset === 'perfume' ? 'selected' : ''}>🧴 Perfume</option>
                  <option value="tiktok" ${selectedGiftPreset === 'tiktok' ? 'selected' : ''}>🎵 TikTok</option>
                  <option value="custom" ${selectedGiftPreset === 'custom' ? 'selected' : ''}>✏️ Nama gift sendiri</option>
                </select>
              </label>
              <label class="field">
                <span>Nama gift / kata kunci (pisahkan koma)</span>
                <input type="text" class="troll-keywords" data-troll-id="${rule.id}" value="${this.esc(rule.keywords)}" placeholder="Donut, Doughnut..." />
              </label>
            </div>
            <p class="field-hint">Mode jumlah koin: gift apa pun memicu troll saat total koin mencapai angka di atas. Mode gift: pilih Donut, Rose, dan lainnya atau masukkan nama gift sendiri. Keduanya tetap mengikuti minimal koin.</p>
          </div>
        `;
      })
      .join('');

    this.drawerBodyEl.innerHTML = `
      <div class="panel-section">
        <div class="section-head-row">
          <h3>🍀 Probabilitas Hasil Pancingan</h3>
          <span class="total-badge ${Math.abs(sum - 100) < 0.2 ? 'ok' : 'warn'}">Total: ${sum}%</span>
        </div>
        <div class="form-grid">
          <label class="field">
            <span>Zonk (%): <strong id="rate-zonk-val">${r.zonk}%</strong></span>
            <input id="rate-zonk" type="range" min="0" max="90" step="1" value="${r.zonk}" />
          </label>
          <label class="field">
            <span>Ikan Biasa (%): <strong id="rate-common-val">${r.common}%</strong></span>
            <input id="rate-common" type="range" min="0" max="100" step="1" value="${r.common}" />
          </label>
          <label class="field">
            <span>Ikan Langka (%): <strong id="rate-rare-val">${r.rare}%</strong></span>
            <input id="rate-rare" type="range" min="0" max="80" step="1" value="${r.rare}" />
          </label>
          <label class="field">
            <span>Ikan Secret (%): <strong id="rate-secret-val">${r.secret}%</strong></span>
            <input id="rate-secret" type="range" min="0" max="60" step="1" value="${r.secret}" />
          </label>
        </div>
        <div class="btn-row">
          <button id="btn-normalize-rates" class="btn btn-secondary">⚖️ Normalisasi Otomatis ke 100%</button>
        </div>
      </div>

      <div class="panel-section">
        <h3>👑 VIP Gift Luck Boost</h3>
        <div class="form-grid">
          <label class="field">
            <span>Bonus Peluang Langka/Secret (+%): <strong id="vip-boost-val">${this.settings.luck.vipLuckBoostPercent}%</strong></span>
            <input id="vip-boost" type="range" min="0" max="70" step="5" value="${this.settings.luck.vipLuckBoostPercent}" />
          </label>
          <label class="field">
            <span>Ambang Koin VIP Besar</span>
            <input id="vip-threshold" type="number" min="1" max="10000" value="${this.settings.luck.vipBigDiamondThreshold}" />
          </label>
        </div>
      </div>

      <div class="panel-section">
        <div class="section-head-row">
          <h3>🎁 Mystery Fishing</h3>
          <button id="btn-reset-mystery-pool" class="btn btn-mini">Reset Default</button>
        </div>
        <label class="field">
          <span>Peluang benda misterius: <strong id="mystery-chance-val">${this.settings.luck.mysteryChancePercent}%</strong></span>
          <input id="mystery-chance" type="range" min="0" max="50" step="1" value="${this.settings.luck.mysteryChancePercent}" />
        </label>
        <p class="field-hint">Selain ikan dan zonk, penonton kadang mendapatkan peti harta karun, bom laut, botol pesan, kunci emas, atau benda misterius lain.</p>
        <div class="fish-tags">${mysteryItemsHtml}</div>
        <div class="fish-add-row">
          <input type="text" class="mystery-add-emoji" value="🎁" maxlength="4" aria-label="Emoji misteri" />
          <input type="text" class="mystery-add-name" placeholder="Nama benda misterius..." />
          <select class="mystery-add-rarity" aria-label="Kelangkaan benda">
            <option value="common">Common</option>
            <option value="rare" selected>Rare</option>
            <option value="secret">Secret</option>
          </select>
          <button type="button" id="btn-add-mystery" class="btn btn-mini">+ Tambah</button>
        </div>
      </div>

      <div class="panel-section">
        <h3>📐 Posisi &amp; Ukuran Panduan Gift</h3>
        <div class="form-grid">
          <label class="field full-span">
            <span>Posisi atas-bawah: <strong id="gift-panel-top-val">${this.settings.giftPanel.top}px</strong></span>
            <input id="gift-panel-top" type="range" min="0" max="1650" step="10" value="${this.settings.giftPanel.top}" />
          </label>
          <label class="field full-span">
            <span>Posisi kanan-kiri: <strong id="gift-panel-right-val">${this.settings.giftPanel.right}px</strong></span>
            <input id="gift-panel-right" type="range" min="0" max="780" step="5" value="${this.settings.giftPanel.right}" />
          </label>
          <label class="field full-span">
            <span>Ukuran panel: <strong id="gift-panel-scale-val">${this.settings.giftPanel.scale}%</strong></span>
            <input id="gift-panel-scale" type="range" min="50" max="150" step="5" value="${this.settings.giftPanel.scale}" />
          </label>
        </div>
      </div>

      <div class="panel-section">
        <h3>🎭 Aturan Gift Pemicu Troll</h3>
        <p class="field-hint">Atur setiap troll secara terpisah. Total koin dihitung dari nilai gift dikali jumlah streak / pengulangan.</p>
        ${trollRulesHtml}
      </div>

      <div class="panel-section">
        <div class="section-head-row">
          <h3>🐠 Daftar Ikan &amp; Item per Kategori</h3>
          <button id="btn-reset-fish-pool" class="btn btn-mini">Reset Default</button>
        </div>
        ${poolHtml}
      </div>
    `;

    const bindRate = (key: FishRarity, id: string, labelId: string) => {
      document.getElementById(id)?.addEventListener('input', (e) => {
        const v = Number((e.target as HTMLInputElement).value);
        this.settings.luck.rates[key] = v;
        document.getElementById(labelId)!.textContent = `${v}%`;
        this.persist();
        const total =
          this.settings.luck.rates.zonk +
          this.settings.luck.rates.common +
          this.settings.luck.rates.rare +
          this.settings.luck.rates.secret;
        const badge = this.drawerBodyEl.querySelector('.total-badge');
        if (badge) {
          badge.textContent = `Total: ${Math.round(total * 10) / 10}%`;
          badge.className = `total-badge ${Math.abs(total - 100) < 0.2 ? 'ok' : 'warn'}`;
        }
      });
    };

    bindRate('zonk', 'rate-zonk', 'rate-zonk-val');
    bindRate('common', 'rate-common', 'rate-common-val');
    bindRate('rare', 'rate-rare', 'rate-rare-val');
    bindRate('secret', 'rate-secret', 'rate-secret-val');

    document.getElementById('btn-normalize-rates')?.addEventListener('click', () => {
      this.settings.luck.rates = normalizeRates(this.settings.luck.rates);
      this.persist();
      this.render();
    });

    document.getElementById('vip-boost')?.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.luck.vipLuckBoostPercent = v;
      document.getElementById('vip-boost-val')!.textContent = `${v}%`;
      this.persist();
    });

    document.getElementById('vip-threshold')?.addEventListener('input', (e) => {
      this.settings.luck.vipBigDiamondThreshold = Math.max(1, Number((e.target as HTMLInputElement).value) || 50);
      this.persist();
    });

    const bindGiftPanelSlider = (
      inputId: string,
      labelId: string,
      setting: 'top' | 'right' | 'scale',
      suffix: string
    ): void => {
      document.getElementById(inputId)?.addEventListener('input', (event) => {
        const value = Number((event.target as HTMLInputElement).value);
        this.settings.giftPanel[setting] = value;
        document.getElementById(labelId)!.textContent = `${value}${suffix}`;
        this.persist();
      });
    };

    bindGiftPanelSlider('gift-panel-top', 'gift-panel-top-val', 'top', 'px');
    bindGiftPanelSlider('gift-panel-right', 'gift-panel-right-val', 'right', 'px');
    bindGiftPanelSlider('gift-panel-scale', 'gift-panel-scale-val', 'scale', '%');

    this.drawerBodyEl.querySelectorAll<HTMLInputElement>('.troll-enabled').forEach((input) => {
      input.addEventListener('change', () => {
        const rule = this.settings.luck.trollRules.find((item) => item.id === input.dataset.trollId);
        if (!rule) return;
        rule.enabled = input.checked;
        this.persist();
      });
    });

    this.drawerBodyEl.querySelectorAll<HTMLInputElement>('.troll-min-coins').forEach((input) => {
      input.addEventListener('change', () => {
        const rule = this.settings.luck.trollRules.find((item) => item.id === input.dataset.trollId);
        if (!rule) return;
        rule.minCoins = Math.min(50000, Math.max(1, Math.floor(Number(input.value) || 1)));
        input.value = String(rule.minCoins);
        if (rule.id === 'wave') this.settings.luck.waveTrollDiamondThreshold = rule.minCoins;
        if (rule.id === 'tornado') this.settings.luck.tornadoDiamondThreshold = rule.minCoins;
        this.persist();
      });
    });

    this.drawerBodyEl.querySelectorAll<HTMLSelectElement>('.troll-trigger-mode').forEach((select) => {
      select.addEventListener('change', () => {
        const rule = this.settings.luck.trollRules.find((item) => item.id === select.dataset.trollId);
        if (!rule) return;
        rule.triggerMode = select.value === 'gift' ? 'gift' : 'coins';
        const preset = this.drawerBodyEl.querySelector<HTMLSelectElement>(`.troll-gift-preset[data-troll-id="${rule.id}"]`);
        if (preset) preset.disabled = rule.triggerMode !== 'gift';
        this.persist();
      });
    });

    this.drawerBodyEl.querySelectorAll<HTMLSelectElement>('.troll-gift-preset').forEach((select) => {
      select.addEventListener('change', () => {
        const rule = this.settings.luck.trollRules.find((item) => item.id === select.dataset.trollId);
        if (!rule || select.value === 'custom') return;
        const giftKeywords: Record<string, string> = {
          donut: 'Donut, Doughnut',
          rose: 'Rose',
          coffee: 'Coffee',
          finger_heart: 'Finger Heart',
          perfume: 'Perfume',
          tiktok: 'TikTok',
        };
        rule.keywords = giftKeywords[select.value] || rule.keywords;
        const input = this.drawerBodyEl.querySelector<HTMLInputElement>(`.troll-keywords[data-troll-id="${rule.id}"]`);
        if (input) input.value = rule.keywords;
        this.persist();
      });
    });

    this.drawerBodyEl.querySelectorAll<HTMLInputElement>('.troll-keywords').forEach((input) => {
      input.addEventListener('change', () => {
        const rule = this.settings.luck.trollRules.find((item) => item.id === input.dataset.trollId);
        if (!rule) return;
        rule.keywords = input.value.trim();
        const preset = this.drawerBodyEl.querySelector<HTMLSelectElement>(`.troll-gift-preset[data-troll-id="${rule.id}"]`);
        if (preset && !/^(donut|doughnut|rose|coffee|kopi|finger heart|perfume|tiktok)$/i.test(rule.keywords)) {
          preset.value = 'custom';
        }
        this.persist();
      });
    });

    document.getElementById('mystery-chance')?.addEventListener('input', (event) => {
      const value = Math.min(50, Math.max(0, Number((event.target as HTMLInputElement).value) || 0));
      this.settings.luck.mysteryChancePercent = value;
      document.getElementById('mystery-chance-val')!.textContent = `${value}%`;
      this.persist();
    });

    document.getElementById('btn-add-mystery')?.addEventListener('click', () => {
      const nameInput = this.drawerBodyEl.querySelector<HTMLInputElement>('.mystery-add-name');
      const emojiInput = this.drawerBodyEl.querySelector<HTMLInputElement>('.mystery-add-emoji');
      const rarityInput = this.drawerBodyEl.querySelector<HTMLSelectElement>('.mystery-add-rarity');
      const name = nameInput?.value.trim();
      if (!name) return;
      const rarity = (rarityInput?.value || 'rare') as FishRarity;
      const color = rarity === 'secret' ? '#a855f7' : rarity === 'rare' ? '#f59e0b' : '#38bdf8';
      const item: FishItem = {
        id: `mystery_custom_${Date.now()}`,
        name,
        emoji: emojiInput?.value.trim() || '🎁',
        rarity,
        color,
        kind: 'mystery',
      };
      this.settings.luck.mysteryPool.push(item);
      this.persist();
      this.render();
    });

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('.mystery-item-del').forEach((button) => {
      button.addEventListener('click', () => {
        const index = Number(button.dataset.idx);
        if (this.settings.luck.mysteryPool.length > 1) {
          this.settings.luck.mysteryPool.splice(index, 1);
          this.persist();
          this.render();
        }
      });
    });

    document.getElementById('btn-reset-mystery-pool')?.addEventListener('click', () => {
      this.settings.luck.mysteryPool = structuredClone(DEFAULT_MYSTERY_POOL);
      this.persist();
      this.render();
    });

    document.getElementById('btn-reset-fish-pool')?.addEventListener('click', () => {
      this.settings.luck.fishPool = structuredClone(DEFAULT_FISH_POOL);
      this.persist();
      this.render();
    });

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('.fish-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rarity = btn.dataset.rarity as FishRarity;
        const idx = Number(btn.dataset.idx);
        if (this.settings.luck.fishPool[rarity].length > 1) {
          this.settings.luck.fishPool[rarity].splice(idx, 1);
          this.persist();
          this.render();
        }
      });
    });

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('.btn-add-fish').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rarity = btn.dataset.rarity as FishRarity;
        const nameInput = this.drawerBodyEl.querySelector<HTMLInputElement>(
          `.fish-add-name[data-rarity="${rarity}"]`
        );
        const emojiInput = this.drawerBodyEl.querySelector<HTMLInputElement>(
          `.fish-add-emoji[data-rarity="${rarity}"]`
        );
        const name = nameInput?.value.trim();
        if (!name) return;
        const emoji = emojiInput?.value.trim() || '🐟';
        const defaultColor =
          rarity === 'secret' ? '#a855f7' : rarity === 'rare' ? '#f59e0b' : rarity === 'zonk' ? '#94a3b8' : '#38bdf8';

        this.settings.luck.fishPool[rarity].push({
          id: `${rarity}_${Date.now()}`,
          name,
          emoji,
          rarity,
          color: defaultColor,
        });
        this.persist();
        this.render();
      });
    });
  }

  // =========================================================================
  // TAB 4: ATURAN "KEABSURDAN", GAYA JAWABAN & RITME GAME
  // =========================================================================
  private renderAbsurdityTab(): void {
    const levelCards = ([1, 2, 3, 4] as AbsurdityLevel[])
      .map((lvl) => {
        const info = ABSURDITY_PRESETS[lvl];
        const active = this.settings.rhythm.absurdityLevel === lvl;
        return `
          <button type="button" class="absurd-card ${active ? 'active' : ''}" data-level="${lvl}">
            <strong>${info.label}</strong>
            <span>${info.description}</span>
          </button>
        `;
      })
      .join('');

    this.drawerBodyEl.innerHTML = `
      <div class="panel-section">
        <h3>🎭 Tingkat Keabsurdan &amp; Gaya Bahasa Akamsi</h3>
        <div class="absurd-grid">${levelCards}</div>
      </div>

      <div class="panel-section">
        <h3>⏱️ Pengaturan Ritme &amp; Timer</h3>
        <div class="form-grid">
          <label class="field full-span">
            <span>Batas Waktu Diam / AFK: <strong id="afk-val">${this.settings.rhythm.afkTimeoutSec} detik</strong></span>
            <input id="rhythm-afk" type="range" min="5" max="60" step="1" value="${this.settings.rhythm.afkTimeoutSec}" />
          </label>
          <label class="field full-span">
            <span>Kecepatan Animasi Game: <strong id="speed-val">${this.settings.rhythm.animationSpeed.toFixed(1)}x</strong></span>
            <input id="rhythm-speed" type="range" min="0.5" max="2.0" step="0.1" value="${this.settings.rhythm.animationSpeed}" />
          </label>
          <label class="field full-span">
            <span>Peluang Tolakan Hiu untuk Komen Aneh: <strong id="shark-chance-val">${this.settings.rhythm.sharkRejectionChance}%</strong></span>
            <input id="rhythm-shark-chance" type="range" min="0" max="100" step="5" value="${this.settings.rhythm.sharkRejectionChance}" />
          </label>
        </div>
      </div>

      <div class="panel-section">
        <h3>🔢 Jumlah Awal Counter Live</h3>
        <div class="form-grid">
          <label class="field">
            <span>Offset Antre Awal</span>
            <input id="init-queue" type="number" min="0" max="9999" value="${this.settings.rhythm.initialQueueOffset}" />
          </label>
          <label class="field">
            <span>Jumlah Naik Perahu Awal</span>
            <input id="init-boat" type="number" min="0" max="99999" value="${this.settings.rhythm.initialBoatCount}" />
          </label>
        </div>
        <div class="btn-row">
          <button id="btn-apply-counters" class="btn btn-primary">Terapkan Counter</button>
        </div>
      </div>

      <div class="panel-section">
        <h3>💾 Backup &amp; Restore Pengaturan</h3>
        <div class="btn-row">
          <button id="btn-export-json" class="btn btn-secondary">📤 Export Pengaturan (JSON)</button>
          <label class="btn btn-secondary file-btn">
            📥 Import Pengaturan (JSON)
            <input id="input-import-json" type="file" accept="application/json,.json" hidden />
          </label>
          <button id="btn-reset-defaults" class="btn btn-danger">↺ Reset Default</button>
        </div>
      </div>
    `;

    this.drawerBodyEl.querySelectorAll<HTMLButtonElement>('.absurd-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.settings.rhythm.absurdityLevel = Number(card.dataset.level) as AbsurdityLevel;
        this.persist();
        this.render();
      });
    });

    document.getElementById('rhythm-afk')?.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.rhythm.afkTimeoutSec = v;
      document.getElementById('afk-val')!.textContent = `${v} detik`;
      this.persist();
    });

    document.getElementById('rhythm-speed')?.addEventListener('input', (e) => {
      const v = parseFloat((e.target as HTMLInputElement).value);
      this.settings.rhythm.animationSpeed = v;
      document.getElementById('speed-val')!.textContent = `${v.toFixed(1)}x`;
      this.persist();
    });

    document.getElementById('rhythm-shark-chance')?.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      this.settings.rhythm.sharkRejectionChance = v;
      document.getElementById('shark-chance-val')!.textContent = `${v}%`;
      this.persist();
    });

    document.getElementById('btn-apply-counters')?.addEventListener('click', () => {
      const q = Number((document.getElementById('init-queue') as HTMLInputElement).value) || 0;
      const b = Number((document.getElementById('init-boat') as HTMLInputElement).value) || 0;
      this.settings.rhythm.initialQueueOffset = Math.max(0, q);
      this.settings.rhythm.initialBoatCount = Math.max(0, b);
      this.engine.setInitialCounters(q, b);
      this.persist();
    });

    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(this.settings, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mancing-malam-config.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('input-import-json')?.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          const def = createDefaultSettings();
          this.settings = {
            giftPanel: { ...def.giftPanel, ...(parsed.giftPanel || {}) },
            llm: { ...def.llm, ...(parsed.llm || {}) },
            tts: {
              ...def.tts,
              ...(parsed.tts || {}),
              profiles: {
                akamsi: { ...def.tts.profiles.akamsi, ...(parsed.tts?.profiles?.akamsi || {}) },
                announcer: { ...def.tts.profiles.announcer, ...(parsed.tts?.profiles?.announcer || {}) },
                pak_tua: { ...def.tts.profiles.pak_tua, ...(parsed.tts?.profiles?.pak_tua || {}) },
                bocil: { ...def.tts.profiles.bocil, ...(parsed.tts?.profiles?.bocil || {}) },
                viewer: { ...def.tts.profiles.viewer, ...(parsed.tts?.profiles?.viewer || {}) },
              },
            },
            ws: { ...def.ws, ...(parsed.ws || {}) },
            luck: {
              ...def.luck,
              ...(parsed.luck || {}),
              rates: { ...def.luck.rates, ...(parsed.luck?.rates || {}) },
              trollRules: Array.isArray(parsed.luck?.trollRules) && parsed.luck.trollRules.length
                ? def.luck.trollRules.map((defaultRule) => {
                    const savedRule = parsed.luck.trollRules.find((rule: { id: string }) => rule.id === defaultRule.id);
                    if (!savedRule) return defaultRule;
                    const merged = { ...defaultRule, ...savedRule };
                    if (Number(savedRule.minCoins) === LEGACY_DEFAULT_TROLL_MIN_COINS[defaultRule.id]) {
                      merged.minCoins = defaultRule.minCoins;
                    }
                    return merged;
                  })
                : def.luck.trollRules,
              fishPool: {
                zonk: this.mergeImportedFishPool(parsed.luck?.fishPool?.zonk, def.luck.fishPool.zonk, 'zonk'),
                common: this.mergeImportedFishPool(parsed.luck?.fishPool?.common, def.luck.fishPool.common, 'common'),
                rare: this.mergeImportedFishPool(parsed.luck?.fishPool?.rare, def.luck.fishPool.rare, 'rare'),
                secret: this.mergeImportedFishPool(parsed.luck?.fishPool?.secret, def.luck.fishPool.secret, 'secret'),
              },
              mysteryChancePercent: Math.min(50, Math.max(0, Number(parsed.luck?.mysteryChancePercent ?? def.luck.mysteryChancePercent))),
              mysteryPool: this.mergeImportedMysteryPool(parsed.luck?.mysteryPool, def.luck.mysteryPool),
            },
            rhythm: { ...def.rhythm, ...(parsed.rhythm || {}) },
          };
          this.persist();
          this.render();
        } catch {
          alert('File JSON pengaturan tidak valid.');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('btn-reset-defaults')?.addEventListener('click', () => {
      this.settings = createDefaultSettings();
      this.persist();
      this.render();
    });
  }

  // =========================================================================
  // TAB 5: TUTORIAL & PANDUAN PENGGUNAAN
  // =========================================================================
  private renderTutorialTab(): void {
    this.drawerBodyEl.innerHTML = `
      <div class="panel-section">
        <h3>📖 Panduan Cepat Penggunaan MANCING MALAM</h3>

        <div class="tutorial-step">
          <strong>1. Coba Semua Fitur dengan 1 Klik (Play Demo)</strong>
          <p>Klik tombol <span class="tutorial-kbd">🎬 Demo</span> di pojok kiri atas (atau di tab Simulator) untuk melihat demonstrasi otomatis seluruh fitur: Antrean penonton, mancing + naik perahu, tolakan komen aneh dimakan Hiu, Gift Kopi VIP, Ikan Secret, dan Tornado Sultan!</p>
        </div>

        <div class="tutorial-step">
          <strong>2. Fitur Tolakan &amp; Chaos Gift Troll</strong>
          <ul>
            <li><strong>🦈 Tolakan Dimakan Hiu:</strong> Jika komentar penonton terlalu aneh, ngawur, atau ditolak AI (<code>gate_open: false</code>), Akamsi akan melempar penonton ke laut dan Hiu Raksasa akan menyantapnya! Atur sensitivitasnya di tab <strong>🎭 Absurd</strong>.</li>
            <li><strong>☄️🌊⚡🛸🦈🌪️ Enam troll utama:</strong> Hujan Meteor, Ombak Tsunami, Petir Zeus, Penculikan UFO, Pesta Hiu, dan Tornado Sultan.</li>
            <li><strong>🧬🤡🪤🧟 Empat troll komedi:</strong> Mutasi Penonton, Akamsi Kena Prank, Jebakan Dermaga, dan Invasi Ikan Zombie.</li>
            <li><strong>Pilih cara memicu troll:</strong> Di tab <strong>🍀 Keberuntungan</strong>, pilih <strong>Jumlah koin</strong> agar gift apa pun bisa memicu troll, atau <strong>Gift tertentu</strong> lalu pilih Donut, Rose, Coffee, Finger Heart, Perfume, TikTok, atau masukkan nama gift sendiri.</li>
            <li><strong>Minimal koin:</strong> Setiap troll punya ambang koin yang dapat diatur. Mode gift tertentu juga wajib memenuhi angka minimal tersebut. Gift streak dihitung dari koin per gift dikali jumlah pengulangan.</li>
            <li><strong>🎁 Mystery Fishing:</strong> Selain ikan dan zonk, kail punya peluang menemukan peti harta karun, bom laut, botol pesan, kunci emas, dan benda misterius. Peluang dan daftar bendanya bisa diubah di tab Keberuntungan.</li>
            <li><strong>VIP Cut:</strong> Gift yang tidak memenuhi aturan troll tetap membuat pengirim maju ke depan antrean.</li>
          </ul>
        </div>

        <div class="tutorial-step">
          <strong>3. Cara Pasang di OBS Studio / TikTok Live Studio</strong>
          <ul>
            <li>Tambahkan <strong>Browser Source</strong> dengan ukuran <strong>1080 × 1920</strong> dan arahkan ke URL aplikasi (misal <code>http://localhost:5173/</code>).</li>
            <li>Tekan tombol <span class="tutorial-kbd">S</span> untuk buka/tutup Pengaturan.</li>
            <li>Tekan tombol <span class="tutorial-kbd">H</span> (atau klik ikon mata di pojok kiri atas) untuk menyembunyikan seluruh tombol kontrol agar layar 100% bersih saat live. Klik ganda pojok kiri atas atau tekan <span class="tutorial-kbd">H</span> lagi untuk memunculkan kembali.</li>
          </ul>
        </div>

        <div class="tutorial-step">
          <strong>4. Menghubungkan Chat &amp; Gift TikTok Live (WebSocket)</strong>
          <ul>
            <li>Jalankan TikFinity Desktop di komputer yang sama, selesaikan setup dan hubungkan akun TikTok LIVE. MANCING MALAM menerima event langsung dari Event API TikFinity di <code>ws://localhost:21213/</code> (format event/data), jadi tidak perlu server bridge tambahan.</li>
            <li>Buka tab <strong>🔌 API &amp; Live</strong>, pastikan URL <code>ws://localhost:21213/</code>, lalu klik <strong>Connect</strong>. Indikator WebSocket berubah <strong>Hijau</strong> saat terhubung.</li>
          </ul>
        </div>

        <div class="tutorial-step">
          <strong>5. Mengaktifkan AI LLM &amp; Suara Indonesia (TTS)</strong>
          <ul>
            <li>Buka tab <strong>🔌 API &amp; Live</strong> → pilih preset AI (Gemini, OpenAI, Groq, DeepSeek, Ollama) dan isi API Key. Jika kosong, game tetap berjalan cerdas memakai <strong>Smart Local Fallback</strong>.</li>
            <li>Untuk suara, <strong>Browser Web Speech API</strong> gratis langsung berjalan tanpa API key (prioritas suara <code>id-ID</code>), atau pakai Custom TTS API (ElevenLabs / OpenAI TTS).</li>
          </ul>
        </div>
      </div>
    `;
  }

  private mergeImportedFishPool(saved: unknown, defaults: FishItem[], rarity: FishRarity): FishItem[] {
    const valid = Array.isArray(saved)
      ? (saved as FishItem[]).filter((item) => item && item.rarity === rarity && typeof item.id === 'string')
      : [];
    const savedIds = new Set(valid.map((item) => item.id));
    return [...valid, ...defaults.filter((item) => !savedIds.has(item.id))];
  }

  private mergeImportedMysteryPool(saved: unknown, defaults: FishItem[]): FishItem[] {
    if (!Array.isArray(saved)) return defaults;
    const valid = (saved as FishItem[]).filter(
      (item) => item && item.kind === 'mystery' && typeof item.id === 'string'
    );
    return valid.length > 0 ? valid : defaults;
  }

  private esc(val: string): string {
    return val
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
