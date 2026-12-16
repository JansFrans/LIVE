export type GamePhase =
  | 'IDLE_WAITING'
  | 'GATE_QUESTION'
  | 'COMMENT_REACTION'
  | 'AFK_AUTO_PROCEED'
  | 'GIFT_VIP_HANDLER'
  | 'GIFT_CHAOS_TORNADO'
  | 'REJECT_SHARK_ATTACK'
  | 'FISHING_SEQUENCE';

export type FishRarity = 'zonk' | 'common' | 'rare' | 'secret';

export type LLMProviderPreset = 'gemini' | 'openai' | 'groq' | 'deepseek' | 'ollama' | 'openrouter' | 'custom';

export type TTSMode = 'browser' | 'custom_api';

export type TTSCharacterId = 'akamsi' | 'announcer' | 'pak_tua' | 'bocil' | 'viewer';
export type TTSEmotion =
  | 'neutral'
  | 'friendly'
  | 'mischievous'
  | 'shocked'
  | 'excited'
  | 'dramatic'
  | 'sleepy'
  | 'dry';

export type TTSPriority = 'low' | 'normal' | 'high' | 'critical';

export interface TTSCharacterProfile {
  // Empty voiceName lets the app choose an available Indonesian voice automatically.
  voiceName: string;
  // Multipliers applied to the global rate and pitch controls.
  rate: number;
  pitch: number;
}

export interface TTSSpeakOptions {
  character?: TTSCharacterId;
  emotion?: TTSEmotion;
  priority?: TTSPriority;
  maxQueueAgeMs?: number;
  // Keep spoken text identical to the text shown in the UI.
  preserveText?: boolean;
}

export type AbsurdityLevel = 1 | 2 | 3 | 4;

export type WSStatus = 'disconnected' | 'connecting' | 'connected';

export interface FishItem {
  id: string;
  name: string;
  emoji: string;
  rarity: FishRarity;
  color: string;
  kind?: 'fish' | 'mystery';
}

export interface DropRates {
  zonk: number;
  common: number;
  rare: number;
  secret: number;
}

export interface SecretStats {
  total: number;
  byItem: Record<string, { name: string; emoji: string; count: number }>;
}

export interface LLMSettings {
  preset: LLMProviderPreset;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  systemPrompt: string;
}

export interface TTSSettings {
  mode: TTSMode;
  // Legacy/global voice selection is kept for backward compatibility and Akamsi.
  voiceName: string;
  rate: number;
  pitch: number;
  volume: number;
  profiles: Record<TTSCharacterId, TTSCharacterProfile>;
  customEndpoint: string;
  customApiKey: string;
  customModel: string;
  customVoiceId: string;
}

export interface WebSocketSettings {
  url: string;
  autoConnect: boolean;
}

export type TrollType = 'meteor' | 'wave' | 'lightning' | 'ufo' | 'shark_frenzy' | 'tornado' | 'mutation' | 'akamsi_prank' | 'dock_trap' | 'zombie_fish';

export interface TrollRule {
  id: TrollType;
  name: string;
  emoji: string;
  description: string;
  enabled: boolean;
  triggerMode: 'coins' | 'gift';
  minCoins: number;
  keywords: string;
}

export interface LuckSettings {
  rates: DropRates;
  vipLuckBoostPercent: number;
  vipBigDiamondThreshold: number;
  waveTrollDiamondThreshold: number;
  tornadoDiamondThreshold: number;
  trollRules: TrollRule[];
  fishPool: Record<FishRarity, FishItem[]>;
  mysteryChancePercent: number;
  mysteryPool: FishItem[];
}

export interface RhythmSettings {
  absurdityLevel: AbsurdityLevel;
  afkTimeoutSec: number;
  animationSpeed: number;
  sharkRejectionChance: number;
  initialQueueOffset: number;
  initialBoatCount: number;
}

export interface GiftPanelSettings {
  top: number;
  right: number;
  scale: number;
}

export interface AppSettings {
  giftPanel: GiftPanelSettings;
  llm: LLMSettings;
  tts: TTSSettings;
  ws: WebSocketSettings;
  luck: LuckSettings;
  rhythm: RhythmSettings;
}

export interface LLMResponse {
  event_type: 'queue_ask' | 'comment_reply' | 'afk_skip' | 'gift_vip' | 'gift_chaos' | 'reject_shark' | 'fish_result';
  target_user: string;
  speech_bubble: string;
  tts_voice_line: string;
  banner_notification: string;
  gate_open: boolean;
  fishing_result: {
    status: FishRarity;
    item_name: string;
  };
}

export interface ViewerProfile {
  id: string;
  username: string;
  nickname: string;
  avatarUrl?: string;
  comment?: string;
  isVip?: boolean;
  isBigVip?: boolean;
  isDummy?: boolean;
  chaosKind?: TrollType;
  giftName?: string;
  diamondValue?: number;
  joinedAt: number;
}

export interface IncomingChatEvent {
  type: 'chat';
  username: string;
  nickname?: string;
  comment: string;
  avatarUrl?: string;
}

export interface IncomingGiftEvent {
  type: 'gift';
  username: string;
  nickname?: string;
  giftName: string;
  repeatCount?: number;
  diamondValue?: number;
  avatarUrl?: string;
}

export interface IncomingLikeEvent {
  type: 'like';
  username: string;
  likeCount?: number;
  avatarUrl?: string;
}

export type IncomingLiveEvent = IncomingChatEvent | IncomingGiftEvent | IncomingLikeEvent;

export interface PendingEvent {
  kind: 'chat' | 'gift' | 'like';
  username: string;
  nickname: string;
  comment?: string;
  giftName?: string;
  repeatCount?: number;
  diamondValue?: number;
  avatarUrl?: string;
  receivedAt: number;
}
