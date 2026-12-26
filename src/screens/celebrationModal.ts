import type { AppContext, CelebrationOptions } from '../types';
import { drawUnicorn } from '../graphics/unicornRenderer';
import { ParticleSystem, drawRainbowArc } from '../graphics/particles';

export interface CelebrationModalController {
  show(opts: CelebrationOptions): void;
  hide(): void;
}

export function createCelebrationModal(ctx: AppContext): CelebrationModalController {
  let overlayEl: HTMLElement | null = null;
  let canvasEl: HTMLCanvasElement | null = null;
  let stageEl: HTMLElement | null = null;
  let ctx2d: CanvasRenderingContext2D | null = null;
  let resizeObserver: ResizeObserver | null = null;

  let rafId: number | null = null;
  let lastFrameMs = 0;
  let elapsed = 0;
  let burstTimer = 0;

  let canvasW = 390;
  let canvasH = 844;
  let unicornX = 195;
  let unicornY = 260;
  let unicornScale = 1.1;

  const particles = new ParticleSystem();

  function updateMetrics(): void {
    if (!overlayEl || !canvasEl) return;
    const overlayRect = overlayEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(overlayRect.width));
    const h = Math.max(1, Math.round(overlayRect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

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

    if (stageEl) {
      const stageRect = stageEl.getBoundingClientRect();
      const stageW = Math.max(100, stageRect.width);
      const stageH = Math.max(100, stageRect.height);
      unicornX = stageRect.left - overlayRect.left + stageW * 0.5;
      unicornY = stageRect.top - overlayRect.top + stageH * 0.58;
      unicornScale = Math.max(0.9, Math.min(stageW / 185, stageH / 152, 1.72));
    } else {
      unicornX = w * 0.5;
      unicornY = h * 0.34;
      unicornScale = Math.max(0.75, Math.min(w / 280, h / 420, 1.35));
    }
  }

  function emitCelebrationBurst(): void {
    particles.emitConfetti(canvasW * (0.18 + Math.random() * 0.64), canvasH * 0.16, 18);
    particles.emitSparkles(
      unicornX + (Math.random() - 0.5) * unicornScale * 130,
      unicornY + (Math.random() - 0.5) * unicornScale * 90,
      10,
    );
  }

  function renderFrame(nowMs: number): void {
    if (!ctx2d) {
      rafId = window.requestAnimationFrame(renderFrame);
      return;
    }

    const dt = lastFrameMs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    elapsed += dt;

    burstTimer -= dt;
    if (burstTimer <= 0) {
      burstTimer = 0.85;
      emitCelebrationBurst();
    }

    particles.update(dt);

    const c = ctx2d;
    c.clearRect(0, 0, canvasW, canvasH);

    // Subtle rainbow halo behind the dancing unicorn
    const haloRadius = Math.max(76, unicornScale * 86);
    drawRainbowArc(
      c,
      unicornX,
      unicornY + unicornScale * 34,
      haloRadius,
      Math.max(10, haloRadius * 0.16),
      0.55,
    );

    // Joyful bouncing dance
    const bounceOffset = -Math.abs(Math.sin(elapsed * 5.2)) * 22 * Math.min(unicornScale, 1.25);
    const tilt = Math.sin(elapsed * 5.2) * 0.08;

    // Soft sparkly shadow under hooves
    const shadowScale = Math.max(0.7, 1 + bounceOffset / 90);
    c.save();
    c.fillStyle = 'rgba(130, 82, 178, 0.18)';
    c.beginPath();
    c.ellipse(
      unicornX,
      unicornY + unicornScale * 56,
      unicornScale * 50 * shadowScale,
      unicornScale * 12 * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.restore();

    drawUnicorn(c, ctx.getUnicorn(), {
      x: unicornX,
      y: unicornY,
      scale: unicornScale,
      facing: 1,
      anim: 'happy',
      time: elapsed,
      tilt,
      bounceOffset,
    });

    particles.draw(c);

    rafId = window.requestAnimationFrame(renderFrame);
  }

  function handleOverlayTap(ev: PointerEvent): void {
    if (!overlayEl) return;
    const target = ev.target as HTMLElement | null;
    if (target && target.closest('button')) return;

    ctx.sound.unlock();
    const rect = overlayEl.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    particles.emitConfetti(x, y, 22);
    particles.emitHearts(x, y - 10, 6);
    particles.emitSparkles(x, y, 12);
    ctx.sound.playGiggle();
    ctx.sound.playSparkle();
  }

  const onWindowResize = () => updateMetrics();

  function hide(): void {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    window.removeEventListener('resize', onWindowResize);
    if (overlayEl) {
      overlayEl.removeEventListener('pointerdown', handleOverlayTap);
    }
    particles.clear();
    overlayEl?.remove();
    overlayEl = null;
    canvasEl = null;
    stageEl = null;
    ctx2d = null;
  }

  function show(opts: CelebrationOptions): void {
    hide();

    lastFrameMs = 0;
    elapsed = 0;
    burstTimer = 0.25;

    const overlay = document.createElement('div');
    overlay.className = 'celebration-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', opts.title);
    overlay.addEventListener('pointerdown', handleOverlayTap);
    overlayEl = overlay;

    const canvas = document.createElement('canvas');
    canvas.className = 'celebration-canvas';
    canvasEl = canvas;

    const card = document.createElement('div');
    card.className = 'celebration-card';

    // Dedicated transparent stage window where the animated unicorn dances on the canvas
    const stage = document.createElement('div');
    stage.className = 'celebration-unicorn-stage';
    stage.setAttribute('aria-hidden', 'true');
    stageEl = stage;

    const body = document.createElement('div');
    body.className = 'celebration-body';

    const stickerRow = document.createElement('div');
    stickerRow.className = 'celebration-sticker-row';

    const stickerBadge = document.createElement('span');
    stickerBadge.className = 'celebration-sticker';
    stickerBadge.setAttribute('aria-label', 'Earned sticker');
    stickerBadge.textContent = opts.stickerEmoji;

    const starCount = Math.max(1, Math.min(3, Math.round(opts.starsEarned || 3)));
    const starsRow = document.createElement('div');
    starsRow.className = 'celebration-stars';
    starsRow.setAttribute('aria-label', `${starCount} stars earned`);
    for (let i = 0; i < starCount; i++) {
      const star = document.createElement('span');
      star.className = 'celebration-star';
      star.setAttribute('aria-hidden', 'true');
      star.textContent = '⭐';
      starsRow.append(star);
    }

    stickerRow.append(stickerBadge, starsRow);

    const title = document.createElement('h2');
    title.className = 'celebration-title';
    title.textContent = opts.title;

    const actions = document.createElement('div');
    actions.className = 'celebration-actions';

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'bubbly-btn bubbly-btn--sky celebration-btn';
    replayBtn.setAttribute('aria-label', 'Play Again');
    replayBtn.innerHTML = '<span class="btn-emoji" aria-hidden="true">🔄</span><span>Replay</span>';
    replayBtn.addEventListener('click', () => {
      ctx.sound.unlock();
      ctx.sound.playTap();
      hide();
      opts.onReplay();
    });

    const mapBtn = document.createElement('button');
    mapBtn.type = 'button';
    mapBtn.className = 'bubbly-btn bubbly-btn--rainbow celebration-btn';
    mapBtn.setAttribute('aria-label', 'Back to World Map');
    mapBtn.innerHTML = '<span class="btn-emoji" aria-hidden="true">🗺️</span><span>World Map</span>';
    mapBtn.addEventListener('click', () => {
      ctx.sound.unlock();
      ctx.sound.playTap();
      hide();
      opts.onMap();
    });

    actions.append(replayBtn, mapBtn);
    body.append(stickerRow, title, actions);
    card.append(stage, body);
    overlay.append(canvas, card);

    const host = document.getElementById('app') ?? document.body;
    host.append(overlay);

    updateMetrics();

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateMetrics());
      resizeObserver.observe(overlay);
      resizeObserver.observe(stage);
    }
    window.addEventListener('resize', onWindowResize);

    // Big initial celebratory burst + fanfare + spoken praise
    particles.emitConfetti(canvasW * 0.25, canvasH * 0.22, 26);
    particles.emitConfetti(canvasW * 0.75, canvasH * 0.22, 26);
    particles.emitSparkles(unicornX, unicornY - 12, 18);
    particles.emitHearts(unicornX, unicornY - 30, 8);

    ctx.sound.playFanfare();
    ctx.sound.speak(opts.voiceLine);

    rafId = window.requestAnimationFrame(renderFrame);
  }

  return { show, hide };
}
