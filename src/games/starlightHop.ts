import {
  getChallengeMeta,
  type AppContext,
  type ScreenController,
  type UnicornAnim,
  type UnicornPose,
} from '../types';
import { drawUnicorn } from '../graphics/unicornRenderer';
import {
  ParticleSystem,
  drawFluffyCloud,
  drawRainbowArc,
  drawStorybookSky,
} from '../graphics/particles';

interface DriftingCloud {
  nx: number;
  ny: number;
  scale: number;
  speed: number;
  bobAmp: number;
  bobPhase: number;
  tint: string;
  opacity: number;
}

interface CollectibleStar {
  id: number;
  nx: number;
  ny: number;
  x: number;
  y: number;
  vnx: number;
  vny: number;
  bobPhase: number;
  spinPhase: number;
  color: string;
  glowColor: string;
  size: number;
  spawnAge: number;
}

interface StarComet {
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  progress: number;
  duration: number;
  color: string;
  onArrive: () => void;
  arrived: boolean;
}

interface RainbowRing {
  nx: number;
  ny: number;
  x: number;
  y: number;
  vnx: number;
  bobPhase: number;
  radius: number;
  age: number;
  passed: boolean;
  dissolveAge: number;
}

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

interface TouchGlow {
  x: number;
  y: number;
  age: number;
  duration: number;
}

interface SkyBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  topHudClearance: number;
  moonX: number;
  moonY: number;
  moonRadius: number;
}

const STAR_PALETTE: readonly { fill: string; glow: string }[] = [
  { fill: '#FFE26A', glow: 'rgba(255, 226, 106, 0.72)' },
  { fill: '#FFD166', glow: 'rgba(255, 209, 102, 0.72)' },
  { fill: '#FFB8E6', glow: 'rgba(255, 184, 230, 0.7)' },
  { fill: '#9EE8FF', glow: 'rgba(158, 232, 255, 0.7)' },
  { fill: '#D0B8FF', glow: 'rgba(208, 184, 255, 0.7)' },
  { fill: '#A8F5D4', glow: 'rgba(168, 245, 212, 0.7)' },
];

const RIBBON_COLORS = [
  'rgba(255, 138, 196, 0.58)',
  'rgba(255, 214, 102, 0.58)',
  'rgba(120, 238, 214, 0.55)',
  'rgba(130, 198, 255, 0.55)',
  'rgba(200, 155, 255, 0.58)',
];

const CLOUD_TINTS = [
  'rgba(255, 194, 232, 0.34)',
  'rgba(198, 178, 255, 0.34)',
  'rgba(162, 226, 255, 0.32)',
  'rgba(255, 230, 178, 0.3)',
];

const TARGET_ACTIVE_STARS = 4;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createStarlightHopGame(ctx: AppContext): ScreenController {
  const meta = getChallengeMeta('starlight-hop');
  const targetCount = meta.targetCount;

  let mounted = false;
  let root: HTMLDivElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let canvasCtx: CanvasRenderingContext2D | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId = 0;
  let lastTimestamp = 0;
  let elapsed = 0;

  let width = 375;
  let height = 667;
  let dpr = 1;

  // HUD references
  let starSlots: HTMLSpanElement[] = [];
  let countBadgeEl: HTMLSpanElement | null = null;

  // Game entities & state
  const particles = new ParticleSystem();
  let clouds: DriftingCloud[] = [];
  let stars: CollectibleStar[] = [];
  let comets: StarComet[] = [];
  let rainbowRing: RainbowRing | null = null;
  let trail: TrailPoint[] = [];
  let touchGlows: TouchGlow[] = [];

  let nextStarId = 1;
  let starsCaught = 0;
  let moonWakeTarget = 0;
  let moonWakeVisual = 0;
  let moonPulse = 0;
  let moonAwakeBurst = 0;
  let ringSpawnTimer = 4.2;
  let victoryTriggered = false;
  let pendingTimeouts: number[] = [];

  // Unicorn gliding state
  let unicornNx = 0.32;
  let unicornNy = 0.58;
  let unicornX = 0;
  let unicornY = 0;
  let unicornVx = 0;
  let unicornVy = 0;
  let targetNx = 0.32;
  let targetNy = 0.58;
  let targetX = 0;
  let targetY = 0;
  let isPointerDown = false;
  let activePointerId: number | null = null;

  let unicornFacing: 1 | -1 = 1;
  let unicornTilt = 0;
  let unicornScale = 0.85;
  let happyTimer = 0;
  let sparkleTrailTimer = 0;
  let trailSampleTimer = 0;

  function scheduleTimeout(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      pendingTimeouts = pendingTimeouts.filter((t) => t !== id);
      if (mounted) {
        fn();
      }
    }, ms);
    pendingTimeouts.push(id);
  }

  function clearAllTimeouts(): void {
    for (const id of pendingTimeouts) {
      window.clearTimeout(id);
    }
    pendingTimeouts = [];
  }

  function computeBounds(): SkyBounds {
    const isShortLandscape = height < 500 && width > height;
    const topHudClearance = isShortLandscape ? 74 : 96;
    const marginX = clamp(width * 0.09, 44, 88);
    const minX = marginX;
    const maxX = Math.max(minX + 120, width - marginX);
    const minY = topHudClearance + (isShortLandscape ? 30 : 44);
    const maxY = Math.max(minY + 120, height - (isShortLandscape ? 38 : 54));

    const moonRadius = clamp(Math.min(width, height) * 0.09, 34, 58);
    // Keep the Sleepy Smiling Crescent Moon comfortably below the top HUD and away from global audio buttons
    const moonX = isShortLandscape
      ? clamp(width * 0.84, width * 0.72, width - moonRadius - 26)
      : clamp(width * 0.78, width * 0.68, width - moonRadius - 24);
    const moonY = Math.max(
      topHudClearance + moonRadius + (isShortLandscape ? 12 : 18),
      height * (isShortLandscape ? 0.27 : 0.23),
    );

    return { minX, maxX, minY, maxY, topHudClearance, moonX, moonY, moonRadius };
  }

  function mapNormToSky(nx: number, ny: number, bounds: SkyBounds): { x: number; y: number } {
    return {
      x: bounds.minX + clamp(nx, 0, 1) * (bounds.maxX - bounds.minX),
      y: bounds.minY + clamp(ny, 0, 1) * (bounds.maxY - bounds.minY),
    };
  }

  function mapSkyToNorm(x: number, y: number, bounds: SkyBounds): { nx: number; ny: number } {
    const sx = Math.max(1, bounds.maxX - bounds.minX);
    const sy = Math.max(1, bounds.maxY - bounds.minY);
    return {
      nx: clamp((x - bounds.minX) / sx, 0, 1),
      ny: clamp((y - bounds.minY) / sy, 0, 1),
    };
  }

  function updateResponsiveLayout(): void {
    const bounds = computeBounds();
    unicornScale = clamp(Math.min(width, height) / 560, 0.58, 1.02);

    const uPos = mapNormToSky(unicornNx, unicornNy, bounds);
    unicornX = uPos.x;
    unicornY = uPos.y;

    const tPos = mapNormToSky(targetNx, targetNy, bounds);
    targetX = tPos.x;
    targetY = tPos.y;

    for (const st of stars) {
      const p = mapNormToSky(st.nx, st.ny, bounds);
      st.x = p.x;
      st.y = p.y;
    }

    if (rainbowRing) {
      const rp = mapNormToSky(rainbowRing.nx, rainbowRing.ny, bounds);
      rainbowRing.x = rp.x;
      rainbowRing.y = rp.y;
      rainbowRing.radius = clamp(Math.min(width, height) * 0.088, 38, 56);
    }
  }

  function initClouds(): void {
    clouds = [
      { nx: 0.14, ny: 0.30, scale: 0.92, speed: 0.011, bobAmp: 6, bobPhase: 0.4, tint: CLOUD_TINTS[0], opacity: 0.78 },
      { nx: 0.52, ny: 0.46, scale: 1.05, speed: 0.008, bobAmp: 8, bobPhase: 1.8, tint: CLOUD_TINTS[1], opacity: 0.74 },
      { nx: 0.85, ny: 0.64, scale: 0.88, speed: 0.013, bobAmp: 7, bobPhase: 3.1, tint: CLOUD_TINTS[2], opacity: 0.76 },
      { nx: 0.22, ny: 0.78, scale: 1.12, speed: 0.009, bobAmp: 6, bobPhase: 4.5, tint: CLOUD_TINTS[3], opacity: 0.8 },
      { nx: 0.68, ny: 0.86, scale: 0.95, speed: 0.010, bobAmp: 7, bobPhase: 2.3, tint: CLOUD_TINTS[0], opacity: 0.78 },
    ];
  }

  function spawnOneStar(bounds: SkyBounds): void {
    const palette = STAR_PALETTE[(nextStarId - 1) % STAR_PALETTE.length];
    let bestNx = 0.5;
    let bestNy = 0.55;
    let bestScore = -Infinity;

    // Pick a well-spaced, comfortable location away from the Moon, existing stars, and right on top of the unicorn
    for (let attempt = 0; attempt < 16; attempt++) {
      const candNx = 0.06 + Math.random() * 0.88;
      const candNy = 0.10 + Math.random() * 0.84;
      const pos = mapNormToSky(candNx, candNy, bounds);

      const distMoon = Math.hypot(pos.x - bounds.moonX, pos.y - bounds.moonY);
      if (distMoon < bounds.moonRadius + 64) {
        continue;
      }

      const distUnicorn = Math.hypot(pos.x - unicornX, pos.y - unicornY);
      let minStarDist = 9999;
      for (const other of stars) {
        minStarDist = Math.min(minStarDist, Math.hypot(pos.x - other.x, pos.y - other.y));
      }

      // Prefer moderate distance from unicorn (reachable quickly, not instant accidental spawn-hit)
      const unicornPenalty = distUnicorn < 96 ? -220 : 0;
      const score = Math.min(minStarDist, 220) + Math.min(distUnicorn, 180) * 0.35 + unicornPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestNx = candNx;
        bestNy = candNy;
      }
    }

    const pos = mapNormToSky(bestNx, bestNy, bounds);
    const angle = Math.random() * Math.PI * 2;
    const driftSpeed = 0.018 + Math.random() * 0.016;

    stars.push({
      id: nextStarId++,
      nx: bestNx,
      ny: bestNy,
      x: pos.x,
      y: pos.y,
      vnx: Math.cos(angle) * driftSpeed,
      vny: Math.sin(angle) * driftSpeed * 0.65,
      bobPhase: Math.random() * Math.PI * 2,
      spinPhase: Math.random() * Math.PI * 2,
      color: palette.fill,
      glowColor: palette.glow,
      size: clamp(Math.min(width, height) * 0.044, 20, 28),
      spawnAge: 0,
    });
  }

  function ensureActiveStars(bounds: SkyBounds): void {
    if (victoryTriggered || starsCaught >= targetCount) return;
    while (stars.length < TARGET_ACTIVE_STARS) {
      spawnOneStar(bounds);
    }
  }

  function spawnRainbowRing(bounds: SkyBounds): void {
    const fromLeft = Math.random() < 0.5;
    const nx = fromLeft ? 0.08 : 0.92;
    const ny = 0.28 + Math.random() * 0.48;
    const pos = mapNormToSky(nx, ny, bounds);

    rainbowRing = {
      nx,
      ny,
      x: pos.x,
      y: pos.y,
      vnx: fromLeft ? 0.055 : -0.055,
      bobPhase: Math.random() * Math.PI * 2,
      radius: clamp(Math.min(width, height) * 0.088, 38, 56),
      age: 0,
      passed: false,
      dissolveAge: 0,
    };
  }

  function updateHud(): void {
    for (let i = 0; i < starSlots.length; i++) {
      const slot = starSlots[i];
      const collected = i < starsCaught;
      const wasCollected = slot.dataset.collected === 'true';
      slot.dataset.collected = collected ? 'true' : 'false';
      if (collected) {
        slot.classList.add('is-collected');
        if (!wasCollected) {
          slot.classList.remove('is-popping');
          void slot.offsetWidth;
          slot.classList.add('is-popping');
        }
      } else {
        slot.classList.remove('is-collected', 'is-popping');
      }
    }
    if (countBadgeEl) {
      countBadgeEl.textContent = `${starsCaught} / ${targetCount}`;
    }
  }

  function resetGame(): void {
    clearAllTimeouts();
    particles.clear();
    stars = [];
    comets = [];
    rainbowRing = null;
    trail = [];
    touchGlows = [];

    starsCaught = 0;
    moonWakeTarget = 0;
    moonWakeVisual = 0;
    moonPulse = 0;
    moonAwakeBurst = 0;
    ringSpawnTimer = 4.2;
    victoryTriggered = false;
    happyTimer = 0;
    isPointerDown = false;
    activePointerId = null;

    unicornNx = 0.30;
    unicornNy = 0.58;
    targetNx = 0.30;
    targetNy = 0.58;
    unicornVx = 0;
    unicornVy = 0;
    unicornFacing = 1;
    unicornTilt = 0;

    initClouds();
    updateResponsiveLayout();
    ensureActiveStars(computeBounds());
    updateHud();

    scheduleTimeout(() => {
      ctx.sound.speak(meta.shortVoiceIntro);
    }, 260);
  }

  function triggerVictory(): void {
    if (victoryTriggered) return;
    victoryTriggered = true;
    happyTimer = 5;

    // Dissolve any remaining collectible stars into celebratory sparkles
    for (const st of stars) {
      particles.emitSparkles(st.x, st.y, 10, st.color);
    }
    stars = [];
    rainbowRing = null;

    const bounds = computeBounds();
    const wakeMoon = () => {
      if (!mounted) return;
      moonWakeTarget = 1;
      moonPulse = 1;
      moonAwakeBurst = 0.01;
      particles.emitConfetti(bounds.moonX, bounds.moonY, 44);
      particles.emitSparkles(bounds.moonX, bounds.moonY, 28, '#FFE26A');
      particles.emitHearts(unicornX, unicornY - 36 * unicornScale, 10);
      ctx.sound.playFanfare();
    };

    scheduleTimeout(() => {
      wakeMoon();
    }, 450);

    scheduleTimeout(() => {
      ctx.recordChallengeComplete('starlight-hop', 3);
      ctx.showCelebration({
        challengeId: 'starlight-hop',
        title: 'Sleepy Moon Awake!',
        voiceLine: `Woohoo! You caught ${targetCount} glowing stars and woke up the sleepy moon!`,
        starsEarned: 3,
        stickerEmoji: meta.stickerEmoji,
        onReplay: () => {
          resetGame();
        },
        onMap: () => {
          ctx.navigate('map');
        },
      });
    }, 1250);
  }

  function catchStar(star: CollectibleStar, bounds: SkyBounds): void {
    starsCaught = Math.min(targetCount, starsCaught + 1);
    happyTimer = 0.7;

    ctx.sound.playStar();
    particles.emitSparkles(star.x, star.y, 16, star.color);
    if (starsCaught % 2 === 0) {
      particles.emitHearts(unicornX, unicornY - 34 * unicornScale, 4);
    }

    // Launch glowing starlight comet arc from the star up to the Smiling Crescent Moon!
    const midX = (star.x + bounds.moonX) * 0.5 + (star.x < bounds.moonX ? -45 : 45);
    const midY = Math.min(star.y, bounds.moonY) - clamp(height * 0.14, 48, 110);
    const targetProgress = starsCaught / targetCount;

    comets.push({
      startX: star.x,
      startY: star.y,
      ctrlX: midX,
      ctrlY: midY,
      progress: 0,
      duration: 0.62,
      color: star.color,
      arrived: false,
      onArrive: () => {
        if (!mounted) return;
        moonWakeTarget = Math.max(moonWakeTarget, targetProgress);
        moonPulse = 1;
        const b = computeBounds();
        particles.emitSparkles(b.moonX, b.moonY, 14, '#FFE26A');
        particles.emitHearts(b.moonX, b.moonY - b.moonRadius * 0.6, 3);
      },
    });

    updateHud();

    if (starsCaught >= targetCount) {
      triggerVictory();
    } else if (starsCaught === Math.floor(targetCount / 2)) {
      ctx.sound.speak('Yay! Halfway there! The moon is waking up!');
    } else if (starsCaught === targetCount - 1) {
      ctx.sound.speak('One more star to wake up the moon!');
    }
  }

  function setPointerTarget(clientX: number, clientY: number, emitTouchGlow: boolean): void {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const bounds = computeBounds();

    targetX = clamp(px, bounds.minX, bounds.maxX);
    targetY = clamp(py, bounds.minY, bounds.maxY);
    const norm = mapSkyToNorm(targetX, targetY, bounds);
    targetNx = norm.nx;
    targetNy = norm.ny;

    if (emitTouchGlow) {
      touchGlows.push({
        x: targetX,
        y: targetY,
        age: 0,
        duration: 0.6,
      });
    }
  }

  function handlePointerDown(e: PointerEvent): void {
    if (!canvas || victoryTriggered) return;
    e.preventDefault();
    ctx.sound.unlock();

    isPointerDown = true;
    activePointerId = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events where pointer capture is unavailable
    }

    setPointerTarget(e.clientX, e.clientY, true);
    particles.emitSparkles(targetX, targetY, 5, '#FFE26A');
  }

  function handlePointerMove(e: PointerEvent): void {
    if (!canvas || !isPointerDown || victoryTriggered) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    setPointerTarget(e.clientX, e.clientY, false);
  }

  function handlePointerUp(e: PointerEvent): void {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    isPointerDown = false;
    activePointerId = null;
  }

  function update(dt: number): void {
    elapsed += dt;
    const bounds = computeBounds();

    // Softly drift pastel clouds
    for (const cl of clouds) {
      cl.nx += cl.speed * dt;
      if (cl.nx > 1.22) {
        cl.nx = -0.22;
      }
    }

    // Smoothly glide unicorn toward finger target
    if (victoryTriggered) {
      // Joyful gentle hovering celebration near center-left
      const celebX = bounds.minX + (bounds.maxX - bounds.minX) * 0.42;
      const celebY = bounds.minY + (bounds.maxY - bounds.minY) * 0.56 + Math.sin(elapsed * 3.4) * 14;
      unicornX += (celebX - unicornX) * Math.min(1, dt * 3.5);
      unicornY += (celebY - unicornY) * Math.min(1, dt * 3.5);
      unicornFacing = 1;
      unicornTilt = Math.sin(elapsed * 4) * 0.08;
    } else {
      const dx = targetX - unicornX;
      const dy = targetY - unicornY;
      const followRate = 7.2;
      const desiredVx = dx * followRate;
      const desiredVy = dy * followRate;
      const maxSpeed = clamp(Math.min(width, height) * 0.92, 340, 560);
      const speedMag = Math.hypot(desiredVx, desiredVy);
      const scaleFactor = speedMag > maxSpeed ? maxSpeed / speedMag : 1;

      unicornVx += (desiredVx * scaleFactor - unicornVx) * Math.min(1, dt * 11);
      unicornVy += (desiredVy * scaleFactor - unicornVy) * Math.min(1, dt * 11);

      unicornX = clamp(unicornX + unicornVx * dt, bounds.minX, bounds.maxX);
      unicornY = clamp(unicornY + unicornVy * dt, bounds.minY, bounds.maxY);

      const uNorm = mapSkyToNorm(unicornX, unicornY, bounds);
      unicornNx = uNorm.nx;
      unicornNy = uNorm.ny;

      if (Math.abs(unicornVx) > 22) {
        unicornFacing = unicornVx > 0 ? 1 : -1;
      }

      const desiredTilt = clamp((unicornVy / 520) * 0.22 * unicornFacing, -0.22, 0.22);
      unicornTilt += (desiredTilt - unicornTilt) * Math.min(1, dt * 10);
    }

    // Record silky rainbow ribbon trail points behind unicorn
    trailSampleTimer -= dt;
    if (trailSampleTimer <= 0) {
      trailSampleTimer = 0.022;
      const tailX = unicornX - unicornFacing * 34 * unicornScale;
      const tailY = unicornY + 6 * unicornScale + Math.sin(elapsed * 3.2) * 4;
      trail.unshift({ x: tailX, y: tailY, age: 0 });
      if (trail.length > 26) {
        trail.pop();
      }
    }
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].age += dt;
      if (trail[i].age > 0.65) {
        trail.splice(i, 1);
      }
    }

    // Magical stardust sparkles while gliding
    const glideSpeed = Math.hypot(unicornVx, unicornVy);
    sparkleTrailTimer -= dt;
    if (sparkleTrailTimer <= 0 && (glideSpeed > 45 || victoryTriggered)) {
      sparkleTrailTimer = 0.09;
      particles.emitSparkles(
        unicornX - unicornFacing * 30 * unicornScale,
        unicornY + 6 * unicornScale,
        2,
      );
    }

    if (happyTimer > 0) {
      happyTimer = Math.max(0, happyTimer - dt);
    }

    // Update collectible stars & generous kid-friendly pickup check
    const pickupRadius = Math.max(58, 48 * unicornScale + 26);
    for (let i = stars.length - 1; i >= 0; i--) {
      const st = stars[i];
      if (!st) continue;
      st.spawnAge += dt;
      st.nx += st.vnx * dt;
      st.ny += st.vny * dt;

      // Gently bounce stars back inside comfortable safe margins
      if (st.nx < 0.06) {
        st.nx = 0.06;
        st.vnx = Math.abs(st.vnx);
      } else if (st.nx > 0.94) {
        st.nx = 0.94;
        st.vnx = -Math.abs(st.vnx);
      }
      if (st.ny < 0.10) {
        st.ny = 0.10;
        st.vny = Math.abs(st.vny);
      } else if (st.ny > 0.92) {
        st.ny = 0.92;
        st.vny = -Math.abs(st.vny);
      }

      const pos = mapNormToSky(st.nx, st.ny, bounds);
      st.x = pos.x;
      st.y = pos.y + Math.sin(elapsed * 2.4 + st.bobPhase) * 9;

      // Gently steer away if drifting right behind the Moon
      const distMoon = Math.hypot(st.x - bounds.moonX, st.y - bounds.moonY);
      if (distMoon < bounds.moonRadius + 48) {
        st.vny = Math.abs(st.vny) + 0.015;
        st.vnx = -Math.abs(st.vnx) - 0.01;
      }

      // Catch star!
      const dist = Math.hypot(st.x - unicornX, st.y - unicornY);
      if (!victoryTriggered && dist <= pickupRadius) {
        stars.splice(i, 1);
        catchStar(st, bounds);
        if (victoryTriggered) break;
      }
    }

    ensureActiveStars(bounds);

    // Occasional big shimmering Rainbow Rings to glide through!
    if (!victoryTriggered) {
      if (!rainbowRing) {
        ringSpawnTimer -= dt;
        if (ringSpawnTimer <= 0) {
          spawnRainbowRing(bounds);
          ringSpawnTimer = 6.5 + Math.random() * 2.5;
        }
      } else {
        rainbowRing.age += dt;
        if (rainbowRing.passed) {
          rainbowRing.dissolveAge += dt;
          if (rainbowRing.dissolveAge >= 0.55) {
            rainbowRing = null;
          }
        } else {
          rainbowRing.nx += rainbowRing.vnx * dt;
          const rp = mapNormToSky(rainbowRing.nx, rainbowRing.ny, bounds);
          rainbowRing.x = rp.x;
          rainbowRing.y = rp.y + Math.sin(elapsed * 2.2 + rainbowRing.bobPhase) * 14;

          const distRing = Math.hypot(rainbowRing.x - unicornX, rainbowRing.y - unicornY);
          if (distRing <= rainbowRing.radius + 34 * unicornScale) {
            rainbowRing.passed = true;
            happyTimer = 0.9;
            ctx.sound.playGiggle();
            ctx.sound.playSparkle();
            particles.emitConfetti(rainbowRing.x, rainbowRing.y, 28);
            particles.emitSparkles(rainbowRing.x, rainbowRing.y, 18, '#FFE26A');
            particles.emitHearts(unicornX, unicornY - 34 * unicornScale, 5);
          } else if (rainbowRing.nx < -0.15 || rainbowRing.nx > 1.15) {
            rainbowRing = null;
          }
        }
      }
    }

    // Update glowing starlight comets flying up to the Moon
    for (let i = comets.length - 1; i >= 0; i--) {
      const cm = comets[i];
      cm.progress += dt / cm.duration;
      const t = clamp(cm.progress, 0, 1);
      const inv = 1 - t;
      const cx = inv * inv * cm.startX + 2 * inv * t * cm.ctrlX + t * t * bounds.moonX;
      const cy = inv * inv * cm.startY + 2 * inv * t * cm.ctrlY + t * t * bounds.moonY;
      if (Math.random() < dt * 28) {
        particles.emitSparkles(cx, cy, 1, cm.color);
      }

      if (cm.progress >= 1) {
        if (!cm.arrived) {
          cm.arrived = true;
          cm.onArrive();
        }
        comets.splice(i, 1);
      }
    }

    // Animate Moon wakefulness, pulse, and awake rainbow burst
    moonWakeVisual += (moonWakeTarget - moonWakeVisual) * Math.min(1, dt * 4.5);
    if (moonPulse > 0) {
      moonPulse = Math.max(0, moonPulse - dt * 2.2);
    }
    if (moonAwakeBurst > 0 && moonAwakeBurst < 1.5) {
      moonAwakeBurst += dt * 0.9;
    }

    // Update touch ripples
    for (let i = touchGlows.length - 1; i >= 0; i--) {
      touchGlows[i].age += dt;
      if (touchGlows[i].age >= touchGlows[i].duration) {
        touchGlows.splice(i, 1);
      }
    }

    particles.update(dt);
  }

  // =========================================================================
  // Dreamy Twilight Storybook Rendering Helpers
  // =========================================================================

  function drawGlowingClouds(c: CanvasRenderingContext2D): void {
    for (const cl of clouds) {
      const x = cl.nx * width;
      const y = cl.ny * height + Math.sin(elapsed * 1.4 + cl.bobPhase) * cl.bobAmp;

      // Soft pastel moonlit glow underneath each cloud
      c.save();
      const glowR = 68 * cl.scale;
      const grad = c.createRadialGradient(x, y + 6, glowR * 0.15, x, y + 6, glowR);
      grad.addColorStop(0, cl.tint);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      c.fillStyle = grad;
      c.beginPath();
      c.arc(x, y + 6, glowR, 0, Math.PI * 2);
      c.fill();
      c.restore();

      drawFluffyCloud(c, x, y, cl.scale, cl.opacity);
    }
  }

  function drawSleepySmilingMoon(c: CanvasRenderingContext2D, bounds: SkyBounds): void {
    const { moonX, moonY, moonRadius } = bounds;
    const wake = clamp(moonWakeVisual, 0, 1);
    const bounce = 1 + Math.sin(moonPulse * Math.PI) * 0.16;
    const bob = Math.sin(elapsed * 1.8) * 3.5;

    c.save();
    c.translate(moonX, moonY + bob);

    // Radiant rainbow burst when Moon wakes up at 10 stars!
    if (moonAwakeBurst > 0) {
      const burstT = clamp(moonAwakeBurst, 0, 1);
      drawRainbowArc(
        c,
        0,
        moonRadius * 0.2,
        moonRadius * (1.2 + burstT * 1.3),
        moonRadius * 0.45,
        clamp(0.85 - burstT * 0.25, 0.3, 0.85),
      );
    }

    // Warm golden aura that grows brighter & wider with every star caught!
    const auraScale = 1.65 + wake * 1.35 + moonPulse * 0.35;
    const auraAlpha = 0.24 + wake * 0.44 + moonPulse * 0.18;
    const aura = c.createRadialGradient(0, 0, moonRadius * 0.35, 0, 0, moonRadius * auraScale);
    aura.addColorStop(0, `rgba(255, 240, 160, ${Math.min(0.88, auraAlpha + 0.18)})`);
    aura.addColorStop(0.5, `rgba(255, 214, 118, ${auraAlpha * 0.6})`);
    aura.addColorStop(1, 'rgba(255, 200, 140, 0)');
    c.fillStyle = aura;
    c.beginPath();
    c.arc(0, 0, moonRadius * auraScale, 0, Math.PI * 2);
    c.fill();

    c.scale(bounce, bounce);

    // Soft rotating starburst rays as moon wakes up
    if (wake > 0.25) {
      c.save();
      c.rotate(elapsed * 0.25);
      c.strokeStyle = `rgba(255, 236, 150, ${(wake - 0.25) * 0.85})`;
      c.lineWidth = 3;
      c.lineCap = 'round';
      const rayCount = 12;
      for (let i = 0; i < rayCount; i++) {
        const a = (i / rayCount) * Math.PI * 2;
        const inner = moonRadius * 1.08;
        const outer = moonRadius * (1.2 + wake * 0.28 + Math.sin(elapsed * 4 + i) * 0.05);
        c.beginPath();
        c.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        c.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        c.stroke();
      }
      c.restore();
    }

    // Adorable plump Crescent Moon silhouette (drawn with clean overlapping arcs for a cuddly crescent)
    const r = moonRadius;
    const moonGrad = c.createLinearGradient(-r, -r, r, r);
    moonGrad.addColorStop(0, '#FFFBEB');
    moonGrad.addColorStop(0.5, '#FFE88A');
    moonGrad.addColorStop(1, '#FFC95C');

    c.fillStyle = moonGrad;
    c.strokeStyle = '#6D4B7A';
    c.lineWidth = 2.6;
    c.lineJoin = 'round';

    c.beginPath();
    // Outer circle arc (facing left-ish so the smiling face looks into the sky!)
    c.arc(0, 0, r, 0.35 * Math.PI, 1.65 * Math.PI, false);
    // Gentle inner crescent curve (plump enough for a super cute storybook face!)
    c.quadraticCurveTo(r * 0.04, 0, Math.cos(0.35 * Math.PI) * r, Math.sin(0.35 * Math.PI) * r);
    c.closePath();
    c.fill();
    c.stroke();

    // Soft specular moon glow highlight
    c.fillStyle = 'rgba(255, 255, 255, 0.52)';
    c.beginPath();
    c.ellipse(-r * 0.42, -r * 0.34, r * 0.16, r * 0.3, 0.45, 0, Math.PI * 2);
    c.fill();

    // Cute sleepy-to-awake expressive face on the plump moon cheek!
    const faceX = -r * 0.34;
    const faceY = r * 0.02;

    // Rosy cheeks (brighter as moon wakes up!)
    c.fillStyle = `rgba(255, 142, 186, ${0.42 + wake * 0.32})`;
    c.beginPath();
    c.ellipse(faceX - r * 0.18, faceY + r * 0.14, r * 0.11, r * 0.07, 0, 0, Math.PI * 2);
    c.ellipse(faceX + r * 0.18, faceY + r * 0.14, r * 0.11, r * 0.07, 0, 0, Math.PI * 2);
    c.fill();

    // Eyes open wider with every star caught!
    c.strokeStyle = '#5A3D66';
    c.fillStyle = '#5A3D66';
    c.lineWidth = Math.max(2, r * 0.055);
    c.lineCap = 'round';

    const eyeLeftX = faceX - r * 0.14;
    const eyeRightX = faceX + r * 0.14;
    const eyeY = faceY - r * 0.03;

    if (wake >= 0.98) {
      // Wide-awake ecstatic smiling crescent eyes (^ ^)
      for (const ex of [eyeLeftX, eyeRightX]) {
        c.beginPath();
        c.arc(ex, eyeY + r * 0.03, r * 0.085, Math.PI * 1.1, Math.PI * 1.9);
        c.stroke();
      }
    } else if (wake < 0.26) {
      // Sleepy peaceful closed curved eyes (u u)
      for (const ex of [eyeLeftX, eyeRightX]) {
        c.beginPath();
        c.arc(ex, eyeY - r * 0.01, r * 0.08, 0.15 * Math.PI, 0.85 * Math.PI);
        c.stroke();
      }
      // Cute floating sleepy little 'z'
      const zFloat = (elapsed * 0.55) % 1;
      c.save();
      c.globalAlpha = Math.sin(zFloat * Math.PI) * 0.8;
      c.fillStyle = '#FFF5CC';
      c.font = `700 ${Math.round(r * 0.28)}px Fredoka, sans-serif`;
      c.fillText('z', -r * 0.72 - zFloat * 10, -r * 0.45 - zFloat * 16);
      c.restore();
    } else {
      // Progressively opening sparkling storybook eyes!
      const openAmount = clamp((wake - 0.22) / 0.72, 0.28, 1);
      const eyeRx = r * 0.072;
      const eyeRy = r * (0.04 + openAmount * 0.068);
      for (const ex of [eyeLeftX, eyeRightX]) {
        c.fillStyle = '#5A3D66';
        c.beginPath();
        c.ellipse(ex, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
        c.fill();

        // Sparkling eye catchlight
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.arc(ex - eyeRx * 0.28, eyeY - eyeRy * 0.3, Math.max(1.4, r * 0.028), 0, Math.PI * 2);
        c.fill();
      }
    }

    // Sweet smile (grows bigger as moon wakes up!)
    const smileW = r * (0.1 + wake * 0.08);
    c.strokeStyle = '#5A3D66';
    c.beginPath();
    c.arc(faceX, faceY + r * 0.1, smileW, 0.18 * Math.PI, 0.82 * Math.PI);
    c.stroke();

    c.restore();
  }

  function drawStarShape(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    outerR: number,
    innerR: number,
    fill: string,
    glow: string,
    rotation: number,
    withCuteFace: boolean,
  ): void {
    c.save();
    c.translate(x, y);

    // Radiant starlight aura
    const aura = c.createRadialGradient(0, 0, innerR * 0.3, 0, 0, outerR * 2.15);
    aura.addColorStop(0, glow);
    aura.addColorStop(0.55, glow.replace(/[\d.]+\)$/, '0.24)'));
    aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = aura;
    c.beginPath();
    c.arc(0, 0, outerR * 2.15, 0, Math.PI * 2);
    c.fill();

    // Rounded 5-point storybook star
    c.save();
    c.rotate(rotation);
    c.fillStyle = fill;
    c.strokeStyle = '#5A3D66';
    c.lineWidth = 2.2;
    c.lineJoin = 'round';

    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? outerR : innerR;
      const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (i === 0) {
        c.moveTo(px, py);
      } else {
        c.lineTo(px, py);
      }
    }
    c.closePath();
    c.fill();
    c.stroke();

    // Soft glossy inner sparkle highlight
    c.fillStyle = 'rgba(255, 255, 255, 0.55)';
    c.beginPath();
    c.arc(-outerR * 0.18, -outerR * 0.22, outerR * 0.2, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // Adorable kawaii smiling face on collectible stars!
    if (withCuteFace) {
      c.fillStyle = '#5A3D66';
      c.beginPath();
      c.arc(-outerR * 0.18, -outerR * 0.04, Math.max(1.8, outerR * 0.085), 0, Math.PI * 2);
      c.arc(outerR * 0.18, -outerR * 0.04, Math.max(1.8, outerR * 0.085), 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = '#5A3D66';
      c.lineWidth = 1.8;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(0, outerR * 0.04, outerR * 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    }

    c.restore();
  }

  function drawRainbowRingGraphic(c: CanvasRenderingContext2D, ring: RainbowRing): void {
    const t = ring.passed ? clamp(ring.dissolveAge / 0.55, 0, 1) : 0;
    const scale = ring.passed ? 1 + t * 0.65 : 1 + Math.sin(elapsed * 3.5) * 0.05;
    const alpha = ring.passed ? 1 - t : Math.min(1, ring.age / 0.5);
    const ringColors = ['#FF7BB5', '#FFD166', '#72EFDD', '#7CC6FE', '#C79BFF'];

    c.save();
    c.globalAlpha = alpha;
    c.translate(ring.x, ring.y);
    c.scale(scale, scale);

    // Subtle shimmer glow around ring
    const g = c.createRadialGradient(0, 0, ring.radius * 0.55, 0, 0, ring.radius * 1.45);
    g.addColorStop(0, 'rgba(255, 240, 200, 0)');
    g.addColorStop(0.7, 'rgba(255, 224, 250, 0.34)');
    g.addColorStop(1, 'rgba(255, 224, 250, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, ring.radius * 1.45, 0, Math.PI * 2);
    c.fill();

    // Concentric shimmering pastel rainbow hoop (slightly elliptical for magical 3D depth)
    c.rotate(Math.sin(elapsed * 1.8) * 0.12);
    for (let i = 0; i < ringColors.length; i++) {
      const r = ring.radius - i * 3.2;
      if (r <= 4) continue;
      c.strokeStyle = ringColors[i];
      c.lineWidth = 3.4;
      c.beginPath();
      c.ellipse(0, 0, r * 0.72, r, 0, 0, Math.PI * 2);
      c.stroke();
    }

    // Rotating little sparkles around the hoop
    for (let k = 0; k < 4; k++) {
      const a = elapsed * 2.4 + (k / 4) * Math.PI * 2;
      const sx = Math.cos(a) * ring.radius * 0.76;
      const sy = Math.sin(a) * ring.radius * 1.04;
      c.fillStyle = '#FFF9D6';
      c.beginPath();
      c.arc(sx, sy, 3.2, 0, Math.PI * 2);
      c.fill();
    }

    c.restore();
  }

  function drawRainbowRibbonTrail(c: CanvasRenderingContext2D): void {
    if (trail.length < 2) return;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    const bandSpacing = 4.6 * unicornScale;
    const halfBands = (RIBBON_COLORS.length - 1) / 2;

    for (let b = 0; b < RIBBON_COLORS.length; b++) {
      const yOffset = (b - halfBands) * bandSpacing;
      for (let i = 0; i < trail.length - 1; i++) {
        const p0 = trail[i];
        const p1 = trail[i + 1];
        const life = 1 - i / (trail.length - 1);
        c.strokeStyle = RIBBON_COLORS[b];
        c.globalAlpha = life * 0.75;
        c.lineWidth = Math.max(1.5, 5.5 * unicornScale * life);
        c.beginPath();
        c.moveTo(p0.x, p0.y + yOffset);
        c.lineTo(p1.x, p1.y + yOffset);
        c.stroke();
      }
    }
    c.restore();
  }

  function render(): void {
    if (!canvasCtx) return;
    const c = canvasCtx;
    const bounds = computeBounds();

    c.save();
    c.scale(dpr, dpr);

    // 1. Dreamy pastel twilight sky (with twinkling backdrop stars)
    drawStorybookSky(c, width, height, 'starlight', elapsed);

    // Seamlessly blend over the static mini-moon from drawStorybookSky so only our
    // interactive Sleepy Smiling Crescent Moon shines in the upper sky!
    c.save();
    const bgMoonX = width * 0.82;
    const bgMoonY = height * 0.17;
    const bgMaskR = Math.min(width, height) * 0.18;
    c.beginPath();
    c.arc(bgMoonX, bgMoonY, bgMaskR, 0, Math.PI * 2);
    c.clip();
    const skyMatch = c.createLinearGradient(0, 0, 0, height);
    skyMatch.addColorStop(0, '#282258');
    skyMatch.addColorStop(0.45, '#4A3A8A');
    skyMatch.addColorStop(0.78, '#7A5EB8');
    skyMatch.addColorStop(1, '#C59CE8');
    c.fillStyle = skyMatch;
    c.fillRect(bgMoonX - bgMaskR, bgMoonY - bgMaskR, bgMaskR * 2, bgMaskR * 2);
    c.restore();

    // 2. Softly bobbing glowing pastel clouds
    drawGlowingClouds(c);

    // 3. Big adorable Sleepy Smiling Crescent Moon
    drawSleepySmilingMoon(c, bounds);

    // 4. Touch target gentle stardust glow / ripples
    for (const tg of touchGlows) {
      const t = tg.age / tg.duration;
      c.save();
      c.strokeStyle = `rgba(255, 232, 150, ${(1 - t) * 0.85})`;
      c.lineWidth = 3 * (1 - t * 0.4);
      c.beginPath();
      c.arc(tg.x, tg.y, 12 + t * 34, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    if (isPointerDown && !victoryTriggered) {
      c.save();
      const pulse = 18 + Math.sin(elapsed * 8) * 3;
      const g = c.createRadialGradient(targetX, targetY, 2, targetX, targetY, pulse * 1.4);
      g.addColorStop(0, 'rgba(255, 240, 175, 0.55)');
      g.addColorStop(1, 'rgba(255, 240, 175, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(targetX, targetY, pulse * 1.4, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 5. Occasional shimmering Rainbow Ring
    if (rainbowRing) {
      drawRainbowRingGraphic(c, rainbowRing);
    }

    // 6. Collectible glowing pastel & golden stars
    for (const st of stars) {
      const popIn = Math.min(1, st.spawnAge / 0.35);
      const easePop = 1 - Math.pow(1 - popIn, 3);
      const pulse = 1 + Math.sin(elapsed * 3.6 + st.bobPhase) * 0.08;
      const outerR = st.size * easePop * pulse;
      const innerR = outerR * 0.5;
      const rot = Math.sin(elapsed * 1.6 + st.spinPhase) * 0.16;
      drawStarShape(c, st.x, st.y, outerR, innerR, st.color, st.glowColor, rot, true);
    }

    // 7. Silky pastel rainbow ribbon trail behind unicorn
    drawRainbowRibbonTrail(c);

    // 8. Customized sky-gliding Unicorn
    const anim: UnicornAnim = happyTimer > 0 || victoryTriggered ? 'happy' : 'jump';
    const hoverBob = Math.sin(elapsed * 3.2) * 5;
    const pose: UnicornPose = {
      x: unicornX,
      y: unicornY,
      scale: unicornScale,
      facing: unicornFacing,
      anim,
      time: elapsed,
      tilt: unicornTilt,
      bounceOffset: hoverBob,
    };
    drawUnicorn(c, ctx.getUnicorn(), pose);

    // 9. Starlight comets arcing from unicorn up to the Smiling Moon
    for (const cm of comets) {
      const t = clamp(cm.progress, 0, 1);
      const inv = 1 - t;
      const cx = inv * inv * cm.startX + 2 * inv * t * cm.ctrlX + t * t * bounds.moonX;
      const cy = inv * inv * cm.startY + 2 * inv * t * cm.ctrlY + t * t * bounds.moonY;

      // Glowing comet tail segment
      const tPrev = Math.max(0, t - 0.12);
      const invP = 1 - tPrev;
      const px = invP * invP * cm.startX + 2 * invP * tPrev * cm.ctrlX + tPrev * tPrev * bounds.moonX;
      const py = invP * invP * cm.startY + 2 * invP * tPrev * cm.ctrlY + tPrev * tPrev * bounds.moonY;

      c.save();
      const tailGrad = c.createLinearGradient(px, py, cx, cy);
      tailGrad.addColorStop(0, 'rgba(255, 240, 160, 0)');
      tailGrad.addColorStop(1, 'rgba(255, 244, 180, 0.92)');
      c.strokeStyle = tailGrad;
      c.lineWidth = 8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(cx, cy);
      c.stroke();
      c.restore();

      drawStarShape(
        c,
        cx,
        cy,
        14 * (1 - t * 0.25),
        7 * (1 - t * 0.25),
        cm.color,
        'rgba(255, 236, 140, 0.85)',
        t * Math.PI * 2,
        false,
      );
    }

    // 10. Sparkles, confetti & hearts
    particles.draw(c);

    c.restore();
  }

  function resizeCanvas(): void {
    if (!root || !canvas) return;
    const rect = root.getBoundingClientRect();
    width = Math.max(320, Math.round(rect.width || window.innerWidth));
    height = Math.max(320, Math.round(rect.height || window.innerHeight));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    updateResponsiveLayout();
  }

  function tick(timestamp: number): void {
    if (!mounted) return;
    const dt = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 0.016;
    lastTimestamp = timestamp;

    update(dt);
    render();

    rafId = window.requestAnimationFrame(tick);
  }

  function buildDom(): HTMLDivElement {
    const screen = document.createElement('div');
    screen.className = 'game-screen starlight-hop-screen';
    screen.style.position = 'relative';
    screen.style.width = '100%';
    screen.style.height = '100%';
    screen.style.overflow = 'hidden';
    screen.style.userSelect = 'none';
    screen.style.webkitUserSelect = 'none';

    const style = document.createElement('style');
    style.textContent = `
      .starlight-hop-screen .sh-hud {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        z-index: 30;
        display: flex;
        align-items: flex-start;
        justify-content: flex-start;
        gap: 10px;
        padding-top: calc(env(safe-area-inset-top, 0px) + 10px);
        padding-left: calc(env(safe-area-inset-left, 0px) + 12px);
        padding-right: calc(env(safe-area-inset-right, 0px) + 138px);
        pointer-events: none;
      }
      .starlight-hop-screen .sh-back-btn {
        pointer-events: auto;
        flex: 0 0 auto;
        min-width: 54px;
        min-height: 54px;
        border-radius: 999px;
        border: 3px solid rgba(255, 255, 255, 0.92);
        background: linear-gradient(180deg, #fffdf9 0%, #ede3ff 100%);
        box-shadow: 0 5px 16px rgba(45, 26, 86, 0.34);
        font-size: 26px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 0.14s ease;
      }
      .starlight-hop-screen .sh-back-btn:active {
        transform: scale(0.92);
      }
      .starlight-hop-screen .sh-progress-wrap {
        flex: 1 1 auto;
        display: flex;
        justify-content: center;
        min-width: 0;
        pointer-events: none;
      }
      .starlight-hop-screen .sh-progress-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 4px 8px;
        max-width: 100%;
        padding: 7px 14px;
        border-radius: 999px;
        border: 3px solid rgba(255, 245, 220, 0.85);
        background: rgba(58, 38, 102, 0.62);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        box-shadow: 0 5px 18px rgba(24, 14, 54, 0.36);
      }
      .starlight-hop-screen .sh-icons {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 2px;
      }
      .starlight-hop-screen .sh-star-slot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: clamp(14px, 3.1vw, 22px);
        line-height: 1;
        filter: grayscale(1) brightness(0.75) opacity(0.38);
        transform: scale(0.84);
        transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.24s ease;
      }
      .starlight-hop-screen .sh-star-slot.is-collected {
        filter: drop-shadow(0 0 6px rgba(255, 226, 106, 0.9));
        transform: scale(1.08);
      }
      .starlight-hop-screen .sh-star-slot.is-popping {
        animation: shStarPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .starlight-hop-screen .sh-count-badge {
        font-family: 'Fredoka', system-ui, sans-serif;
        font-weight: 700;
        font-size: clamp(14px, 3.2vw, 19px);
        color: #4b2e5e;
        background: linear-gradient(180deg, #fff8d6 0%, #ffe078 100%);
        border: 2px solid #fff;
        border-radius: 999px;
        padding: 2px 10px;
        white-space: nowrap;
      }
      @keyframes shStarPop {
        0% { transform: scale(0.65) rotate(-18deg); }
        55% { transform: scale(1.45) rotate(14deg); }
        100% { transform: scale(1.08) rotate(0deg); }
      }
      @media (max-width: 430px) {
        .starlight-hop-screen .sh-progress-pill {
          padding: 6px 12px;
          border-radius: 22px;
          gap: 4px 6px;
        }
        .starlight-hop-screen .sh-icons {
          max-width: 108px;
        }
      }
      @media (min-width: 768px) {
        .starlight-hop-screen .sh-hud {
          padding-right: calc(env(safe-area-inset-right, 0px) + 168px);
        }
      }
    `;
    screen.appendChild(style);

    const gameCanvas = document.createElement('canvas');
    gameCanvas.className = 'game-canvas';
    gameCanvas.style.display = 'block';
    gameCanvas.style.width = '100%';
    gameCanvas.style.height = '100%';
    gameCanvas.style.touchAction = 'none';
    screen.appendChild(gameCanvas);

    const hud = document.createElement('header');
    hud.className = 'game-hud sh-hud';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'hud-back-btn sh-back-btn';
    backBtn.setAttribute('aria-label', 'Back to Map');
    backBtn.textContent = '🗺️';
    backBtn.addEventListener('click', handleBackClick);
    hud.appendChild(backBtn);

    const progressWrap = document.createElement('div');
    progressWrap.className = 'sh-progress-wrap';

    const progressPill = document.createElement('div');
    progressPill.className = 'hud-progress hud-pill sh-progress-pill';

    const iconsRow = document.createElement('div');
    iconsRow.className = 'sh-icons';
    iconsRow.setAttribute('aria-hidden', 'true');
    starSlots = [];
    for (let i = 0; i < targetCount; i++) {
      const slot = document.createElement('span');
      slot.className = 'sh-star-slot';
      slot.textContent = '⭐';
      slot.dataset.collected = 'false';
      starSlots.push(slot);
      iconsRow.appendChild(slot);
    }

    const badge = document.createElement('span');
    badge.className = 'sh-count-badge';
    badge.textContent = `0 / ${targetCount}`;
    countBadgeEl = badge;

    progressPill.appendChild(iconsRow);
    progressPill.appendChild(badge);
    progressWrap.appendChild(progressPill);
    hud.appendChild(progressWrap);
    screen.appendChild(hud);

    canvas = gameCanvas;
    canvasCtx = gameCanvas.getContext('2d');
    return screen;
  }

  function handleBackClick(): void {
    ctx.sound.unlock();
    ctx.sound.playTap();
    ctx.navigate('map');
  }

  const handleWindowResize = (): void => {
    resizeCanvas();
  };

  return {
    mount(container: HTMLElement): void {
      if (mounted) {
        this.unmount();
      }
      mounted = true;
      elapsed = 0;
      lastTimestamp = 0;

      root = buildDom();
      container.replaceChildren(root);

      resizeCanvas();
      resetGame();

      if (canvas) {
        canvas.addEventListener('pointerdown', handlePointerDown, { passive: false });
        canvas.addEventListener('pointermove', handlePointerMove, { passive: false });
        canvas.addEventListener('pointerup', handlePointerUp);
        canvas.addEventListener('pointercancel', handlePointerUp);
      }

      window.addEventListener('resize', handleWindowResize);
      window.addEventListener('orientationchange', handleWindowResize);

      if (typeof ResizeObserver !== 'undefined' && root) {
        resizeObserver = new ResizeObserver(() => {
          resizeCanvas();
        });
        resizeObserver.observe(root);
      }

      rafId = window.requestAnimationFrame(tick);
    },

    unmount(): void {
      mounted = false;
      clearAllTimeouts();

      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }

      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
      }

      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('orientationchange', handleWindowResize);

      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }

      particles.clear();
      if (root && root.parentElement) {
        root.parentElement.removeChild(root);
      }
      root = null;
      canvas = null;
      canvasCtx = null;
      starSlots = [];
      countBadgeEl = null;
    },
  };
}
