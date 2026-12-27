import {
  CHALLENGES,
  type AppContext,
  type ChallengeMeta,
  type RoyalRank,
  type ScreenController,
  type UnicornAnim,
  type UnicornPose,
} from '../types';
import { drawUnicorn } from '../graphics/unicornRenderer';
import { drawRoyalUnicornEffect } from '../graphics/royalOverlay';
import {
  ParticleSystem,
  drawFluffyCloud,
  drawRainbowArc,
  drawRollingHills,
  drawStorybookSky,
} from '../graphics/particles';

const MAP_UNICORN_PHRASES: readonly string[] = [
  'Pick an adventure!',
  'Yay! Let us play!',
  'Wheee! Where shall we go?',
  'So much fun!',
];

interface CardPalette {
  tint: string;
  shadow: string;
}

const CARD_PALETTES: Record<ChallengeMeta['id'], CardPalette> = {
  'carrot-meadow': {
    tint: '#f3ffef',
    shadow: 'rgba(104, 189, 121, 0.42)',
  },
  'rainbow-course': {
    tint: '#eef8ff',
    shadow: 'rgba(110, 169, 232, 0.42)',
  },
  'starlight-hop': {
    tint: '#f6f0ff',
    shadow: 'rgba(155, 118, 232, 0.42)',
  },
  'sky-hoops': {
    tint: '#fff1f7',
    shadow: 'rgba(232, 114, 174, 0.42)',
  },
  'rainbow-ballet': {
    tint: '#fbf0fc',
    shadow: 'rgba(212, 126, 184, 0.42)',
  },
};

export function createWorldMapScreen(ctx: AppContext): ScreenController {
  let rootEl: HTMLElement | null = null;
  let canvasEl: HTMLCanvasElement | null = null;
  let heroStageEl: HTMLElement | null = null;
  let ctx2d: CanvasRenderingContext2D | null = null;
  let resizeObserver: ResizeObserver | null = null;

  let rafId: number | null = null;
  let lastFrameMs = 0;
  let elapsed = 0;

  let canvasW = 390;
  let canvasH = 844;
  let heroTop = 80;
  let heroHeight = 320;

  // Unicorn gentle meadow patrol state
  let unicornX = 195;
  let unicornY = 260;
  let unicornScale = 1.05;
  let unicornFacing: 1 | -1 = 1;
  let patrolMode: 'trot' | 'idle' = 'trot';
  let patrolTimer = 2.6;
  let happyTimer = 0;
  let happyDuration = 1.0;
  let tapCount = 0;
  let lastVoiceTime = -10;
  let sparkleTimer = 0.6;
  let royalRank: RoyalRank = 'unicorn';

  const particles = new ParticleSystem();

  function triggerHappyHop(duration = 1.0): void {
    happyDuration = duration;
    happyTimer = duration;
  }

  function updateLayoutMetrics(): void {
    if (!rootEl || !canvasEl) return;
    const rootRect = rootEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rootRect.width));
    const h = Math.max(1, Math.round(rootRect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const prevW = canvasW;
    canvasW = w;
    canvasH = h;

    if (canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
      canvasEl.width = Math.round(w * dpr);
      canvasEl.height = Math.round(h * dpr);
    }

    ctx2d = canvasEl.getContext('2d');
    if (ctx2d) {
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    if (heroStageEl) {
      const heroRect = heroStageEl.getBoundingClientRect();
      heroTop = Math.max(0, heroRect.top - rootRect.top);
      heroHeight = Math.max(110, heroRect.height);
    } else {
      heroTop = h * 0.14;
      heroHeight = h * 0.42;
    }

    unicornY = heroTop + heroHeight * 0.6;
    unicornScale = Math.max(0.82, Math.min(w / 260, heroHeight / 152, 1.72));

    // Keep unicorn neatly inside horizontal meadow bounds after rotation/resize
    const minX = w * 0.22;
    const maxX = w * 0.78;
    if (prevW > 0 && prevW !== w) {
      unicornX = (unicornX / prevW) * w;
    }
    unicornX = Math.max(minX, Math.min(maxX, unicornX));
  }

  function renderFrame(nowMs: number): void {
    if (!ctx2d) {
      rafId = window.requestAnimationFrame(renderFrame);
      return;
    }

    const dt = lastFrameMs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    elapsed += dt;

    if (happyTimer > 0) {
      happyTimer = Math.max(0, happyTimer - dt);
    } else {
      patrolTimer -= dt;
      if (patrolTimer <= 0) {
        if (patrolMode === 'trot') {
          patrolMode = 'idle';
          patrolTimer = 1.8 + Math.random() * 1.4;
        } else {
          patrolMode = 'trot';
          patrolTimer = 2.4 + Math.random() * 2.0;
        }
      }

      if (patrolMode === 'trot') {
        const speed = Math.max(36, Math.min(68, canvasW * 0.085));
        unicornX += unicornFacing * speed * dt;
        const leftBound = canvasW * 0.2;
        const rightBound = canvasW * 0.8;
        if (unicornX <= leftBound) {
          unicornX = leftBound;
          unicornFacing = 1;
        } else if (unicornX >= rightBound) {
          unicornX = rightBound;
          unicornFacing = -1;
        }
      }
    }

    sparkleTimer -= dt;
    if (sparkleTimer <= 0) {
      sparkleTimer = 1.1 + Math.random() * 0.9;
      particles.emitSparkles(
        canvasW * (0.15 + Math.random() * 0.7),
        heroTop + heroHeight * (0.18 + Math.random() * 0.55),
        2,
      );
    }

    particles.update(dt);

    const c = ctx2d;
    const w = canvasW;
    const h = canvasH;
    const hillBaseY = heroTop + heroHeight * 0.68;

    drawStorybookSky(c, w, h, 'rainbow', elapsed);

    // Big storybook rainbow arching over the valley
    const arcRadius = Math.max(150, Math.min(w * 0.48, heroHeight * 1.05));
    drawRainbowArc(
      c,
      w * 0.5,
      hillBaseY + 28,
      arcRadius,
      Math.max(16, arcRadius * 0.13),
      0.56,
    );

    // Drifting clouds
    const cloudA = ((elapsed * 11) % (w + 220)) - 110;
    const cloudB = ((elapsed * 7.5 + w * 0.48) % (w + 240)) - 120;
    const cloudC = ((elapsed * 14 + w * 0.8) % (w + 200)) - 100;
    drawFluffyCloud(c, cloudA, Math.max(40, heroTop + heroHeight * 0.14), 0.9, 0.9);
    drawFluffyCloud(c, cloudB, Math.max(26, heroTop + heroHeight * 0.06), 0.68, 0.82);
    drawFluffyCloud(c, cloudC, Math.max(58, heroTop + heroHeight * 0.25), 0.6, 0.78);

    // Rolling storybook valley hills
    drawRollingHills(c, w, h, hillBaseY, ['#c5f2b3', '#96e393', '#7ad383'], elapsed * 6);

    // Unicorn pose
    let anim: UnicornAnim = patrolMode;
    let bounceOffset = 0;
    let tilt = 0;
    if (happyTimer > 0) {
      anim = 'happy';
      const p = 1 - happyTimer / Math.max(0.01, happyDuration);
      bounceOffset = -Math.sin(p * Math.PI) * 30 * Math.min(unicornScale, 1.3);
      tilt = Math.sin(p * Math.PI * 2) * 0.08;
    }

    // Soft ground shadow
    const shadowScale = Math.max(0.65, 1 + bounceOffset / 95);
    c.save();
    c.fillStyle = 'rgba(67, 114, 70, 0.22)';
    c.beginPath();
    c.ellipse(
      unicornX,
      unicornY + unicornScale * 56,
      unicornScale * 52 * shadowScale,
      unicornScale * 12 * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.restore();

    const cfg = ctx.getUnicorn();
    const unicornPose: UnicornPose = {
      x: unicornX,
      y: unicornY,
      scale: unicornScale,
      facing: unicornFacing,
      anim,
      time: elapsed,
      tilt,
      bounceOffset,
    };
    const hasHeadwear =
      cfg.hat !== 'none' ||
      cfg.accessory === 'tiara' ||
      cfg.accessory === 'flower-crown';

    drawUnicorn(c, cfg, unicornPose);
    drawRoyalUnicornEffect(c, royalRank, unicornPose, hasHeadwear);

    particles.draw(c);

    rafId = window.requestAnimationFrame(renderFrame);
  }

  function handleCanvasTap(ev: PointerEvent): void {
    if (!canvasEl) return;
    ctx.sound.unlock();

    const rect = canvasEl.getBoundingClientRect();
    const tapX = ev.clientX - rect.left;
    const tapY = ev.clientY - rect.top;

    const dx = tapX - unicornX;
    const dy = tapY - unicornY;
    const hitRadius = Math.max(96, unicornScale * 95);

    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      triggerHappyHop(1.05);
      particles.emitHearts(unicornX, unicornY - unicornScale * 30, 7);
      particles.emitSparkles(unicornX, unicornY - unicornScale * 10, 14);
      ctx.sound.playGiggle();
      ctx.sound.playSparkle();

      tapCount += 1;
      if (elapsed - lastVoiceTime > 3.5) {
        lastVoiceTime = elapsed;
        ctx.sound.speak(MAP_UNICORN_PHRASES[(tapCount - 1) % MAP_UNICORN_PHRASES.length]);
      }
    } else {
      // Guide unicorn gently toward tapped spot on the meadow!
      if (tapX < unicornX - 24) {
        unicornFacing = -1;
      } else if (tapX > unicornX + 24) {
        unicornFacing = 1;
      }
      patrolMode = 'trot';
      patrolTimer = 2.6;
      particles.emitSparkles(tapX, tapY, 10);
      particles.emitCloudPuff(tapX, tapY, 3);
      ctx.sound.playSparkle();
    }
  }

  const onWindowResize = () => updateLayoutMetrics();

  return {
    mount(container: HTMLElement): void {
      container.innerHTML = '';
      particles.clear();
      lastFrameMs = 0;
      elapsed = 0;
      happyTimer = 0;
      tapCount = 0;

      const progress = ctx.getProgress();
      const exploreProgress = ctx.getExploreProgress();
      royalRank = exploreProgress.royalRank;
      const earnedSet = new Set(progress.earnedStickers);
      const allStickersEarned = CHALLENGES.every((ch) => earnedSet.has(ch.id));

      const screen = document.createElement('section');
      screen.className = 'world-map-screen';
      screen.setAttribute('aria-label', 'Unicorn Adventure World Map');
      rootEl = screen;

      // Full-bleed animated storybook meadow canvas
      const canvas = document.createElement('canvas');
      canvas.className = 'world-map-canvas';
      canvas.setAttribute('aria-label', 'Magical unicorn valley — tap your unicorn to make it hop!');
      canvas.addEventListener('pointerdown', handleCanvasTap);
      canvasEl = canvas;

      // Foreground interactive overlay
      const overlay = document.createElement('div');
      overlay.className = 'world-map-overlay';

      // Top HUD bar: Dress Up button + Star & 5-Sticker Progress pill
      const topBar = document.createElement('header');
      topBar.className = 'map-top-bar';

      const dressUpBtn = document.createElement('button');
      dressUpBtn.type = 'button';
      dressUpBtn.className = 'bubbly-btn bubbly-btn--cream map-dressup-btn';
      dressUpBtn.setAttribute('aria-label', 'Dress Up Your Unicorn');
      dressUpBtn.innerHTML = '<span class="btn-emoji" aria-hidden="true">🎨</span><span>Dress Up</span>';
      dressUpBtn.addEventListener('click', () => {
        ctx.sound.unlock();
        ctx.sound.playTap();
        ctx.navigate('customizer');
      });

      const progressPill = document.createElement('div');
      progressPill.className = 'map-progress-pill';
      progressPill.setAttribute(
        'aria-label',
        `${progress.totalStars} stars collected, ${earnedSet.size} of ${CHALLENGES.length} stickers earned`,
      );

      const starsCount = document.createElement('span');
      starsCount.className = 'map-stars-count';
      starsCount.innerHTML = `<span aria-hidden="true">⭐</span><span>${progress.totalStars}</span>`;

      const stickerSlots = document.createElement('div');
      stickerSlots.className = 'map-sticker-slots';
      for (const ch of CHALLENGES) {
        const slot = document.createElement('span');
        const earned = earnedSet.has(ch.id);
        slot.className = `sticker-slot${earned ? ' is-earned' : ''}`;
        slot.title = earned ? `${ch.badgeName} earned!` : ch.title;
        slot.textContent = ch.stickerEmoji;
        stickerSlots.append(slot);
      }

      progressPill.append(starsCount, stickerSlots);
      topBar.append(dressUpBtn, progressPill);

      // Middle Hero Meadow Window (measured for unicorn placement)
      const heroStage = document.createElement('div');
      heroStage.className = 'map-hero-stage';
      heroStageEl = heroStage;

      if (allStickersEarned) {
        const champBanner = document.createElement('button');
        champBanner.type = 'button';
        champBanner.className = 'map-champion-banner';
        champBanner.setAttribute('aria-label', 'Rainbow Unicorn Champion! Tap to celebrate!');
        champBanner.innerHTML = '<span aria-hidden="true">👑</span><span>Rainbow Champion!</span><span aria-hidden="true">🌈</span>';
        champBanner.addEventListener('click', () => {
          ctx.sound.unlock();
          ctx.sound.playFanfare();
          ctx.sound.speak('Hooray! You collected every rainbow sticker!');
          triggerHappyHop(1.2);
          particles.emitConfetti(unicornX, unicornY - unicornScale * 30, 32);
          particles.emitSparkles(unicornX, unicornY - unicornScale * 15, 18);
        });
        heroStage.append(champBanner);
      }

      // Bottom Adventure Hub: Featured Open-World Explorer + 5 Mini-Game Cards
      const bottomHub = document.createElement('div');
      bottomHub.className = 'map-bottom-hub';

      const exploreBtn = document.createElement('button');
      exploreBtn.type = 'button';
      exploreBtn.className = `explore-world-banner${
        royalRank === 'queen'
          ? ' is-queen'
          : royalRank === 'princess'
            ? ' is-princess'
            : ''
      }`;
      const rankLabel =
        royalRank === 'queen'
          ? 'Queen Unicorn'
          : royalRank === 'princess'
            ? 'Princess Unicorn'
            : null;
      exploreBtn.setAttribute(
        'aria-label',
        rankLabel ? `Explore World — ${rankLabel}` : 'Explore World',
      );

      const exploreEmblem = document.createElement('span');
      exploreEmblem.className = 'explore-world-emblem';
      exploreEmblem.setAttribute('aria-hidden', 'true');
      exploreEmblem.textContent = '🗺️';

      const exploreCopy = document.createElement('div');
      exploreCopy.className = 'explore-world-copy';

      const exploreTitle = document.createElement('span');
      exploreTitle.className = 'explore-world-title';
      exploreTitle.textContent = 'Explore World';

      const exploreIcons = document.createElement('span');
      exploreIcons.className = 'explore-world-icons';
      exploreIcons.setAttribute('aria-hidden', 'true');
      exploreIcons.textContent = '🥕 ⭐ 🦋 👑';

      exploreCopy.append(exploreTitle, exploreIcons);

      const exploreBadge = document.createElement('span');
      exploreBadge.className = `explore-world-badge${
        royalRank === 'queen'
          ? ' explore-world-badge--queen'
          : royalRank === 'princess'
            ? ' explore-world-badge--princess'
            : ''
      }`;
      exploreBadge.textContent =
        royalRank === 'queen'
          ? '👑 Queen'
          : royalRank === 'princess'
            ? '👑 Princess'
            : '✨ Play!';

      exploreBtn.append(exploreEmblem, exploreCopy, exploreBadge);
      exploreBtn.addEventListener('click', () => {
        ctx.sound.unlock();
        ctx.sound.playSparkle();
        ctx.navigate('open-world');
      });

      // Bottom Adventure Cards (ALL 5 unlocked in Free-Play Hub!)
      const cardsDeck = document.createElement('nav');
      cardsDeck.className = 'map-cards-deck';
      cardsDeck.setAttribute('aria-label', 'Choose a unicorn adventure');

      for (const challenge of CHALLENGES) {
        const completions = progress.completedCounts[challenge.id] ?? 0;
        const isCompleted = earnedSet.has(challenge.id) || completions > 0;
        const palette = CARD_PALETTES[challenge.id];

        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'challenge-card';
        card.style.setProperty('--card-theme', challenge.themeColor);
        card.style.setProperty('--card-accent', challenge.accentColor);
        card.style.setProperty('--card-tint', palette.tint);
        card.style.setProperty('--card-shadow', palette.shadow);
        card.setAttribute('aria-label', `Play ${challenge.title}`);

        const emblem = document.createElement('span');
        emblem.className = 'challenge-card-emblem';
        emblem.setAttribute('aria-hidden', 'true');
        emblem.textContent = challenge.stickerEmoji;

        const info = document.createElement('div');
        info.className = 'challenge-card-info';

        const title = document.createElement('span');
        title.className = 'challenge-card-title';
        title.textContent = challenge.title;

        const badge = document.createElement('span');
        badge.className = 'challenge-card-badge';
        badge.textContent = isCompleted
          ? `⭐ ×${completions * 3}`
          : '▶ Play!';

        info.append(title, badge);
        card.append(emblem, info);

        if (isCompleted) {
          const check = document.createElement('span');
          check.className = 'challenge-card-check';
          check.setAttribute('aria-label', 'Sticker earned');
          check.textContent = '✓';
          card.append(check);
        }

        card.addEventListener('click', () => {
          ctx.sound.unlock();
          ctx.sound.playSparkle();
          ctx.navigate(challenge.id);
        });

        cardsDeck.append(card);
      }

      bottomHub.append(exploreBtn, cardsDeck);
      overlay.append(topBar, heroStage, bottomHub);
      screen.append(canvas, overlay);
      container.append(screen);

      unicornX = (rootEl.getBoundingClientRect().width || 390) * 0.5;
      updateLayoutMetrics();

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => updateLayoutMetrics());
        resizeObserver.observe(screen);
        resizeObserver.observe(heroStage);
      }
      window.addEventListener('resize', onWindowResize);

      // Gentle entrance sparkles
      particles.emitSparkles(unicornX, unicornY - 12, 10);
      rafId = window.requestAnimationFrame(renderFrame);
    },

    unmount(): void {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      window.removeEventListener('resize', onWindowResize);
      if (canvasEl) {
        canvasEl.removeEventListener('pointerdown', handleCanvasTap);
      }
      particles.clear();
      rootEl?.remove();
      rootEl = null;
      canvasEl = null;
      heroStageEl = null;
      ctx2d = null;
    },
  };
}
