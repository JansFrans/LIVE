import {
  createDefaultStats,
  matchTrollRule,
  rollFishingResult,
  saveStats,
} from '../config/defaults';
import { LLMConnector } from '../connectors/llm';
import { TTSConnector } from '../connectors/tts';
import { MancingScene } from '../scene/MancingScene';
import {
  AppSettings,
  FishItem,
  FishRarity,
  GamePhase,
  IncomingLiveEvent,
  SecretStats,
  ViewerProfile,
  TTSSpeakOptions,
  TrollType,
} from '../types';
import { HudController } from '../ui/HudController';

export class GameEngine {
  private settings: AppSettings;
  private scene: MancingScene;
  private hud: HudController;
  public llm: LLMConnector;
  public tts: TTSConnector;

  private phase: GamePhase = 'IDLE_WAITING';
  private playerQueue: ViewerProfile[] = [];
  private boatCount: number;
  private secretStats: SecretStats;
  private activeFishingId: string | undefined;

  private isProcessingLoop = false;
  private currentTurnUserId: string | null = null;
  private currentTurnResolve: ((action: 'comment' | 'vip_interrupt' | 'skip') => void) | null = null;
  private pendingCommentForFront: string | null = null;
  private lastIdleChatterAt = 0;
  private idCounter = 1;

  private demoRunning = false;
  private demoAbortToken = 0;
  private recentDummyComments: string[] = [];
  private forcedRarityQueue: FishRarity[] = [];
  private forcedMysteryViewerIds: string[] = [];

  private onStateChange?: (phase: GamePhase) => void;
  private onDemoChange?: (running: boolean, label?: string) => void;

  constructor(
    settings: AppSettings,
    initialStats: SecretStats,
    scene: MancingScene,
    hud: HudController,
    onStateChange?: (phase: GamePhase) => void,
    onDemoChange?: (running: boolean, label?: string) => void
  ) {
    this.settings = settings;
    this.secretStats = initialStats;
    this.boatCount = settings.rhythm.initialBoatCount || 0;
    this.scene = scene;
    this.hud = hud;
    this.hud.updateGiftTierPanel(this.settings.luck.trollRules);
    this.hud.updateGiftTierPanelLayout(this.settings.giftPanel);
    this.onStateChange = onStateChange;
    this.onDemoChange = onDemoChange;

    this.llm = new LLMConnector(() => this.settings);
    this.tts = new TTSConnector(
      () => this.settings,
      (speaking, character) => this.scene.akamsi.setTalking(speaking && character !== 'viewer')
    );

    this.refreshHud();
    this.startIdleHeartbeat();
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getControlState(): {
    settings: AppSettings;
    phase: GamePhase;
    queueCount: number;
    demoRunning: boolean;
  } {
    return {
      settings: this.settings,
      phase: this.phase,
      queueCount: this.playerQueue.length,
      demoRunning: this.demoRunning,
    };
  }

  public updateSettings(next: AppSettings): void {
    this.settings = next;
    this.hud.updateGiftTierPanel(next.luck.trollRules);
    this.hud.updateGiftTierPanelLayout(next.giftPanel);
    this.scene.setAnimationSpeed(next.rhythm.animationSpeed);
    this.refreshHud();
  }

  public setInitialCounters(queueOffset: number, boatCount: number): void {
    this.settings.rhythm.initialQueueOffset = Math.max(0, queueOffset);
    this.boatCount = Math.max(0, boatCount);
    this.refreshHud();
  }

  public isDemoRunning(): boolean {
    return this.demoRunning;
  }

  public stopDemo(): void {
    if (!this.demoRunning) return;
    this.demoRunning = false;
    this.demoAbortToken += 1;
    this.forcedRarityQueue = [];
    this.forcedMysteryViewerIds = [];
    this.onDemoChange?.(false);
  }

  public async startDemo(): Promise<void> {
    if (this.demoRunning) {
      this.stopDemo();
      return;
    }

    this.resetAll();
    this.demoRunning = true;
    const token = ++this.demoAbortToken;
    const alive = () => this.demoRunning && this.demoAbortToken === token;
    const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

    try {
      // Step 1: Populate queue & demonstrate normal fishing + boat departure
      this.onDemoChange?.(true, '1/5: Antrean & Mancing Normal');
      this.addDummyViewers(4);
      await sleep(700);
      if (!alive()) return;

      const front1 = this.playerQueue[0];
      if (front1) {
        this.forcedRarityQueue.push('common');
        this.handleLiveEvent({
          type: 'chat',
          username: front1.username,
          comment: 'Bismillah dapet ikan gede malam ini!',
        });
      }

      // Wait until first player finishes fishing & boards boat
      await this.waitUntilIdleOrNextTurn(token, 18000);
      if (!alive()) return;

      // Step 2: Demonstrate Weird Comment Rejection -> Yeet to Giant Shark!
      this.onDemoChange?.(true, '2/5: Tolakan Komen Aneh (Dimakan Hiu!)');
      await sleep(600);
      if (!alive()) return;
      this.triggerSharkRejectionTest(this.playerQueue[0]?.username || 'troll_aneh', 'asdfghjkl alien kesurupan lele!');

      await this.waitUntilIdleOrNextTurn(token, 12000);
      if (!alive()) return;

      // Step 3: Demonstrate VIP Coffee Cut + Secret Fish Catch!
      this.onDemoChange?.(true, '3/5: Gift Kopi VIP + Ikan Secret!');
      this.forcedRarityQueue.push('secret');
      this.handleLiveEvent({
        type: 'gift',
        username: 'biyyuwtrrr0',
        giftName: 'Coffee',
        diamondValue: 10,
      });

      await this.waitUntilIdleOrNextTurn(token, 18000);
      if (!alive()) return;

      // Step 4: Populate big queue & unleash TORNADO CHAOS GIFT!
      this.onDemoChange?.(true, '4/5: Gift Tornado Sultan (Semua Terpental!)');
      this.addDummyViewers(6);
      await sleep(900);
      if (!alive()) return;

      this.triggerTrollGiftTest('tornado', 'sultan_tornado');

      await this.waitUntilQueueEmpty(token, 20000);
      if (!alive()) return;

      this.onDemoChange?.(true, '5/5: Demo Selesai!');
      this.hud.showSpeechBubble('Semua fitur sudah didemokan! Sekarang giliranmu live bosku!', 4500);
      await sleep(2500);
    } finally {
      if (this.demoAbortToken === token) {
        this.demoRunning = false;
        this.onDemoChange?.(false);
      }
    }
  }

  private async waitUntilIdleOrNextTurn(token: number, timeoutMs: number): Promise<void> {
    const start = Date.now();
    await new Promise<void>((r) => window.setTimeout(r, 900));
    while (this.demoRunning && this.demoAbortToken === token && Date.now() - start < timeoutMs) {
      if (this.phase === 'GATE_QUESTION' || this.phase === 'IDLE_WAITING') return;
      await new Promise<void>((r) => window.setTimeout(r, 300));
    }
  }

  private async waitUntilQueueEmpty(token: number, timeoutMs: number): Promise<void> {
    const start = Date.now();
    await new Promise<void>((r) => window.setTimeout(r, 900));
    while (this.demoRunning && this.demoAbortToken === token && Date.now() - start < timeoutMs) {
      if (this.phase === 'IDLE_WAITING' && this.playerQueue.length === 0) return;
      await new Promise<void>((r) => window.setTimeout(r, 350));
    }
  }

  public triggerMysteryFishingTest(username = 'mystery_hunter'): void {
    const clean = username.trim().replace(/^@+/, '') || 'mystery_hunter';
    const comment = 'Aku mau mencari benda misterius di laut malam ini!';
    const existingIndex = this.playerQueue.findIndex(
      (viewer) => viewer.username.toLowerCase() === clean.toLowerCase()
    );

    let viewer: ViewerProfile;
    if (existingIndex >= 0) {
      viewer = this.playerQueue.splice(existingIndex, 1)[0];
      viewer.comment = comment;
    } else {
      viewer = {
        id: `v_${this.idCounter++}`,
        username: clean,
        nickname: clean,
        comment,
        joinedAt: Date.now(),
      };
    }

    // The simulator must test the mystery catch itself, not a pending gift event.
    viewer.isVip = false;
    viewer.isBigVip = false;
    viewer.chaosKind = undefined;
    viewer.giftName = undefined;
    viewer.diamondValue = undefined;
    viewer.comment = comment;

    this.playerQueue.unshift(viewer);
    this.forcedMysteryViewerIds.push(viewer.id);
    this.syncSceneQueue();
    this.refreshHud();

    if (this.phase === 'GATE_QUESTION' && this.currentTurnResolve) {
      this.currentTurnResolve('vip_interrupt');
      this.currentTurnResolve = null;
    } else {
      this.ensureLoopRunning();
    }
  }

  public triggerSharkRejectionTest(username = 'bocil_aneh', comment = 'asdfghjkl alien kesurupan lele!'): void {
    const clean = username.trim().replace(/^@+/, '') || 'bocil_aneh';
    const front = this.playerQueue[0];

    if (this.phase === 'GATE_QUESTION' && front) {
      front.comment = comment;
      this.pendingCommentForFront = `__FORCE_SHARK__:${comment}`;
      if (this.currentTurnResolve) {
        this.currentTurnResolve('comment');
        this.currentTurnResolve = null;
      }
      return;
    }

    // Add directly to front & force reject
    const profile: ViewerProfile = {
      id: `v_${this.idCounter++}`,
      username: clean,
      nickname: clean,
      comment: `__FORCE_SHARK__:${comment}`,
      joinedAt: Date.now(),
    };
    this.playerQueue.unshift(profile);
    this.syncSceneQueue();
    this.refreshHud();
    this.ensureLoopRunning();
  }

  public triggerChaosGiftTest(kind: 'wave' | 'tornado', username = 'sultan_malam'): void {
    this.triggerTrollGiftTest(kind, username);
  }

  public triggerTrollGiftTest(kind: TrollType, username = 'troll_tester'): void {
    const clean = username.trim().replace(/^@+/, '') || 'troll_tester';
    if (this.playerQueue.length < 2) {
      this.addDummyViewers(5);
    }

    const rule = this.settings.luck.trollRules.find((item) => item.id === kind);
    const firstGiftKeyword = rule?.keywords
      .split(/[;,\n]+/)
      .map((value) => value.trim())
      .find(Boolean);
    const giftName =
      rule?.triggerMode === 'gift' && firstGiftKeyword
        ? firstGiftKeyword
        : rule?.name || kind;
    const diamonds = Math.max(1, rule?.minCoins || 25);

    this.handleLiveEvent({
      type: 'gift',
      username: clean,
      nickname: clean,
      giftName,
      diamondValue: diamonds,
      repeatCount: 1,
    });
  }

  public resetAll(): void {
    this.stopDemo();
    this.tts.clearQueue();
    this.playerQueue = [];
    this.activeFishingId = undefined;
    this.pendingCommentForFront = null;
    this.currentTurnUserId = null;
    this.boatCount = this.settings.rhythm.initialBoatCount || 0;
    this.secretStats = createDefaultStats();
    saveStats(this.secretStats);

    if (this.currentTurnResolve) {
      this.currentTurnResolve('skip');
      this.currentTurnResolve = null;
    }

    this.scene.resetViewers();
    this.scene.closeGate();
    this.hud.hideSpeechBubble();
    this.hud.hideViewerComment();
    this.hud.hideCatchCelebration();
    this.hud.setAfkCountdown(null);
    this.setPhase('IDLE_WAITING');
    this.refreshHud();
  }

  public forceSkipAfk(): void {
    if (this.phase === 'GATE_QUESTION' && this.currentTurnResolve) {
      this.currentTurnResolve('skip');
      this.currentTurnResolve = null;
    }
  }

  public addDummyViewers(count = 5): void {
    const sampleNames = [
      'amirulraihan5',
      'mhmmnfrzky',
      'lydugong',
      'biyyuwtrrr0',
      'baim_mancing',
      'sultan_lele',
      'abang_jago99',
      'neng_geulis',
      'warga_dermaga',
      'bocil_hoki',
    ];
    for (let i = 0; i < count; i++) {
      const base = sampleNames[Math.floor(Math.random() * sampleNames.length)];
      const suffix = Math.floor(10 + Math.random() * 89);
      this.enqueueViewer({
        username: `${base}_${suffix}`,
        nickname: base,
        isDummy: true,
      });
    }
    this.ensureLoopRunning();
  }

  private generateDummyComment(): string {
    const comments = [
      'Bang, malam ini ada ikan secret nggak?',
      'Akamsi, kalau dapat sandal bisa ditukar umpan?',
      'Aku baru join, cara ikut mancing gimana?',
      'Semoga malam ini dapat naga laut wkwk!',
      'Kok lautnya gelap banget, ikannya tidur?',
      'Bang, spot kiri katanya lebih gacor ya?',
      'Yang sudah dapat secret jangan sombong dong 😭',
      'Aku bawa umpan rasa mi instan, aman nggak?',
      'Wkwk Akamsi mukanya serius banget jagain gerbang.',
      'Kalau dapat hiu, aku dapat perahu gratis?',
      'Ayo warga dermaga, semoga hoki semua! 🎣',
      'Dari tadi lihat live, akhirnya berani ikut antre.',
      'Bang, ikan lele di sini bisa sebesar hiu?',
      'Jangan lupa istirahat Akamsi, jangan galak terus.',
      'Waduh, bayangan di laut itu ikan apa?',
      'Aku tebak nanti dapat peti harta karun!',
      'Mancing malam biar ikannya nggak silau ya bang?',
      'Kalau zonk dapat sandal, siapa pemilik pasangannya?',
      'Gas warga dermaga! Semoga kita dapat ikan langka!',
      'Akamsi, aku sudah siap joran dari tadi.',
      'Ada yang pernah dapat ikan zombie di sini?',
      'Wkwkwk, kalau dapat kelapa bisa dibuat es nggak?',
      'Bang, antreannya panjang juga. Ikan lagi buka lowongan?',
      'Aku datang bawa hoki, tolong jangan diusir hiu 😭',
    ];
    const availableComments = comments.filter(
      (comment) => !this.recentDummyComments.includes(comment)
    );
    const pool = availableComments.length > 0 ? availableComments : comments;
    const chosenComment = pool[Math.floor(Math.random() * pool.length)];
    this.recentDummyComments.push(chosenComment);
    if (this.recentDummyComments.length > 8) this.recentDummyComments.shift();
    return chosenComment;
  }

  public handleLiveEvent(ev: IncomingLiveEvent): void {
    const cleanUser = ev.username.trim().replace(/^@+/, '') || 'penonton';

    if (ev.type === 'chat') {
      // Check if this user is currently standing at the gate waiting to answer
      const front = this.playerQueue[0];
      if (
        this.phase === 'GATE_QUESTION' &&
        front &&
        front.id === this.currentTurnUserId &&
        front.username.toLowerCase() === cleanUser.toLowerCase()
      ) {
        front.comment = ev.comment;
        this.pendingCommentForFront = ev.comment;
        if (this.currentTurnResolve) {
          this.currentTurnResolve('comment');
          this.currentTurnResolve = null;
        }
        return;
      }

      // Check if already in queue -> update their latest comment
      const existing = this.playerQueue.find(
        (p) => p.username.toLowerCase() === cleanUser.toLowerCase()
      );
      if (existing) {
        existing.comment = ev.comment;
        return;
      }

      // Otherwise add to queue
      this.enqueueViewer({
        username: cleanUser,
        nickname: ev.nickname || cleanUser,
        avatarUrl: ev.avatarUrl,
        comment: ev.comment,
      });
      this.ensureLoopRunning();
      return;
    }

    if (ev.type === 'gift') {
      // TikFinity sends coin value per gift; repeatCount makes a streak's total value.
      const diamonds = (ev.diamondValue || 1) * (ev.repeatCount || 1);
      const isBigVip = diamonds >= this.settings.luck.vipBigDiamondThreshold;
      const trollRule = matchTrollRule(ev.giftName, diamonds, this.settings);
      const chaosKind = trollRule?.id;

      // Remove existing entry if already waiting behind in queue.
      const existingIdx = this.playerQueue.findIndex(
        (p) => p.username.toLowerCase() === cleanUser.toLowerCase()
      );
      let vipProfile: ViewerProfile;
      if (existingIdx >= 0) {
        vipProfile = this.playerQueue.splice(existingIdx, 1)[0];
        vipProfile.isVip = true;
        vipProfile.isBigVip = vipProfile.isBigVip || isBigVip;
        vipProfile.chaosKind = chaosKind;
        vipProfile.giftName = ev.giftName;
        vipProfile.diamondValue = diamonds;
        if (ev.avatarUrl) vipProfile.avatarUrl = ev.avatarUrl;
      } else {
        vipProfile = {
          id: `v_${this.idCounter++}`,
          username: cleanUser,
          nickname: ev.nickname || cleanUser,
          avatarUrl: ev.avatarUrl,
          isVip: true,
          isBigVip,
          chaosKind,
          giftName: ev.giftName,
          diamondValue: diamonds,
          joinedAt: Date.now(),
        };
      }

      // A gift sender jumps to the front. A matched troll rule selects its own effect.
      this.playerQueue.unshift(vipProfile);
      this.syncSceneQueue();
      this.refreshHud();

      if (chaosKind && trollRule) {
        const bannerVariant =
          chaosKind === 'tornado' ? 'tornado' : chaosKind === 'wave' ? 'wave' : 'big_vip';
        this.hud.showEventBanner(
          `@${cleanUser} memicu ${trollRule.emoji} ${trollRule.name}!`,
          bannerVariant,
          5400
        );
      } else {
        const isCoffee = /kopi|coffee/i.test(ev.giftName);
        const bannerText = isCoffee
          ? `@${cleanUser} ngajak ngopi rame-rame!`
          : `@${cleanUser} langsung maju ke depan!`;
        this.hud.showEventBanner(bannerText, isCoffee ? 'coffee' : isBigVip ? 'big_vip' : 'vip');
        void this.scene.playVipCutEffect(vipProfile.id);
      }

      // Interrupt GATE_QUESTION cleanly if waiting on someone else.
      if (this.phase === 'GATE_QUESTION' && this.currentTurnResolve) {
        this.currentTurnResolve('vip_interrupt');
        this.currentTurnResolve = null;
      } else {
        this.ensureLoopRunning();
      }
      return;
    }
    if (ev.type === 'like') {
      const exists = this.playerQueue.some(
        (p) => p.username.toLowerCase() === cleanUser.toLowerCase()
      );
      if (!exists && this.playerQueue.length < 40) {
        this.enqueueViewer({
          username: cleanUser,
          nickname: cleanUser,
          avatarUrl: ev.avatarUrl,
        });
        this.ensureLoopRunning();
      }
    }
  }

  private enqueueViewer(input: {
    username: string;
    nickname: string;
    avatarUrl?: string;
    comment?: string;
    isDummy?: boolean;
  }): ViewerProfile {
    const profile: ViewerProfile = {
      id: `v_${this.idCounter++}`,
      username: input.username,
      nickname: input.nickname,
      avatarUrl: input.avatarUrl,
      comment: input.comment,
      isDummy: input.isDummy,
      joinedAt: Date.now(),
    };
    this.playerQueue.push(profile);
    this.syncSceneQueue();
    this.refreshHud();
    return profile;
  }

  private ensureLoopRunning(): void {
    if (!this.isProcessingLoop) {
      void this.processQueueLoop();
    }
  }

  private pickRandomViewerIds(ids: string[], maxCount: number): string[] {
    const shuffled = [...ids];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, Math.min(maxCount, shuffled.length));
  }

  private playTrollEffect(kind: TrollType, vipId: string, targetIds: string[]): Promise<void> {
    switch (kind) {
      case 'meteor':
        return this.scene.playMeteorChaos(vipId, targetIds);
      case 'wave':
        return this.scene.playWaveTrollChaos(vipId, targetIds);
      case 'lightning':
        return this.scene.playLightningChaos(vipId, targetIds);
      case 'ufo':
        return this.scene.playUfoAbductionChaos(vipId, targetIds);
      case 'shark_frenzy':
        return this.scene.playSharkFrenzyChaos(vipId, targetIds);
      case 'tornado':
        return this.scene.playTornadoChaos(vipId, targetIds);
      case 'mutation':
        return this.scene.playMutationChaos(vipId, targetIds);
      case 'akamsi_prank':
        return this.scene.playAkamsiPrankChaos(vipId);
      case 'dock_trap':
        return this.scene.playDockTrapChaos(vipId, targetIds);
      case 'zombie_fish':
        return this.scene.playZombieFishChaos(vipId, targetIds);
    }
  }

  private async processQueueLoop(): Promise<void> {
    if (this.isProcessingLoop) return;
    this.isProcessingLoop = true;

    try {
      while (this.playerQueue.length > 0) {
        const player = this.playerQueue[0];
        if (!player) break;

        let rejectedToShark = false;

        // 1. Gift Troll: every configured rule has its own scene effect.
        if (player.isVip && player.chaosKind) {
          this.setPhase('GIFT_CHAOS_TORNADO');
          this.hud.setAfkCountdown(null);

          const kind = player.chaosKind;
          // The scene renders at most 10 queue avatars; choose abduction victims only
          // from visible viewers so nobody disappears without an animation.
          const visibleOtherIds = this.playerQueue.slice(1, 10).map((p) => p.id);
          const otherIds = this.playerQueue.slice(1).map((p) => p.id);
          let targetIds = otherIds;

          if (
            kind === 'ufo' ||
            kind === 'shark_frenzy' ||
            kind === 'mutation' ||
            kind === 'dock_trap' ||
            kind === 'zombie_fish'
          ) {
            targetIds = this.pickRandomViewerIds(visibleOtherIds, 3);
          }

          if (kind === 'tornado') {
            // Tornado removes every other viewer from the current queue.
            this.playerQueue = [player];
          }

          const chaosRes = await this.llm.generateDialogue({
            eventType: 'gift_chaos',
            username: player.username,
            giftName: player.giftName,
            diamondValue: player.diamondValue,
            isBigVip: Boolean(player.isBigVip),
            chaosKind: kind,
          });
          this.hud.showChaosStamp(kind, player.username);

          const animPromise = this.playTrollEffect(kind, player.id, targetIds);
          const speechPromise = this.speakBubble(chaosRes.speech_bubble, {
            character: 'announcer',
            emotion: 'excited',
            priority: 'critical',
          });
          await Promise.all([animPromise, speechPromise]);

          // UFO and shark frenzy actually remove the selected victims from the 3D scene.
          if (kind === 'ufo' || kind === 'shark_frenzy') {
            const removedIds = new Set(targetIds);
            this.playerQueue = this.playerQueue.filter((viewer) => !removedIds.has(viewer.id));
            this.syncSceneQueue();
          }

          this.hud.hideCatchCelebration();
          this.refreshHud();
        } else if (player.isVip) {
          this.setPhase('GIFT_VIP_HANDLER');
          this.hud.setAfkCountdown(null);

          const res = await this.llm.generateDialogue({
            eventType: 'gift_vip',
            username: player.username,
            giftName: player.giftName,
            diamondValue: player.diamondValue,
            isBigVip: player.isBigVip,
          });
          await this.speakBubble(res.speech_bubble, {
            character: 'akamsi',
            emotion: 'excited',
            priority: 'high',
          });
        } else if (player.comment) {
          const forceShark = player.comment.startsWith('__FORCE_SHARK__:');
          const cleanComment = player.comment.replace(/^__FORCE_SHARK__:/, '');
          this.setPhase('COMMENT_REACTION');
          await this.readViewerComment(player.username, cleanComment);

          const res = forceShark
            ? this.llm.generateLocalFallback(
                { eventType: 'reject_shark', username: player.username, comment: cleanComment },
                this.settings.rhythm.absurdityLevel
              )
            : await this.llm.generateDialogue({
                eventType: 'comment_reply',
                username: player.username,
                comment: cleanComment,
              });

          if (!res.gate_open || res.event_type === 'reject_shark') {
            rejectedToShark = true;
            await this.runSharkRejection(player, res.speech_bubble);
          } else {
            await this.speakBubble(res.speech_bubble, {
              character: 'akamsi',
              priority: 'normal',
              maxQueueAgeMs: 30000,
            });
          }
        } else {
          // GATE_QUESTION: Ask front viewer for "kata-kata hari ini" and wait for comment or AFK timeout
          this.setPhase('GATE_QUESTION');
          this.currentTurnUserId = player.id;
          this.pendingCommentForFront = null;

          const askRes = await this.llm.generateDialogue({
            eventType: 'queue_ask',
            username: player.username,
          });
          await this.speakBubble(askRes.speech_bubble, {
            character: 'akamsi',
            emotion: 'friendly',
            priority: 'normal',
            maxQueueAgeMs: 18000,
          });

          const dummyComment = player.isDummy ? this.generateDummyComment() : undefined;
          const outcome = await this.waitForGateAction(player.id, dummyComment);
          this.hud.setAfkCountdown(null);
          this.currentTurnUserId = null;

          if (outcome === 'vip_interrupt') {
            // A VIP jumped to index 0! Loop continues and immediately processes the VIP at index 0.
            continue;
          }

          if (outcome === 'comment') {
            this.setPhase('COMMENT_REACTION');
            const rawComment = this.pendingCommentForFront || player.comment || 'Mancing mania!';
            const forceShark = rawComment.startsWith('__FORCE_SHARK__:');
            const cleanComment = rawComment.replace(/^__FORCE_SHARK__:/, '');

            await this.readViewerComment(player.username, cleanComment);

            const replyRes = forceShark
              ? this.llm.generateLocalFallback(
                  { eventType: 'reject_shark', username: player.username, comment: cleanComment },
                  this.settings.rhythm.absurdityLevel
                )
              : await this.llm.generateDialogue({
                  eventType: 'comment_reply',
                  username: player.username,
                  comment: cleanComment,
                });

            if (!replyRes.gate_open || replyRes.event_type === 'reject_shark') {
              rejectedToShark = true;
              await this.runSharkRejection(player, replyRes.speech_bubble);
            } else {
              await this.speakBubble(replyRes.speech_bubble, {
                character: 'akamsi',
                priority: 'normal',
                maxQueueAgeMs: 30000,
              });
            }
          } else {
            // AFK timeout or manual skip
            this.setPhase('AFK_AUTO_PROCEED');
            this.scene.akamsi.shakeHead();
            const afkRes = await this.llm.generateDialogue({
              eventType: 'afk_skip',
              username: player.username,
            });
            await this.speakBubble(afkRes.speech_bubble, {
              character: 'pak_tua',
              emotion: 'dry',
              priority: 'low',
              maxQueueAgeMs: 20000,
            });
          }
        }

        if (rejectedToShark) {
          this.playerQueue.shift();
          this.forcedMysteryViewerIds = this.forcedMysteryViewerIds.filter((id) => id !== player.id);
          this.hud.hideSpeechBubble();
          this.syncSceneQueue();
          this.refreshHud();
          continue;
        }

        // Remove current player from waiting queue and move to fishing spot
        const activePlayer = this.playerQueue.shift();
        if (!activePlayer) break;

        this.activeFishingId = activePlayer.id;
        this.setPhase('FISHING_SEQUENCE');
        this.syncSceneQueue();
        this.refreshHud();

        // Open gate -> player walks to spot -> close gate
        await this.scene.openGate();
        await this.scene.walkPlayerToFishingSpot(activePlayer.id);
        void this.scene.closeGate();

        // Cast & Strike
        await this.scene.playCastAndStrike(activePlayer.id);

        // Roll fishing outcome respecting Luck & VIP boost (or Demo forced rarity)
        const forcedRarity = this.forcedRarityQueue.shift();
        let fish: FishItem;
        const mysteryViewerIndex = this.forcedMysteryViewerIds.indexOf(activePlayer.id);
        if (mysteryViewerIndex >= 0 && this.settings.luck.mysteryPool.length > 0) {
          this.forcedMysteryViewerIds.splice(mysteryViewerIndex, 1);
          const pool = this.settings.luck.mysteryPool;
          fish = pool[Math.floor(Math.random() * pool.length)];
        } else if (forcedRarity) {
          const pool = this.settings.luck.fishPool[forcedRarity];
          fish = pool[Math.floor(Math.random() * pool.length)];
        } else {
          fish = rollFishingResult(
            this.settings,
            Boolean(activePlayer.isBigVip),
            Boolean(activePlayer.isVip && !activePlayer.isBigVip)
          );
        }

        // Generate Akamsi catch line
        const catchRes = await this.llm.generateDialogue({
          eventType: 'fish_result',
          username: activePlayer.username,
          fish,
        });

        // Reveal fish + show banner + confetti + TTS
        const reelPromise = this.scene.playReelAndReveal(activePlayer.id, fish);
        this.hud.showCatchCelebration(fish);
        const speakPromise = this.speakBubble(catchRes.speech_bubble, {
          character: fish.rarity === 'secret' ? 'announcer' : 'akamsi',
          emotion: fish.rarity === 'secret' || fish.rarity === 'rare' ? 'excited' : 'neutral',
          priority: fish.rarity === 'secret' ? 'critical' : 'high',
        });

        if (fish.rarity === 'secret') {
          this.recordSecretCatch(fish.name, fish.emoji);
        }

        await Promise.all([reelPromise, speakPromise]);
        this.hud.hideCatchCelebration();

        // Board boat or Zonk walk-off
        if (fish.rarity === 'zonk') {
          await this.scene.playZonkWalkOff(activePlayer.id);
        } else {
          await this.scene.playBoardBoatAndDepart(activePlayer.id, () => {
            this.boatCount += 1;
            this.refreshHud();
          });
        }

        this.activeFishingId = undefined;
        this.hud.hideSpeechBubble();
        this.syncSceneQueue();
        this.refreshHud();
      }
    } finally {
      this.isProcessingLoop = false;
      this.activeFishingId = undefined;
      this.currentTurnUserId = null;
      this.hud.setAfkCountdown(null);
      this.setPhase('IDLE_WAITING');
      this.lastIdleChatterAt = Date.now();
    }
  }

  private async readViewerComment(username: string, comment: string): Promise<void> {
    const cleanComment = comment.trim();
    if (!cleanComment) return;

    this.hud.hideSpeechBubble();
    this.hud.showViewerComment(username, cleanComment);
    await this.tts.speak(cleanComment, {
      character: 'viewer',
      emotion: 'neutral',
      priority: 'high',
      maxQueueAgeMs: 30000,
      preserveText: true,
    });
  }

  private async speakBubble(text: string, options: TTSSpeakOptions = {}): Promise<void> {
    const speechText = text.trim();
    if (!speechText) {
      this.hud.hideViewerComment();
      return;
    }

    this.hud.hideViewerComment();
    this.hud.showSpeechBubble(speechText);
    await this.tts.speak(speechText, {
      ...options,
      preserveText: true,
    });
  }
  private async runSharkRejection(player: ViewerProfile, speechText: string): Promise<void> {
    this.setPhase('REJECT_SHARK_ATTACK');
    this.hud.showEventBanner(`@${player.username} terlalu absurd! Dilempar ke hiu!`, 'shark', 4200);
    this.hud.showRejectionStamp(player.username);
    await Promise.all([
      this.scene.playSharkRejection(player.id),
      this.speakBubble(speechText, {
        character: 'akamsi',
        emotion: 'mischievous',
        priority: 'critical',
      }),
    ]);
    this.hud.hideCatchCelebration();
  }

  private waitForGateAction(
    expectedId: string,
    dummyComment?: string
  ): Promise<'comment' | 'vip_interrupt' | 'skip'> {
    // A VIP interrupt takes precedence if it changed the front player while the prompt was speaking.
    if (this.playerQueue[0]?.id !== expectedId) return Promise.resolve('vip_interrupt');
    // Preserve a chat that arrived before the prompt TTS finished and before the wait began.
    if (this.pendingCommentForFront !== null) return Promise.resolve('comment');

    return new Promise((resolve) => {
      const totalSec = Math.max(5, Math.min(60, this.settings.rhythm.afkTimeoutSec));
      let remaining = totalSec;
      this.hud.setAfkCountdown(remaining);

      let settled = false;
      let dummyReplyTimer: number | null = null;
      const finish = (reason: 'comment' | 'vip_interrupt' | 'skip') => {
        if (settled) return;
        settled = true;
        window.clearInterval(tick);
        if (dummyReplyTimer !== null) {
          window.clearTimeout(dummyReplyTimer);
          dummyReplyTimer = null;
        }
        if (this.currentTurnResolve === finish) {
          this.currentTurnResolve = null;
        }
        resolve(reason);
      };

      this.currentTurnResolve = finish;

      const tick = window.setInterval(() => {
        if (this.currentTurnUserId !== expectedId) {
          finish('vip_interrupt');
          return;
        }
        remaining -= 1;
        this.hud.setAfkCountdown(remaining);
        if (remaining <= 0) {
          finish('skip');
        }
      }, 1000);

      // Simulated viewers wait a little after Akamsi's question, then comment naturally.
      // The timer is cancelled automatically if a real event interrupts the gate.
      if (dummyComment) {
        const replyDelay = 1500 + Math.random() * 2500;
        dummyReplyTimer = window.setTimeout(() => {
          if (
            this.currentTurnUserId !== expectedId ||
            this.playerQueue[0]?.id !== expectedId
          ) {
            return;
          }

          const frontViewer = this.playerQueue[0];
          if (!frontViewer) return;
          frontViewer.comment = dummyComment;
          this.pendingCommentForFront = dummyComment;
          finish('comment');
        }, replyDelay);
      }
    });
  }

  private startIdleHeartbeat(): void {
    window.setInterval(() => {
      if (this.phase !== 'IDLE_WAITING' || this.playerQueue.length > 0) return;
      const now = Date.now();
      if (now - this.lastIdleChatterAt < 12000) return;
      this.lastIdleChatterAt = now;

      const idleLines = [
        'Sepi amat dermaga malam ini, ayo komen kata-katamu bos!',
        'Gerbang mancing sudah buka! Tulis kata-katamu di komen ya!',
        'Ikan secret lagi keluar malam ini, yuk ikut antre mancing!',
      ];
      const line = idleLines[Math.floor(Math.random() * idleLines.length)];
      this.hud.showSpeechBubble(line, 4800);
    }, 2500);
  }

  private recordSecretCatch(name: string, emoji: string): void {
    this.secretStats.total += 1;
    if (!this.secretStats.byItem[name]) {
      this.secretStats.byItem[name] = { name, emoji, count: 0 };
    }
    this.secretStats.byItem[name].count += 1;
    saveStats(this.secretStats);
    this.refreshHud();
  }

  private syncSceneQueue(): void {
    this.scene.syncQueueCharacters(this.playerQueue, this.activeFishingId);
  }

  private refreshHud(): void {
    const queueDisplay = this.playerQueue.length + (this.settings.rhythm.initialQueueOffset || 0);
    this.hud.updateCounters(queueDisplay, 10, this.boatCount, this.secretStats);
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    this.onStateChange?.(next);
  }
}
