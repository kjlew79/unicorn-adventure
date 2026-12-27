import {
  ROYAL_THRESHOLDS,
  getExploreTotal,
  type AppContext,
  type ExploreItemKind,
  type ExploreProgress,
  type RoyalRank,
  type ScreenController,
  type UnicornAnim,
  type UnicornConfig,
  type UnicornPose,
} from '../types';
import { drawUnicorn } from '../graphics/unicornRenderer';
import {
  drawMagicFlightWings,
  drawRoyalUnicornEffect,
} from '../graphics/royalOverlay';
import { ParticleSystem, drawRainbowArc } from '../graphics/particles';
import {
  drawOpenWorldBackdrop,
  drawShootingStar,
  drawTreasureBubble,
  drawWorldBunny,
  drawWorldBush,
  drawWorldCarrot,
  drawWorldDragon,
  drawWorldFairy,
  drawWorldFlower,
  drawWorldGeyser,
  drawWorldMushroom,
  drawWorldStar,
} from './openWorldBiomes';

// ============================================================================
// World Constants & Zone Boundaries
// ============================================================================

const WORLD_W = 4000;
const GROUND_Y = 0;
const SKY_MIN_Y = -780;

const MEADOW_END_X = 1350;
const WOODS_END_X = 2700;
const CLOUD_SKY_Y = -150;
const FLY_TRIGGER_Y = GROUND_Y - 75;

const UNICORN_START_X = 620;
const CLOUD_CASTLE_X = 2000;
const CLOUD_CASTLE_Y = -620;
const DRAGON_X = 3420;

const RAINBOW_RING_COLORS = [
  '#FF6B9D',
  '#FFA366',
  '#FFE066',
  '#6CE08A',
  '#6CC4FF',
  '#B388FF',
] as const;

const BUTTERFLY_COLORS = [
  '#FF8EC4',
  '#FFE066',
  '#9AE5FF',
  '#C79BFF',
  '#FFB38A',
  '#7CECC4',
] as const;

type BiomeId = 'meadow' | 'woods' | 'pond' | 'sky';

const BIOME_LABELS: Record<BiomeId, string> = {
  meadow: '🥕 Carrot Meadow',
  woods: '🌸 Flower Woods',
  pond: '💧 Crystal Pond',
  sky: '☁️ Cloud Sky',
};

// ============================================================================
// Entity Interfaces
// ============================================================================

interface WorldCarrot {
  id: number;
  x: number;
  y: number;
  golden: boolean;
  collected: boolean;
  respawnTimer: number;
  bounceTimer: number;
  isBonus: boolean;
}

interface PoppingCarrotArc {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  golden: boolean;
  progress: number;
  duration: number;
}

interface WorldBush {
  id: number;
  x: number;
  y: number;
  rustleTimer: number;
  cooldownTimer: number;
}

interface WorldBunny {
  id: number;
  homeX: number;
  x: number;
  y: number;
  facing: 1 | -1;
  hopPhase: number;
  hopAmt: number;
  moveDir: 1 | -1;
  pauseTimer: number;
  happyTimer: number;
  rewardCooldown: number;
}

interface WorldMushroom {
  id: number;
  x: number;
  y: number;
  bounceTimer: number;
  rewardCooldown: number;
}

interface WorldFlower {
  id: number;
  x: number;
  y: number;
  colorIndex: number;
  bloomed: boolean;
  bloomTimer: number;
  rewardCooldown: number;
}

interface WorldGeyser {
  id: number;
  x: number;
  y: number;
  activeTimer: number;
  rewardCooldown: number;
}

interface WorldDragon {
  x: number;
  y: number;
  awakeTimer: number;
  rewardCooldown: number;
}

interface WorldFairy {
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  waveTimer: number;
  rewardCooldown: number;
}

interface WorldStar {
  id: number;
  x: number;
  y: number;
  baseY: number;
  targetY: number;
  scale: number;
  collected: boolean;
  respawnTimer: number;
  bobPhase: number;
  isBonus: boolean;
}

interface WorldBubble {
  id: number;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  radius: number;
  popped: boolean;
  respawnTimer: number;
  driftPhase: number;
}

interface ShootingStarEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  duration: number;
  droppedStar: boolean;
}

interface AmbientButterfly {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  phase: number;
  speed: number;
  color: string;
  flutterBoost: number;
}

interface MagicRing {
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
  isBubblePop?: boolean;
}

interface TouchRipple {
  x: number;
  y: number;
  age: number;
  duration: number;
}

interface FlightTrailDot {
  x: number;
  y: number;
  age: number;
  color: string;
  size: number;
}

interface FloatingBadge {
  x: number;
  y: number;
  vy: number;
  text: string;
  age: number;
  duration: number;
}

type SteerEntityKind =
  | 'carrot'
  | 'bush'
  | 'bunny'
  | 'mushroom'
  | 'flower'
  | 'geyser'
  | 'dragon'
  | 'fairy'
  | 'star'
  | 'bubble';

interface SteerTarget {
  x: number;
  y: number;
  entityKind?: SteerEntityKind;
  entityId?: number;
}

// ============================================================================
// Pure Math & Small Drawing Helpers
// ============================================================================

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function hasUnicornHeadwear(cfg: UnicornConfig): boolean {
  return (
    cfg.hat !== 'none' ||
    cfg.accessory === 'tiara' ||
    cfg.accessory === 'flower-crown'
  );
}

function drawAmbientButterfly(
  ctx: CanvasRenderingContext2D,
  b: AmbientButterfly,
  time: number,
): void {
  const flap = Math.sin(time * (13 + b.flutterBoost * 8) + b.phase);
  const wingW = 7.5 * (0.35 + 0.65 * Math.abs(flap));

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.sin(time * 2.5 + b.phase) * 0.22);

  // Left and right pastel wings
  ctx.fillStyle = b.color;
  ctx.strokeStyle = 'rgba(90, 61, 102, 0.45)';
  ctx.lineWidth = 1.2;

  ctx.beginPath();
  ctx.ellipse(-wingW * 0.65, -2.5, wingW, 6.2, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(wingW * 0.65, -2.5, wingW, 6.2, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(-wingW * 0.5, 3.8, wingW * 0.72, 4.3, 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(wingW * 0.5, 3.8, wingW * 0.72, 4.3, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Tiny soft body
  ctx.fillStyle = '#5A3D66';
  ctx.beginPath();
  ctx.ellipse(0, 0.5, 1.8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ============================================================================
// Main Screen Controller Factory
// ============================================================================

export function createOpenWorldScreen(ctx: AppContext): ScreenController {
  let mounted = false;
  let root: HTMLDivElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let canvasCtx: CanvasRenderingContext2D | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId = 0;
  let lastTimestamp = 0;
  let elapsed = 0;

  let viewW = 390;
  let viewH = 844;
  let dpr = 1;

  let pendingTimeouts: number[] = [];

  // HUD DOM refs
  let backBtnEl: HTMLButtonElement | null = null;
  let carrotCountEl: HTMLSpanElement | null = null;
  let starCountEl: HTMLSpanElement | null = null;
  let rankStartIconEl: HTMLSpanElement | null = null;
  let rankEndIconEl: HTMLSpanElement | null = null;
  let rankBarTrackEl: HTMLDivElement | null = null;
  let rankBarFillEl: HTMLDivElement | null = null;
  let queenBadgeEl: HTMLSpanElement | null = null;
  let biomeToastEl: HTMLDivElement | null = null;
  let flyBtnEl: HTMLButtonElement | null = null;
  let sparkleBtnEl: HTMLButtonElement | null = null;

  // Coronation overlay state & refs
  let coronationOverlayEl: HTMLDivElement | null = null;
  let coronationCanvasEl: HTMLCanvasElement | null = null;
  let coronationStageEl: HTMLDivElement | null = null;
  let coronationCtx: CanvasRenderingContext2D | null = null;
  let coronationResizeObserver: ResizeObserver | null = null;
  let coronationRafId = 0;
  let coronationLastMs = 0;
  let coronationElapsed = 0;
  let coronationBurstTimer = 0;
  let coronationRank: 'princess' | 'queen' | null = null;
  let coronationW = 390;
  let coronationH = 844;
  let coronationUnicornX = 195;
  let coronationUnicornY = 220;
  let coronationUnicornScale = 1.1;
  let coronationStageRect: { x: number; y: number; w: number; h: number } | null = null;
  const coronationParticles = new ParticleSystem();

  // Cached progression
  let exploreProgress: ExploreProgress = ctx.getExploreProgress();

  // World entities & FX
  const particles = new ParticleSystem();
  let nextDynamicId = 1000;
  let carrots: WorldCarrot[] = [];
  let poppingCarrots: PoppingCarrotArc[] = [];
  let bushes: WorldBush[] = [];
  let bunnies: WorldBunny[] = [];
  let mushrooms: WorldMushroom[] = [];
  let flowers: WorldFlower[] = [];
  let geysers: WorldGeyser[] = [];
  let dragon: WorldDragon = { x: DRAGON_X, y: GROUND_Y, awakeTimer: 0, rewardCooldown: 0 };
  let fairy: WorldFairy = {
    baseX: CLOUD_CASTLE_X + 135,
    baseY: CLOUD_CASTLE_Y + 55,
    x: CLOUD_CASTLE_X + 135,
    y: CLOUD_CASTLE_Y + 55,
    waveTimer: 0,
    rewardCooldown: 0,
  };
  let stars: WorldStar[] = [];
  let bubbles: WorldBubble[] = [];
  let shootingStars: ShootingStarEntity[] = [];
  let shootingStarTimer = 7.5;
  let butterflies: AmbientButterfly[] = [];
  let magicRings: MagicRing[] = [];
  let touchRipples: TouchRipple[] = [];
  let flightTrail: FlightTrailDot[] = [];
  let floatingBadges: FloatingBadge[] = [];

  // Camera
  let camX = 0;
  let camY = -580;

  // Unicorn state
  let unicornScale = 0.84;
  let unicornX = UNICORN_START_X;
  let unicornY = GROUND_Y - 38;
  let unicornVx = 0;
  let unicornVy = 0;
  let unicornFacing: 1 | -1 = 1;
  let unicornAnim: UnicornAnim = 'idle';
  let unicornTilt = 0;
  let animHoldTimer = 0;
  let isFlying = false;
  let glidingToLand = false;
  let boostTimer = 0;
  let hoofSparkleTimer = 0;
  let trailEmitTimer = 0;
  let trailColorIndex = 0;
  let hornSparkleCooldown = 0;

  // Pointer & steering state (touch-only, zero keyboard!)
  let activePointerId: number | null = null;
  let isDragging = false;
  let pointerDownScreenX = 0;
  let pointerDownScreenY = 0;
  let pointerMovedFar = false;
  let dragWorldX = UNICORN_START_X;
  let dragWorldY = GROUND_Y - 38;
  let steerTarget: SteerTarget | null = null;

  // Biome toast state
  let currentBiome: BiomeId = 'meadow';
  let biomeToastTimer = 0;

  // ==========================================================================
  // Helpers
  // ==========================================================================

  function getGroundUnicornY(): number {
    return GROUND_Y - 44 * unicornScale;
  }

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

  function computeBiome(x: number, y: number): BiomeId {
    if (y < CLOUD_SKY_Y) return 'sky';
    if (x < MEADOW_END_X) return 'meadow';
    if (x < WOODS_END_X) return 'woods';
    return 'pond';
  }

  function showBiomeToast(biome: BiomeId): void {
    if (!biomeToastEl) return;
    biomeToastEl.textContent = BIOME_LABELS[biome];
    biomeToastEl.classList.add('is-visible');
    biomeToastTimer = 2.3;
  }

  function addFloatingBadge(x: number, y: number, text: string): void {
    floatingBadges.push({
      x,
      y,
      vy: -48,
      text,
      age: 0,
      duration: 1.05,
    });
    if (floatingBadges.length > 24) {
      floatingBadges.shift();
    }
  }

  function syncFlyButtonUi(): void {
    if (!flyBtnEl) return;
    const icon = isFlying ? '⬇️' : '🦋';
    const label = isFlying ? 'Land in Meadow' : 'Fly into Sky';
    if (flyBtnEl.textContent !== icon) {
      flyBtnEl.textContent = icon;
    }
    flyBtnEl.setAttribute('aria-label', label);
    flyBtnEl.classList.toggle('is-flying', isFlying);
  }

  function syncHud(): void {
    if (carrotCountEl) {
      carrotCountEl.textContent = String(exploreProgress.carrotsEaten);
    }
    if (starCountEl) {
      starCountEl.textContent = String(exploreProgress.starsCollected);
    }

    const total = getExploreTotal(exploreProgress);
    const rank: RoyalRank = exploreProgress.royalRank;

    if (rank === 'queen') {
      if (rankStartIconEl) rankStartIconEl.style.display = 'none';
      if (rankEndIconEl) rankEndIconEl.style.display = 'none';
      if (rankBarTrackEl) rankBarTrackEl.style.display = 'none';
      if (queenBadgeEl) queenBadgeEl.style.display = 'inline-flex';
    } else if (rank === 'princess') {
      if (rankStartIconEl) {
        rankStartIconEl.style.display = 'inline-flex';
        rankStartIconEl.textContent = '👑';
      }
      if (rankEndIconEl) {
        rankEndIconEl.style.display = 'inline-flex';
        rankEndIconEl.textContent = '👑✨';
      }
      if (rankBarTrackEl) rankBarTrackEl.style.display = 'block';
      if (rankBarFillEl) {
        const span = Math.max(1, ROYAL_THRESHOLDS.queen - ROYAL_THRESHOLDS.princess);
        const pct = clamp((total - ROYAL_THRESHOLDS.princess) / span, 0, 1) * 100;
        rankBarFillEl.style.width = `${pct.toFixed(1)}%`;
      }
      if (queenBadgeEl) queenBadgeEl.style.display = 'none';
    } else {
      if (rankStartIconEl) {
        rankStartIconEl.style.display = 'inline-flex';
        rankStartIconEl.textContent = '🦄';
      }
      if (rankEndIconEl) {
        rankEndIconEl.style.display = 'inline-flex';
        rankEndIconEl.textContent = '👑';
      }
      if (rankBarTrackEl) rankBarTrackEl.style.display = 'block';
      if (rankBarFillEl) {
        const pct = clamp(total / Math.max(1, ROYAL_THRESHOLDS.princess), 0, 1) * 100;
        rankBarFillEl.style.width = `${pct.toFixed(1)}%`;
      }
      if (queenBadgeEl) queenBadgeEl.style.display = 'none';
    }
  }

  function awardExploreItem(
    kind: ExploreItemKind,
    amount: number,
    fxX: number,
    fxY: number,
    badgeText: string,
  ): void {
    const result = ctx.recordExploreItem(kind, amount);
    exploreProgress = result.progress;
    syncHud();
    addFloatingBadge(fxX, fxY, badgeText);

    if (result.promotedTo === 'princess' || result.promotedTo === 'queen') {
      showCoronationOverlay(result.promotedTo);
    }
  }

  // ==========================================================================
  // World Population (4 Connected Zones)
  // ==========================================================================

  function populateWorld(): void {
    let id = 1;

    // 1. Ground Carrots across Carrot Meadow, Flower Woods, and Crystal Pond bank
    const carrotSpecs: { x: number; golden?: boolean }[] = [
      // Carrot Meadow (x: 120..1350)
      { x: 215 },
      { x: 355 },
      { x: 495, golden: true },
      { x: 745 },
      { x: 885 },
      { x: 1035, golden: true },
      { x: 1185 },
      { x: 1305 },
      // Whispering Flower Woods (x: 1350..2700)
      { x: 1525 },
      { x: 1850, golden: true },
      { x: 2190 },
      { x: 2540 },
      // Crystal Pond bank (x: 2700..3880)
      { x: 2855 },
      { x: 3145 },
      { x: 3610, golden: true },
      { x: 3785 },
    ];
    carrots = carrotSpecs.map((spec) => ({
      id: id++,
      x: spec.x,
      y: GROUND_Y,
      golden: Boolean(spec.golden),
      collected: false,
      respawnTimer: 0,
      bounceTimer: 0,
      isBonus: false,
    }));

    // 2. Rustling Berry/Flower Bushes (5 in Meadow + 3 in Flower Woods)
    const bushXs = [170, 425, 690, 960, 1240, 1465, 1985, 2480];
    bushes = bushXs.map((x) => ({
      id: id++,
      x,
      y: GROUND_Y,
      rustleTimer: 0,
      cooldownTimer: 0,
    }));

    // 3. Cute Hopping Pastel Bunnies (3 in Carrot Meadow)
    const bunnyHomes = [310, 815, 1130];
    bunnies = bunnyHomes.map((homeX, idx) => ({
      id: id++,
      homeX,
      x: homeX,
      y: GROUND_Y,
      facing: idx % 2 === 0 ? 1 : -1,
      hopPhase: idx * 2.1,
      hopAmt: 0,
      moveDir: idx % 2 === 0 ? 1 : -1,
      pauseTimer: 0.6 + idx * 0.5,
      happyTimer: 0,
      rewardCooldown: 0,
    }));

    // 4. 5 Bouncy Spotted Mushrooms in Whispering Flower Woods
    const mushroomXs = [1435, 1730, 2035, 2330, 2610];
    mushrooms = mushroomXs.map((x) => ({
      id: id++,
      x,
      y: GROUND_Y,
      bounceTimer: 0,
      rewardCooldown: 0,
    }));

    // 5. Magic Flowers (3 Meadow + 8 Flower Woods + 3 Crystal Pond = 14)
    const flowerXs = [
      265, 530, 1085,
      1385, 1575, 1670, 1895, 2120, 2245, 2420, 2660,
      2810, 3220, 3715,
    ];
    flowers = flowerXs.map((x, idx) => ({
      id: id++,
      x,
      y: GROUND_Y,
      colorIndex: idx % 6,
      bloomed: false,
      bloomTimer: 0,
      rewardCooldown: 0,
    }));

    // 6. 2 Rainbow Geysers in Crystal Pond & Waterfall
    geysers = [
      { id: id++, x: 2955, y: GROUND_Y, activeTimer: 0, rewardCooldown: 0 },
      { id: id++, x: 3255, y: GROUND_Y, activeTimer: 0, rewardCooldown: 0 },
    ];

    // 7. Sleepy Baby Dragon on sunny rock near x = 3420
    dragon = {
      x: DRAGON_X,
      y: GROUND_Y,
      awakeTimer: 0,
      rewardCooldown: 0,
    };

    // 8. Friendly Sparkle Fairy hovering near the Cloud Castle (x = 2000, y = -620)
    fairy = {
      baseX: CLOUD_CASTLE_X + 140,
      baseY: CLOUD_CASTLE_Y + 58,
      x: CLOUD_CASTLE_X + 140,
      y: CLOUD_CASTLE_Y + 58,
      waveTimer: 0,
      rewardCooldown: 0,
    };

    // 9. Cloud Kingdom Sky Stars (along cloud paths + pastel Cloud Castle halo!)
    const starCoords: { x: number; y: number; scale?: number }[] = [
      // Gentle ascent path over Carrot Meadow
      { x: 280, y: -230 },
      { x: 460, y: -320 },
      { x: 640, y: -250 },
      { x: 840, y: -390 },
      { x: 1050, y: -310 },
      { x: 1240, y: -450 },
      // Sky arc over Whispering Flower Woods leading to Cloud Castle
      { x: 1450, y: -340 },
      { x: 1620, y: -480 },
      { x: 1790, y: -560 },
      // Sparkling Crown Arch around Cloud Castle (x = 2000, y = -620)
      { x: 1860, y: -645, scale: 1.15 },
      { x: 1940, y: -690, scale: 1.2 },
      { x: 2060, y: -690, scale: 1.2 },
      { x: 2140, y: -645, scale: 1.15 },
      { x: 2000, y: -520, scale: 1.1 },
      // East cloud trail toward Crystal Pond & Waterfall
      { x: 2290, y: -510 },
      { x: 2470, y: -380 },
      { x: 2680, y: -470 },
      { x: 2880, y: -360 },
      { x: 3020, y: -530, scale: 1.15 },
      { x: 3220, y: -610, scale: 1.15 },
      { x: 3390, y: -440 },
      { x: 3560, y: -340 },
      { x: 3730, y: -490 },
      { x: 3820, y: -260 },
    ];
    stars = starCoords.map((pt, idx) => ({
      id: id++,
      x: pt.x,
      y: pt.y,
      baseY: pt.y,
      targetY: pt.y,
      scale: pt.scale ?? 1.0,
      collected: false,
      respawnTimer: 0,
      bobPhase: idx * 0.72,
      isBonus: false,
    }));

    // 10. Floating Treasure Bubbles across the Cloud Sky
    const bubbleSpecs: { x: number; y: number; r: number }[] = [
      { x: 380, y: -200, r: 30 },
      { x: 760, y: -290, r: 32 },
      { x: 1140, y: -230, r: 29 },
      { x: 1550, y: -275, r: 33 },
      { x: 1840, y: -410, r: 31 },
      { x: 2190, y: -395, r: 32 },
      { x: 2560, y: -260, r: 30 },
      { x: 2960, y: -415, r: 33 },
      { x: 3340, y: -310, r: 31 },
      { x: 3680, y: -245, r: 30 },
    ];
    bubbles = bubbleSpecs.map((b, idx) => ({
      id: id++,
      baseX: b.x,
      baseY: b.y,
      x: b.x,
      y: b.y,
      radius: b.r,
      popped: false,
      respawnTimer: 0,
      driftPhase: idx * 1.15,
    }));

    // 11. Fluttering Ambient Butterflies (Flower Woods & Meadow)
    const butterflyHomes = [
      { x: 520, y: -78 },
      { x: 1120, y: -88 },
      { x: 1540, y: -96 },
      { x: 1880, y: -110 },
      { x: 2220, y: -92 },
      { x: 2560, y: -102 },
    ];
    butterflies = butterflyHomes.map((pt, idx) => ({
      homeX: pt.x,
      homeY: pt.y,
      x: pt.x,
      y: pt.y,
      phase: idx * 1.4,
      speed: 1.4 + (idx % 3) * 0.35,
      color: BUTTERFLY_COLORS[idx % BUTTERFLY_COLORS.length],
      flutterBoost: 0,
    }));

    poppingCarrots = [];
    shootingStars = [];
    magicRings = [];
    touchRipples = [];
    flightTrail = [];
    floatingBadges = [];
    shootingStarTimer = 8.5;
  }

  // ==========================================================================
  // Entity Interaction Handlers (all joyful, cooldown-debounced!)
  // ==========================================================================

  function collectCarrot(c: WorldCarrot): void {
    if (c.collected) return;
    c.collected = true;
    c.respawnTimer = c.isBonus ? -1 : 16;

    unicornAnim = 'munch';
    animHoldTimer = 0.56;
    ctx.sound.playCrunch();
    if (c.golden) {
      ctx.sound.playSparkle();
    }
    particles.emitCrunch(c.x, c.y - 18, c.golden ? 16 : 11, c.golden ? '#FFD166' : undefined);
    particles.emitHearts(c.x, c.y - 30, c.golden ? 7 : 4);
    particles.emitSparkles(c.x, c.y - 24, c.golden ? 14 : 6);

    awardExploreItem(
      'carrot',
      c.golden ? 2 : 1,
      c.x,
      c.y - 38,
      c.golden ? '🥕✨' : '🥕',
    );
  }

  function triggerBush(b: WorldBush): void {
    b.rustleTimer = 0.85;
    ctx.sound.playTap();
    particles.emitSparkles(b.x, b.y - 34, 8, '#8CE99A');

    if (b.cooldownTimer <= 0) {
      b.cooldownTimer = 14;
      const dir = b.x < unicornX ? 1 : -1;
      const landX = clamp(b.x + dir * (56 + Math.random() * 28), 110, WORLD_W - 110);
      const isGolden = Math.random() < 0.28;
      poppingCarrots.push({
        startX: b.x,
        startY: b.y - 32,
        targetX: landX,
        targetY: GROUND_Y,
        golden: isGolden,
        progress: 0,
        duration: 0.52,
      });
      ctx.sound.playSparkle();
      particles.emitHearts(b.x, b.y - 46, 4);
      awardExploreItem('surprise', 1, b.x, b.y - 54, '🌿🥕');
    }
  }

  function greetBunny(bunny: WorldBunny): void {
    if (bunny.happyTimer > 0.9) return;
    bunny.happyTimer = 1.65;
    bunny.facing = unicornX >= bunny.x ? 1 : -1;
    ctx.sound.playGiggle();
    particles.emitHearts(bunny.x, bunny.y - 42, 6);
    particles.emitSparkles(bunny.x, bunny.y - 34, 7);

    if (bunny.rewardCooldown <= 0) {
      bunny.rewardCooldown = 14;
      awardExploreItem('surprise', 1, bunny.x, bunny.y - 54, '🐰💖');
    }
  }

  function bloomFlower(f: WorldFlower): void {
    const wasBloomed = f.bloomed;
    f.bloomed = true;
    f.bloomTimer = 24;

    if (!wasBloomed) {
      ctx.sound.playSparkle();
      particles.emitSparkles(f.x, f.y - 34, 11);
      particles.emitHearts(f.x, f.y - 40, 4);
    }

    if (f.rewardCooldown <= 0) {
      f.rewardCooldown = 18;
      awardExploreItem('surprise', 1, f.x, f.y - 48, '🌸✨');
    }
  }

  function bounceOnMushroom(m: WorldMushroom): void {
    if (m.bounceTimer > 0.45) return;
    m.bounceTimer = 0.85;

    isFlying = true;
    glidingToLand = false;
    boostTimer = 0.72;
    unicornVy = -535;
    unicornAnim = 'boing';
    animHoldTimer = 0.62;
    steerTarget = null;
    syncFlyButtonUi();

    ctx.sound.playBoing();
    ctx.sound.playSparkle();
    particles.emitCloudPuff(m.x, m.y - 24, 7);
    particles.emitSparkles(m.x, m.y - 34, 14);

    if (m.rewardCooldown <= 0) {
      m.rewardCooldown = 10;
      awardExploreItem('surprise', 1, m.x, m.y - 68, '🍄✨');
    }
  }

  function triggerGeyser(g: WorldGeyser): void {
    if (g.activeTimer > 1.8) return;
    g.activeTimer = 2.6;

    isFlying = true;
    glidingToLand = false;
    boostTimer = 0.92;
    unicornVy = -620;
    unicornAnim = 'happy';
    animHoldTimer = 0.75;
    steerTarget = null;
    syncFlyButtonUi();

    ctx.sound.playJump();
    ctx.sound.playSparkle();
    particles.emitCloudPuff(g.x, g.y - 20, 11);
    particles.emitSparkles(g.x, g.y - 65, 16);

    if (g.rewardCooldown <= 0) {
      g.rewardCooldown = 12;
      awardExploreItem('surprise', 1, g.x, g.y - 84, '🌈💧');
    }
  }

  function wakeDragon(): void {
    const alreadyAwake = dragon.awakeTimer > 2.8;
    dragon.awakeTimer = 4.6;
    if (!alreadyAwake) {
      ctx.sound.playGiggle();
      ctx.sound.playSparkle();
      particles.emitHearts(dragon.x, dragon.y - 60, 9);
      particles.emitSparkles(dragon.x, dragon.y - 54, 12);
    }

    if (dragon.rewardCooldown <= 0) {
      dragon.rewardCooldown = 14;
      awardExploreItem('surprise', 1, dragon.x, dragon.y - 82, '🐉💖');
    }
  }

  function greetFairy(): void {
    const alreadyWaving = fairy.waveTimer > 2.1;
    fairy.waveTimer = 3.2;
    if (!alreadyWaving) {
      ctx.sound.playGiggle();
      ctx.sound.playSparkle();
      particles.emitSparkles(fairy.x, fairy.y, 16);
      particles.emitHearts(fairy.x, fairy.y - 16, 8);
      particles.emitSparkles(unicornX, unicornY - 22, 10);
    }

    if (fairy.rewardCooldown <= 0) {
      fairy.rewardCooldown = 14;
      awardExploreItem('surprise', 1, fairy.x, fairy.y - 46, '🧚✨');
    }
  }

  function collectStar(s: WorldStar): void {
    if (s.collected) return;
    s.collected = true;
    s.respawnTimer = s.isBonus ? -1 : 18;

    unicornAnim = 'happy';
    animHoldTimer = 0.45;
    ctx.sound.playStar();
    particles.emitSparkles(s.x, s.y, 14, '#FFE066');
    particles.emitHearts(s.x, s.y - 12, 4);

    awardExploreItem('star', 1, s.x, s.y - 28, '⭐');
  }

  function popBubble(b: WorldBubble): void {
    if (b.popped) return;
    b.popped = true;
    b.respawnTimer = 15;

    ctx.sound.playBoing();
    ctx.sound.playSparkle();
    particles.emitConfetti(b.x, b.y, 18);
    particles.emitSparkles(b.x, b.y, 12);
    magicRings.push({
      x: b.x,
      y: b.y,
      age: 0,
      duration: 0.45,
      maxRadius: b.radius * 2.1,
      isBubblePop: true,
    });

    // Spawn a floating bonus star right where the bubble popped!
    stars.push({
      id: nextDynamicId++,
      x: b.x,
      y: b.y,
      baseY: b.y - 10,
      targetY: b.y - 10,
      scale: 0.96,
      collected: false,
      respawnTimer: 0,
      bobPhase: elapsed * 2,
      isBonus: true,
    });

    awardExploreItem('surprise', 1, b.x, b.y - 26, '🫧✨');
  }

  function triggerMagicHornSparkle(): void {
    if (coronationOverlayEl || hornSparkleCooldown > 0) return;
    hornSparkleCooldown = 0.42;

    ctx.sound.unlock();
    ctx.sound.playSparkle();
    ctx.sound.playGiggle();

    unicornAnim = 'happy';
    animHoldTimer = 0.72;

    const hornX = unicornX + unicornFacing * 42 * unicornScale;
    const hornY = unicornY - 38 * unicornScale;

    magicRings.push({
      x: hornX,
      y: hornY,
      age: 0,
      duration: 0.82,
      maxRadius: 275,
    });
    particles.emitSparkles(hornX, hornY, 20);
    particles.emitHearts(hornX, hornY - 10, 6);

    const effectRadius = 275;

    // Bloom nearby flowers
    for (const f of flowers) {
      if (dist(hornX, hornY, f.x, f.y - 20) <= effectRadius) {
        bloomFlower(f);
      }
    }

    // Pop nearby treasure bubbles
    for (const b of bubbles) {
      if (!b.popped && dist(hornX, hornY, b.x, b.y) <= effectRadius) {
        popBubble(b);
      }
    }

    // Rustle nearby bushes to pop bonus carrots
    for (const b of bushes) {
      if (dist(hornX, hornY, b.x, b.y - 28) <= effectRadius) {
        triggerBush(b);
      }
    }

    // Cheer nearby bunnies
    for (const bunny of bunnies) {
      if (dist(hornX, hornY, bunny.x, bunny.y - 22) <= effectRadius) {
        greetBunny(bunny);
      }
    }

    // Wake the sleepy baby dragon if nearby
    if (dist(hornX, hornY, dragon.x, dragon.y - 32) <= effectRadius + 25) {
      wakeDragon();
    }

    // Greet the Sparkle Fairy if nearby
    if (dist(hornX, hornY, fairy.x, fairy.y) <= effectRadius + 20) {
      greetFairy();
    }

    // Gently attract & collect stars right next to the horn burst
    for (const s of stars) {
      if (!s.collected && dist(hornX, hornY, s.x, s.y) <= 135) {
        collectStar(s);
      }
    }
  }

  function toggleFlyLand(): void {
    if (coronationOverlayEl) return;
    ctx.sound.unlock();

    if (!isFlying) {
      // Launch gently into Fly mode!
      isFlying = true;
      glidingToLand = false;
      boostTimer = 0.58;
      unicornVy = -310;
      unicornAnim = 'jump';
      animHoldTimer = 0.55;
      steerTarget = null;
      ctx.sound.playJump();
      ctx.sound.playSparkle();
      particles.emitCloudPuff(unicornX, GROUND_Y, 8);
      particles.emitSparkles(unicornX, unicornY, 12);
      syncFlyButtonUi();
    } else {
      // Glide softly down to the meadow!
      glidingToLand = true;
      boostTimer = 0;
      steerTarget = null;
      ctx.sound.playTap();
      particles.emitCloudPuff(unicornX, unicornY + 20, 5);
    }
  }

  function landOnMeadow(): void {
    isFlying = false;
    glidingToLand = false;
    boostTimer = 0;
    unicornVy = 0;
    unicornY = getGroundUnicornY();
    unicornTilt = 0;
    ctx.sound.playTap();
    particles.emitCloudPuff(unicornX, GROUND_Y + 2, 8);
    syncFlyButtonUi();
  }

  // ==========================================================================
  // Direct Tap Hit-Testing & Pointer Input (ZERO Keyboard Listeners!)
  // ==========================================================================

  function findTappedEntity(wx: number, wy: number): SteerTarget | null {
    // 1. Stars (sky)
    let bestDist = 72;
    let hit: SteerTarget | null = null;

    for (const s of stars) {
      if (s.collected) continue;
      const d = dist(wx, wy, s.x, s.y);
      if (d < bestDist) {
        bestDist = d;
        hit = { x: s.x, y: s.y, entityKind: 'star', entityId: s.id };
      }
    }
    if (hit) return hit;

    // 2. Treasure Bubbles (sky)
    bestDist = 74;
    for (const b of bubbles) {
      if (b.popped) continue;
      const d = dist(wx, wy, b.x, b.y);
      if (d < b.radius + 38 && d < bestDist) {
        bestDist = d;
        hit = { x: b.x, y: b.y, entityKind: 'bubble', entityId: b.id };
      }
    }
    if (hit) return hit;

    // 3. Friendly Sparkle Fairy (sky)
    if (dist(wx, wy, fairy.x, fairy.y) < 82) {
      return { x: fairy.x, y: fairy.y, entityKind: 'fairy', entityId: 0 };
    }

    // 4. Sleepy Baby Dragon (ground)
    if (dist(wx, wy, dragon.x, dragon.y - 36) < 92) {
      return { x: dragon.x - 52, y: getGroundUnicornY(), entityKind: 'dragon', entityId: 0 };
    }

    // 5. Carrots (ground)
    bestDist = 66;
    for (const c of carrots) {
      if (c.collected) continue;
      const d = dist(wx, wy, c.x, c.y - 20);
      if (d < bestDist) {
        bestDist = d;
        hit = { x: c.x, y: getGroundUnicornY(), entityKind: 'carrot', entityId: c.id };
      }
    }
    if (hit) return hit;

    // 6. Hopping Bunnies (ground)
    bestDist = 72;
    for (const bunny of bunnies) {
      const d = dist(wx, wy, bunny.x, bunny.y - 26);
      if (d < bestDist) {
        bestDist = d;
        hit = { x: bunny.x, y: getGroundUnicornY(), entityKind: 'bunny', entityId: bunny.id };
      }
    }
    if (hit) return hit;

    // 7. Bouncy Mushrooms (ground)
    bestDist = 74;
    for (const m of mushrooms) {
      const d = dist(wx, wy, m.x, m.y - 30);
      if (d < bestDist) {
        bestDist = d;
        hit = { x: m.x, y: getGroundUnicornY(), entityKind: 'mushroom', entityId: m.id };
      }
    }
    if (hit) return hit;

    // 8. Rainbow Geysers (ground)
    bestDist = 78;
    for (const g of geysers) {
      const d = dist(wx, wy, g.x, g.y - 32);
      if (d < bestDist) {
        bestDist = d;
        hit = { x: g.x, y: getGroundUnicornY(), entityKind: 'geyser', entityId: g.id };
      }
    }
    if (hit) return hit;

    // 9. Rustling Bushes (ground)
    bestDist = 74;
    for (const b of bushes) {
      const d = dist(wx, wy, b.x, b.y - 32);
      if (d < bestDist) {
        bestDist = d;
        hit = { x: b.x, y: getGroundUnicornY(), entityKind: 'bush', entityId: b.id };
      }
    }
    if (hit) return hit;

    // 10. Magic Flowers (ground)
    bestDist = 66;
    for (const f of flowers) {
      const d = dist(wx, wy, f.x, f.y - 24);
      if (d < bestDist) {
        bestDist = d;
        hit = { x: f.x, y: getGroundUnicornY(), entityKind: 'flower', entityId: f.id };
      }
    }
    return hit;
  }

  function triggerSteerEntity(target: SteerTarget): void {
    switch (target.entityKind) {
      case 'carrot': {
        const c = carrots.find((item) => item.id === target.entityId);
        if (c && !c.collected) collectCarrot(c);
        break;
      }
      case 'bush': {
        const b = bushes.find((item) => item.id === target.entityId);
        if (b) triggerBush(b);
        break;
      }
      case 'bunny': {
        const bunny = bunnies.find((item) => item.id === target.entityId);
        if (bunny) greetBunny(bunny);
        break;
      }
      case 'mushroom': {
        const m = mushrooms.find((item) => item.id === target.entityId);
        if (m) bounceOnMushroom(m);
        break;
      }
      case 'flower': {
        const f = flowers.find((item) => item.id === target.entityId);
        if (f) bloomFlower(f);
        break;
      }
      case 'geyser': {
        const g = geysers.find((item) => item.id === target.entityId);
        if (g) triggerGeyser(g);
        break;
      }
      case 'dragon': {
        wakeDragon();
        break;
      }
      case 'fairy': {
        greetFairy();
        break;
      }
      case 'star': {
        const s = stars.find((item) => item.id === target.entityId);
        if (s && !s.collected) collectStar(s);
        break;
      }
      case 'bubble': {
        const b = bubbles.find((item) => item.id === target.entityId);
        if (b && !b.popped) popBubble(b);
        break;
      }
      default:
        break;
    }
  }

  function clientToWorld(clientX: number, clientY: number): { sx: number; sy: number; wx: number; wy: number } {
    const rect = canvas?.getBoundingClientRect();
    const sx = rect ? clientX - rect.left : clientX;
    const sy = rect ? clientY - rect.top : clientY;
    return {
      sx,
      sy,
      wx: sx + camX,
      wy: sy + camY,
    };
  }

  function handlePointerDown(ev: PointerEvent): void {
    if (!canvas || coronationOverlayEl) return;
    ev.preventDefault();

    ctx.sound.unlock();
    activePointerId = ev.pointerId;
    isDragging = true;
    pointerMovedFar = false;
    glidingToLand = false;
    boostTimer = 0;

    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore if pointer capture isn't supported
    }

    const pt = clientToWorld(ev.clientX, ev.clientY);
    pointerDownScreenX = pt.sx;
    pointerDownScreenY = pt.sy;
    dragWorldX = clamp(pt.wx, 55, WORLD_W - 55);
    dragWorldY = clamp(pt.wy, SKY_MIN_Y + 45, GROUND_Y + 18);

    touchRipples.push({
      x: dragWorldX,
      y: Math.min(dragWorldY, GROUND_Y),
      age: 0,
      duration: 0.48,
    });

    const entityHit = findTappedEntity(pt.wx, pt.wy);
    if (entityHit) {
      steerTarget = entityHit;
      if (entityHit.y < FLY_TRIGGER_Y && !isFlying) {
        isFlying = true;
        ctx.sound.playJump();
        particles.emitCloudPuff(unicornX, GROUND_Y, 6);
        syncFlyButtonUi();
      }
      // Immediate joyful feedback if the unicorn is already close!
      if (dist(unicornX, unicornY, entityHit.x, entityHit.y) <= 125) {
        triggerSteerEntity(entityHit);
      }
    } else {
      const wantsFly = pt.wy < FLY_TRIGGER_Y;
      if (wantsFly && !isFlying) {
        isFlying = true;
        ctx.sound.playJump();
        particles.emitCloudPuff(unicornX, GROUND_Y, 6);
        syncFlyButtonUi();
      }
      steerTarget = {
        x: dragWorldX,
        y: wantsFly ? clamp(pt.wy, SKY_MIN_Y + 45, GROUND_Y - 60) : getGroundUnicornY(),
      };
    }
  }

  function handlePointerMove(ev: PointerEvent): void {
    if (!isDragging || ev.pointerId !== activePointerId || coronationOverlayEl) return;
    ev.preventDefault();

    const pt = clientToWorld(ev.clientX, ev.clientY);
    if (!pointerMovedFar && dist(pt.sx, pt.sy, pointerDownScreenX, pointerDownScreenY) > 16) {
      pointerMovedFar = true;
      steerTarget = null;
    }

    dragWorldX = clamp(pt.wx, 55, WORLD_W - 55);
    dragWorldY = clamp(pt.wy, SKY_MIN_Y + 45, GROUND_Y + 18);

    if (dragWorldY < FLY_TRIGGER_Y && !isFlying) {
      isFlying = true;
      glidingToLand = false;
      boostTimer = 0;
      ctx.sound.playJump();
      particles.emitCloudPuff(unicornX, GROUND_Y, 6);
      syncFlyButtonUi();
    }
  }

  function handlePointerUp(ev: PointerEvent): void {
    if (ev.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;

    if (canvas) {
      try {
        if (canvas.hasPointerCapture(ev.pointerId)) {
          canvas.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }

    // If user dragged and let go, stop pursuing an old steer target and hover/idle nicely
    if (pointerMovedFar) {
      steerTarget = null;
    }
  }

  // ==========================================================================
  // Simulation Update
  // ==========================================================================

  function updateUnicorn(dt: number): void {
    const groundY = getGroundUnicornY();
    let movingHorizontally = false;

    if (hornSparkleCooldown > 0) {
      hornSparkleCooldown = Math.max(0, hornSparkleCooldown - dt);
    }

    if (animHoldTimer > 0) {
      animHoldTimer = Math.max(0, animHoldTimer - dt);
    }

    if (glidingToLand && isFlying) {
      // Gentle float downward onto the meadow
      unicornVx *= Math.exp(-5 * dt);
      unicornVy = Math.min(260, unicornVy + 420 * dt);
      unicornX = clamp(unicornX + unicornVx * dt, 55, WORLD_W - 55);
      unicornY += unicornVy * dt;
      unicornTilt = clamp(unicornVx * 0.0005, -0.14, 0.14);

      if (unicornY >= groundY) {
        landOnMeadow();
      }
    } else if (boostTimer > 0) {
      // Joyful upward bounce/geyser/takeoff arc!
      boostTimer = Math.max(0, boostTimer - dt);
      unicornVy += 540 * dt;
      unicornY = clamp(unicornY + unicornVy * dt, SKY_MIN_Y + 48, groundY);
      unicornX = clamp(unicornX + unicornVx * dt, 55, WORLD_W - 55);
      unicornVx *= Math.exp(-2.2 * dt);
      unicornTilt = -0.14 * unicornFacing;
    } else if (isDragging) {
      const dx = dragWorldX - unicornX;
      if (Math.abs(dx) > 6) {
        unicornFacing = dx >= 0 ? 1 : -1;
      }

      if (isFlying) {
        const targetY = clamp(dragWorldY, SKY_MIN_Y + 48, groundY + 14);
        const dy = targetY - unicornY;
        const speed = 420;
        const distance = Math.hypot(dx, dy);
        if (distance > 8) {
          const step = Math.min(distance, speed * dt);
          const vx = (dx / distance) * (step / Math.max(dt, 0.001));
          const vy = (dy / distance) * (step / Math.max(dt, 0.001));
          unicornX = clamp(unicornX + (dx / distance) * step, 55, WORLD_W - 55);
          unicornY = clamp(unicornY + (dy / distance) * step, SKY_MIN_Y + 48, groundY + 10);
          unicornVx = vx;
          unicornVy = vy;
          movingHorizontally = Math.abs(dx) > 10;
          unicornTilt = clamp(vy * 0.00045, -0.22, 0.22);
        } else {
          unicornVx *= 0.85;
          unicornVy *= 0.85;
          unicornTilt *= 0.85;
        }

        // Dragging smoothly back down to the meadow lands gently!
        if (dragWorldY >= GROUND_Y - 38 && unicornY >= groundY - 14) {
          landOnMeadow();
        }
      } else {
        // Walk/Trot smoothly along the ground
        const walkSpeed = 325;
        if (Math.abs(dx) > 10) {
          const step = Math.sign(dx) * Math.min(Math.abs(dx), walkSpeed * dt);
          unicornX = clamp(unicornX + step, 55, WORLD_W - 55);
          unicornVx = step / Math.max(dt, 0.001);
          movingHorizontally = true;
        } else {
          unicornVx = 0;
        }
        unicornY = groundY;
        unicornVy = 0;
        unicornTilt = 0;
      }
    } else if (steerTarget) {
      const dx = steerTarget.x - unicornX;
      if (Math.abs(dx) > 6) {
        unicornFacing = dx >= 0 ? 1 : -1;
      }

      if (isFlying) {
        const targetY = clamp(steerTarget.y, SKY_MIN_Y + 48, groundY);
        const dy = targetY - unicornY;
        const d = Math.hypot(dx, dy);
        const flySpeed = 395;
        if (d > 24) {
          const step = Math.min(d, flySpeed * dt);
          unicornX = clamp(unicornX + (dx / d) * step, 55, WORLD_W - 55);
          unicornY = clamp(unicornY + (dy / d) * step, SKY_MIN_Y + 48, groundY);
          unicornVx = (dx / d) * flySpeed;
          unicornVy = (dy / d) * flySpeed;
          unicornTilt = clamp(unicornVy * 0.0004, -0.2, 0.2);
          movingHorizontally = true;
        } else {
          const arrivedTarget = steerTarget;
          steerTarget = null;
          if (arrivedTarget.entityKind) {
            triggerSteerEntity(arrivedTarget);
          }
          // If the tapped target was on the ground, land gently!
          if (!arrivedTarget.entityKind && targetY >= groundY - 10) {
            landOnMeadow();
          } else if (
            arrivedTarget.entityKind &&
            arrivedTarget.entityKind !== 'star' &&
            arrivedTarget.entityKind !== 'bubble' &&
            arrivedTarget.entityKind !== 'fairy' &&
            arrivedTarget.entityKind !== 'mushroom' &&
            arrivedTarget.entityKind !== 'geyser' &&
            unicornY >= groundY - 18
          ) {
            landOnMeadow();
          }
        }
      } else {
        const walkSpeed = 315;
        if (Math.abs(dx) > 22) {
          const step = Math.sign(dx) * Math.min(Math.abs(dx), walkSpeed * dt);
          unicornX = clamp(unicornX + step, 55, WORLD_W - 55);
          unicornVx = step / Math.max(dt, 0.001);
          movingHorizontally = true;
        } else {
          const arrivedTarget = steerTarget;
          steerTarget = null;
          unicornVx = 0;
          if (arrivedTarget.entityKind) {
            triggerSteerEntity(arrivedTarget);
          }
        }
        unicornY = groundY;
        unicornVy = 0;
        unicornTilt = 0;
      }
    } else {
      // Idle on ground OR soft hovering in Cloud Kingdom
      unicornVx *= Math.exp(-7 * dt);
      unicornVy *= Math.exp(-6 * dt);
      unicornTilt *= Math.exp(-6 * dt);
      if (!isFlying) {
        unicornY = groundY;
      }
    }

    // Choose animation state cleanly
    if (animHoldTimer <= 0) {
      if (isFlying) {
        unicornAnim = Math.abs(unicornVx) > 85 || Math.abs(unicornVy) > 85 ? 'jump' : 'happy';
      } else if (movingHorizontally) {
        unicornAnim = 'trot';
      } else {
        unicornAnim = 'idle';
      }
    }

    // Hoof sparkles when trotting
    if (!isFlying && movingHorizontally) {
      hoofSparkleTimer -= dt;
      if (hoofSparkleTimer <= 0) {
        hoofSparkleTimer = 0.22;
        particles.emitSparkles(unicornX - unicornFacing * 24, GROUND_Y - 4, 2);
      }
    }

    // Rainbow stardust trail while flying!
    if (isFlying) {
      trailEmitTimer -= dt;
      if (trailEmitTimer <= 0) {
        trailEmitTimer = 0.042;
        const color = RAINBOW_RING_COLORS[trailColorIndex % RAINBOW_RING_COLORS.length];
        trailColorIndex++;
        flightTrail.push({
          x: unicornX - unicornFacing * 34 * unicornScale + (Math.random() - 0.5) * 10,
          y: unicornY + 6 * unicornScale + (Math.random() - 0.5) * 10,
          age: 0,
          color,
          size: 5 + Math.random() * 4.5,
        });
        if (flightTrail.length > 44) {
          flightTrail.shift();
        }
      }
    }
  }

  function updateWorldEntities(dt: number): void {
    // 1. Ground Carrots (regrow gently after ~16s + auto-munch proximity!)
    for (let i = carrots.length - 1; i >= 0; i--) {
      const c = carrots[i];
      if (c.bounceTimer > 0) {
        c.bounceTimer = Math.max(0, c.bounceTimer - dt);
      }
      if (c.collected) {
        if (c.isBonus) {
          carrots.splice(i, 1);
          continue;
        }
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.collected = false;
          c.golden = Math.random() < 0.22;
          c.bounceTimer = 0.65;
        }
      } else if (dist(unicornX, unicornY + 18 * unicornScale, c.x, c.y - 14) < 64) {
        collectCarrot(c);
      }
    }

    // 2. Popping bonus carrots arcing out of bushes
    for (let i = poppingCarrots.length - 1; i >= 0; i--) {
      const pc = poppingCarrots[i];
      pc.progress += dt / pc.duration;
      if (pc.progress >= 1) {
        carrots.push({
          id: nextDynamicId++,
          x: pc.targetX,
          y: pc.targetY,
          golden: pc.golden,
          collected: false,
          respawnTimer: 0,
          bounceTimer: 0.6,
          isBonus: true,
        });
        particles.emitSparkles(pc.targetX, pc.targetY - 12, 6);
        poppingCarrots.splice(i, 1);
      }
    }

    // 3. Bushes
    for (const b of bushes) {
      if (b.rustleTimer > 0) b.rustleTimer = Math.max(0, b.rustleTimer - dt);
      if (b.cooldownTimer > 0) b.cooldownTimer = Math.max(0, b.cooldownTimer - dt);
    }

    // 4. Hopping Pastel Bunnies
    for (const bunny of bunnies) {
      if (bunny.rewardCooldown > 0) bunny.rewardCooldown = Math.max(0, bunny.rewardCooldown - dt);
      if (bunny.happyTimer > 0) {
        bunny.happyTimer = Math.max(0, bunny.happyTimer - dt);
        bunny.hopAmt = Math.abs(Math.sin(elapsed * 11 + bunny.hopPhase));
      } else if (bunny.pauseTimer > 0) {
        bunny.pauseTimer -= dt;
        bunny.hopAmt = Math.max(0, bunny.hopAmt - dt * 5);
      } else {
        bunny.hopPhase += dt * 5.6;
        const hopWave = Math.sin(bunny.hopPhase);
        bunny.hopAmt = Math.max(0, hopWave);
        if (hopWave > 0.1) {
          bunny.x += bunny.moveDir * 44 * dt;
          bunny.facing = bunny.moveDir;
        }
        if (bunny.x > bunny.homeX + 72) {
          bunny.moveDir = -1;
          bunny.pauseTimer = 1.1 + Math.random() * 0.9;
        } else if (bunny.x < bunny.homeX - 72) {
          bunny.moveDir = 1;
          bunny.pauseTimer = 1.1 + Math.random() * 0.9;
        }
      }

      // Auto-greet bunny when trotting right up to it!
      if (!isFlying && dist(unicornX, unicornY + 14, bunny.x, bunny.y - 20) < 76) {
        greetBunny(bunny);
      }
    }

    // 5. Bouncy Spotted Mushrooms
    for (const m of mushrooms) {
      if (m.bounceTimer > 0) m.bounceTimer = Math.max(0, m.bounceTimer - dt);
      if (m.rewardCooldown > 0) m.rewardCooldown = Math.max(0, m.rewardCooldown - dt);

      const nearGround = !isFlying || (unicornVy >= -30 && unicornY > GROUND_Y - 82);
      if (nearGround && Math.abs(unicornX - m.x) < 48 && Math.abs(unicornY + 34 * unicornScale - (m.y - 14)) < 54) {
        bounceOnMushroom(m);
      }
    }

    // 6. Magic Blooming Flowers
    for (const f of flowers) {
      if (f.rewardCooldown > 0) f.rewardCooldown = Math.max(0, f.rewardCooldown - dt);
      if (f.bloomed) {
        f.bloomTimer -= dt;
        if (f.bloomTimer <= 0) {
          f.bloomed = false;
        }
      }
      if (!f.bloomed && dist(unicornX, unicornY + 20 * unicornScale, f.x, f.y - 16) < 68) {
        bloomFlower(f);
      }
    }

    // 7. Rainbow Geysers
    for (const g of geysers) {
      if (g.activeTimer > 0) g.activeTimer = Math.max(0, g.activeTimer - dt);
      if (g.rewardCooldown > 0) g.rewardCooldown = Math.max(0, g.rewardCooldown - dt);

      const nearGeyserBase = Math.abs(unicornX - g.x) < 52 && unicornY > GROUND_Y - 95;
      if (nearGeyserBase && boostTimer <= 0) {
        triggerGeyser(g);
      }
    }

    // 8. Sleepy Baby Dragon
    if (dragon.awakeTimer > 0) dragon.awakeTimer = Math.max(0, dragon.awakeTimer - dt);
    if (dragon.rewardCooldown > 0) dragon.rewardCooldown = Math.max(0, dragon.rewardCooldown - dt);
    if (dist(unicornX, unicornY, dragon.x, dragon.y - 36) < 102 && dragon.awakeTimer <= 0.2) {
      wakeDragon();
    }

    // 9. Friendly Sparkle Fairy (gently hovers near Cloud Castle)
    fairy.x = fairy.baseX + Math.sin(elapsed * 1.35) * 26;
    fairy.y = fairy.baseY + Math.cos(elapsed * 2.1) * 14;
    if (fairy.waveTimer > 0) fairy.waveTimer = Math.max(0, fairy.waveTimer - dt);
    if (fairy.rewardCooldown > 0) fairy.rewardCooldown = Math.max(0, fairy.rewardCooldown - dt);
    if (dist(unicornX, unicornY, fairy.x, fairy.y) < 105 && fairy.waveTimer <= 0.2) {
      greetFairy();
    }

    // 10. Sky Stars
    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      if (s.collected) {
        if (s.isBonus) {
          stars.splice(i, 1);
          continue;
        }
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          s.collected = false;
        }
      } else {
        // Gentle float toward targetY (for shooting-star drops!)
        s.baseY += (s.targetY - s.baseY) * Math.min(1, dt * 1.4);
        s.y = s.baseY + Math.sin(elapsed * 2.6 + s.bobPhase) * 9;

        if (dist(unicornX, unicornY, s.x, s.y) < 66) {
          collectStar(s);
        }
      }
    }

    // 11. Floating Treasure Bubbles
    for (const b of bubbles) {
      if (b.popped) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.popped = false;
        }
      } else {
        b.x = b.baseX + Math.sin(elapsed * 0.9 + b.driftPhase) * 24;
        b.y = b.baseY + Math.cos(elapsed * 1.25 + b.driftPhase) * 16;
        if (dist(unicornX, unicornY, b.x, b.y) < b.radius + 46) {
          popBubble(b);
        }
      }
    }

    // 12. Periodic Shooting Stars (~every 12s) dropping a glowing collectible star!
    shootingStarTimer -= dt;
    if (shootingStarTimer <= 0) {
      shootingStarTimer = 11.5 + Math.random() * 2.5;
      const fromLeft = Math.random() < 0.5;
      const startX = clamp(
        camX + (fromLeft ? -60 : viewW + 60),
        120,
        WORLD_W - 120,
      );
      const startY = clamp(Math.min(camY + 80, -440), SKY_MIN_Y + 40, -380);
      const vx = fromLeft ? 430 : -430;
      const vy = 105 + Math.random() * 45;
      shootingStars.push({
        x: startX,
        y: startY,
        vx,
        vy,
        age: 0,
        duration: 1.85,
        droppedStar: false,
      });
    }

    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const ss = shootingStars[i];
      ss.age += dt;
      ss.x += ss.vx * dt;
      ss.y += ss.vy * dt;

      if (!ss.droppedStar && ss.age >= ss.duration * 0.45) {
        ss.droppedStar = true;
        const dropX = clamp(ss.x, 140, WORLD_W - 140);
        const dropStartY = clamp(ss.y, SKY_MIN_Y + 80, -240);
        const dropTargetY = clamp(dropStartY + 170, -520, -210);
        stars.push({
          id: nextDynamicId++,
          x: dropX,
          y: dropStartY,
          baseY: dropStartY,
          targetY: dropTargetY,
          scale: 1.18,
          collected: false,
          respawnTimer: 0,
          bobPhase: elapsed * 3,
          isBonus: true,
        });
        particles.emitSparkles(dropX, dropStartY, 12, '#FFF3B0');
      }

      if (ss.age >= ss.duration) {
        shootingStars.splice(i, 1);
      }
    }

    // 13. Ambient Fluttering Butterflies
    for (const bf of butterflies) {
      bf.phase += dt * bf.speed;
      if (bf.flutterBoost > 0) bf.flutterBoost = Math.max(0, bf.flutterBoost - dt * 1.4);
      bf.x = bf.homeX + Math.sin(bf.phase) * 58;
      bf.y = bf.homeY + Math.sin(bf.phase * 2) * 24 - bf.flutterBoost * 34;

      if (dist(unicornX, unicornY, bf.x, bf.y) < 75 && bf.flutterBoost < 0.2) {
        bf.flutterBoost = 1;
        particles.emitSparkles(bf.x, bf.y, 4, bf.color);
      }
    }

    // 14. Visual FX timers
    for (let i = magicRings.length - 1; i >= 0; i--) {
      magicRings[i].age += dt;
      if (magicRings[i].age >= magicRings[i].duration) {
        magicRings.splice(i, 1);
      }
    }
    for (let i = touchRipples.length - 1; i >= 0; i--) {
      touchRipples[i].age += dt;
      if (touchRipples[i].age >= touchRipples[i].duration) {
        touchRipples.splice(i, 1);
      }
    }
    for (let i = flightTrail.length - 1; i >= 0; i--) {
      flightTrail[i].age += dt;
      if (flightTrail[i].age >= 0.58) {
        flightTrail.splice(i, 1);
      }
    }
    for (let i = floatingBadges.length - 1; i >= 0; i--) {
      const fb = floatingBadges[i];
      fb.age += dt;
      fb.y += fb.vy * dt;
      if (fb.age >= fb.duration) {
        floatingBadges.splice(i, 1);
      }
    }

    // 15. Biome Toast Detection
    const nextBiome = computeBiome(unicornX, unicornY);
    if (nextBiome !== currentBiome) {
      currentBiome = nextBiome;
      showBiomeToast(nextBiome);
    }
    if (biomeToastTimer > 0) {
      biomeToastTimer -= dt;
      if (biomeToastTimer <= 0 && biomeToastEl) {
        biomeToastEl.classList.remove('is-visible');
      }
    }
  }

  function updateCamera(dt: number, snap = false): void {
    const maxCamX = Math.max(0, WORLD_W - viewW);
    const targetCamX = clamp(
      unicornX - viewW * 0.48 + unicornFacing * Math.min(48, viewW * 0.05),
      0,
      maxCamX,
    );

    const groundScreenRatio = viewH < 460 ? 0.78 : 0.76;
    const groundCamY = GROUND_Y - viewH * groundScreenRatio;
    const minCamY = Math.min(groundCamY, SKY_MIN_Y - 115);
    const flyFollowCamY = unicornY - viewH * 0.48;
    const targetCamY = clamp(Math.min(groundCamY, flyFollowCamY), minCamY, groundCamY);

    if (snap) {
      camX = targetCamX;
      camY = targetCamY;
    } else {
      const smooth = 1 - Math.exp(-6.5 * dt);
      camX += (targetCamX - camX) * smooth;
      camY += (targetCamY - camY) * smooth;
    }
  }

  // ==========================================================================
  // Canvas Rendering
  // ==========================================================================

  function render(): void {
    const c = canvasCtx;
    if (!c) return;

    c.clearRect(0, 0, viewW, viewH);

    // 1. Full 4-zone + Cloud Kingdom backdrop (screen-space, before camera translate)
    drawOpenWorldBackdrop(c, camX, camY, viewW, viewH, WORLD_W, GROUND_Y, elapsed);

    // 2. World-space layer
    c.save();
    c.translate(-camX, -camY);

    const visibleMinX = camX - 180;
    const visibleMaxX = camX + viewW + 180;

    // Shooting stars streaking across upper sky
    for (const ss of shootingStars) {
      const progress = clamp(ss.age / ss.duration, 0, 1);
      const alpha = progress < 0.2 ? progress / 0.2 : Math.max(0, 1 - (progress - 0.55) / 0.45);
      drawShootingStar(c, ss.x, ss.y, ss.vx, ss.vy, alpha);
    }

    // Background ground props: bushes & geysers
    for (const b of bushes) {
      if (b.x < visibleMinX || b.x > visibleMaxX) continue;
      const rustleAmt = b.rustleTimer > 0 ? Math.sin(elapsed * 32) * (b.rustleTimer / 0.85) : 0;
      drawWorldBush(c, b.x, b.y, rustleAmt, b.cooldownTimer <= 0, elapsed);
    }

    for (const g of geysers) {
      if (g.x < visibleMinX || g.x > visibleMaxX) continue;
      const activeAmt = clamp(g.activeTimer / 2.2, 0, 1);
      drawWorldGeyser(c, g.x, g.y, activeAmt, elapsed);
    }

    // Mushrooms & Magic Flowers
    for (const m of mushrooms) {
      if (m.x < visibleMinX || m.x > visibleMaxX) continue;
      const bounceAmt = m.bounceTimer > 0 ? Math.sin((m.bounceTimer / 0.85) * Math.PI) : 0;
      drawWorldMushroom(c, m.x, m.y, bounceAmt, elapsed);
    }

    for (const f of flowers) {
      if (f.x < visibleMinX || f.x > visibleMaxX) continue;
      drawWorldFlower(c, f.x, f.y, f.bloomed, f.colorIndex, elapsed);
    }

    // Ground Carrots & Popping Bush Carrots
    for (const cr of carrots) {
      if (cr.collected || cr.x < visibleMinX || cr.x > visibleMaxX) continue;
      const bounce = cr.bounceTimer > 0 ? Math.sin((cr.bounceTimer / 0.65) * Math.PI) : 0;
      drawWorldCarrot(c, cr.x, cr.y, cr.golden, elapsed, bounce);
    }

    for (const pc of poppingCarrots) {
      const t = clamp(pc.progress, 0, 1);
      const px = pc.startX + (pc.targetX - pc.startX) * t;
      const py = pc.startY + (pc.targetY - pc.startY) * t - Math.sin(t * Math.PI) * 68;
      drawWorldCarrot(c, px, py, pc.golden, elapsed, 0.4);
    }

    // Friendly Critters: Bunnies, Sleepy Baby Dragon, Sparkle Fairy, Ambient Butterflies
    for (const bunny of bunnies) {
      if (bunny.x < visibleMinX || bunny.x > visibleMaxX) continue;
      drawWorldBunny(c, bunny.x, bunny.y, bunny.hopAmt, bunny.happyTimer, bunny.facing, elapsed);
    }

    if (dragon.x >= visibleMinX - 80 && dragon.x <= visibleMaxX + 80) {
      drawWorldDragon(c, dragon.x, dragon.y, dragon.awakeTimer, elapsed);
    }

    if (fairy.x >= visibleMinX && fairy.x <= visibleMaxX) {
      drawWorldFairy(c, fairy.x, fairy.y, fairy.waveTimer, elapsed);
    }

    for (const bf of butterflies) {
      if (bf.x < visibleMinX || bf.x > visibleMaxX) continue;
      drawAmbientButterfly(c, bf, elapsed);
    }

    // Cloud Kingdom Stars & Treasure Bubbles
    for (const s of stars) {
      if (s.collected || s.x < visibleMinX || s.x > visibleMaxX) continue;
      drawWorldStar(c, s.x, s.y, elapsed, s.scale);
    }

    for (const b of bubbles) {
      if (b.popped || b.x < visibleMinX || b.x > visibleMaxX) continue;
      drawTreasureBubble(c, b.x, b.y, b.radius, elapsed);
    }

    // Touch guide ripples
    for (const r of touchRipples) {
      const p = clamp(r.age / r.duration, 0, 1);
      c.save();
      c.strokeStyle = `rgba(255, 126, 188, ${(1 - p) * 0.65})`;
      c.lineWidth = 3.5 * (1 - p * 0.5);
      c.beginPath();
      c.arc(r.x, r.y, 12 + p * 34, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Rainbow stardust flight trail behind unicorn
    for (const dot of flightTrail) {
      const p = clamp(dot.age / 0.58, 0, 1);
      c.save();
      c.globalAlpha = (1 - p) * 0.82;
      c.fillStyle = dot.color;
      c.beginPath();
      c.arc(dot.x, dot.y, dot.size * (1 - p * 0.55), 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Soft ground shadow beneath the unicorn (shrinks gently with altitude)
    const altitude = Math.max(0, getGroundUnicornY() - unicornY);
    const shadowFactor = clamp(1 - altitude / 420, 0.22, 1);
    c.save();
    c.fillStyle = `rgba(88, 60, 110, ${(0.22 * shadowFactor).toFixed(3)})`;
    c.beginPath();
    c.ellipse(
      unicornX,
      GROUND_Y + 4,
      46 * unicornScale * shadowFactor,
      11 * unicornScale * shadowFactor,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.restore();

    // Unicorn + Magic Flight Wings (if flying with wingStyle === 'none') + Royal Overlay!
    const cfg = ctx.getUnicorn();
    const hoverBob = isFlying ? Math.sin(elapsed * 3.6) * 6.5 : 0;
    const pose: UnicornPose = {
      x: unicornX,
      y: unicornY,
      scale: unicornScale,
      facing: unicornFacing,
      anim: unicornAnim,
      time: elapsed,
      tilt: unicornTilt,
      bounceOffset: hoverBob,
    };

    if (isFlying && cfg.wingStyle === 'none') {
      drawMagicFlightWings(c, pose);
    }

    drawUnicorn(c, cfg, pose);
    drawRoyalUnicornEffect(c, exploreProgress.royalRank, pose, hasUnicornHeadwear(cfg));

    // Expanding Rainbow Magic Horn Sparkle Rings & Bubble Pop Rings
    for (const ring of magicRings) {
      const p = clamp(ring.age / ring.duration, 0, 1);
      const radius = 14 + ring.maxRadius * (1 - (1 - p) * (1 - p));
      const alpha = (1 - p) * 0.85;
      c.save();
      if (ring.isBubblePop) {
        c.strokeStyle = `rgba(146, 224, 255, ${alpha.toFixed(3)})`;
        c.lineWidth = 4 * (1 - p * 0.5);
        c.beginPath();
        c.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
        c.stroke();
      } else {
        for (let b = 0; b < RAINBOW_RING_COLORS.length; b++) {
          const rBand = Math.max(4, radius - b * 6);
          c.strokeStyle = RAINBOW_RING_COLORS[b];
          c.globalAlpha = alpha * (1 - b * 0.1);
          c.lineWidth = 4.5 * (1 - p * 0.35);
          c.beginPath();
          c.arc(ring.x, ring.y, rBand, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.restore();
    }

    // World particles
    particles.draw(c);

    // Floating cheerful emoji badges
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 26px "Fredoka", system-ui, sans-serif';
    for (const fb of floatingBadges) {
      const p = clamp(fb.age / fb.duration, 0, 1);
      const alpha = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
      const popScale = p < 0.2 ? 0.75 + (p / 0.2) * 0.35 : 1.05;
      c.save();
      c.globalAlpha = alpha;
      c.translate(fb.x, fb.y);
      c.scale(popScale, popScale);
      c.fillText(fb.text, 0, 0);
      c.restore();
    }
    c.restore();

    c.restore();
  }

  // ==========================================================================
  // Main Animation Loop & Responsive Resize
  // ==========================================================================

  function tick(nowMs: number): void {
    if (!mounted) return;
    const dt =
      lastTimestamp === 0
        ? 1 / 60
        : Math.min(0.05, Math.max(0.001, (nowMs - lastTimestamp) / 1000));
    lastTimestamp = nowMs;
    elapsed += dt;

    if (!coronationOverlayEl) {
      updateUnicorn(dt);
      updateWorldEntities(dt);
      particles.update(dt);
      updateCamera(dt, false);
    }

    render();
    rafId = window.requestAnimationFrame(tick);
  }

  function resizeCanvas(): void {
    if (!root || !canvas) return;
    const rect = root.getBoundingClientRect();
    viewW = Math.max(1, Math.round(rect.width));
    viewH = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.round(viewW * dpr);
    const targetH = Math.round(viewH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    canvasCtx = canvas.getContext('2d');
    if (canvasCtx) {
      canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    unicornScale = clamp(Math.min(viewW, viewH) / 520, 0.68, 1.02);
    if (!isFlying) {
      unicornY = getGroundUnicornY();
    }
    updateCamera(0.016, true);
  }

  // ==========================================================================
  // Joyful Royal Coronation Overlay (Princess Unicorn -> Queen Unicorn!)
  // ==========================================================================

  function updateCoronationMetrics(): void {
    if (!coronationOverlayEl || !coronationCanvasEl) return;
    const overlayRect = coronationOverlayEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(overlayRect.width));
    const h = Math.max(1, Math.round(overlayRect.height));
    const overlayDpr = Math.min(window.devicePixelRatio || 1, 2);

    coronationW = w;
    coronationH = h;

    const targetW = Math.round(w * overlayDpr);
    const targetH = Math.round(h * overlayDpr);
    if (coronationCanvasEl.width !== targetW || coronationCanvasEl.height !== targetH) {
      coronationCanvasEl.width = targetW;
      coronationCanvasEl.height = targetH;
    }

    coronationCtx = coronationCanvasEl.getContext('2d');
    if (coronationCtx) {
      coronationCtx.setTransform(overlayDpr, 0, 0, overlayDpr, 0, 0);
    }

    if (coronationStageEl) {
      const stageRect = coronationStageEl.getBoundingClientRect();
      const sx = stageRect.left - overlayRect.left;
      const sy = stageRect.top - overlayRect.top;
      const sw = Math.max(96, stageRect.width);
      const sh = Math.max(96, stageRect.height);
      coronationStageRect = { x: sx, y: sy, w: sw, h: sh };
      coronationUnicornX = sx + sw * 0.5;
      coronationUnicornY = sy + sh * 0.58;
      coronationUnicornScale = clamp(Math.min(sw / 178, sh / 155), 0.78, 1.48);
    } else {
      coronationStageRect = null;
      coronationUnicornX = w * 0.5;
      coronationUnicornY = h * 0.36;
      coronationUnicornScale = clamp(Math.min(w / 280, h / 420), 0.75, 1.25);
    }
  }

  function renderCoronationFrame(nowMs: number): void {
    if (!coronationOverlayEl || !coronationCtx || !coronationRank) return;

    const dt =
      coronationLastMs === 0
        ? 1 / 60
        : Math.min(0.05, Math.max(0.001, (nowMs - coronationLastMs) / 1000));
    coronationLastMs = nowMs;
    coronationElapsed += dt;

    coronationBurstTimer -= dt;
    if (coronationBurstTimer <= 0) {
      coronationBurstTimer = 0.75;
      coronationParticles.emitConfetti(
        coronationW * (0.16 + Math.random() * 0.68),
        coronationH * 0.16,
        18,
      );
      coronationParticles.emitSparkles(
        coronationUnicornX + (Math.random() - 0.5) * coronationUnicornScale * 130,
        coronationUnicornY + (Math.random() - 0.5) * coronationUnicornScale * 90,
        12,
      );
    }

    coronationParticles.update(dt);

    const c = coronationCtx;
    c.clearRect(0, 0, coronationW, coronationH);

    // Radiant rainbow halo comfortably framed & clipped inside the rounded stage
    const maxStageRadius = coronationStageRect
      ? Math.min(coronationStageRect.w * 0.41, coronationStageRect.h * 0.54)
      : 120;
    const haloRadius = Math.min(
      Math.max(54, coronationUnicornScale * 78),
      Math.max(46, maxStageRadius),
    );
    const haloThickness = Math.max(9, haloRadius * 0.15);

    c.save();
    if (coronationStageRect) {
      const inset = 3;
      const rx = coronationStageRect.x + inset;
      const ry = coronationStageRect.y + inset;
      const rw = Math.max(10, coronationStageRect.w - inset * 2);
      const rh = Math.max(10, coronationStageRect.h - inset * 2);
      const rad = Math.min(21, rw * 0.5, rh * 0.5);
      c.beginPath();
      c.moveTo(rx + rad, ry);
      c.lineTo(rx + rw - rad, ry);
      c.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
      c.lineTo(rx + rw, ry + rh - rad);
      c.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
      c.lineTo(rx + rad, ry + rh);
      c.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
      c.lineTo(rx, ry + rad);
      c.quadraticCurveTo(rx, ry, rx + rad, ry);
      c.closePath();
      c.clip();
    }

    drawRainbowArc(
      c,
      coronationUnicornX,
      coronationUnicornY + coronationUnicornScale * 30,
      haloRadius,
      haloThickness,
      0.62,
    );
    c.restore();

    const bounceOffset =
      -Math.abs(Math.sin(coronationElapsed * 5.0)) *
      18 *
      Math.min(coronationUnicornScale, 1.2);
    const tilt = Math.sin(coronationElapsed * 5.0) * 0.07;

    // Soft shadow under dancing royal hooves
    const shadowScale = Math.max(0.72, 1 + bounceOffset / 90);
    c.save();
    c.fillStyle = 'rgba(130, 82, 178, 0.18)';
    c.beginPath();
    c.ellipse(
      coronationUnicornX,
      coronationUnicornY + coronationUnicornScale * 52,
      coronationUnicornScale * 48 * shadowScale,
      coronationUnicornScale * 11 * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.restore();

    const cfg = ctx.getUnicorn();
    const pose: UnicornPose = {
      x: coronationUnicornX,
      y: coronationUnicornY,
      scale: coronationUnicornScale,
      facing: 1,
      anim: 'happy',
      time: coronationElapsed,
      tilt,
      bounceOffset,
    };

    drawUnicorn(c, cfg, pose);
    drawRoyalUnicornEffect(c, coronationRank, pose, hasUnicornHeadwear(cfg));
    coronationParticles.draw(c);

    coronationRafId = window.requestAnimationFrame(renderCoronationFrame);
  }

  function handleCoronationTap(ev: PointerEvent): void {
    if (!coronationOverlayEl) return;
    const target = ev.target as HTMLElement | null;
    if (target && target.closest('button')) return;

    ctx.sound.unlock();
    const rect = coronationOverlayEl.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    coronationParticles.emitConfetti(x, y, 22);
    coronationParticles.emitHearts(x, y - 10, 7);
    coronationParticles.emitSparkles(x, y, 14);
    ctx.sound.playGiggle();
    ctx.sound.playSparkle();
  }

  function hideCoronationOverlay(): void {
    if (coronationRafId) {
      window.cancelAnimationFrame(coronationRafId);
      coronationRafId = 0;
    }
    if (coronationResizeObserver) {
      coronationResizeObserver.disconnect();
      coronationResizeObserver = null;
    }
    if (coronationOverlayEl) {
      coronationOverlayEl.removeEventListener('pointerdown', handleCoronationTap);
      coronationOverlayEl.remove();
    }
    coronationParticles.clear();
    coronationOverlayEl = null;
    coronationCanvasEl = null;
    coronationStageEl = null;
    coronationCtx = null;
    coronationRank = null;
    coronationStageRect = null;
  }

  function showCoronationOverlay(rank: 'princess' | 'queen'): void {
    if (!root) return;
    hideCoronationOverlay();

    // Stop any active drag so dismissing returns calmly to play
    isDragging = false;
    activePointerId = null;
    steerTarget = null;

    coronationRank = rank;
    coronationLastMs = 0;
    coronationElapsed = 0;
    coronationBurstTimer = 0.25;

    const isQueen = rank === 'queen';
    const titleText = isQueen ? 'Queen Unicorn!' : 'Princess Unicorn!';
    const voiceLine = isQueen
      ? 'All hail the Queen Unicorn! You are truly magical!'
      : 'Hooray! You are now a Princess Unicorn!';

    const overlay = document.createElement('div');
    overlay.className = `ow-coronation-overlay ${isQueen ? 'is-queen' : 'is-princess'}`;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', titleText);
    overlay.addEventListener('pointerdown', handleCoronationTap);
    coronationOverlayEl = overlay;

    const overlayCanvas = document.createElement('canvas');
    overlayCanvas.className = 'ow-coronation-canvas';
    coronationCanvasEl = overlayCanvas;

    const card = document.createElement('div');
    card.className = 'ow-coronation-card';

    const stage = document.createElement('div');
    stage.className = 'ow-coronation-stage';
    stage.setAttribute('aria-hidden', 'true');
    coronationStageEl = stage;

    const body = document.createElement('div');
    body.className = 'ow-coronation-body';

    const crownEmblem = document.createElement('div');
    crownEmblem.className = 'ow-coronation-crown';
    crownEmblem.setAttribute('aria-hidden', 'true');
    crownEmblem.textContent = isQueen ? '👑✨' : '👑';

    const titleEl = document.createElement('h2');
    titleEl.className = 'ow-coronation-title';
    titleEl.textContent = titleText;

    const keepBtn = document.createElement('button');
    keepBtn.type = 'button';
    keepBtn.className = 'ow-coronation-btn';
    keepBtn.textContent = 'Keep Exploring! ✨';
    keepBtn.addEventListener('click', () => {
      ctx.sound.unlock();
      ctx.sound.playTap();
      ctx.sound.playSparkle();
      hideCoronationOverlay();
    });

    body.append(crownEmblem, titleEl, keepBtn);
    card.append(stage, body);
    overlay.append(overlayCanvas, card);
    root.append(overlay);

    updateCoronationMetrics();

    if (typeof ResizeObserver !== 'undefined') {
      coronationResizeObserver = new ResizeObserver(() => updateCoronationMetrics());
      coronationResizeObserver.observe(overlay);
      coronationResizeObserver.observe(stage);
    }

    // Big initial coronation burst + fanfare + spoken cheer!
    coronationParticles.emitConfetti(coronationW * 0.24, coronationH * 0.2, 28);
    coronationParticles.emitConfetti(coronationW * 0.76, coronationH * 0.2, 28);
    coronationParticles.emitSparkles(coronationUnicornX, coronationUnicornY - 14, 22);
    coronationParticles.emitHearts(coronationUnicornX, coronationUnicornY - 30, 10);

    ctx.sound.playFanfare();
    ctx.sound.speak(voiceLine);

    coronationRafId = window.requestAnimationFrame(renderCoronationFrame);
  }

  // ==========================================================================
  // DOM Construction & Scoped Styles
  // ==========================================================================

  function handleBackClick(): void {
    ctx.sound.unlock();
    ctx.sound.playTap();
    ctx.navigate('map');
  }

  function handleFlyBtnClick(): void {
    toggleFlyLand();
  }

  function handleSparkleBtnClick(): void {
    triggerMagicHornSparkle();
  }

  const handleWindowResize = (): void => {
    resizeCanvas();
    if (coronationOverlayEl) {
      updateCoronationMetrics();
    }
  };

  function buildDom(): HTMLDivElement {
    const screen = document.createElement('div');
    screen.className = 'game-screen open-world-screen';
    screen.style.position = 'relative';
    screen.style.width = '100%';
    screen.style.height = '100%';
    screen.style.overflow = 'hidden';
    screen.style.userSelect = 'none';
    screen.style.webkitUserSelect = 'none';

    const style = document.createElement('style');
    style.textContent = `
      .open-world-screen .ow-hud {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        z-index: 30;
        display: flex;
        align-items: flex-start;
        justify-content: flex-start;
        gap: 8px;
        padding-top: calc(env(safe-area-inset-top, 0px) + 10px);
        padding-left: calc(env(safe-area-inset-left, 0px) + 12px);
        padding-right: calc(env(safe-area-inset-right, 0px) + 138px);
        pointer-events: none;
      }
      .open-world-screen .ow-back-btn {
        pointer-events: auto;
        flex: 0 0 auto;
        min-width: 54px;
        min-height: 54px;
        border-radius: 999px;
        border: 3px solid rgba(255, 255, 255, 0.96);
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
      .open-world-screen .ow-back-btn:active {
        transform: scale(0.92);
      }
      .open-world-screen .ow-pill-wrap {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        justify-content: center;
        pointer-events: none;
      }
      .open-world-screen .ow-royal-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 4px 10px;
        max-width: 100%;
        padding: 6px 13px;
        border-radius: 26px;
        border: 3px solid rgba(255, 255, 255, 0.94);
        background: rgba(255, 253, 248, 0.9);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        box-shadow: 0 5px 16px rgba(90, 61, 102, 0.16);
        font-family: 'Fredoka', system-ui, sans-serif;
        color: #5a3d66;
      }
      .open-world-screen .ow-counts {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .open-world-screen .ow-counter {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-weight: 700;
        font-size: 16px;
        line-height: 1;
        white-space: nowrap;
      }
      .open-world-screen .ow-rank-meter {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
      }
      .open-world-screen .ow-rank-icon {
        display: inline-flex;
        align-items: center;
        font-size: 17px;
        line-height: 1;
        white-space: nowrap;
      }
      .open-world-screen .ow-rank-track {
        width: clamp(64px, 16vw, 118px);
        height: 12px;
        border-radius: 999px;
        background: rgba(215, 196, 236, 0.48);
        border: 2px solid #ffffff;
        overflow: hidden;
        box-shadow: inset 0 1px 3px rgba(90, 61, 102, 0.16);
      }
      .open-world-screen .ow-rank-fill {
        height: 100%;
        width: 0%;
        border-radius: 999px;
        background: linear-gradient(90deg, #ff7eb6 0%, #ffd166 52%, #9b5de5 100%);
        transition: width 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .open-world-screen .ow-queen-badge {
        display: none;
        align-items: center;
        gap: 4px;
        padding: 3px 10px;
        border-radius: 999px;
        font-weight: 700;
        font-size: 15px;
        color: #6b3480;
        background: linear-gradient(135deg, #fff5b8 0%, #ffd166 52%, #ffb3da 100%);
        border: 2px solid #ffffff;
        box-shadow: 0 0 12px rgba(255, 209, 102, 0.72);
        white-space: nowrap;
        animation: owQueenGlow 2.1s ease-in-out infinite;
      }
      @keyframes owQueenGlow {
        0%, 100% { box-shadow: 0 0 10px rgba(255, 209, 102, 0.65); transform: scale(1); }
        50% { box-shadow: 0 0 18px rgba(255, 134, 198, 0.85); transform: scale(1.04); }
      }

      /* Gentle Biome Toast */
      .open-world-screen .ow-biome-toast {
        position: absolute;
        top: calc(env(safe-area-inset-top, 0px) + 74px);
        left: 50%;
        transform: translate(-50%, -8px) scale(0.94);
        z-index: 25;
        pointer-events: none;
        opacity: 0;
        padding: 6px 16px;
        border-radius: 999px;
        border: 2.5px solid rgba(255, 255, 255, 0.94);
        background: rgba(255, 252, 246, 0.88);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        box-shadow: 0 6px 18px rgba(90, 61, 102, 0.16);
        font-family: 'Fredoka', system-ui, sans-serif;
        font-weight: 700;
        font-size: 16px;
        color: #5a3d66;
        white-space: nowrap;
        transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .open-world-screen .ow-biome-toast.is-visible {
        opacity: 1;
        transform: translate(-50%, 0) scale(1);
      }

      /* 2 Big Bottom-Right Touch Action Buttons */
      .open-world-screen .ow-actions-dock {
        position: absolute;
        right: calc(env(safe-area-inset-right, 0px) + 14px);
        bottom: calc(env(safe-area-inset-bottom, 0px) + 14px);
        z-index: 30;
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 12px;
        pointer-events: none;
      }
      .open-world-screen .ow-action-btn {
        pointer-events: auto;
        width: 60px;
        height: 60px;
        min-width: 56px;
        min-height: 56px;
        border-radius: 50%;
        border: 3.5px solid #ffffff;
        font-size: 28px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 0.14s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.14s ease;
      }
      .open-world-screen .ow-action-btn:active {
        transform: scale(0.9);
      }
      .open-world-screen .ow-fly-btn {
        background: linear-gradient(180deg, #e5f7ff 0%, #8cd9ff 100%);
        box-shadow: 0 6px 0 #4ba6d9, 0 10px 20px rgba(74, 152, 206, 0.34);
      }
      .open-world-screen .ow-fly-btn.is-flying {
        background: linear-gradient(180deg, #eefbe8 0%, #8ee39b 100%);
        box-shadow: 0 6px 0 #4bb065, 0 10px 20px rgba(72, 168, 98, 0.34);
      }
      .open-world-screen .ow-sparkle-btn {
        background: linear-gradient(135deg, #ff99cc 0%, #ffe066 52%, #b98eff 100%);
        box-shadow: 0 6px 0 #b85ca8, 0 10px 22px rgba(186, 92, 182, 0.38);
      }

      /* Royal Coronation Overlay (never clips on 390x844, 844x390, 820x1180, 1024x768) */
      .open-world-screen .ow-coronation-overlay {
        position: absolute;
        inset: 0;
        z-index: 60;
        display: flex;
        align-items: center;
        justify-content: center;
        padding:
          calc(env(safe-area-inset-top, 0px) + 14px)
          calc(env(safe-area-inset-right, 0px) + 14px)
          calc(env(safe-area-inset-bottom, 0px) + 14px)
          calc(env(safe-area-inset-left, 0px) + 14px);
        background: radial-gradient(circle at 50% 42%, rgba(255, 244, 252, 0.84) 0%, rgba(154, 102, 206, 0.62) 100%);
        backdrop-filter: blur(7px);
        -webkit-backdrop-filter: blur(7px);
      }
      .open-world-screen .ow-coronation-canvas {
        position: absolute;
        inset: 0;
        z-index: 6;
        width: 100%;
        height: 100%;
        display: block;
        pointer-events: none;
      }
      .open-world-screen .ow-coronation-card {
        position: relative;
        z-index: 5;
        width: min(490px, 100%);
        max-height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        padding: 18px 20px 20px;
        border-radius: 32px;
        background: rgba(255, 253, 249, 0.94);
        border: 4px solid #ffffff;
        box-shadow: 0 20px 48px rgba(92, 46, 138, 0.3);
        animation: owCoronationPop 0.42s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .open-world-screen .ow-coronation-stage {
        width: 100%;
        height: clamp(148px, 28dvh, 224px);
        flex-shrink: 0;
        border-radius: 24px;
        background: linear-gradient(180deg, #dcf3ff 0%, #fff0fb 64%, #dff8d8 100%);
        border: 3px solid #ffffff;
        box-shadow: inset 0 4px 14px rgba(130, 88, 178, 0.14);
      }
      .open-world-screen .ow-coronation-body {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        width: 100%;
        text-align: center;
      }
      .open-world-screen .ow-coronation-crown {
        font-size: clamp(38px, 8vw, 52px);
        line-height: 1;
        filter: drop-shadow(0 5px 10px rgba(244, 176, 36, 0.48));
        animation: owCrownBounce 0.7s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      .open-world-screen .ow-coronation-title {
        margin: 0;
        font-family: 'Fredoka', system-ui, sans-serif;
        font-size: clamp(24px, 5.8vw, 34px);
        font-weight: 700;
        color: #5a3d66;
        line-height: 1.12;
      }
      .open-world-screen .ow-coronation-btn {
        pointer-events: auto;
        width: 100%;
        max-width: 300px;
        min-height: 58px;
        padding: 10px 22px;
        margin-top: 4px;
        border-radius: 999px;
        border: 3.5px solid #ffffff;
        background: linear-gradient(135deg, #ff7eb6 0%, #ffb74d 34%, #6ce08a 68%, #7cc6fe 100%);
        box-shadow: 0 6px 0 #9f4da8, 0 12px 24px rgba(134, 68, 168, 0.34);
        font-family: 'Fredoka', system-ui, sans-serif;
        font-weight: 700;
        font-size: clamp(18px, 4.4vw, 22px);
        color: #ffffff;
        text-shadow: 0 2px 4px rgba(90, 40, 108, 0.35);
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 0.14s ease;
      }
      .open-world-screen .ow-coronation-btn:active {
        transform: scale(0.95);
      }
      @keyframes owCoronationPop {
        0% { opacity: 0; transform: scale(0.82); }
        100% { opacity: 1; transform: scale(1); }
      }
      @keyframes owCrownBounce {
        0% { transform: scale(0.5) rotate(-14deg); }
        60% { transform: scale(1.2) rotate(8deg); }
        100% { transform: scale(1) rotate(0deg); }
      }

      /* Narrow Portrait Phone Tuning (e.g. iPhone 390x844) */
      @media (max-width: 480px) {
        .open-world-screen .ow-hud {
          gap: 6px;
          padding-right: calc(env(safe-area-inset-right, 0px) + 138px);
        }
        .open-world-screen .ow-royal-pill {
          padding: 5px 10px;
          gap: 3px 6px;
          border-radius: 20px;
        }
        .open-world-screen .ow-counter {
          font-size: 14px;
        }
        .open-world-screen .ow-rank-icon {
          font-size: 14px;
        }
        .open-world-screen .ow-rank-track {
          width: 68px;
          height: 10px;
        }
        .open-world-screen .ow-queen-badge {
          font-size: 13px;
          padding: 2px 8px;
        }
        .open-world-screen .ow-biome-toast {
          top: calc(env(safe-area-inset-top, 0px) + 84px);
          font-size: 14px;
          padding: 5px 14px;
        }
      }

      /* Compact Phone Landscape (e.g. iPhone 844x390) */
      @media (orientation: landscape) and (max-height: 460px) {
        .open-world-screen .ow-hud {
          padding-top: calc(env(safe-area-inset-top, 0px) + 8px);
        }
        .open-world-screen .ow-biome-toast {
          top: calc(env(safe-area-inset-top, 0px) + 66px);
          font-size: 14px;
          padding: 4px 13px;
        }
        .open-world-screen .ow-actions-dock {
          bottom: calc(env(safe-area-inset-bottom, 0px) + 10px);
          right: calc(env(safe-area-inset-right, 0px) + 12px);
          gap: 10px;
        }
        .open-world-screen .ow-action-btn {
          width: 56px;
          height: 56px;
          font-size: 26px;
        }
        .open-world-screen .ow-coronation-card {
          width: min(620px, 100%);
          flex-direction: row;
          align-items: center;
          padding: 12px 16px;
          gap: 16px;
          border-radius: 26px;
        }
        .open-world-screen .ow-coronation-stage {
          width: 44%;
          height: clamp(160px, 64dvh, 230px);
        }
        .open-world-screen .ow-coronation-body {
          flex: 1 1 56%;
          gap: 6px;
        }
        .open-world-screen .ow-coronation-crown {
          font-size: 36px;
        }
        .open-world-screen .ow-coronation-title {
          font-size: 24px;
        }
        .open-world-screen .ow-coronation-btn {
          min-height: 56px;
          font-size: 18px;
        }
      }

      /* iPad / Tablet Tuning (>= 768px) */
      @media (min-width: 768px) {
        .open-world-screen .ow-hud {
          padding-right: calc(env(safe-area-inset-right, 0px) + 178px);
        }
        .open-world-screen .ow-back-btn {
          min-width: 58px;
          min-height: 58px;
          font-size: 28px;
        }
        .open-world-screen .ow-royal-pill {
          padding: 8px 18px;
          gap: 8px 14px;
        }
        .open-world-screen .ow-counter {
          font-size: 18px;
        }
        .open-world-screen .ow-rank-icon {
          font-size: 19px;
        }
        .open-world-screen .ow-rank-track {
          width: 124px;
          height: 14px;
        }
        .open-world-screen .ow-action-btn {
          width: 68px;
          height: 68px;
          min-width: 66px;
          min-height: 66px;
          font-size: 32px;
        }
        .open-world-screen .ow-actions-dock {
          gap: 14px;
          right: calc(env(safe-area-inset-right, 0px) + 18px);
          bottom: calc(env(safe-area-inset-bottom, 0px) + 18px);
        }
      }
    `;
    screen.appendChild(style);

    // Full-screen canvas
    const gameCanvas = document.createElement('canvas');
    gameCanvas.className = 'game-canvas';
    gameCanvas.style.display = 'block';
    gameCanvas.style.width = '100%';
    gameCanvas.style.height = '100%';
    gameCanvas.style.touchAction = 'none';
    screen.appendChild(gameCanvas);

    // Top HUD
    const hud = document.createElement('header');
    hud.className = 'game-hud ow-hud';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'hud-back-btn ow-back-btn';
    backBtn.setAttribute('aria-label', 'Back to World Map');
    backBtn.textContent = '🗺️';
    backBtn.addEventListener('click', handleBackClick);
    backBtnEl = backBtn;

    const pillWrap = document.createElement('div');
    pillWrap.className = 'ow-pill-wrap';

    const royalPill = document.createElement('div');
    royalPill.className = 'hud-progress hud-pill ow-royal-pill';
    royalPill.setAttribute('aria-label', 'Royal Explorer Progress');

    const counts = document.createElement('div');
    counts.className = 'ow-counts';

    const carrotWrap = document.createElement('span');
    carrotWrap.className = 'ow-counter';
    carrotWrap.innerHTML = '<span aria-hidden="true">🥕</span>';
    const carrotCount = document.createElement('span');
    carrotCount.textContent = '0';
    carrotCountEl = carrotCount;
    carrotWrap.appendChild(carrotCount);

    const starWrap = document.createElement('span');
    starWrap.className = 'ow-counter';
    starWrap.innerHTML = '<span aria-hidden="true">⭐</span>';
    const starCount = document.createElement('span');
    starCount.textContent = '0';
    starCountEl = starCount;
    starWrap.appendChild(starCount);

    counts.append(carrotWrap, starWrap);

    const rankMeter = document.createElement('div');
    rankMeter.className = 'ow-rank-meter';

    const startIcon = document.createElement('span');
    startIcon.className = 'ow-rank-icon';
    startIcon.setAttribute('aria-hidden', 'true');
    startIcon.textContent = '🦄';
    rankStartIconEl = startIcon;

    const track = document.createElement('div');
    track.className = 'ow-rank-track';
    const fill = document.createElement('div');
    fill.className = 'ow-rank-fill';
    track.appendChild(fill);
    rankBarTrackEl = track;
    rankBarFillEl = fill;

    const endIcon = document.createElement('span');
    endIcon.className = 'ow-rank-icon';
    endIcon.setAttribute('aria-hidden', 'true');
    endIcon.textContent = '👑';
    rankEndIconEl = endIcon;

    const queenBadge = document.createElement('span');
    queenBadge.className = 'ow-queen-badge';
    queenBadge.textContent = '👑 Queen!';
    queenBadgeEl = queenBadge;

    rankMeter.append(startIcon, track, endIcon, queenBadge);
    royalPill.append(counts, rankMeter);
    pillWrap.appendChild(royalPill);
    hud.append(backBtn, pillWrap);
    screen.appendChild(hud);

    // Gentle Biome Toast
    const toast = document.createElement('div');
    toast.className = 'ow-biome-toast';
    toast.setAttribute('aria-live', 'polite');
    toast.textContent = BIOME_LABELS.meadow;
    biomeToastEl = toast;
    screen.appendChild(toast);

    // 2 Big Bottom-Right Touch Action Buttons
    const dock = document.createElement('div');
    dock.className = 'ow-actions-dock';

    const flyBtn = document.createElement('button');
    flyBtn.type = 'button';
    flyBtn.className = 'ow-action-btn ow-fly-btn';
    flyBtn.setAttribute('aria-label', 'Fly into Sky');
    flyBtn.textContent = '🦋';
    flyBtn.addEventListener('click', handleFlyBtnClick);
    flyBtnEl = flyBtn;

    const sparkleBtn = document.createElement('button');
    sparkleBtn.type = 'button';
    sparkleBtn.className = 'ow-action-btn ow-sparkle-btn';
    sparkleBtn.setAttribute('aria-label', 'Magic Horn Sparkle');
    sparkleBtn.textContent = '✨';
    sparkleBtn.addEventListener('click', handleSparkleBtnClick);
    sparkleBtnEl = sparkleBtn;

    dock.append(flyBtn, sparkleBtn);
    screen.appendChild(dock);

    canvas = gameCanvas;
    canvasCtx = gameCanvas.getContext('2d');
    return screen;
  }

  // ==========================================================================
  // ScreenController Lifecycle
  // ==========================================================================

  return {
    mount(container: HTMLElement): void {
      if (mounted) {
        this.unmount();
      }
      mounted = true;
      elapsed = 0;
      lastTimestamp = 0;

      exploreProgress = ctx.getExploreProgress();

      root = buildDom();
      container.replaceChildren(root);

      populateWorld();
      resizeCanvas();

      // Place unicorn in Carrot Meadow around x = 620
      unicornX = UNICORN_START_X;
      unicornY = getGroundUnicornY();
      unicornVx = 0;
      unicornVy = 0;
      unicornFacing = 1;
      unicornAnim = 'idle';
      unicornTilt = 0;
      animHoldTimer = 0;
      isFlying = false;
      glidingToLand = false;
      boostTimer = 0;
      steerTarget = null;
      isDragging = false;
      activePointerId = null;

      currentBiome = 'meadow';
      syncHud();
      syncFlyButtonUi();
      updateCamera(0.016, true);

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

      // Gentle welcome biome toast & welcoming voice intro
      scheduleTimeout(() => {
        showBiomeToast('meadow');
        ctx.sound.speak(
          'Explore the magical world! Munch carrots, fly to the clouds, and become a Princess and Queen Unicorn!',
        );
      }, 360);

      rafId = window.requestAnimationFrame(tick);
    },

    unmount(): void {
      mounted = false;
      clearAllTimeouts();
      hideCoronationOverlay();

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

      if (backBtnEl) {
        backBtnEl.removeEventListener('click', handleBackClick);
      }
      if (flyBtnEl) {
        flyBtnEl.removeEventListener('click', handleFlyBtnClick);
      }
      if (sparkleBtnEl) {
        sparkleBtnEl.removeEventListener('click', handleSparkleBtnClick);
      }

      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('orientationchange', handleWindowResize);

      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }

      particles.clear();
      coronationParticles.clear();

      if (root && root.parentElement) {
        root.parentElement.removeChild(root);
      }

      root = null;
      canvas = null;
      canvasCtx = null;
      backBtnEl = null;
      carrotCountEl = null;
      starCountEl = null;
      rankStartIconEl = null;
      rankEndIconEl = null;
      rankBarTrackEl = null;
      rankBarFillEl = null;
      queenBadgeEl = null;
      biomeToastEl = null;
      flyBtnEl = null;
      sparkleBtnEl = null;
    },
  };
}
