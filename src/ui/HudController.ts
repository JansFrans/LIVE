import gsap from 'gsap';
import { FishItem, GiftPanelSettings, SecretStats, TrollRule, TrollType } from '../types';
import { NameplateProjection } from '../scene/MancingScene';
import { hashColorForName } from '../scene/textures';

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vRot: number;
  color: string;
}

export class HudController {
  private queueCountEl = document.getElementById('hud-queue-count')!;
  private boatCountEl = document.getElementById('hud-boat-count')!;
  private secretTotalEl = document.getElementById('hud-secret-total')!;
  private secretBreakdownEl = document.getElementById('hud-secret-breakdown')!;
  private giftTierPanelEl = document.getElementById('gift-tier-panel')!;
  private giftTierListEl = document.getElementById('gift-tier-list')!;

  private eventBannerEl = document.getElementById('event-banner')!;
  private eventBannerIconEl = document.getElementById('event-banner-icon')!;
  private eventBannerTextEl = document.getElementById('event-banner-text')!;

  private bubbleWrapEl = document.getElementById('akamsi-bubble-wrap')!;
  private bubbleTextEl = document.getElementById('akamsi-bubble-text')!;

  private viewerCommentWrapEl = document.getElementById('viewer-comment-wrap')!;
  private viewerCommentUserEl = document.getElementById('viewer-comment-user')!;
  private viewerCommentTextEl = document.getElementById('viewer-comment-text')!;

  private catchOverlayEl = document.getElementById('catch-overlay')!;
  private catchBannerEl = document.getElementById('catch-banner')!;
  private catchBannerTextEl = document.getElementById('catch-banner-text')!;
  private catchFishPillEl = document.getElementById('catch-fish-pill')!;
  private catchFishEmojiEl = document.getElementById('catch-fish-emoji')!;
  private catchFishNameEl = document.getElementById('catch-fish-name')!;

  private bottomQueuePillEl = document.getElementById('bottom-queue-pill')!;
  private bottomQueueExtraEl = document.getElementById('bottom-queue-extra')!;

  private afkTimerPillEl = document.getElementById('afk-timer-pill')!;
  private afkSecondsEl = document.getElementById('afk-seconds')!;

  private nameplatesLayer = document.getElementById('nameplates-layer')!;
  private nameplateEls = new Map<string, HTMLDivElement>();

  private confettiCanvas = document.getElementById('confetti-canvas') as HTMLCanvasElement;
  private confettiCtx = this.confettiCanvas.getContext('2d')!;
  private confettiPieces: ConfettiPiece[] = [];
  private confettiActive = false;
  private outputPixelRatio = 1;

  private bannerTimer: number | null = null;
  private bubbleTimer: number | null = null;

  constructor() {
    this.confettiCanvas.width = 1080;
    this.confettiCanvas.height = 1920;
    this.setOutputPixelRatio(window.devicePixelRatio || 1);
    this.animateConfetti();
  }

  public setOutputPixelRatio(pixelRatio: number): void {
    const safePixelRatio = Math.min(
      2,
      Math.max(0.5, Number.isFinite(pixelRatio) ? pixelRatio : 1)
    );
    if (Math.abs(this.outputPixelRatio - safePixelRatio) < 0.001) return;

    this.outputPixelRatio = safePixelRatio;
    this.confettiCanvas.width = Math.round(1080 * safePixelRatio);
    this.confettiCanvas.height = Math.round(1920 * safePixelRatio);
    this.confettiCtx.setTransform(safePixelRatio, 0, 0, safePixelRatio, 0, 0);
  }

  public updateGiftTierPanel(rules: TrollRule[]): void {
    const enabledCoinRules = rules
      .filter((rule) => rule.enabled && rule.triggerMode === 'coins' && Number(rule.minCoins) > 0)
      .sort((a, b) => Number(a.minCoins) - Number(b.minCoins));
    const enabledGiftRules = rules
      .filter((rule) => rule.enabled && rule.triggerMode === 'gift' && Number(rule.minCoins) > 0)
      .sort((a, b) => Number(a.minCoins) - Number(b.minCoins));
    this.giftTierListEl.innerHTML = '';

    type TierRow = { range: string; emoji: string; name: string; className?: string };
    const rows: TierRow[] = [];
    if (enabledCoinRules.length === 0) {
      rows.push({
        range: '1+ KOIN',
        emoji: '🎟️',
        name: 'POTONG ANTREAN · VVIP',
        className: 'gift-tier-row--vip',
      });
    } else {
      const firstThreshold = Math.max(1, Number(enabledCoinRules[0].minCoins));
      const vipCeiling = firstThreshold - 1;
      if (vipCeiling >= 1) {
        rows.push({
          range: vipCeiling === 1 ? '1 KOIN' : '1–' + vipCeiling + ' KOIN',
          emoji: '🎟️',
          name: 'POTONG ANTREAN · VVIP',
          className: 'gift-tier-row--vip',
        });
      }
    }

    enabledCoinRules.forEach((rule, index) => {
      const threshold = Math.max(1, Math.floor(Number(rule.minCoins)));
      const nextThreshold = enabledCoinRules[index + 1]
        ? Math.max(1, Math.floor(Number(enabledCoinRules[index + 1].minCoins)))
        : null;
      const range = nextThreshold !== null && nextThreshold > threshold
        ? threshold + '–' + (nextThreshold - 1) + ' KOIN'
        : threshold.toLocaleString('id-ID') + '+ KOIN';
      rows.push({ range, emoji: rule.emoji, name: rule.name });
    });

    const appendRow = (row: TierRow): void => {
      const wrapper = document.createElement('div');
      wrapper.className = ('gift-tier-row ' + (row.className || '')).trim();

      const range = document.createElement('span');
      range.className = 'gift-tier-range';
      range.textContent = row.range;

      const effect = document.createElement('span');
      effect.className = 'gift-tier-effect';
      const emoji = document.createElement('span');
      emoji.className = 'gift-tier-emoji';
      emoji.textContent = row.emoji;
      const name = document.createElement('span');
      name.className = 'gift-tier-name';
      name.textContent = row.name;
      effect.append(emoji, name);
      wrapper.append(range, effect);
      this.giftTierListEl.append(wrapper);
    };

    rows.forEach(appendRow);

    enabledGiftRules.forEach((rule) => {
      const giftName = (rule.keywords || '')
        .split(/[;,\\n]+/)
        .map((keyword) => keyword.trim())
        .find(Boolean) || 'GIFT KHUSUS';
      appendRow({
        range: Math.max(1, Number(rule.minCoins)) + '+ KOIN',
        emoji: rule.emoji,
        name: giftName.toUpperCase() + ' → ' + rule.name,
        className: 'gift-tier-row--gift',
      });
    });
  }

  public updateGiftTierPanelLayout(settings: GiftPanelSettings): void {
    const scalePercent = Math.min(150, Math.max(50, Number(settings.scale) || 100));
    const scale = scalePercent / 100;
    const panelWidth = this.giftTierPanelEl.offsetWidth || 302;
    const panelHeight = Math.min(1180, this.giftTierPanelEl.scrollHeight || 1180);
    const maxTop = Math.max(24, 1920 - panelHeight * scale - 24);
    const maxRight = Math.max(24, 1080 - panelWidth * scale - 24);
    const top = Math.min(maxTop, Math.max(24, Number(settings.top) || 24));
    const right = Math.min(maxRight, Math.max(24, Number(settings.right) || 24));

    this.giftTierPanelEl.style.top = `${top}px`;
    this.giftTierPanelEl.style.right = `${right}px`;
    this.giftTierPanelEl.style.transform = `scale(${scale})`;
    this.giftTierPanelEl.style.transformOrigin = 'top right';
  }

  public updateCounters(queueTotal: number, visibleCount: number, boatCount: number, secrets: SecretStats): void {
    this.queueCountEl.textContent = String(queueTotal);
    this.boatCountEl.textContent = String(boatCount);
    this.secretTotalEl.textContent = String(secrets.total);

    const items = Object.values(secrets.byItem);
    this.secretBreakdownEl.innerHTML = items
      .map(
        (item) =>
          `<span class="secret-chip"><span>${item.emoji}</span><span>×${item.count}</span></span>`
      )
      .join('');

    const extra = Math.max(0, queueTotal - Math.min(queueTotal, visibleCount));
    if (queueTotal > 0) {
      this.bottomQueueExtraEl.textContent = String(extra > 0 ? extra : queueTotal);
      this.bottomQueuePillEl.classList.remove('hidden');
    } else {
      this.bottomQueuePillEl.classList.add('hidden');
    }
  }

  public showEventBanner(
    text: string,
    variant: 'coffee' | 'vip' | 'big_vip' | 'shark' | 'tornado' | 'wave' = 'vip',
    durationMs = 4800
  ): void {
    if (!text.trim()) return;
    if (this.bannerTimer !== null) {
      window.clearTimeout(this.bannerTimer);
    }

    this.eventBannerEl.classList.remove(
      'hidden',
      'banner--coffee',
      'banner--vip',
      'banner--big-vip',
      'banner--shark',
      'banner--tornado',
      'banner--wave'
    );
    if (variant === 'coffee') {
      this.eventBannerEl.classList.add('banner--coffee');
      this.eventBannerIconEl.textContent = '☕';
    } else if (variant === 'big_vip') {
      this.eventBannerEl.classList.add('banner--big-vip');
      this.eventBannerIconEl.textContent = '👑';
    } else if (variant === 'shark') {
      this.eventBannerEl.classList.add('banner--shark');
      this.eventBannerIconEl.textContent = '🦈';
    } else if (variant === 'tornado') {
      this.eventBannerEl.classList.add('banner--tornado');
      this.eventBannerIconEl.textContent = '🌪️';
    } else if (variant === 'wave') {
      this.eventBannerEl.classList.add('banner--wave');
      this.eventBannerIconEl.textContent = '🌊';
    } else {
      this.eventBannerEl.classList.add('banner--vip');
      this.eventBannerIconEl.textContent = '🌹';
    }

    this.eventBannerTextEl.textContent = text;
    gsap.fromTo(
      this.eventBannerEl,
      { scale: 0.72, y: -16, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.36, ease: 'back.out(1.8)' }
    );

    this.bannerTimer = window.setTimeout(() => {
      gsap.to(this.eventBannerEl, {
        opacity: 0,
        y: -10,
        duration: 0.25,
        onComplete: () => this.eventBannerEl.classList.add('hidden'),
      });
    }, durationMs);
  }

  public showSpeechBubble(text: string, autoHideMs = 0): void {
    if (this.bubbleTimer !== null) {
      window.clearTimeout(this.bubbleTimer);
      this.bubbleTimer = null;
    }

    const clean = text.trim();
    if (!clean) {
      this.hideSpeechBubble();
      return;
    }

    this.bubbleTextEl.textContent = clean;
    this.bubbleTextEl.style.fontSize = clean.length > 52 ? '32px' : clean.length > 32 ? '36px' : '40px';
    this.bubbleWrapEl.classList.remove('hidden');

    gsap.killTweensOf(this.bubbleWrapEl);
    gsap.fromTo(
      this.bubbleWrapEl,
      { scale: 0.3, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.36, ease: 'back.out(1.8)' }
    );

    if (autoHideMs > 0) {
      this.bubbleTimer = window.setTimeout(() => this.hideSpeechBubble(), autoHideMs);
    }
  }

  public showViewerComment(username: string, comment: string): void {
    const cleanComment = comment.trim();
    if (!cleanComment) return;

    this.viewerCommentUserEl.textContent = `@${username.replace(/^@+/, '')}`;
    this.viewerCommentTextEl.textContent = cleanComment;
    this.viewerCommentTextEl.style.fontSize =
      cleanComment.length > 110 ? '28px' : cleanComment.length > 65 ? '32px' : '36px';

    this.viewerCommentWrapEl.classList.remove('hidden');
    gsap.killTweensOf(this.viewerCommentWrapEl);
    gsap.fromTo(
      this.viewerCommentWrapEl,
      { scale: 0.86, y: 18, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.3, ease: 'back.out(1.6)' }
    );
  }

  public hideViewerComment(): void {
    if (this.viewerCommentWrapEl.classList.contains('hidden')) return;
    gsap.killTweensOf(this.viewerCommentWrapEl);
    gsap.to(this.viewerCommentWrapEl, {
      scale: 0.96,
      y: -10,
      opacity: 0,
      duration: 0.18,
      onComplete: () => this.viewerCommentWrapEl.classList.add('hidden'),
    });
  }

  public hideSpeechBubble(): void {
    if (this.bubbleTimer !== null) {
      window.clearTimeout(this.bubbleTimer);
      this.bubbleTimer = null;
    }
    if (this.bubbleWrapEl.classList.contains('hidden')) return;
    gsap.killTweensOf(this.bubbleWrapEl);
    gsap.to(this.bubbleWrapEl, {
      scale: 0.75,
      opacity: 0,
      duration: 0.2,
      onComplete: () => this.bubbleWrapEl.classList.add('hidden'),
    });
  }

  public showCatchCelebration(fish: FishItem): void {
    this.catchOverlayEl.classList.remove(
      'hidden',
      'rarity--zonk',
      'rarity--common',
      'rarity--rare',
      'rarity--secret',
      'rarity--rejected',
      'rarity--chaos'
    );
    this.catchOverlayEl.classList.add(`rarity--${fish.rarity}`);

    this.catchFishEmojiEl.textContent = fish.emoji;
    this.catchFishNameEl.textContent = fish.name;

    if (fish.kind === 'mystery') {
      this.catchBannerTextEl.textContent = 'MYSTERY CATCH!';
    } else if (fish.rarity === 'zonk') {
      this.catchBannerTextEl.textContent = 'ZONK!';
    } else if (fish.rarity === 'secret') {
      this.catchBannerTextEl.textContent = 'IKAN SECRET!';
    } else {
      this.catchBannerTextEl.textContent = 'DAPAT IKAN!';
    }

    gsap.fromTo(
      this.catchBannerEl,
      { scale: 0.2, rotation: -16, opacity: 0 },
      { scale: 1, rotation: -6, opacity: 1, duration: 0.45, ease: 'back.out(1.9)' }
    );
    gsap.fromTo(
      this.catchFishPillEl,
      { scale: 0.4, y: 20, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.38, delay: 0.08, ease: 'back.out(1.6)' }
    );

    if (fish.rarity !== 'zonk') {
      this.burstConfetti(fish.rarity === 'secret' ? 120 : 75);
    }
  }

  public showRejectionStamp(username: string): void {
    this.catchOverlayEl.classList.remove(
      'hidden',
      'rarity--zonk',
      'rarity--common',
      'rarity--rare',
      'rarity--secret',
      'rarity--chaos'
    );
    this.catchOverlayEl.classList.add('rarity--rejected');

    this.catchFishEmojiEl.textContent = '🦈';
    this.catchFishNameEl.textContent = `@${username} dimakan hiu!`;
    this.catchBannerTextEl.textContent = 'DITOLAK!';

    gsap.fromTo(
      this.catchBannerEl,
      { scale: 2.2, rotation: -14, opacity: 0 },
      { scale: 1, rotation: -7, opacity: 1, duration: 0.32, ease: 'back.out(1.4)' }
    );
    gsap.fromTo(
      this.catchFishPillEl,
      { scale: 0.5, y: 18, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.32, delay: 0.06, ease: 'back.out(1.6)' }
    );
  }

  public showChaosStamp(kind: TrollType, username: string): void {
    const trollStamp: Record<TrollType, { emoji: string; name: string; headline: string }> = {
      meteor: { emoji: '☄️', name: 'Hujan Meteor', headline: 'METEOR!' },
      wave: { emoji: '🌊', name: 'Ombak Tsunami Troll', headline: 'OMBAK TROLL!' },
      lightning: { emoji: '⚡', name: 'Petir Zeus', headline: 'DISAMBAR PETIR!' },
      ufo: { emoji: '🛸', name: 'Penculikan UFO', headline: 'DICULIK ALIEN!' },
      shark_frenzy: { emoji: '🦈', name: 'Pesta Hiu Lapar', headline: 'PESTA HIU!' },
      tornado: { emoji: '🌪️', name: 'Tornado Sultan', headline: 'TORNADO!' },
      mutation: { emoji: '🧬', name: 'Kutukan Mutasi', headline: 'MUTASI!' },
      akamsi_prank: { emoji: '🤡', name: 'Akamsi Kena Prank', headline: 'KENA PRANK!' },
      dock_trap: { emoji: '🪤', name: 'Jebakan Dermaga', headline: 'TERJEBAK!' },
      zombie_fish: { emoji: '🧟', name: 'Invasi Ikan Zombie', headline: 'IKAN ZOMBIE!' },
    };
    const stamp = trollStamp[kind];

    this.catchOverlayEl.classList.remove(
      'hidden',
      'rarity--zonk',
      'rarity--common',
      'rarity--rare',
      'rarity--secret',
      'rarity--rejected'
    );
    this.catchOverlayEl.classList.add('rarity--chaos');

    this.catchFishEmojiEl.textContent = stamp.emoji;
    this.catchFishNameEl.textContent = `${stamp.name} @${username}`;
    this.catchBannerTextEl.textContent = stamp.headline;

    gsap.fromTo(
      this.catchBannerEl,
      { scale: 0.3, rotation: 8, opacity: 0 },
      { scale: 1, rotation: -5, opacity: 1, duration: 0.36, ease: 'back.out(1.8)' }
    );
    gsap.fromTo(
      this.catchFishPillEl,
      { scale: 0.5, y: 18, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.32, delay: 0.05, ease: 'back.out(1.6)' }
    );
  }
  public hideCatchCelebration(): void {
    this.catchOverlayEl.classList.add('hidden');
  }

  public setAfkCountdown(secondsLeft: number | null): void {
    if (secondsLeft === null || secondsLeft < 0) {
      this.afkTimerPillEl.classList.add('hidden');
      return;
    }
    this.afkSecondsEl.textContent = String(Math.ceil(secondsLeft));
    this.afkTimerPillEl.classList.remove('hidden');
  }

  public updateProjections(items: NameplateProjection[], akamsiPos: { x: number; y: number }): void {
    // Anchor Akamsi speech bubble right below GERBANG MANCING sign, pointing at Akamsi's face
    // Keep the speech bubble in the left lane so it does not cover the right-side gift guide.
    const bx = Math.max(36, Math.min(210, akamsiPos.x - 535));
    const by = Math.max(790, Math.min(1060, akamsiPos.y - 35));
    this.bubbleWrapEl.style.left = `${bx}px`;
    this.bubbleWrapEl.style.top = `${by}px`;

    const activeIds = new Set<string>();
    for (const item of items) {
      activeIds.add(item.id);
      let el = this.nameplateEls.get(item.id);
      if (!el) {
        el = this.createNameplateEl(item);
        this.nameplateEls.set(item.id, el);
        this.nameplatesLayer.appendChild(el);
      }

      if (!item.visible) {
        el.style.display = 'none';
        continue;
      }

      el.style.display = 'flex';
      el.style.transform = `translate3d(${item.screenX}px, ${item.screenY}px, 0) translate(-50%, -100%) scale(${item.scale})`;
      el.style.zIndex = String(Math.round(item.scale * 100));
    }

    for (const [id, el] of this.nameplateEls.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this.nameplateEls.delete(id);
      }
    }
  }

  private createNameplateEl(item: NameplateProjection): HTMLDivElement {
    const el = document.createElement('div');
    el.className = `viewer-nameplate${item.isVip ? ' is-vip' : ''}`;

    const avatar = document.createElement('span');
    avatar.className = 'nameplate-avatar';
    if (item.avatarUrl) {
      const img = document.createElement('img');
      img.src = item.avatarUrl;
      img.alt = '';
      img.onerror = () => {
        img.remove();
        avatar.style.backgroundColor = hashColorForName(item.username);
        avatar.textContent = item.username.charAt(0).toUpperCase() || '?';
      };
      avatar.appendChild(img);
    } else {
      avatar.style.backgroundColor = hashColorForName(item.username);
      avatar.textContent = item.username.charAt(0).toUpperCase() || '?';
    }

    const label = document.createElement('span');
    label.className = 'nameplate-text';
    label.textContent = `@${item.username}`;

    el.append(avatar, label);
    return el;
  }

  private burstConfetti(count: number): void {
    const colors = ['#facc15', '#f472b6', '#22c55e', '#38bdf8', '#fb923c', '#a855f7'];
    for (let i = 0; i < count; i++) {
      this.confettiPieces.push({
        x: 140 + Math.random() * 800,
        y: 680 + Math.random() * 260,
        vx: (Math.random() - 0.5) * 420,
        vy: -240 - Math.random() * 340,
        w: 12 + Math.random() * 14,
        h: 8 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length],
      });
    }
    this.confettiActive = true;
  }

  private animateConfetti = (): void => {
    requestAnimationFrame(this.animateConfetti);
    if (!this.confettiActive && this.confettiPieces.length === 0) return;

    const ctx = this.confettiCtx;
    ctx.clearRect(0, 0, 1080, 1920);
    const dt = 0.016;

    for (let i = this.confettiPieces.length - 1; i >= 0; i--) {
      const p = this.confettiPieces[i];
      p.vy += 680 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;

      if (p.y > 1950) {
        this.confettiPieces.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }

    if (this.confettiPieces.length === 0) {
      this.confettiActive = false;
    }
  };
}
