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
  drawRollingHills,
  drawStorybookSky,
} from '../graphics/particles';

type SpotKind = 'flower-bush' | 'hay-bale' | 'berry-shrub' | 'clover-tuft';
type SpotContent = 'carrot' | 'bunny' | 'butterfly';

interface HidingSpot {
  id: number;
  nx: number;
  ny: number;
  x: number;
  y: number;
  kind: SpotKind;
  content: SpotContent;
  searched: boolean;
  /** Whether a tiny green leafy carrot tip peeks out and wiggles before being found. */
  hasPeek: boolean;
  peekPhase: number;
  wiggleTimer: number;
  /** Decorative variation seed (0..1). */
  variant: number;
  accentColor: string;
}

interface PoppingCarrot {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
  rotation: number;
  onArrive: () => void;
  arrived: boolean;
}

interface SurpriseCritter {
  kind: 'bunny' | 'butterfly';
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  age: number;
  duration: number;
  facing: 1 | -1;
  color: string;
  phase: number;
}

interface TapRipple {
  x: number;
  y: number;
  age: number;
  duration: number;
  color: string;
}

interface MeadowFlower {
  nx: number;
  ny: number;
  kind: 'daisy' | 'tulip';
  color: string;
  size: number;
  phase: number;
}

interface CloudItem {
  nx: number;
  ny: number;
  scale: number;
  speed: number;
  opacity: number;
}

interface MeadowBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  horizonY: number;
  topHudClearance: number;
}

// 11 well-spaced organic normalized hiding spot anchors across the playable meadow.
const BASE_SPOT_ANCHORS: readonly { nx: number; ny: number; kind: SpotKind }[] = [
  { nx: 0.14, ny: 0.14, kind: 'flower-bush' },
  { nx: 0.50, ny: 0.10, kind: 'hay-bale' },
  { nx: 0.86, ny: 0.15, kind: 'berry-shrub' },
  { nx: 0.08, ny: 0.48, kind: 'clover-tuft' },
  { nx: 0.34, ny: 0.42, kind: 'berry-shrub' },
  { nx: 0.67, ny: 0.43, kind: 'flower-bush' },
  { nx: 0.92, ny: 0.49, kind: 'hay-bale' },
  { nx: 0.16, ny: 0.84, kind: 'hay-bale' },
  { nx: 0.40, ny: 0.88, kind: 'flower-bush' },
  { nx: 0.64, ny: 0.85, kind: 'clover-tuft' },
  { nx: 0.87, ny: 0.82, kind: 'berry-shrub' },
];

const FLOWER_ACCENTS = ['#FF8EC4', '#FFE066', '#C9A8FF', '#8EE3FF', '#FFB38A'];
const SURPRISE_COLORS = ['#FFF6FB', '#FFE6F2', '#F3E8FF', '#FFF3D1'];
const HINT_DELAY_SECONDS = 4.5;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

export function createCarrotMeadowGame(ctx: AppContext): ScreenController {
  const meta = getChallengeMeta('carrot-meadow');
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
  let carrotSlots: HTMLSpanElement[] = [];
  let countBadgeEl: HTMLSpanElement | null = null;

  // Game state
  const particles = new ParticleSystem();
  let spots: HidingSpot[] = [];
  let poppingCarrots: PoppingCarrot[] = [];
  let critters: SurpriseCritter[] = [];
  let ripples: TapRipple[] = [];
  let meadowFlowers: MeadowFlower[] = [];
  let clouds: CloudItem[] = [];

  let carrotsFound = 0;
  let victoryTriggered = false;
  let timeSinceLastCarrot = 0;
  let hintSparkleCooldown = 0;
  let pendingTimeouts: number[] = [];

  // Unicorn navigation & animation state
  let unicornNx = 0.5;
  let unicornNy = 0.62;
  let unicornX = 0;
  let unicornY = 0;
  let targetX = 0;
  let targetY = 0;
  let hasMoveTarget = false;
  let targetSpotId: number | null = null;
  let isPointerDown = false;
  let activePointerId: number | null = null;

  let unicornFacing: 1 | -1 = 1;
  let unicornAnim: UnicornAnim = 'idle';
  let animHoldTimer = 0;
  let hoofSparkleTimer = 0;
  let unicornScale = 0.85;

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

  function computeBounds(): MeadowBounds {
    const isShortLandscape = height < 500 && width > height;
    const topHudClearance = isShortLandscape ? 72 : 90;
    const horizonY = isShortLandscape
      ? Math.max(topHudClearance + 14, height * 0.24)
      : Math.max(topHudClearance + 22, height * 0.29);

    const horizontalPad = clamp(width * 0.08, 44, 90);
    const minX = horizontalPad;
    const maxX = Math.max(minX + 120, width - horizontalPad);
    const minY = Math.max(horizonY + 42, topHudClearance + 58);
    const bottomPad = isShortLandscape ? 36 : 48;
    const maxY = Math.max(minY + 120, height - bottomPad);

    return { minX, maxX, minY, maxY, horizonY, topHudClearance };
  }

  function mapNormalizedToMeadow(nx: number, ny: number, bounds: MeadowBounds): { x: number; y: number } {
    return {
      x: bounds.minX + clamp(nx, 0, 1) * (bounds.maxX - bounds.minX),
      y: bounds.minY + clamp(ny, 0, 1) * (bounds.maxY - bounds.minY),
    };
  }

  function mapMeadowToNormalized(x: number, y: number, bounds: MeadowBounds): { nx: number; ny: number } {
    const spanX = Math.max(1, bounds.maxX - bounds.minX);
    const spanY = Math.max(1, bounds.maxY - bounds.minY);
    return {
      nx: clamp((x - bounds.minX) / spanX, 0, 1),
      ny: clamp((y - bounds.minY) / spanY, 0, 1),
    };
  }

  function getSpotScale(): number {
    const base = Math.min(width, height);
    return clamp(base / 560, 0.72, 1.15);
  }

  function updateResponsiveLayout(): void {
    const bounds = computeBounds();
    unicornScale = clamp(Math.min(width, height) / 570, 0.58, 1.02);

    for (const spot of spots) {
      const pos = mapNormalizedToMeadow(spot.nx, spot.ny, bounds);
      spot.x = pos.x;
      spot.y = pos.y;
    }

    const uPos = mapNormalizedToMeadow(unicornNx, unicornNy, bounds);
    unicornX = uPos.x;
    unicornY = uPos.y;

    if (hasMoveTarget) {
      targetX = clamp(targetX, bounds.minX - 10, bounds.maxX + 10);
      targetY = clamp(targetY, bounds.minY - 12, bounds.maxY + 12);
    } else {
      targetX = unicornX;
      targetY = unicornY;
    }
  }

  function initScenery(): void {
    clouds = [
      { nx: 0.14, ny: 0.11, scale: 0.78, speed: 0.008, opacity: 0.92 },
      { nx: 0.48, ny: 0.08, scale: 0.96, speed: 0.006, opacity: 0.88 },
      { nx: 0.82, ny: 0.13, scale: 0.72, speed: 0.01, opacity: 0.9 },
      { nx: 0.30, ny: 0.17, scale: 0.6, speed: 0.012, opacity: 0.8 },
    ];

    meadowFlowers = [];
    const flowerCount = 26;
    for (let i = 0; i < flowerCount; i++) {
      meadowFlowers.push({
        nx: 0.03 + Math.random() * 0.94,
        ny: 0.02 + Math.random() * 0.95,
        kind: i % 3 === 0 ? 'tulip' : 'daisy',
        color: FLOWER_ACCENTS[i % FLOWER_ACCENTS.length],
        size: 5 + Math.random() * 4.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function updateHud(): void {
    for (let i = 0; i < carrotSlots.length; i++) {
      const slot = carrotSlots[i];
      const collected = i < carrotsFound;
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
      countBadgeEl.textContent = `${carrotsFound} / ${targetCount}`;
    }
  }

  function resetGame(): void {
    clearAllTimeouts();
    particles.clear();
    poppingCarrots = [];
    critters = [];
    ripples = [];

    carrotsFound = 0;
    victoryTriggered = false;
    timeSinceLastCarrot = 0;
    hintSparkleCooldown = 0;
    targetSpotId = null;
    hasMoveTarget = false;
    isPointerDown = false;
    activePointerId = null;
    unicornAnim = 'idle';
    animHoldTimer = 0;
    unicornFacing = 1;

    // Assign 8 carrots + 3 giggling surprises (mix of hopping bunnies & rainbow butterflies)
    const totalSpots = BASE_SPOT_ANCHORS.length;
    const carrotCount = Math.min(targetCount, totalSpots);
    const surpriseCount = Math.max(0, totalSpots - carrotCount);
    const contents: SpotContent[] = [];
    for (let i = 0; i < carrotCount; i++) {
      contents.push('carrot');
    }
    for (let i = 0; i < surpriseCount; i++) {
      contents.push(i % 2 === 0 ? 'bunny' : 'butterfly');
    }
    shuffleInPlace(contents);

    // Choose which carrot spots have cute wiggling leafy carrot tips peeking out (5 of 8)
    const carrotIndices = contents
      .map((c, idx) => (c === 'carrot' ? idx : -1))
      .filter((idx) => idx >= 0);
    shuffleInPlace(carrotIndices);
    const peekingSet = new Set(carrotIndices.slice(0, Math.min(5, carrotIndices.length)));

    const bounds = computeBounds();
    spots = BASE_SPOT_ANCHORS.map((anchor, idx) => {
      const jitterX = (Math.random() - 0.5) * 0.045;
      const jitterY = (Math.random() - 0.5) * 0.045;
      const nx = clamp(anchor.nx + jitterX, 0.06, 0.94);
      const ny = clamp(anchor.ny + jitterY, 0.08, 0.92);
      const pos = mapNormalizedToMeadow(nx, ny, bounds);
      return {
        id: idx,
        nx,
        ny,
        x: pos.x,
        y: pos.y,
        kind: anchor.kind,
        content: contents[idx],
        searched: false,
        hasPeek: peekingSet.has(idx),
        peekPhase: Math.random() * Math.PI * 2,
        wiggleTimer: 0,
        variant: Math.random(),
        accentColor: FLOWER_ACCENTS[idx % FLOWER_ACCENTS.length],
      };
    });

    unicornNx = 0.5;
    unicornNy = 0.62;
    const startPos = mapNormalizedToMeadow(unicornNx, unicornNy, bounds);
    unicornX = startPos.x;
    unicornY = startPos.y;
    targetX = unicornX;
    targetY = unicornY;

    updateHud();
    initScenery();

    scheduleTimeout(() => {
      ctx.sound.speak(meta.shortVoiceIntro);
    }, 260);
  }

  function findNearestUnsearchedCarrotSpot(): HidingSpot | null {
    let best: HidingSpot | null = null;
    let bestDistSq = Infinity;
    for (const spot of spots) {
      if (spot.searched || spot.content !== 'carrot') continue;
      const dx = spot.x - unicornX;
      const dy = spot.y - unicornY;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = spot;
      }
    }
    return best;
  }

  function triggerVictory(): void {
    if (victoryTriggered) return;
    victoryTriggered = true;
    hasMoveTarget = false;
    targetSpotId = null;
    unicornAnim = 'happy';
    animHoldTimer = 4;

    particles.emitConfetti(unicornX, unicornY - 30, 38);
    particles.emitHearts(unicornX, unicornY - 40, 12);
    particles.emitSparkles(width * 0.5, height * 0.35, 24, '#FFE066');

    scheduleTimeout(() => {
      ctx.sound.playFanfare();
      ctx.recordChallengeComplete('carrot-meadow', 3);
      ctx.showCelebration({
        challengeId: 'carrot-meadow',
        title: 'Carrot Meadow Complete!',
        voiceLine: `Hooray! You found all ${targetCount} crunchy carrots!`,
        starsEarned: 3,
        stickerEmoji: meta.stickerEmoji,
        onReplay: () => {
          resetGame();
        },
        onMap: () => {
          ctx.navigate('map');
        },
      });
    }, 750);
  }

  function searchSpot(spot: HidingSpot): void {
    if (spot.searched || victoryTriggered) return;

    spot.searched = true;
    spot.wiggleTimer = 0.72;
    if (targetSpotId === spot.id) {
      targetSpotId = null;
      hasMoveTarget = false;
    }

    // Face the spot gently
    if (Math.abs(spot.x - unicornX) > 6) {
      unicornFacing = spot.x >= unicornX ? 1 : -1;
    }

    // Rustle puff & leaves
    particles.emitCloudPuff(spot.x, spot.y - 6, 8);
    particles.emitCrunch(spot.x, spot.y - 10, 7, '#6BD67C');

    if (spot.content === 'carrot') {
      timeSinceLastCarrot = 0;
      hintSparkleCooldown = 0;

      // Pop a glowing crunchy carrot in a cute arc from the bush to the unicorn's mouth!
      const mouthX = unicornX + unicornFacing * 32 * unicornScale;
      const mouthY = unicornY - 10 * unicornScale;

      ctx.sound.playSparkle();
      particles.emitSparkles(spot.x, spot.y - 16, 12, '#FFE066');

      poppingCarrots.push({
        startX: spot.x,
        startY: spot.y - 12,
        targetX: mouthX,
        targetY: mouthY,
        progress: 0,
        duration: 0.42,
        rotation: (Math.random() - 0.5) * 0.6,
        arrived: false,
        onArrive: () => {
          if (!mounted) return;
          carrotsFound = Math.min(targetCount, carrotsFound + 1);
          timeSinceLastCarrot = 0;
          unicornAnim = 'munch';
          animHoldTimer = 0.78;

          const curMouthX = unicornX + unicornFacing * 34 * unicornScale;
          const curMouthY = unicornY - 8 * unicornScale;
          ctx.sound.playCrunch();
          ctx.sound.playSparkle();
          particles.emitCrunch(curMouthX, curMouthY, 14, '#FF8C42');
          particles.emitCrunch(curMouthX, curMouthY - 6, 6, '#5CD669');
          particles.emitHearts(unicornX, unicornY - 46 * unicornScale, 6);
          particles.emitSparkles(curMouthX, curMouthY - 12, 12, '#FFE066');

          updateHud();

          if (carrotsFound >= targetCount) {
            triggerVictory();
          } else if (carrotsFound === Math.floor(targetCount / 2)) {
            ctx.sound.speak('Yay! Halfway there!');
          } else if (carrotsFound === targetCount - 1) {
            ctx.sound.speak('Ooh, just one more carrot!');
          } else if (carrotsFound === 2) {
            ctx.sound.speak('Yummy crunch!');
          }
        },
      });
    } else {
      // Adorable giggling surprise! (Hopping bunny or fluttering rainbow butterfly)
      ctx.sound.playGiggle();
      ctx.sound.playSparkle();
      particles.emitSparkles(spot.x, spot.y - 16, 14, '#FF9BE2');
      particles.emitHearts(spot.x, spot.y - 24, 5);

      unicornAnim = 'happy';
      animHoldTimer = 0.62;

      const facing: 1 | -1 = spot.x < width * 0.5 ? 1 : -1;
      critters.push({
        kind: spot.content,
        x: spot.x,
        y: spot.y - 10,
        startX: spot.x,
        startY: spot.y - 10,
        vx: spot.content === 'bunny' ? facing * 92 : facing * 52,
        vy: spot.content === 'bunny' ? 0 : -68,
        age: 0,
        duration: spot.content === 'bunny' ? 2.4 : 2.8,
        facing,
        color: SURPRISE_COLORS[Math.floor(Math.random() * SURPRISE_COLORS.length)],
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function pickTappedSpot(px: number, py: number): HidingSpot | null {
    const scale = getSpotScale();
    const hitRadius = Math.max(46, 54 * scale);
    let best: HidingSpot | null = null;
    let bestDist = hitRadius;

    for (const spot of spots) {
      if (spot.searched) continue;
      const dx = px - spot.x;
      const dy = py - (spot.y - 8 * scale);
      const dist = Math.hypot(dx, dy);
      if (dist <= bestDist) {
        bestDist = dist;
        best = spot;
      }
    }
    return best;
  }

  function handlePointerDown(e: PointerEvent): void {
    if (!canvas || victoryTriggered) return;
    e.preventDefault();
    ctx.sound.unlock();

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const bounds = computeBounds();

    isPointerDown = true;
    activePointerId = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events where capture is unavailable
    }

    ripples.push({
      x: px,
      y: clamp(py, bounds.horizonY, height - 12),
      age: 0,
      duration: 0.55,
      color: '#FFE066',
    });

    const tappedSpot = pickTappedSpot(px, py);
    if (tappedSpot) {
      ctx.sound.playTap();
      tappedSpot.wiggleTimer = Math.max(tappedSpot.wiggleTimer, 0.35);

      const arrivalRadius = Math.max(66, 74 * unicornScale);
      const distToSpot = Math.hypot(tappedSpot.x - unicornX, tappedSpot.y - unicornY);
      if (distToSpot <= arrivalRadius) {
        searchSpot(tappedSpot);
      } else {
        targetSpotId = tappedSpot.id;
        // Stand neatly beside the bush so the unicorn frames it nicely
        const sideOffset = (unicornX <= tappedSpot.x ? -1 : 1) * 44 * unicornScale;
        targetX = clamp(tappedSpot.x + sideOffset, bounds.minX, bounds.maxX);
        targetY = clamp(tappedSpot.y + 8, bounds.minY, bounds.maxY);
        hasMoveTarget = true;
      }
      return;
    }

    // Tap anywhere on the meadow to guide the unicorn there
    ctx.sound.playTap();
    targetSpotId = null;
    targetX = clamp(px, bounds.minX, bounds.maxX);
    targetY = clamp(py, bounds.minY, bounds.maxY);
    hasMoveTarget = true;
  }

  function handlePointerMove(e: PointerEvent): void {
    if (!canvas || !isPointerDown || victoryTriggered) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const bounds = computeBounds();

    targetSpotId = null;
    targetX = clamp(px, bounds.minX, bounds.maxX);
    targetY = clamp(py, bounds.minY, bounds.maxY);
    hasMoveTarget = true;
  }

  function handlePointerUp(e: PointerEvent): void {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    isPointerDown = false;
    activePointerId = null;
  }

  function update(dt: number): void {
    elapsed += dt;
    const bounds = computeBounds();

    // Drift clouds gently
    for (const cloud of clouds) {
      cloud.nx += cloud.speed * dt;
      if (cloud.nx > 1.2) {
        cloud.nx = -0.2;
      }
    }

    // Update spot wiggle timers
    for (const spot of spots) {
      if (spot.wiggleTimer > 0) {
        spot.wiggleTimer = Math.max(0, spot.wiggleTimer - dt);
      }
    }

    // Move unicorn smoothly toward target
    const speed = clamp(Math.min(width, height) * 0.56, 220, 390);
    if (hasMoveTarget && !victoryTriggered) {
      const dx = targetX - unicornX;
      const dy = targetY - unicornY;
      const dist = Math.hypot(dx, dy);

      if (Math.abs(dx) > 4) {
        unicornFacing = dx > 0 ? 1 : -1;
      }

      if (dist > 6) {
        const step = Math.min(dist, speed * dt);
        unicornX += (dx / dist) * step;
        unicornY += (dy / dist) * step;

        const norm = mapMeadowToNormalized(unicornX, unicornY, bounds);
        unicornNx = norm.nx;
        unicornNy = norm.ny;

        if (animHoldTimer <= 0) {
          unicornAnim = 'trot';
        }

        // Cute pastel hoof sparkles!
        hoofSparkleTimer -= dt;
        if (hoofSparkleTimer <= 0) {
          hoofSparkleTimer = 0.12;
          const hoofX = unicornX - unicornFacing * 18 * unicornScale;
          const hoofY = unicornY + 34 * unicornScale;
          particles.emitSparkles(hoofX, hoofY, 2);
        }
      } else {
        unicornX = targetX;
        unicornY = targetY;
        const norm = mapMeadowToNormalized(unicornX, unicornY, bounds);
        unicornNx = norm.nx;
        unicornNy = norm.ny;

        if (!isPointerDown) {
          hasMoveTarget = false;
        }
      }
    }

    // Check arrival at targeted spot or gentle proximity auto-search while trotting
    if (!victoryTriggered) {
      const targetSpot = targetSpotId !== null ? spots.find((s) => s.id === targetSpotId) : null;
      if (targetSpot && !targetSpot.searched) {
        const dist = Math.hypot(targetSpot.x - unicornX, targetSpot.y - unicornY);
        if (dist <= Math.max(66, 74 * unicornScale)) {
          searchSpot(targetSpot);
        }
      } else if (hasMoveTarget || isPointerDown) {
        const autoRadius = Math.max(48, 56 * unicornScale);
        for (const spot of spots) {
          if (spot.searched) continue;
          const dist = Math.hypot(spot.x - unicornX, spot.y - unicornY);
          if (dist <= autoRadius) {
            searchSpot(spot);
            break;
          }
        }
      }
    }

    // Animation state hold timer (munch / happy)
    if (animHoldTimer > 0) {
      animHoldTimer = Math.max(0, animHoldTimer - dt);
      if (animHoldTimer <= 0 && !victoryTriggered) {
        unicornAnim = hasMoveTarget ? 'trot' : 'idle';
      }
    } else if (!victoryTriggered) {
      unicornAnim = hasMoveTarget ? 'trot' : 'idle';
    }

    // Update popping carrots
    for (let i = poppingCarrots.length - 1; i >= 0; i--) {
      const c = poppingCarrots[i];
      c.progress += dt / c.duration;
      // Track moving unicorn mouth gently
      c.targetX = unicornX + unicornFacing * 30 * unicornScale;
      c.targetY = unicornY - 8 * unicornScale;

      if (c.progress >= 1) {
        if (!c.arrived) {
          c.arrived = true;
          c.onArrive();
        }
        poppingCarrots.splice(i, 1);
      }
    }

    // Update surprise bunnies & butterflies
    for (let i = critters.length - 1; i >= 0; i--) {
      const cr = critters[i];
      cr.age += dt;
      if (cr.kind === 'bunny') {
        cr.x += cr.vx * dt;
        const hopArc = Math.abs(Math.sin(cr.age * 7.5)) * 34;
        cr.y = cr.startY - hopArc;
      } else {
        cr.x += cr.vx * dt + Math.sin(cr.age * 5 + cr.phase) * 48 * dt;
        cr.y += cr.vy * dt;
        if (Math.random() < dt * 8) {
          particles.emitSparkles(cr.x, cr.y, 1, '#FFB3F0');
        }
      }
      if (cr.age >= cr.duration) {
        critters.splice(i, 1);
      }
    }

    // Update tap ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].age += dt;
      if (ripples[i].age >= ripples[i].duration) {
        ripples.splice(i, 1);
      }
    }

    // 5-year-old gentle hint system (4.5s without finding a carrot)
    if (!victoryTriggered && carrotsFound < targetCount) {
      timeSinceLastCarrot += dt;
      if (timeSinceLastCarrot >= HINT_DELAY_SECONDS) {
        hintSparkleCooldown -= dt;
        if (hintSparkleCooldown <= 0) {
          hintSparkleCooldown = 0.7;
          const hintSpot = findNearestUnsearchedCarrotSpot();
          if (hintSpot) {
            particles.emitSparkles(hintSpot.x, hintSpot.y - 14, 5, '#FFE066');
          }
        }
      }
    }

    particles.update(dt);
  }

  // =========================================================================
  // Storybook Procedural Drawing Helpers
  // =========================================================================

  function traceRoundedRect(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const cr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + cr, y);
    c.lineTo(x + w - cr, y);
    c.quadraticCurveTo(x + w, y, x + w, y + cr);
    c.lineTo(x + w, y + h - cr);
    c.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
    c.lineTo(x + cr, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - cr);
    c.lineTo(x, y + cr);
    c.quadraticCurveTo(x, y, x + cr, y);
    c.closePath();
  }

  function drawMeadowGround(c: CanvasRenderingContext2D, bounds: MeadowBounds): void {
    // Gentle rolling foreground meadow crest that blends seamlessly over drawRollingHills
    const crestY = bounds.horizonY + 18;
    const grad = c.createLinearGradient(0, crestY - 12, 0, height);
    grad.addColorStop(0, '#A6E68F');
    grad.addColorStop(0.35, '#91DD79');
    grad.addColorStop(1, '#75CC64');
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(0, height + 2);
    c.lineTo(0, crestY);
    c.quadraticCurveTo(width * 0.28, crestY - 16, width * 0.55, crestY + 4);
    c.quadraticCurveTo(width * 0.80, crestY + 18, width, crestY - 4);
    c.lineTo(width, height + 2);
    c.closePath();
    c.fill();

    // Soft sunlit highlight rim along foreground meadow crest
    c.strokeStyle = 'rgba(236, 255, 206, 0.42)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, crestY);
    c.quadraticCurveTo(width * 0.28, crestY - 16, width * 0.55, crestY + 4);
    c.quadraticCurveTo(width * 0.80, crestY + 18, width, crestY - 4);
    c.stroke();

    // Subtle sunlit meadow clearing glow
    c.save();
    c.fillStyle = 'rgba(220, 255, 190, 0.24)';
    c.beginPath();
    c.ellipse(width * 0.5, crestY + (height - crestY) * 0.48, width * 0.42, (height - crestY) * 0.34, 0, 0, Math.PI * 2);
    c.fill();

    // Scattered swaying daisies & tulips
    const meadowH = Math.max(100, height - crestY);
    for (const fl of meadowFlowers) {
      const fx = fl.nx * width;
      const fy = crestY + 16 + fl.ny * (meadowH - 26);
      const sway = Math.sin(elapsed * 2.1 + fl.phase) * 2.2;

      c.save();
      c.translate(fx, fy);
      // Stem
      c.strokeStyle = '#53AF5A';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(sway * 0.5, -fl.size * 0.7, sway, -fl.size * 1.4);
      c.stroke();

      c.translate(sway, -fl.size * 1.4);
      if (fl.kind === 'daisy') {
        c.fillStyle = '#FFFDF9';
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2;
          c.beginPath();
          c.arc(Math.cos(pa) * fl.size * 0.42, Math.sin(pa) * fl.size * 0.42, fl.size * 0.32, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#FFD166';
        c.beginPath();
        c.arc(0, 0, fl.size * 0.32, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = fl.color;
        c.beginPath();
        c.arc(0, 0, fl.size * 0.52, 0, Math.PI);
        c.lineTo(-fl.size * 0.48, -fl.size * 0.55);
        c.lineTo(0, -fl.size * 0.18);
        c.lineTo(fl.size * 0.48, -fl.size * 0.55);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
    c.restore();
  }

  function drawCarrotGraphic(c: CanvasRenderingContext2D, x: number, y: number, scale: number, rotation: number): void {
    c.save();
    c.translate(x, y);
    c.rotate(rotation);
    c.scale(scale, scale);

    // Warm glow behind carrot
    const glow = c.createRadialGradient(0, 0, 4, 0, 0, 32);
    glow.addColorStop(0, 'rgba(255, 232, 128, 0.75)');
    glow.addColorStop(1, 'rgba(255, 232, 128, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, 32, 0, Math.PI * 2);
    c.fill();

    // Lush green leafy top
    c.strokeStyle = '#3E7A44';
    c.lineWidth = 2;
    const leaves = [
      { angle: -0.48, len: 18, w: 6.5, color: '#5FD66E' },
      { angle: 0, len: 22, w: 7.5, color: '#7BE885' },
      { angle: 0.48, len: 18, w: 6.5, color: '#53C462' },
    ];
    for (const lf of leaves) {
      c.save();
      c.translate(0, -14);
      c.rotate(lf.angle);
      c.fillStyle = lf.color;
      c.beginPath();
      c.ellipse(0, -lf.len * 0.5, lf.w * 0.5, lf.len * 0.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }

    // Crunchy carrot body
    const bodyGrad = c.createLinearGradient(-10, -14, 10, 22);
    bodyGrad.addColorStop(0, '#FFA94D');
    bodyGrad.addColorStop(0.55, '#FF822E');
    bodyGrad.addColorStop(1, '#F06218');
    c.fillStyle = bodyGrad;
    c.strokeStyle = '#6B3E2E';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-11, -13);
    c.quadraticCurveTo(0, -18, 11, -13);
    c.quadraticCurveTo(10, 6, 0, 23);
    c.quadraticCurveTo(-10, 6, -11, -13);
    c.closePath();
    c.fill();
    c.stroke();

    // Cute ridges & highlight
    c.strokeStyle = 'rgba(255, 238, 200, 0.72)';
    c.lineWidth = 2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-5, -8);
    c.lineTo(-3, 8);
    c.stroke();

    c.strokeStyle = 'rgba(175, 74, 24, 0.45)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-4, -5);
    c.lineTo(3, -5);
    c.moveTo(-3, 3);
    c.lineTo(4, 3);
    c.stroke();

    c.restore();
  }

  function drawPeekingCarrotTip(c: CanvasRenderingContext2D, spot: HidingSpot, scale: number): void {
    const wiggle = Math.sin(elapsed * 4.5 + spot.peekPhase) * 0.22;
    c.save();
    c.translate(0, -28 * scale);
    c.rotate(wiggle);

    // Tiny orange shoulder peeking out
    c.fillStyle = '#FF9238';
    c.strokeStyle = '#6B3E2E';
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(0, 3 * scale, 5.5 * scale, Math.PI, 0);
    c.fill();
    c.stroke();

    // Cute wiggling leafy green tuft
    c.strokeStyle = '#3B7A43';
    c.lineWidth = 1.8;
    const fronds = [-0.45, 0, 0.45];
    for (const ang of fronds) {
      c.save();
      c.rotate(ang);
      c.fillStyle = '#6EE67C';
      c.beginPath();
      c.ellipse(0, -7 * scale, 3.4 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  function drawHidingSpot(c: CanvasRenderingContext2D, spot: HidingSpot, isHintTarget: boolean): void {
    const scale = getSpotScale();
    const wobble = spot.wiggleTimer > 0
      ? Math.sin(spot.wiggleTimer * 36) * 0.14 * (spot.wiggleTimer / 0.72)
      : isHintTarget
        ? Math.sin(elapsed * 7) * 0.06
        : Math.sin(elapsed * 1.6 + spot.peekPhase) * 0.015;
    const squash = spot.wiggleTimer > 0
      ? 1 + Math.sin(spot.wiggleTimer * 24) * 0.1 * (spot.wiggleTimer / 0.72)
      : 1;

    c.save();
    c.translate(spot.x, spot.y);

    // Golden shimmer ring if this spot is the active gentle hint
    if (isHintTarget && !spot.searched) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
      const ringRadius = (40 + pulse * 10) * scale;
      const haloGrad = c.createRadialGradient(0, -8 * scale, ringRadius * 0.25, 0, -8 * scale, ringRadius * 1.35);
      haloGrad.addColorStop(0, 'rgba(255, 232, 118, 0.42)');
      haloGrad.addColorStop(0.65, 'rgba(255, 214, 92, 0.24)');
      haloGrad.addColorStop(1, 'rgba(255, 214, 92, 0)');
      c.fillStyle = haloGrad;
      c.beginPath();
      c.arc(0, -8 * scale, ringRadius * 1.35, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = `rgba(255, 224, 102, ${0.55 + pulse * 0.4})`;
      c.lineWidth = 3;
      c.setLineDash([8, 6]);
      c.beginPath();
      c.ellipse(0, 6 * scale, ringRadius, ringRadius * 0.48, 0, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
    }

    // Soft ground contact shadow
    c.fillStyle = 'rgba(58, 108, 62, 0.24)';
    c.beginPath();
    c.ellipse(0, 12 * scale, 34 * scale, 11 * scale, 0, 0, Math.PI * 2);
    c.fill();

    // Slightly softer look once already searched so unsearched spots pop visually for a 5-year-old
    if (spot.searched) {
      c.globalAlpha = 0.72;
    }

    c.rotate(wobble);
    c.scale(squash, 2 - squash);

    // Draw peeking carrot leaves behind/atop the bush BEFORE foreground leaves if carrot is unfound
    if (!spot.searched && spot.content === 'carrot' && spot.hasPeek) {
      drawPeekingCarrotTip(c, spot, scale);
    }

    const outline = '#5A3D66';
    c.lineWidth = 2.4;
    c.lineJoin = 'round';
    c.lineCap = 'round';

    if (spot.kind === 'flower-bush') {
      const puffs = [
        { x: -19, y: -4, r: 19, color: '#5BD178' },
        { x: 19, y: -4, r: 18, color: '#56C973' },
        { x: 0, y: -15, r: 22, color: '#6DE088' },
        { x: -9, y: 2, r: 17, color: '#64D87F' },
        { x: 10, y: 2, r: 17, color: '#5FD27B' },
      ];
      c.strokeStyle = outline;
      for (const p of puffs) {
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x * scale, p.y * scale, p.r * scale, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      // Re-fill inner puffs softly to merge seams
      for (const p of puffs) {
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x * scale, p.y * scale, (p.r - 1.4) * scale, 0, Math.PI * 2);
        c.fill();
      }
      // Highlight tuft
      c.fillStyle = 'rgba(220, 255, 200, 0.42)';
      c.beginPath();
      c.ellipse(-4 * scale, -22 * scale, 11 * scale, 5 * scale, -0.2, 0, Math.PI * 2);
      c.fill();

      // Cute storybook blossoms
      const flowers = [
        { x: -14, y: -8, col: spot.accentColor },
        { x: 4, y: -16, col: '#FFF5B8' },
        { x: 15, y: -2, col: '#FFB3DF' },
      ];
      for (const f of flowers) {
        c.fillStyle = f.col;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          c.beginPath();
          c.arc((f.x + Math.cos(a) * 3.8) * scale, (f.y + Math.sin(a) * 3.8) * scale, 3 * scale, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#FFD166';
        c.beginPath();
        c.arc(f.x * scale, f.y * scale, 2.8 * scale, 0, Math.PI * 2);
        c.fill();
      }
    } else if (spot.kind === 'hay-bale') {
      const w = 54 * scale;
      const h = 34 * scale;
      const r = 10 * scale;
      const grad = c.createLinearGradient(0, -h, 0, 8 * scale);
      grad.addColorStop(0, '#FFE484');
      grad.addColorStop(0.55, '#F9C95A');
      grad.addColorStop(1, '#E6AD3E');

      c.fillStyle = grad;
      c.strokeStyle = '#6E4A2E';
      traceRoundedRect(c, -w / 2, -h + 8 * scale, w, h, r);
      c.fill();
      c.stroke();

      // Cute twine straps
      c.strokeStyle = '#C67B3B';
      c.lineWidth = 3 * scale;
      c.beginPath();
      c.moveTo(-w * 0.22, -h + 9 * scale);
      c.lineTo(-w * 0.22, 7 * scale);
      c.moveTo(w * 0.22, -h + 9 * scale);
      c.lineTo(w * 0.22, 7 * scale);
      c.stroke();

      // Cozy straw wisp details
      c.strokeStyle = '#FFF3B8';
      c.lineWidth = 2 * scale;
      c.beginPath();
      c.moveTo(-w * 0.36, -14 * scale);
      c.lineTo(-w * 0.26, -12 * scale);
      c.moveTo(-4 * scale, -18 * scale);
      c.lineTo(7 * scale, -16 * scale);
      c.moveTo(10 * scale, -4 * scale);
      c.lineTo(20 * scale, -6 * scale);
      c.stroke();

      // Little flower tucked on corner
      c.fillStyle = '#FF90C8';
      c.beginPath();
      c.arc(w * 0.34, -h + 12 * scale, 5 * scale, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#FFE066';
      c.beginPath();
      c.arc(w * 0.34, -h + 12 * scale, 2.3 * scale, 0, Math.PI * 2);
      c.fill();
    } else if (spot.kind === 'berry-shrub') {
      const puffs = [
        { x: -17, y: -3, r: 17, color: '#4AC6A4' },
        { x: 17, y: -3, r: 17, color: '#45BC9B' },
        { x: 0, y: -14, r: 21, color: '#5FD9B6' },
        { x: 0, y: 1, r: 18, color: '#53CEAB' },
      ];
      c.strokeStyle = outline;
      for (const p of puffs) {
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x * scale, p.y * scale, p.r * scale, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      for (const p of puffs) {
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x * scale, p.y * scale, (p.r - 1.4) * scale, 0, Math.PI * 2);
        c.fill();
      }

      // Cheerful pastel ruby/pink berries
      const berries = [
        { x: -13, y: -9, col: '#FF5D9E' },
        { x: 11, y: -12, col: '#FF70A6' },
        { x: -2, y: -2, col: '#FF4F8B' },
        { x: 14, y: 2, col: '#FF85B3' },
        { x: -14, y: 3, col: '#FF6B9D' },
      ];
      for (const b of berries) {
        c.fillStyle = b.col;
        c.beginPath();
        c.arc(b.x * scale, b.y * scale, 4.2 * scale, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,0.65)';
        c.beginPath();
        c.arc((b.x - 1.3) * scale, (b.y - 1.3) * scale, 1.3 * scale, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      // 'clover-tuft': plump lush clover & grass blades
      c.strokeStyle = outline;
      const blades = [
        { angle: -0.52, h: 32, w: 12, color: '#55C96F' },
        { angle: -0.22, h: 38, w: 13, color: '#6AD97F' },
        { angle: 0.16, h: 36, w: 13, color: '#5ED176' },
        { angle: 0.48, h: 30, w: 12, color: '#50C26A' },
      ];
      for (const bl of blades) {
        c.save();
        c.translate(0, 8 * scale);
        c.rotate(bl.angle);
        c.fillStyle = bl.color;
        c.beginPath();
        c.ellipse(0, -bl.h * 0.5 * scale, bl.w * 0.5 * scale, bl.h * 0.52 * scale, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.restore();
      }

      // Cute clover leaves on front
      const clovers = [
        { x: -12, y: -4 },
        { x: 10, y: -6 },
        { x: -1, y: 2 },
      ];
      for (const cl of clovers) {
        c.fillStyle = '#8AF09B';
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 - Math.PI / 2;
          c.beginPath();
          c.arc((cl.x + Math.cos(a) * 3.8) * scale, (cl.y + Math.sin(a) * 3.8) * scale, 3.6 * scale, 0, Math.PI * 2);
          c.fill();
        }
      }
    }

    c.restore();

    // Draw fluttering golden hint butterfly circling right above the hinted carrot bush!
    if (isHintTarget && !spot.searched) {
      const orbitX = spot.x + Math.cos(elapsed * 3.2) * 24 * scale;
      const orbitY = spot.y - 44 * scale + Math.sin(elapsed * 6.4) * 7 * scale;
      drawButterflyGraphic(c, orbitX, orbitY, 0.9 * scale, '#FFE066', '#FF9BE2', elapsed * 16);
    }
  }

  function drawButterflyGraphic(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    wingColor1: string,
    wingColor2: string,
    flapPhase: number,
  ): void {
    const flap = 0.42 + 0.58 * Math.abs(Math.sin(flapPhase));
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);

    // Soft glow
    const g = c.createRadialGradient(0, 0, 2, 0, 0, 22);
    g.addColorStop(0, 'rgba(255, 240, 150, 0.65)');
    g.addColorStop(1, 'rgba(255, 240, 150, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 22, 0, Math.PI * 2);
    c.fill();

    // Left & right wings
    for (const side of [-1, 1] as const) {
      c.save();
      c.scale(side * flap, 1);
      c.fillStyle = wingColor1;
      c.strokeStyle = '#5A3D66';
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(10, -5, 11, 8, -0.35, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = wingColor2;
      c.beginPath();
      c.ellipse(8, 6, 8, 6.5, 0.35, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }

    // Body
    c.fillStyle = '#5A3D66';
    c.beginPath();
    c.ellipse(0, 1, 2.5, 8.5, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawBunnyGraphic(c: CanvasRenderingContext2D, cr: SurpriseCritter): void {
    const scale = getSpotScale() * 0.92;
    const fade = cr.age > cr.duration - 0.5 ? clamp((cr.duration - cr.age) / 0.5, 0, 1) : 1;

    c.save();
    c.globalAlpha = fade;
    c.translate(cr.x, cr.y);
    c.scale(cr.facing * scale, scale);

    c.strokeStyle = '#5A3D66';
    c.lineWidth = 2.2;

    // Fluffy cotton tail
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(-15, 2, 6, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Body
    c.fillStyle = cr.color;
    c.beginPath();
    c.ellipse(-2, 4, 14, 11, -0.1, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Ears
    c.fillStyle = cr.color;
    c.beginPath();
    c.ellipse(6, -22, 4.5, 12, -0.18, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(13, -21, 4.5, 12, 0.16, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Inner pink ears
    c.fillStyle = '#FFB3D9';
    c.beginPath();
    c.ellipse(13, -21, 2.1, 7.5, 0.16, 0, Math.PI * 2);
    c.fill();

    // Head
    c.fillStyle = cr.color;
    c.beginPath();
    c.arc(10, -7, 10.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Happy giggling eye & rosy cheek
    c.strokeStyle = '#5A3D66';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(13.5, -8.5, 2.8, Math.PI, 0);
    c.stroke();

    c.fillStyle = 'rgba(255, 140, 185, 0.65)';
    c.beginPath();
    c.ellipse(12, -4, 3.2, 2, 0, 0, Math.PI * 2);
    c.fill();

    // Tiny pink nose
    c.fillStyle = '#FF7EB6';
    c.beginPath();
    c.arc(19.5, -6, 2.2, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  function render(): void {
    if (!canvasCtx) return;
    const c = canvasCtx;
    const bounds = computeBounds();

    c.save();
    c.scale(dpr, dpr);

    // 1. Bright sunny storybook sky
    drawStorybookSky(c, width, height, 'meadow', elapsed);

    // 2. Distant pastel rainbow arc
    drawRainbowArc(
      c,
      width * 0.62,
      bounds.horizonY + 28,
      Math.min(width * 0.48, height * 0.44),
      clamp(Math.min(width, height) * 0.04, 18, 34),
      0.55,
    );

    // 3. Drifting fluffy clouds
    for (const cloud of clouds) {
      drawFluffyCloud(c, cloud.nx * width, bounds.horizonY * cloud.ny * 4.2 + 22, cloud.scale, cloud.opacity);
    }

    // 4. Rolling hills & sunny meadow floor with daisies & tulips
    drawRollingHills(
      c,
      width,
      height,
      bounds.horizonY + 14,
      ['#C8F3B0', '#AEE996', '#94DF7D'],
      elapsed * 4,
    );
    drawMeadowGround(c, bounds);

    // 5. Soft tap ripples on grass
    for (const r of ripples) {
      const t = r.age / r.duration;
      c.save();
      c.strokeStyle = `rgba(255, 232, 128, ${1 - t})`;
      c.lineWidth = 3 * (1 - t * 0.5);
      c.beginPath();
      c.ellipse(r.x, r.y, 12 + t * 34, (12 + t * 34) * 0.48, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Determine active gentle hint target (if >= 4.5s since last carrot)
    const hintSpot =
      !victoryTriggered && carrotsFound < targetCount && timeSinceLastCarrot >= HINT_DELAY_SECONDS
        ? findNearestUnsearchedCarrotSpot()
        : null;

    // 6. Depth-sorted meadow actors (11 hiding spots, unicorn, bunnies)
    const drawables: { y: number; draw: () => void }[] = [];

    for (const spot of spots) {
      drawables.push({
        y: spot.y,
        draw: () => drawHidingSpot(c, spot, hintSpot?.id === spot.id),
      });
    }

    for (const cr of critters) {
      if (cr.kind === 'bunny') {
        drawables.push({
          y: cr.startY + 4,
          draw: () => drawBunnyGraphic(c, cr),
        });
      }
    }

    drawables.push({
      y: unicornY + 14 * unicornScale,
      draw: () => {
        // Soft ground shadow under unicorn
        c.save();
        c.fillStyle = 'rgba(58, 108, 62, 0.22)';
        c.beginPath();
        c.ellipse(
          unicornX,
          unicornY + 42 * unicornScale,
          38 * unicornScale,
          11 * unicornScale,
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
        c.restore();

        const pose: UnicornPose = {
          x: unicornX,
          y: unicornY,
          scale: unicornScale,
          facing: unicornFacing,
          anim: unicornAnim,
          time: elapsed,
        };
        drawUnicorn(c, ctx.getUnicorn(), pose);
      },
    });

    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) {
      item.draw();
    }

    // 7. Fluttering surprise butterflies above everything
    for (const cr of critters) {
      if (cr.kind === 'butterfly') {
        const fade = cr.age > cr.duration - 0.6 ? clamp((cr.duration - cr.age) / 0.6, 0, 1) : 1;
        c.save();
        c.globalAlpha = fade;
        drawButterflyGraphic(
          c,
          cr.x,
          cr.y,
          1.15 * getSpotScale(),
          '#FF8AC4',
          '#7EE8FA',
          elapsed * 18 + cr.phase,
        );
        c.restore();
      }
    }

    // 8. Popping glowing crunchy carrots arcing into the unicorn's mouth
    for (const pc of poppingCarrots) {
      const t = clamp(pc.progress, 0, 1);
      const ease = 1 - Math.pow(1 - t, 2);
      const x = pc.startX + (pc.targetX - pc.startX) * ease;
      const arcLift = Math.sin(t * Math.PI) * Math.max(62, height * 0.12);
      const y = pc.startY + (pc.targetY - pc.startY) * ease - arcLift;
      const sc = (0.7 + Math.sin(t * Math.PI) * 0.45) * getSpotScale();
      drawCarrotGraphic(c, x, y, sc, pc.rotation + t * 1.4);
    }

    // 9. Storybook sparkles, crunch bits, hearts, confetti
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
    screen.className = 'game-screen carrot-meadow-screen';
    screen.style.position = 'relative';
    screen.style.width = '100%';
    screen.style.height = '100%';
    screen.style.overflow = 'hidden';
    screen.style.userSelect = 'none';
    screen.style.webkitUserSelect = 'none';

    // Scoped styles so the HUD and carrot icon pop animations always look crisp on iPhone & iPad
    const style = document.createElement('style');
    style.textContent = `
      .carrot-meadow-screen .cm-hud {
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
      .carrot-meadow-screen .cm-back-btn {
        pointer-events: auto;
        flex: 0 0 auto;
        min-width: 54px;
        min-height: 54px;
        border-radius: 999px;
        border: 3px solid rgba(255, 255, 255, 0.95);
        background: linear-gradient(180deg, #fffdf9 0%, #ffe6f3 100%);
        box-shadow: 0 5px 14px rgba(90, 61, 102, 0.22);
        font-size: 26px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 0.14s ease;
      }
      .carrot-meadow-screen .cm-back-btn:active {
        transform: scale(0.92);
      }
      .carrot-meadow-screen .cm-progress-wrap {
        flex: 1 1 auto;
        display: flex;
        justify-content: center;
        min-width: 0;
        pointer-events: none;
      }
      .carrot-meadow-screen .cm-progress-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 4px 8px;
        max-width: 100%;
        padding: 7px 16px;
        border-radius: 26px;
        border: 3px solid rgba(255, 255, 255, 0.92);
        background: rgba(255, 253, 248, 0.88);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        box-shadow: 0 5px 16px rgba(90, 61, 102, 0.16);
      }
      .carrot-meadow-screen .cm-icons {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 2px;
      }
      .carrot-meadow-screen .cm-carrot-slot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: clamp(15px, 3.4vw, 24px);
        line-height: 1;
        filter: grayscale(1) opacity(0.32);
        transform: scale(0.86);
        transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.24s ease;
      }
      .carrot-meadow-screen .cm-carrot-slot.is-collected {
        filter: drop-shadow(0 2px 4px rgba(255, 140, 66, 0.55));
        transform: scale(1.06);
      }
      .carrot-meadow-screen .cm-carrot-slot.is-popping {
        animation: cmCarrotPop 0.48s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .carrot-meadow-screen .cm-count-badge {
        font-family: 'Fredoka', system-ui, sans-serif;
        font-weight: 700;
        font-size: clamp(14px, 3.2vw, 20px);
        color: #5a3d66;
        background: linear-gradient(180deg, #fff4d2 0%, #ffe09a 100%);
        border: 2px solid #fff;
        border-radius: 999px;
        padding: 2px 10px;
        white-space: nowrap;
      }
      @keyframes cmCarrotPop {
        0% { transform: scale(0.7) rotate(-14deg); }
        55% { transform: scale(1.42) rotate(10deg); }
        100% { transform: scale(1.06) rotate(0deg); }
      }
      @media (max-width: 430px) {
        .carrot-meadow-screen .cm-progress-pill {
          padding: 6px 12px;
          border-radius: 22px;
          gap: 4px 6px;
        }
        .carrot-meadow-screen .cm-icons {
          max-width: 82px;
        }
        .carrot-meadow-screen .cm-carrot-slot {
          font-size: 14px;
        }
      }
      @media (min-width: 768px) {
        .carrot-meadow-screen .cm-hud {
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
    hud.className = 'game-hud cm-hud';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'hud-back-btn cm-back-btn';
    backBtn.setAttribute('aria-label', 'Back to Map');
    backBtn.textContent = '🗺️';
    backBtn.addEventListener('click', handleBackClick);
    hud.appendChild(backBtn);

    const progressWrap = document.createElement('div');
    progressWrap.className = 'cm-progress-wrap';

    const progressPill = document.createElement('div');
    progressPill.className = 'hud-progress hud-pill cm-progress-pill';

    const iconsRow = document.createElement('div');
    iconsRow.className = 'cm-icons';
    iconsRow.setAttribute('aria-hidden', 'true');
    carrotSlots = [];
    for (let i = 0; i < targetCount; i++) {
      const slot = document.createElement('span');
      slot.className = 'cm-carrot-slot';
      slot.textContent = '🥕';
      slot.dataset.collected = 'false';
      carrotSlots.push(slot);
      iconsRow.appendChild(slot);
    }

    const badge = document.createElement('span');
    badge.className = 'cm-count-badge';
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
      carrotSlots = [];
      countBadgeEl = null;
    },
  };
}
