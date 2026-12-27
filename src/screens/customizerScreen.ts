import {
  ACCESSORIES,
  BODY_COLORS,
  HAT_STYLES,
  HORN_STYLES,
  MANE_COLORS,
  MANE_STYLES,
  WING_STYLES,
  createRandomUnicornConfig,
  type AppContext,
  type ColorOption,
  type ScreenController,
  type StyleOption,
  type UnicornAnim,
  type UnicornConfig,
} from '../types';
import { drawUnicorn } from '../graphics/unicornRenderer';
import {
  ParticleSystem,
  drawFluffyCloud,
  drawRainbowArc,
  drawRollingHills,
  drawStorybookSky,
} from '../graphics/particles';

type CategoryKey = keyof UnicornConfig;

interface CategoryTabDef {
  readonly key: CategoryKey;
  readonly icon: string;
  readonly label: string;
}

const CATEGORY_TABS: readonly CategoryTabDef[] = [
  { key: 'bodyColor', icon: '🎨', label: 'Coat' },
  { key: 'maneColor', icon: '🌈', label: 'Mane' },
  { key: 'maneStyle', icon: '✨', label: 'Style' },
  { key: 'hornStyle', icon: '🦄', label: 'Horn' },
  { key: 'wingStyle', icon: '🦋', label: 'Wings' },
  { key: 'hat', icon: '👒', label: 'Hats' },
  { key: 'accessory', icon: '👑', label: 'Extras' },
] as const;

const PET_PHRASES: readonly string[] = [
  'So sparkly!',
  'You look magical!',
  'Hehe, that tickles!',
  'What a pretty unicorn!',
  'Yay! Ready to shine!',
];

interface DaisyFlower {
  xFrac: number;
  yOffset: number;
  petalColor: string;
  size: number;
  phase: number;
}

const MEADOW_DAISIES: readonly DaisyFlower[] = [
  { xFrac: 0.12, yOffset: 24, petalColor: '#fff6a9', size: 6, phase: 0.2 },
  { xFrac: 0.24, yOffset: 38, petalColor: '#ffd4ec', size: 7, phase: 1.4 },
  { xFrac: 0.78, yOffset: 32, petalColor: '#ffffff', size: 6.5, phase: 2.1 },
  { xFrac: 0.89, yOffset: 20, petalColor: '#ffe0f2', size: 6, phase: 3.5 },
  { xFrac: 0.65, yOffset: 44, petalColor: '#fff4b8', size: 5.5, phase: 4.3 },
];

function configsEqual(a: UnicornConfig, b: UnicornConfig): boolean {
  return (
    a.bodyColor === b.bodyColor &&
    a.maneColor === b.maneColor &&
    a.maneStyle === b.maneStyle &&
    a.hornStyle === b.hornStyle &&
    a.wingStyle === b.wingStyle &&
    a.accessory === b.accessory &&
    a.hat === b.hat
  );
}

export function createCustomizerScreen(ctx: AppContext): ScreenController {
  let rootEl: HTMLElement | null = null;
  let stageEl: HTMLElement | null = null;
  let canvasEl: HTMLCanvasElement | null = null;
  let ctx2d: CanvasRenderingContext2D | null = null;
  let optionsGridEl: HTMLElement | null = null;
  let petHintEl: HTMLElement | null = null;
  let tabButtons = new Map<CategoryKey, HTMLButtonElement>();

  let resizeObserver: ResizeObserver | null = null;
  let rafId: number | null = null;
  let lastFrameMs = 0;
  let elapsed = 0;

  let activeCategory: CategoryKey = 'bodyColor';
  let stageWidth = 375;
  let stageHeight = 280;
  let unicornX = 187;
  let unicornY = 152;
  let unicornScale = 1.25;

  let happyTimer = 0;
  let happyDuration = 1.1;
  let petCount = 0;
  let lastVoiceTime = -10;
  let ambientSparkleTimer = 0.7;

  const particles = new ParticleSystem();

  function triggerHappyBounce(duration = 0.95): void {
    happyDuration = duration;
    happyTimer = duration;
  }

  function resizeCanvas(): void {
    if (!stageEl || !canvasEl) return;
    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    stageWidth = w;
    stageHeight = h;

    if (canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
      canvasEl.width = Math.round(w * dpr);
      canvasEl.height = Math.round(h * dpr);
    }

    ctx2d = canvasEl.getContext('2d');
    if (ctx2d) {
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    unicornX = w * 0.5;
    unicornY = h * 0.57;
    unicornScale = Math.max(1.05, Math.min(w / 205, h / 175, 2.2));
  }

  function drawMeadowFlowers(c: CanvasRenderingContext2D, w: number, baseY: number, t: number): void {
    for (const daisy of MEADOW_DAISIES) {
      const fx = daisy.xFrac * w;
      const fy = baseY + daisy.yOffset + Math.sin(t * 1.8 + daisy.phase) * 1.5;
      const r = daisy.size;

      c.save();
      c.translate(fx, fy);
      c.fillStyle = daisy.petalColor;
      for (let i = 0; i < 5; i++) {
        const angle = (i * Math.PI * 2) / 5 + Math.sin(t + daisy.phase) * 0.08;
        c.beginPath();
        c.arc(Math.cos(angle) * r * 0.75, Math.sin(angle) * r * 0.75, r * 0.52, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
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
    }

    ambientSparkleTimer -= dt;
    if (ambientSparkleTimer <= 0) {
      ambientSparkleTimer = 1.4 + Math.random() * 1.1;
      const sx = unicornX + (Math.random() - 0.5) * unicornScale * 130;
      const sy = unicornY + (Math.random() - 0.55) * unicornScale * 110;
      particles.emitSparkles(sx, sy, 2);
    }

    particles.update(dt);

    const c = ctx2d;
    const w = stageWidth;
    const h = stageHeight;
    const hillBaseY = h * 0.74;

    drawStorybookSky(c, w, h, 'meadow', elapsed);

    // Soft pastel rainbow arc framing the unicorn
    const rainbowRadius = Math.max(115, Math.min(w * 0.46, h * 0.72));
    drawRainbowArc(c, w * 0.5, hillBaseY + 18, rainbowRadius, Math.max(14, rainbowRadius * 0.14), 0.55);

    // Drifting fluffy clouds
    const cloud1X = ((elapsed * 12) % (w + 180)) - 90;
    const cloud2X = ((elapsed * 8 + w * 0.55) % (w + 200)) - 100;
    drawFluffyCloud(c, cloud1X, h * 0.2, 0.85, 0.9);
    drawFluffyCloud(c, cloud2X, h * 0.14, 0.65, 0.82);

    // Lush rolling hills
    drawRollingHills(c, w, h, hillBaseY, ['#c2f0b0', '#8fe28d'], elapsed * 3);
    drawMeadowFlowers(c, w, hillBaseY, elapsed);

    // Compute joyful bounce arc when tapped/customized
    let anim: UnicornAnim = 'idle';
    let bounceOffset = 0;
    let tilt = 0;
    if (happyTimer > 0) {
      anim = 'happy';
      const progress = 1 - happyTimer / Math.max(0.01, happyDuration);
      bounceOffset = -Math.sin(progress * Math.PI) * 26 * Math.min(unicornScale, 1.35);
      tilt = Math.sin(progress * Math.PI * 2) * 0.08;
    }

    // Soft ground shadow beneath hooves
    const shadowScale = Math.max(0.65, 1 + bounceOffset / 95);
    c.save();
    c.fillStyle = 'rgba(75, 118, 72, 0.2)';
    c.beginPath();
    c.ellipse(
      unicornX,
      unicornY + unicornScale * 56,
      unicornScale * 54 * shadowScale,
      unicornScale * 13 * shadowScale,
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
      anim,
      time: elapsed,
      tilt,
      bounceOffset,
    });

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
    const hitRadius = Math.max(105, unicornScale * 95);

    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      triggerHappyBounce(1.15);
      particles.emitHearts(unicornX, unicornY - unicornScale * 34, 7);
      particles.emitSparkles(unicornX, unicornY - unicornScale * 12, 14);
      ctx.sound.playGiggle();
      ctx.sound.playSparkle();

      if (petHintEl) {
        petHintEl.classList.add('is-hidden');
      }

      petCount += 1;
      if ((petCount === 1 || petCount % 2 === 1) && elapsed - lastVoiceTime > 3.2) {
        lastVoiceTime = elapsed;
        const phrase = PET_PHRASES[(petCount - 1) % PET_PHRASES.length];
        ctx.sound.speak(phrase);
      }
    } else {
      particles.emitSparkles(tapX, tapY, 10);
      particles.emitCloudPuff(tapX, tapY, 4);
      ctx.sound.playSparkle();
    }
  }

  function applyConfigChange(next: UnicornConfig, burstConfetti = false): void {
    ctx.sound.unlock();
    ctx.setUnicorn(next);
    triggerHappyBounce(burstConfetti ? 1.1 : 0.72);
    particles.emitSparkles(unicornX, unicornY - unicornScale * 10, burstConfetti ? 18 : 12);
    if (burstConfetti) {
      particles.emitConfetti(unicornX, unicornY - unicornScale * 26, 22);
      particles.emitHearts(unicornX, unicornY - unicornScale * 30, 5);
    }
    renderOptions();
  }

  function renderColorSwatches<TId extends string>(
    options: readonly ColorOption<TId>[],
    currentId: TId,
    onSelect: (id: TId) => void,
  ): void {
    if (!optionsGridEl) return;
    optionsGridEl.className = 'options-grid';
    optionsGridEl.innerHTML = '';

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = opt.id === currentId;
      btn.className = `swatch-btn${isSelected ? ' is-selected' : ''}`;
      btn.setAttribute('aria-label', opt.label);
      btn.setAttribute('aria-pressed', String(isSelected));

      const dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.background = opt.swatch;
      if (opt.id === 'rainbow') {
        dot.textContent = '✨';
      }

      const label = document.createElement('span');
      label.className = 'swatch-label';
      label.textContent = opt.label.split(' ')[0];

      btn.append(dot, label);

      if (isSelected) {
        const check = document.createElement('span');
        check.className = 'swatch-check';
        check.setAttribute('aria-hidden', 'true');
        check.textContent = '✓';
        btn.append(check);
      }

      btn.addEventListener('click', () => {
        ctx.sound.playTap();
        ctx.sound.playSparkle();
        onSelect(opt.id);
      });

      optionsGridEl.append(btn);
    }
  }

  function renderStylePills<TId extends string>(
    options: readonly StyleOption<TId>[],
    currentId: TId,
    onSelect: (id: TId) => void,
  ): void {
    if (!optionsGridEl) return;
    optionsGridEl.className = 'options-grid options-grid--styles';
    optionsGridEl.innerHTML = '';

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = opt.id === currentId;
      btn.className = `style-pill-btn${isSelected ? ' is-selected' : ''}`;
      btn.setAttribute('aria-label', opt.label);
      btn.setAttribute('aria-pressed', String(isSelected));

      const icon = document.createElement('span');
      icon.className = 'style-pill-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = opt.emoji;
      if (opt.swatch) {
        icon.style.background = opt.swatch;
      }

      const label = document.createElement('span');
      label.className = 'style-pill-label';
      label.textContent = opt.label;

      btn.append(icon, label);

      if (isSelected) {
        const check = document.createElement('span');
        check.className = 'swatch-check';
        check.setAttribute('aria-hidden', 'true');
        check.textContent = '✓';
        btn.append(check);
      }

      btn.addEventListener('click', () => {
        ctx.sound.playTap();
        ctx.sound.playSparkle();
        onSelect(opt.id);
      });

      optionsGridEl.append(btn);
    }
  }

  function renderOptions(): void {
    const config = ctx.getUnicorn();
    for (const [key, btn] of tabButtons) {
      const active = key === activeCategory;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }

    switch (activeCategory) {
      case 'bodyColor':
        renderColorSwatches(BODY_COLORS, config.bodyColor, (bodyColor) => {
          applyConfigChange({ ...ctx.getUnicorn(), bodyColor });
        });
        break;
      case 'maneColor':
        renderColorSwatches(MANE_COLORS, config.maneColor, (maneColor) => {
          applyConfigChange({ ...ctx.getUnicorn(), maneColor });
        });
        break;
      case 'maneStyle':
        renderStylePills(MANE_STYLES, config.maneStyle, (maneStyle) => {
          applyConfigChange({ ...ctx.getUnicorn(), maneStyle });
        });
        break;
      case 'hornStyle':
        renderStylePills(HORN_STYLES, config.hornStyle, (hornStyle) => {
          applyConfigChange({ ...ctx.getUnicorn(), hornStyle });
        });
        break;
      case 'wingStyle':
        renderStylePills(WING_STYLES, config.wingStyle, (wingStyle) => {
          applyConfigChange({ ...ctx.getUnicorn(), wingStyle });
        });
        break;
      case 'hat':
        renderStylePills(HAT_STYLES, config.hat, (hat) => {
          applyConfigChange({ ...ctx.getUnicorn(), hat });
        });
        break;
      case 'accessory':
        renderStylePills(ACCESSORIES, config.accessory, (accessory) => {
          applyConfigChange({ ...ctx.getUnicorn(), accessory });
        });
        break;
    }
  }

  function handleSurpriseMe(): void {
    ctx.sound.unlock();
    const current = ctx.getUnicorn();
    let candidate = createRandomUnicornConfig();
    for (let i = 0; i < 3 && configsEqual(candidate, current); i++) {
      candidate = createRandomUnicornConfig();
    }
    ctx.sound.playSparkle();
    ctx.sound.playGiggle();
    applyConfigChange(candidate, true);
  }

  function handlePlay(): void {
    ctx.sound.unlock();
    ctx.sound.playFanfare();
    ctx.sound.speak("Let's go on an adventure!");
    ctx.navigate('map');
  }

  const onWindowResize = () => resizeCanvas();

  return {
    mount(container: HTMLElement): void {
      container.innerHTML = '';
      particles.clear();
      tabButtons = new Map();
      lastFrameMs = 0;
      elapsed = 0;
      happyTimer = 0;
      petCount = 0;

      const screen = document.createElement('section');
      screen.className = 'customizer-screen';
      screen.setAttribute('aria-label', 'Unicorn Dress Up');
      rootEl = screen;

      // Top / Left Live Canvas Stage
      const stage = document.createElement('div');
      stage.className = 'customizer-stage';
      stageEl = stage;

      const canvas = document.createElement('canvas');
      canvas.className = 'customizer-canvas';
      canvas.setAttribute('aria-label', 'Your unicorn preview — tap to make it jump!');
      canvas.addEventListener('pointerdown', handleCanvasTap);
      canvasEl = canvas;

      const titleBadge = document.createElement('div');
      titleBadge.className = 'customizer-title-badge';
      titleBadge.innerHTML = '<span aria-hidden="true">🦄</span><span>My Unicorn</span>';

      const petHint = document.createElement('div');
      petHint.className = 'customizer-pet-hint';
      petHint.textContent = '✨ Tap me!';
      petHintEl = petHint;

      stage.append(canvas, titleBadge, petHint);

      // Bottom / Right Controls Tray
      const tray = document.createElement('div');
      tray.className = 'customizer-tray';

      const tabsRow = document.createElement('div');
      tabsRow.className = 'category-tabs';
      tabsRow.setAttribute('role', 'tablist');
      tabsRow.setAttribute('aria-label', 'Unicorn customization categories');

      for (const tab of CATEGORY_TABS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'category-tab';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-label', tab.label);
        btn.innerHTML = `<span class="category-tab-icon" aria-hidden="true">${tab.icon}</span><span class="category-tab-label">${tab.label}</span>`;
        btn.addEventListener('click', () => {
          ctx.sound.unlock();
          ctx.sound.playTap();
          activeCategory = tab.key;
          renderOptions();
        });
        tabButtons.set(tab.key, btn);
        tabsRow.append(btn);
      }

      const optionsScroll = document.createElement('div');
      optionsScroll.className = 'options-scroll';
      const optionsGrid = document.createElement('div');
      optionsGrid.className = 'options-grid';
      optionsGridEl = optionsGrid;
      optionsScroll.append(optionsGrid);

      // Action row: Surprise Me + Let's Play!
      const actionsRow = document.createElement('div');
      actionsRow.className = 'customizer-actions';

      const surpriseBtn = document.createElement('button');
      surpriseBtn.type = 'button';
      surpriseBtn.className = 'bubbly-btn bubbly-btn--magic surprise-btn';
      surpriseBtn.setAttribute('aria-label', 'Surprise Me');
      surpriseBtn.innerHTML = '<span class="btn-emoji" aria-hidden="true">🎲</span><span>Surprise!</span>';
      surpriseBtn.addEventListener('click', handleSurpriseMe);

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'bubbly-btn bubbly-btn--rainbow play-cta-btn';
      playBtn.setAttribute('aria-label', "Let's Play!");
      playBtn.innerHTML = '<span class="btn-emoji" aria-hidden="true">🗺️</span><span>Play!</span>';
      playBtn.addEventListener('click', handlePlay);

      actionsRow.append(surpriseBtn, playBtn);

      tray.append(tabsRow, optionsScroll, actionsRow);
      screen.append(stage, tray);
      container.append(screen);

      renderOptions();
      resizeCanvas();

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => resizeCanvas());
        resizeObserver.observe(stage);
      }
      window.addEventListener('resize', onWindowResize);

      // Friendly welcome sparkle burst
      particles.emitSparkles(unicornX, unicornY - unicornScale * 18, 12);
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
      tabButtons.clear();
      rootEl?.remove();
      rootEl = null;
      stageEl = null;
      canvasEl = null;
      ctx2d = null;
      optionsGridEl = null;
      petHintEl = null;
    },
  };
}
