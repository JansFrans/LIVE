import './control.css';
import { loadSettings, saveSettings, PROVIDER_PRESETS } from './config/defaults';
import { AppSettings, TrollType } from './types';

const CHANNEL_NAME = 'mancing-malam-control';
const events = new EventSource('/__mancing/control-events');

let settings: AppSettings = loadSettings();
let receivedGameSettings = false;
let gameOnline = false;
let lastGameSeen = 0;

const get = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const input = (id: string): HTMLInputElement => get<HTMLInputElement>(id);
const select = (id: string): HTMLSelectElement => get<HTMLSelectElement>(id);
const text = (id: string, value: string): void => {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
};

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char] || char);
}

function send(type: string, payload: Record<string, unknown> = {}): void {
  void fetch('/__mancing/control-command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, payload }),
  }).then((response) => {
    if (!response.ok) throw new Error('Server Control Center tidak merespons.');
  }).catch((error) => {
    gameOnline = false;
    updateGameStatus();
    text('save-status', error instanceof Error ? error.message : 'Gagal mengirim perintah ke game.');
  });
}

function saveAndApply(): void {
  saveSettings(settings);
  send('settings:update', { settings });
  text('save-status', gameOnline
    ? '✓ Pengaturan disimpan dan dikirim ke game LIVE.'
    : '✓ Pengaturan disimpan lokal. Akan diterapkan saat game terhubung.');
}

function updateGameStatus(payload?: Record<string, unknown>): void {
  const phase = String(payload?.phase || 'Menunggu game…');
  const queue = Number(payload?.queueCount ?? 0);
  const wsStatus = String(payload?.wsStatus || 'disconnected');
  const demo = Boolean(payload?.demoRunning);

  text('phase-value', phase);
  text('queue-value', String(Number.isFinite(queue) ? queue : '—'));
  text('ws-value', wsStatus.toUpperCase());
  text('demo-value', demo ? 'AKTIF' : 'Tidak aktif');

  const status = get('game-status');
  status.classList.toggle('status-online', gameOnline);
  status.classList.toggle('status-offline', !gameOnline);
  status.innerHTML = gameOnline ? '<i></i> GAME TERHUBUNG' : '<i></i> GAME OFFLINE';

  text(
    'connection-hint',
    gameOnline
      ? 'Control Center terhubung. Semua perubahan dan simulasi dijalankan pada instance game LIVE.'
      : 'Belum menemukan game. Pastikan halaman game LIVE Studio memakai localtest.me:5173 dan Control Center juga dibuka dari hostname yang sama.'
  );
}

function setValue(id: string, value: string | number | boolean): void {
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
  if (!el) return;
  if (el.type === 'checkbox' && el instanceof HTMLInputElement) {
    el.checked = Boolean(value);
  } else {
    el.value = String(value);
  }
}

function setLabel(id: string, value: string): void {
  text(id, value);
}

function renderTrollRules(): void {
  const host = get('troll-rules');
  host.innerHTML = settings.luck.trollRules.map((rule) => `
    <div class="troll-card">
      <div class="troll-title">
        <strong>${escapeHtml(rule.emoji)} ${escapeHtml(rule.name)}</strong>
        <label><input type="checkbox" data-troll-enabled="${rule.id}" ${rule.enabled ? 'checked' : ''}/> Aktif</label>
      </div>
      <p class="troll-desc">${escapeHtml(rule.description)}</p>
      <div class="troll-fields">
        <label class="field">
          <span>Minimal koin</span>
          <input type="number" min="1" max="50000" value="${rule.minCoins}" data-troll-coins="${rule.id}" />
        </label>
        <label class="field">
          <span>Mode pemicu</span>
          <select data-troll-mode="${rule.id}">
            <option value="coins" ${rule.triggerMode === 'coins' ? 'selected' : ''}>Semua gift</option>
            <option value="gift" ${rule.triggerMode === 'gift' ? 'selected' : ''}>Gift tertentu</option>
          </select>
        </label>
        <label class="field full">
          <span>Nama gift / kata kunci</span>
          <input type="text" value="${escapeHtml(rule.keywords)}" data-troll-keywords="${rule.id}" />
        </label>
      </div>
    </div>
  `).join('');

  host.querySelectorAll<HTMLInputElement>('[data-troll-enabled]').forEach((el) => {
    el.addEventListener('change', () => {
      const rule = settings.luck.trollRules.find((item) => item.id === el.dataset.trollEnabled);
      if (!rule) return;
      rule.enabled = el.checked;
      saveAndApply();
    });
  });
  host.querySelectorAll<HTMLInputElement>('[data-troll-coins]').forEach((el) => {
    el.addEventListener('change', () => {
      const rule = settings.luck.trollRules.find((item) => item.id === el.dataset.trollCoins);
      if (!rule) return;
      rule.minCoins = Math.max(1, Math.min(50000, Math.floor(Number(el.value) || 1)));
      el.value = String(rule.minCoins);
      saveAndApply();
    });
  });
  host.querySelectorAll<HTMLSelectElement>('[data-troll-mode]').forEach((el) => {
    el.addEventListener('change', () => {
      const rule = settings.luck.trollRules.find((item) => item.id === el.dataset.trollMode);
      if (!rule) return;
      rule.triggerMode = el.value === 'gift' ? 'gift' : 'coins';
      saveAndApply();
    });
  });
  host.querySelectorAll<HTMLInputElement>('[data-troll-keywords]').forEach((el) => {
    el.addEventListener('change', () => {
      const rule = settings.luck.trollRules.find((item) => item.id === el.dataset.trollKeywords);
      if (!rule) return;
      rule.keywords = el.value.trim();
      saveAndApply();
    });
  });
}

function renderSettings(): void {
  setValue('ws-url', settings.ws.url);
  setValue('ws-auto', settings.ws.autoConnect);

  setValue('llm-preset', settings.llm.preset);
  setValue('llm-model', settings.llm.model);
  setValue('llm-base-url', settings.llm.baseUrl);
  setValue('llm-api-key', settings.llm.apiKey);
  setValue('llm-temp', settings.llm.temperature);
  setValue('llm-prompt', settings.llm.systemPrompt);
  setLabel('llm-temp-label', settings.llm.temperature.toFixed(2));

  setValue('tts-mode', settings.tts.mode);
  setValue('tts-endpoint', settings.tts.customEndpoint);
  setValue('tts-api-key', settings.tts.customApiKey);
  setValue('tts-model', settings.tts.customModel);
  setValue('tts-voice-id', settings.tts.customVoiceId);
  setValue('tts-vol', settings.tts.volume);
  setValue('tts-rate', settings.tts.rate);
  setValue('tts-pitch', settings.tts.pitch);
  setLabel('tts-vol-label', Math.round(settings.tts.volume * 100) + '%');
  setLabel('tts-rate-label', settings.tts.rate.toFixed(2) + 'x');
  setLabel('tts-pitch-label', settings.tts.pitch.toFixed(2));

  setValue('absurdity', settings.rhythm.absurdityLevel);
  setValue('afk-time', settings.rhythm.afkTimeoutSec);
  setValue('animation-speed', settings.rhythm.animationSpeed);
  setValue('shark-chance', settings.rhythm.sharkRejectionChance);
  setValue('initial-queue', settings.rhythm.initialQueueOffset);
  setValue('initial-boats', settings.rhythm.initialBoatCount);
  setLabel('afk-label', settings.rhythm.afkTimeoutSec + ' detik');
  setLabel('speed-label', settings.rhythm.animationSpeed.toFixed(1) + 'x');
  setLabel('shark-label', settings.rhythm.sharkRejectionChance + '%');

  setValue('gift-top', settings.giftPanel.top);
  setValue('gift-right', settings.giftPanel.right);
  setValue('gift-scale', settings.giftPanel.scale);
  setLabel('gift-top-label', settings.giftPanel.top + ' px');
  setLabel('gift-right-label', settings.giftPanel.right + ' px');
  setLabel('gift-scale-label', settings.giftPanel.scale + '%');

  setValue('rate-zonk', settings.luck.rates.zonk);
  setValue('rate-common', settings.luck.rates.common);
  setValue('rate-rare', settings.luck.rates.rare);
  setValue('rate-secret', settings.luck.rates.secret);
  setLabel('zonk-label', settings.luck.rates.zonk + '%');
  setLabel('common-label', settings.luck.rates.common + '%');
  setLabel('rare-label', settings.luck.rates.rare + '%');
  setLabel('secret-label', settings.luck.rates.secret + '%');
  setValue('vip-boost', settings.luck.vipLuckBoostPercent);
  setLabel('vip-boost-label', settings.luck.vipLuckBoostPercent + '%');
  setValue('vip-threshold', settings.luck.vipBigDiamondThreshold);
  setValue('mystery-chance', settings.luck.mysteryChancePercent);
  setLabel('mystery-label', settings.luck.mysteryChancePercent + '%');

  renderTrollRules();
}

function bindValue(
  id: string,
  eventName: string,
  update: (value: string, element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => void,
  after?: () => void
): void {
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
  if (!el) return;
  el.addEventListener(eventName, () => {
    update(el.value, el);
    after?.();
    saveAndApply();
  });
}

function bindRange(
  id: string,
  labelId: string,
  suffix: string,
  update: (value: number) => void,
  decimals = 0
): void {
  bindValue(id, 'input', (raw) => {
    const value = Number(raw);
    update(value);
    setLabel(labelId, value.toFixed(decimals) + suffix);
  });
}

function bindSettings(): void {
  bindValue('ws-url', 'change', (v) => { settings.ws.url = v.trim(); });
  get<HTMLInputElement>('ws-auto').addEventListener('change', (event) => {
    settings.ws.autoConnect = (event.target as HTMLInputElement).checked;
    saveAndApply();
  });

  bindValue('llm-preset', 'change', (v) => {
    const preset = v as keyof typeof PROVIDER_PRESETS;
    settings.llm.preset = preset;
    settings.llm.baseUrl = PROVIDER_PRESETS[preset].baseUrl;
    settings.llm.model = PROVIDER_PRESETS[preset].defaultModel;
    setValue('llm-base-url', settings.llm.baseUrl);
    setValue('llm-model', settings.llm.model);
  });
  bindValue('llm-model', 'change', (v) => { settings.llm.model = v.trim(); });
  bindValue('llm-base-url', 'change', (v) => { settings.llm.baseUrl = v.trim(); });
  bindValue('llm-api-key', 'change', (v) => { settings.llm.apiKey = v.trim(); });
  bindRange('llm-temp', 'llm-temp-label', '', (v) => { settings.llm.temperature = v; }, 2);
  bindValue('llm-prompt', 'change', (v) => { settings.llm.systemPrompt = v; });

  bindValue('tts-mode', 'change', (v) => { settings.tts.mode = v as AppSettings['tts']['mode']; });
  bindValue('tts-endpoint', 'change', (v) => { settings.tts.customEndpoint = v.trim(); });
  bindValue('tts-api-key', 'change', (v) => { settings.tts.customApiKey = v.trim(); });
  bindValue('tts-model', 'change', (v) => { settings.tts.customModel = v.trim(); });
  bindValue('tts-voice-id', 'change', (v) => { settings.tts.customVoiceId = v.trim(); });
  bindRange('tts-vol', 'tts-vol-label', '%', (v) => { settings.tts.volume = v; }, 0);
  bindRange('tts-rate', 'tts-rate-label', 'x', (v) => { settings.tts.rate = v; }, 2);
  bindRange('tts-pitch', 'tts-pitch-label', '', (v) => { settings.tts.pitch = v; }, 2);

  bindValue('absurdity', 'change', (v) => { settings.rhythm.absurdityLevel = Number(v) as AppSettings['rhythm']['absurdityLevel']; });
  bindRange('afk-time', 'afk-label', ' detik', (v) => { settings.rhythm.afkTimeoutSec = v; });
  bindRange('animation-speed', 'speed-label', 'x', (v) => { settings.rhythm.animationSpeed = v; }, 1);
  bindRange('shark-chance', 'shark-label', '%', (v) => { settings.rhythm.sharkRejectionChance = v; });

  bindRange('gift-top', 'gift-top-label', ' px', (v) => { settings.giftPanel.top = v; });
  bindRange('gift-right', 'gift-right-label', ' px', (v) => { settings.giftPanel.right = v; });
  bindRange('gift-scale', 'gift-scale-label', '%', (v) => { settings.giftPanel.scale = v; });

  bindRange('rate-zonk', 'zonk-label', '%', (v) => { settings.luck.rates.zonk = v; });
  bindRange('rate-common', 'common-label', '%', (v) => { settings.luck.rates.common = v; });
  bindRange('rate-rare', 'rare-label', '%', (v) => { settings.luck.rates.rare = v; });
  bindRange('rate-secret', 'secret-label', '%', (v) => { settings.luck.rates.secret = v; });
  bindRange('vip-boost', 'vip-boost-label', '%', (v) => { settings.luck.vipLuckBoostPercent = v; });
  bindValue('vip-threshold', 'change', (v) => { settings.luck.vipBigDiamondThreshold = Math.max(1, Number(v) || 1); });
  bindRange('mystery-chance', 'mystery-label', '%', (v) => { settings.luck.mysteryChancePercent = v; });
}

function bindActions(): void {
  get('ws-connect').addEventListener('click', () => send('ws:connect', { url: settings.ws.url }));
  get('ws-disconnect').addEventListener('click', () => send('ws:disconnect'));

  get('llm-test').addEventListener('click', () => {
    text('llm-result', 'Menguji koneksi dari game LIVE…');
    send('llm:test');
  });
  get('tts-test').addEventListener('click', () => send('tts:test'));

  get('save-counters').addEventListener('click', () => {
    settings.rhythm.initialQueueOffset = Math.max(0, Number(input('initial-queue').value) || 0);
    settings.rhythm.initialBoatCount = Math.max(0, Number(input('initial-boats').value) || 0);
    saveAndApply();
    send('simulation:counters', {
      queue: settings.rhythm.initialQueueOffset,
      boats: settings.rhythm.initialBoatCount,
    });
  });

  get('add-dummy').addEventListener('click', () => {
    send('simulation:add-dummy', { count: Math.max(1, Math.min(40, Number(input('dummy-count').value) || 5)) });
  });
  get('send-chat').addEventListener('click', () => {
    send('simulation:send-chat', {
      username: input('sim-username').value.trim() || 'control_tester',
      comment: input('sim-comment').value.trim(),
    });
  });
  get('test-troll').addEventListener('click', () => {
    send('simulation:test-troll', {
      kind: select('test-troll-kind').value as TrollType,
      username: input('sim-username').value.trim() || 'control_tester',
    });
  });
  get('test-mystery').addEventListener('click', () => {
    send('simulation:test-mystery', { username: input('sim-username').value.trim() || 'mystery_hunter' });
  });
  get('test-shark').addEventListener('click', () => {
    send('simulation:test-shark', {
      username: input('sim-username').value.trim() || 'bocil_aneh',
      comment: input('sim-comment').value.trim() || 'asdfghjkl alien kesurupan lele!',
    });
  });
  get('skip-afk').addEventListener('click', () => send('simulation:skip-afk'));
  get('demo-start').addEventListener('click', () => send('simulation:start-demo'));
  get('demo-stop').addEventListener('click', () => send('simulation:stop-demo'));
  get('reset-game').addEventListener('click', () => {
    if (window.confirm('Reset antrean dan counter pada game LIVE?')) send('simulation:reset');
  });
}

events.onmessage = (event: MessageEvent<string>) => {
  let message: { type?: string; payload?: Record<string, unknown> };
  try {
    message = JSON.parse(event.data);
  } catch {
    return;
  }
  if (!message || typeof message.type !== 'string') return;

  if (message.type === 'game:state') {
    const payload = message.payload || {};
    gameOnline = true;
    lastGameSeen = Date.now();

    if (!receivedGameSettings && payload.settings && typeof payload.settings === 'object') {
      settings = payload.settings as AppSettings;
      receivedGameSettings = true;
      saveSettings(settings);
      renderSettings();
    }

    updateGameStatus(payload);
    return;
  }

  if (message.type === 'game:llm-test-result') {
    const payload = message.payload || {};
    text('llm-result', String(payload.message || (payload.ok ? 'Berhasil.' : 'Gagal.')));
    return;
  }

  if (message.type === 'game:action-result') {
    const payload = message.payload || {};
    text('save-status', String(payload.message || 'Aksi diterima.'));
  }
};

bindSettings();
bindActions();
renderSettings();
const helloTimer = window.setInterval(() => {
  if (!gameOnline || Date.now() - lastGameSeen > 3500) {
    gameOnline = false;
    updateGameStatus();
  }
}, 1500);

window.addEventListener('pagehide', () => {
  window.clearInterval(helloTimer);
  events.close();
}, { once: true });

updateGameStatus();
