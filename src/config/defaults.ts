import {
  AbsurdityLevel,
  AppSettings,
  DropRates,
  FishItem,
  FishRarity,
  LLMProviderPreset,
  SecretStats,
  TrollRule,
  TrollType,
} from '../types';

export const SETTINGS_STORAGE_KEY = 'mancing_malam_settings_v1';
export const STATS_STORAGE_KEY = 'mancing_malam_stats_v1';

export const PROVIDER_PRESETS: Record<
  LLMProviderPreset,
  { label: string; baseUrl: string; defaultModel: string }
> = {
  gemini: {
    label: 'Google Gemini API',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.0-flash',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
  },
  groq: {
    label: 'Groq (OpenAI-Compatible)',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
  },
  deepseek: {
    label: 'DeepSeek (OpenAI-Compatible)',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.0-flash-001',
  },
  ollama: {
    label: 'Ollama (Lokal)',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
  },
  custom: {
    label: 'Custom Endpoint',
    baseUrl: '',
    defaultModel: 'custom-model',
  },
};

export const ABSURDITY_PRESETS: Record<
  AbsurdityLevel,
  { label: string; shortLabel: string; description: string; promptDirective: string }
> = {
  1: {
    label: '1. Ramah & Sopan',
    shortLabel: 'Ramah & Sopan',
    description: 'Hangat, bersahabat, menyemangati penonton di dermaga.',
    promptDirective:
      'Gunakan bahasa Indonesia yang ramah, hangat, sopan, dan suportif seperti penjaga dermaga yang baik hati.',
  },
  2: {
    label: '2. Santai Tongkrongan',
    shortLabel: 'Santai Tongkrongan',
    description: 'Asik ala warkop malam, pakai "bos", "bro", "cuy", santai.',
    promptDirective:
      'Gunakan gaya bahasa santai anak tongkrongan warkop malam (panggil bos/bro/bang), akrab, kocak ringan, dan natural.',
  },
  3: {
    label: '3. Tengil & Roasting Halus',
    shortLabel: 'Tengil & Roasting',
    description: 'Sengak jenaka, suka nyindir komentar penonton dengan lucu.',
    promptDirective:
      'Jadilah Akamsi tengil yang suka roasting halus tapi tetap menghibur, sarkas ringan, dan komentarnya nyelekit lucu.',
  },
  4: {
    label: '4. Receh, Absurd & Nyeleneh',
    shortLabel: 'Absurd & Nyeleneh',
    description: 'Komedi di luar nalar, jokes bapak-bapak, plot twist konyol.',
    promptDirective:
      'Jadilah Akamsi super absurd, receh, nyeleneh, penuh logika di luar nalar dan candaan tak terduga tapi tetap singkat & padat.',
  },
};

export const DEFAULT_SYSTEM_PROMPT = `Kamu adalah "Akamsi", penjaga gerbang dermaga di game live TikTok "MANCING MALAM".
Tugasmu menanggapi penonton yang antre di depan palang gerbang sebelum mereka masuk ke spot "MANCING DI SINI".
Aturan keras:
1. Balas HANYA dalam format JSON valid (tanpa markdown fence, tanpa teks tambahan).
2. "speech_bubble" maksimal 12-15 kata agar pas di balon ucapan layar vertikal.
3. "tts_voice_line" harus terdengar seperti orang Indonesia sedang berbicara spontan: gunakan tanda baca, jeda, interjeksi, dan tawa tertulis seperti "hahaha" bila cocok. Variasikan intonasi lewat susunan kalimat, jangan hanya membaca teks secara datar. Jangan menulis tag SSML atau tag audio dalam tanda kurung siku.
4. Jika komentar penonton terlalu aneh, ngawur, spam huruf acak, atau nyebelin, kamu BOLEH MENOLAK dengan "gate_open": false dan "event_type": "reject_shark" agar dia dilempar dan dimakan hiu!
5. Jangan ubah "fishing_result" jika sudah ditentukan oleh sistem di prompt.
6. Gunakan skema JSON:
{
  "event_type": "queue_ask | comment_reply | afk_skip | gift_vip | gift_chaos | reject_shark | fish_result",
  "target_user": "@username",
  "speech_bubble": "Teks singkat maks 12-15 kata",
  "tts_voice_line": "Teks natural untuk suara AI",
  "banner_notification": "Teks banner atas (kosongkan jika tidak perlu)",
  "gate_open": true,
  "fishing_result": {
    "status": "zonk | common | rare | secret",
    "item_name": "Nama Ikan / Item"
  }
}`;

export const DEFAULT_FISH_POOL: Record<FishRarity, FishItem[]> = {
  zonk: [
    { id: 'zonk_sandal', name: 'Sandal Jepit Putus', emoji: '🩴', rarity: 'zonk', color: '#94a3b8' },
    { id: 'zonk_kaleng', name: 'Kaleng Karatan', emoji: '🥫', rarity: 'zonk', color: '#78716c' },
    { id: 'zonk_rumput', name: 'Rumput Laut Kusut', emoji: '🌿', rarity: 'zonk', color: '#4d7c0f' },
    { id: 'zonk_galon', name: 'Tutup Galon Misterius', emoji: '🔵', rarity: 'zonk', color: '#38bdf8' },
    { id: 'zonk_sendok', name: 'Sendok Bengkok', emoji: '🥄', rarity: 'zonk', color: '#cbd5e1' },
    { id: 'zonk_botol', name: 'Botol Kecap Kosong', emoji: '🍶', rarity: 'zonk', color: '#a16207' },
    { id: 'zonk_ban', name: 'Ban Dalam Bocor', emoji: '🛞', rarity: 'zonk', color: '#64748b' },
    { id: 'zonk_kaus', name: 'Kaus Kaki Sebelah', emoji: '🧦', rarity: 'zonk', color: '#a1a1aa' },
    { id: 'zonk_spons', name: 'Spons Cuci Piring', emoji: '🧽', rarity: 'zonk', color: '#facc15' },
    { id: 'zonk_remote', name: 'Remote TV Tanpa Baterai', emoji: '📺', rarity: 'zonk', color: '#475569' },
    { id: 'zonk_cd', name: 'CD Lagu Bajakan', emoji: '💿', rarity: 'zonk', color: '#94a3b8' },
    { id: 'zonk_batu', name: 'Batu Kali Premium', emoji: '🪨', rarity: 'zonk', color: '#78716c' },
  ],
  common: [
    { id: 'common_kuwe', name: 'Kuwe Gerong', emoji: '🐟', rarity: 'common', color: '#60a5fa' },
    { id: 'common_lele', name: 'Lele Laut', emoji: '🐟', rarity: 'common', color: '#64748b' },
    { id: 'common_mujair', name: 'Mujair Malam', emoji: '🐠', rarity: 'common', color: '#34d399' },
    { id: 'common_tongkol', name: 'Tongkol Balap', emoji: '🐟', rarity: 'common', color: '#38bdf8' },
    { id: 'common_kembung', name: 'Ikan Kembung', emoji: '🐟', rarity: 'common', color: '#93c5fd' },
    { id: 'common_bandeng', name: 'Bandeng Tambak', emoji: '🐟', rarity: 'common', color: '#7dd3fc' },
    { id: 'common_bawal', name: 'Bawal Putih', emoji: '🐠', rarity: 'common', color: '#a5b4fc' },
    { id: 'common_selar', name: 'Selar Kuning', emoji: '🐟', rarity: 'common', color: '#fbbf24' },
    { id: 'common_belanak', name: 'Belanak Lincah', emoji: '🐟', rarity: 'common', color: '#86efac' },
    { id: 'common_baronang', name: 'Baronang Karang', emoji: '🐠', rarity: 'common', color: '#4ade80' },
    { id: 'common_ekorkuning', name: 'Ekor Kuning', emoji: '🐟', rarity: 'common', color: '#fde047' },
    { id: 'common_kakapputih', name: 'Kakap Putih', emoji: '🐠', rarity: 'common', color: '#c4b5fd' },
  ],
  rare: [
    { id: 'rare_tuna', name: 'Tuna Sirip Biru', emoji: '🐋', rarity: 'rare', color: '#2563eb' },
    { id: 'rare_manta', name: 'Pari Manta', emoji: '🦈', rarity: 'rare', color: '#818cf8' },
    { id: 'rare_kakap', name: 'Kakap Merah Sultan', emoji: '🐠', rarity: 'rare', color: '#ef4444' },
    { id: 'rare_barakuda', name: 'Barakuda Kilat', emoji: '🐟', rarity: 'rare', color: '#f59e0b' },
    { id: 'rare_marlin', name: 'Marlin Biru', emoji: '🐟', rarity: 'rare', color: '#0ea5e9' },
    { id: 'rare_swordfish', name: 'Ikan Todak', emoji: '🗡️', rarity: 'rare', color: '#38bdf8' },
    { id: 'rare_giant_trevally', name: 'Kuwe Gerong Raksasa', emoji: '🐟', rarity: 'rare', color: '#14b8a6' },
    { id: 'rare_lobster', name: 'Lobster Batu', emoji: '🦞', rarity: 'rare', color: '#f97316' },
    { id: 'rare_napoleon', name: 'Napoleon Wrasse', emoji: '🐠', rarity: 'rare', color: '#a78bfa' },
    { id: 'rare_kakapmacan', name: 'Kakap Macan', emoji: '🐠', rarity: 'rare', color: '#fb7185' },
  ],
  secret: [
    { id: 'secret_hiu', name: 'Hiu Hantu', emoji: '🦈', rarity: 'secret', color: '#94a3b8' },
    { id: 'secret_gurita', name: 'Gurita Pink', emoji: '🐙', rarity: 'secret', color: '#f472b6' },
    { id: 'secret_naga', name: 'Naga Laut', emoji: '🐉', rarity: 'secret', color: '#22c55e' },
    { id: 'secret_leviathan', name: 'Leviathan Penjaga Laut', emoji: '🐲', rarity: 'secret', color: '#8b5cf6' },
    { id: 'secret_coelacanth', name: 'Ikan Purba Coelacanth', emoji: '🦴', rarity: 'secret', color: '#0f766e' },
    { id: 'secret_angler', name: 'Anglerfish Abyss', emoji: '🐡', rarity: 'secret', color: '#f59e0b' },
    { id: 'secret_kraken', name: 'Kraken Bermata Tiga', emoji: '🐙', rarity: 'secret', color: '#7c3aed' },
    { id: 'secret_ikanemas', name: 'Ikan Emas Penunggu Laut', emoji: '✨', rarity: 'secret', color: '#eab308' },
  ],
};

export const DEFAULT_MYSTERY_POOL: FishItem[] = [
  { id: 'mystery_treasure', name: 'Peti Harta Karun Misterius', emoji: '🧰', rarity: 'rare', color: '#f59e0b', kind: 'mystery' },
  { id: 'mystery_bomb', name: 'Bom Laut Berdetak', emoji: '💣', rarity: 'common', color: '#64748b', kind: 'mystery' },
  { id: 'mystery_message', name: 'Botol Pesan dari Masa Depan', emoji: '🍾', rarity: 'common', color: '#38bdf8', kind: 'mystery' },
  { id: 'mystery_golden_key', name: 'Kunci Emas Dasar Laut', emoji: '🗝️', rarity: 'rare', color: '#eab308', kind: 'mystery' },
  { id: 'mystery_rubber_duck', name: 'Bebek Karet Sultan', emoji: '🦆', rarity: 'common', color: '#facc15', kind: 'mystery' },
  { id: 'mystery_cursed_doll', name: 'Boneka Kutukan Nelayan', emoji: '🪆', rarity: 'rare', color: '#a855f7', kind: 'mystery' },
  { id: 'mystery_golden_crown', name: 'Mahkota Raja Laut', emoji: '👑', rarity: 'secret', color: '#fbbf24', kind: 'mystery' },
  { id: 'mystery_alien_egg', name: 'Telur Alien Menetas', emoji: '🛸', rarity: 'secret', color: '#4ade80', kind: 'mystery' },
  { id: 'mystery_ancient_map', name: 'Peta Harta Karun Kuno', emoji: '🗺️', rarity: 'rare', color: '#a16207', kind: 'mystery' },
  { id: 'mystery_coconut', name: 'Kelapa Berisi Air Laut', emoji: '🥥', rarity: 'common', color: '#a16207', kind: 'mystery' },
];

export const DEFAULT_TROLL_RULES: TrollRule[] = [
  {
    id: 'meteor',
    name: 'Hujan Meteor Dermaga',
    emoji: '☄️',
    description: 'Meteor jatuh dari langit meledak & mengguncang antrean!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 10,
    keywords: 'meteor, api, fire, bintang',
  },
  {
    id: 'wave',
    name: 'Ombak Tsunami Troll',
    emoji: '🌊',
    description: 'Gelombang air menyapu dermaga dan bikin penonton terpental!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 50,
    keywords: 'ombak, tsunami, paus, whale, air',
  },
  {
    id: 'lightning',
    name: 'Petir Zeus Nyambar',
    emoji: '⚡',
    description: 'Petir menyambar penonton acak di antrean hingga terpental!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 80,
    keywords: 'petir, zeus, thunder, listrik',
  },
  {
    id: 'ufo',
    name: 'Penculikan UFO Alien',
    emoji: '🛸',
    description: 'Piring terbang UFO menculik 1–3 penonton dari antrean!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 120,
    keywords: 'ufo, alien, roket, rocket, galaxy',
  },
  {
    id: 'shark_frenzy',
    name: 'Pesta Hiu Lapar',
    emoji: '🦈',
    description: 'Kawanan hiu melompat menyantap 1–3 penonton di antrean!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 500,
    keywords: 'hiu, shark, megalodon',
  },
  {
    id: 'tornado',
    name: 'Tornado Sapu Bersih',
    emoji: '🌪️',
    description: 'Tornado raksasa menerbangkan SEMUA antrean ke laut!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 1000,
    keywords: 'tornado, badai, singa, lion, universe',
  },
  {
    id: 'mutation',
    name: 'Kutukan Mutasi Penonton',
    emoji: '🧬',
    description: 'Penonton berubah bentuk, membesar, mengecil, dan berputar seperti karakter bug!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 200,
    keywords: 'mutation, mutate, mutasi, alien',
  },
  {
    id: 'akamsi_prank',
    name: 'Akamsi Kena Prank',
    emoji: '🤡',
    description: 'Akamsi salah tingkah, oleng, dan pura-pura pingsan di dermaga!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 30,
    keywords: 'prank, clown, badut, akamsi',
  },
  {
    id: 'dock_trap',
    name: 'Jebakan Peti Dermaga',
    emoji: '🪤',
    description: 'Peti jebakan jatuh di sekitar penonton dan membuat mereka terpental!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 100,
    keywords: 'trap, jebakan, peti, box',
  },
  {
    id: 'zombie_fish',
    name: 'Invasi Ikan Zombie',
    emoji: '🧟',
    description: 'Ikan zombie raksasa menerobos dermaga dan mengejar antrean!',
    enabled: true,
    triggerMode: 'coins',
    minCoins: 140,
    keywords: 'zombie, undead, ikan zombie, monster',
  },
];

// Values from the previous bundled defaults. Existing custom thresholds are preserved;
// untouched defaults are migrated to the updated public gift tiers.
export const LEGACY_DEFAULT_TROLL_MIN_COINS: Record<TrollType, number> = {
  meteor: 25,
  wave: 50,
  lightning: 80,
  ufo: 120,
  shark_frenzy: 160,
  tornado: 250,
  mutation: 180,
  akamsi_prank: 30,
  dock_trap: 100,
  zombie_fish: 140,
};

export function matchTrollRule(
  giftName: string,
  coins: number,
  settings: AppSettings
): TrollRule | undefined {
  const lowerGift = giftName.trim().toLowerCase();
  const rules = (settings.luck.trollRules || DEFAULT_TROLL_RULES)
    .filter((rule) => {
      if (!rule.enabled || coins < Math.max(1, Number(rule.minCoins) || 1)) return false;
      if (rule.triggerMode !== 'gift') return true;

      const giftKeys = (rule.keywords || '')
        .split(/[;,\n]+/)
        .map((key) => key.trim().toLowerCase())
        .filter(Boolean);

      return giftKeys.some((key) => lowerGift.includes(key) || key.includes(lowerGift));
    })
    .sort((a, b) => {
      // A matching named gift takes priority over a generic coin-threshold rule.
      if (a.triggerMode !== b.triggerMode) {
        return a.triggerMode === 'gift' ? -1 : 1;
      }
      return b.minCoins - a.minCoins;
    });

  return rules[0];
}

export function createDefaultSettings(): AppSettings {
  return {
    giftPanel: {
      top: 520,
      right: 26,
      scale: 100,
    },
    llm: {
      preset: 'gemini',
      baseUrl: PROVIDER_PRESETS.gemini.baseUrl,
      apiKey: '',
      model: PROVIDER_PRESETS.gemini.defaultModel,
      temperature: 0.9,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
    },
    tts: {
      mode: 'browser',
      voiceName: '',
      rate: 1.08,
      pitch: 1.0,
      volume: 1.0,
      profiles: {
        akamsi: { voiceName: '', rate: 1.0, pitch: 1.08 },
        announcer: { voiceName: '', rate: 1.02, pitch: 0.96 },
        pak_tua: { voiceName: '', rate: 0.90, pitch: 0.82 },
        bocil: { voiceName: '', rate: 1.12, pitch: 1.28 },
        viewer: { voiceName: '', rate: 1.0, pitch: 1.0 },
      },
      customEndpoint: '',
      customApiKey: '',
      customModel: 'tts-1',
      customVoiceId: 'alloy',
    },
    ws: {
      url: 'ws://localhost:21213/',
      autoConnect: false,
    },
    luck: {
      rates: {
        zonk: 20,
        common: 55,
        rare: 19,
        secret: 6,
      },
      vipLuckBoostPercent: 25,
      vipBigDiamondThreshold: 50,
      waveTrollDiamondThreshold: 50,
      tornadoDiamondThreshold: 200,
      trollRules: structuredClone(DEFAULT_TROLL_RULES),
      fishPool: structuredClone(DEFAULT_FISH_POOL),
      mysteryChancePercent: 12,
      mysteryPool: structuredClone(DEFAULT_MYSTERY_POOL),
    },
    rhythm: {
      absurdityLevel: 2,
      afkTimeoutSec: 15,
      animationSpeed: 1.0,
      sharkRejectionChance: 22,
      initialQueueOffset: 0,
      initialBoatCount: 0,
    },
  };
}

export function createDefaultStats(): SecretStats {
  return {
    total: 0,
    byItem: {
      'Hiu Hantu': { name: 'Hiu Hantu', emoji: '🦈', count: 0 },
      'Gurita Pink': { name: 'Gurita Pink', emoji: '🐙', count: 0 },
      'Naga Laut': { name: 'Naga Laut', emoji: '🐉', count: 0 },
    },
  };
}

function mergeFishPool(
  rarity: FishRarity,
  savedItems: unknown,
  defaultItems: FishItem[]
): FishItem[] {
  if (!Array.isArray(savedItems) || savedItems.length === 0) {
    return defaultItems;
  }

  const validSaved = savedItems.filter(
    (item): item is FishItem =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as FishItem).id === 'string' &&
      typeof (item as FishItem).name === 'string' &&
      (item as FishItem).rarity === rarity
  );
  const savedIds = new Set(validSaved.map((item) => item.id));
  // Keep the user's saved/custom fish and append newly added defaults on upgrade.
  return [
    ...validSaved,
    ...defaultItems.filter((item) => !savedIds.has(item.id)),
  ];
}

function mergeMysteryPool(savedItems: unknown, defaultItems: FishItem[]): FishItem[] {
  if (!Array.isArray(savedItems)) return defaultItems;
  const validSaved = savedItems.filter(
    (item): item is FishItem =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as FishItem).id === 'string' &&
      typeof (item as FishItem).name === 'string' &&
      (item as FishItem).kind === 'mystery'
  );
  return validSaved.length > 0 ? validSaved : defaultItems;
}

export function loadSettings(): AppSettings {
  const def = createDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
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
          ? def.luck.trollRules.map((defRule) => {
              const saved = parsed.luck.trollRules.find((r: TrollRule) => r.id === defRule.id);
              if (!saved) return defRule;
              const merged = { ...defRule, ...saved };
              if (Number(saved.minCoins) === LEGACY_DEFAULT_TROLL_MIN_COINS[defRule.id]) {
                merged.minCoins = defRule.minCoins;
              }
              return merged;
            })
          : def.luck.trollRules,
        fishPool: {
          zonk: mergeFishPool('zonk', parsed.luck?.fishPool?.zonk, def.luck.fishPool.zonk),
          common: mergeFishPool('common', parsed.luck?.fishPool?.common, def.luck.fishPool.common),
          rare: mergeFishPool('rare', parsed.luck?.fishPool?.rare, def.luck.fishPool.rare),
          secret: mergeFishPool('secret', parsed.luck?.fishPool?.secret, def.luck.fishPool.secret),
        },
        mysteryChancePercent: Math.min(50, Math.max(0, Number(parsed.luck?.mysteryChancePercent ?? def.luck.mysteryChancePercent))),
        mysteryPool: mergeMysteryPool(parsed.luck?.mysteryPool, def.luck.mysteryPool),
      },
      rhythm: { ...def.rhythm, ...(parsed.rhythm || {}) },
    };
  } catch {
    return def;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadStats(): SecretStats {
  const def = createDefaultStats();
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      total: typeof parsed.total === 'number' ? parsed.total : 0,
      byItem: parsed.byItem && typeof parsed.byItem === 'object' ? parsed.byItem : def.byItem,
    };
  } catch {
    return def;
  }
}

export function saveStats(stats: SecretStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export function normalizeRates(rates: DropRates): DropRates {
  const z = Math.max(0, Number(rates.zonk) || 0);
  const c = Math.max(0, Number(rates.common) || 0);
  const r = Math.max(0, Number(rates.rare) || 0);
  const s = Math.max(0, Number(rates.secret) || 0);
  const sum = z + c + r + s;
  if (sum <= 0) {
    return { zonk: 20, common: 55, rare: 19, secret: 6 };
  }
  const scale = 100 / sum;
  const nz = Math.round(z * scale * 10) / 10;
  const nc = Math.round(c * scale * 10) / 10;
  const nr = Math.round(r * scale * 10) / 10;
  const ns = Math.max(0, Math.round((100 - nz - nc - nr) * 10) / 10);
  return { zonk: nz, common: nc, rare: nr, secret: ns };
}

export function rollFishingResult(
  settings: AppSettings,
  hasBigVipBoost: boolean,
  hasSmallVipBoost = false
): FishItem {
  const mysteryPool = settings.luck.mysteryPool || DEFAULT_MYSTERY_POOL;
  const mysteryChance = Math.min(50, Math.max(0, Number(settings.luck.mysteryChancePercent) || 0));
  if (mysteryPool.length > 0 && Math.random() * 100 < mysteryChance) {
    return mysteryPool[Math.floor(Math.random() * mysteryPool.length)];
  }

  const base = normalizeRates(settings.luck.rates);
  let { zonk, common, rare, secret } = base;

  if (hasBigVipBoost || hasSmallVipBoost) {
    const boostFactor = hasBigVipBoost
      ? settings.luck.vipLuckBoostPercent
      : Math.round(settings.luck.vipLuckBoostPercent * 0.45);

    const takeFromZonk = Math.min(zonk, boostFactor * 0.55);
    const takeFromCommon = Math.min(common, boostFactor - takeFromZonk);
    const totalShift = takeFromZonk + takeFromCommon;

    zonk -= takeFromZonk;
    common -= takeFromCommon;
    rare += totalShift * 0.65;
    secret += totalShift * 0.35;
  }

  const total = zonk + common + rare + secret;
  const roll = Math.random() * total;

  let rarity: FishRarity = 'common';
  if (roll < zonk) {
    rarity = 'zonk';
  } else if (roll < zonk + common) {
    rarity = 'common';
  } else if (roll < zonk + common + rare) {
    rarity = 'rare';
  } else {
    rarity = 'secret';
  }

  const pool = settings.luck.fishPool[rarity];
  if (!pool || pool.length === 0) {
    return DEFAULT_FISH_POOL[rarity][0];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}
