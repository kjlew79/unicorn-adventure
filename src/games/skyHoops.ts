import {
  getChallengeMeta,
  type AppContext,
  type ScreenController,
  type UnicornAnim,
  type UnicornConfig,
  type UnicornPose,
} from '../types';
import { drawUnicorn } from '../graphics/unicornRenderer';
import {
  ParticleSystem,
  drawFluffyCloud,
  drawRollingHills,
  drawStorybookSky,
} from '../graphics/particles';

// ============================================================================
// Constants & Pastel Storybook Palette
// ============================================================================

const CHALLENGE_ID = 'sky-hoops' as const;

interface HoopPalette {
  readonly main: string;
  readonly light: string;
  readonly dark: string;
  readonly glow: string;
}

const HOOP_PALETTES: readonly HoopPalette[] = [
  { main: '#FF7EB6', light: '#FFD1E6', dark: '#D94A8C', glow: 'rgba(255, 126, 182, 0.45)' },
  { main: '#FFA96E', light: '#FFE0C2', dark: '#DC7234', glow: 'rgba(255, 169, 110, 0.45)' },
  { main: '#FFD95A', light: '#FFF5C2', dark: '#D99B16', glow: 'rgba(255, 217, 90, 0.48)' },
  { main: '#6EE2A8', light: '#C8FCE2', dark: '#2FAE74', glow: 'rgba(110, 226, 168, 0.45)' },
  { main: '#6EC8FF', light: '#CCF0FF', dark: '#3493D6', glow: 'rgba(110, 200, 255, 0.45)' },
  { main: '#B98EFF', light: '#E6D6FF', dark: '#7F52D6', glow: 'rgba(185, 142, 255, 0.46)' },
  { main: '#FF8A9E', light: '#FFD4DC', dark: '#D6526A', glow: 'rgba(255, 138, 158, 0.45)' },
  { main: '#5CE1D4', light: '#C4FAF4', dark: '#22A89C', glow: 'rgba(92, 225, 212, 0.45)' },
  { main: '#FFB8E0', light: '#FFF0F9', dark: '#D472AA', glow: 'rgba(255, 184, 224, 0.46)' },
  { main: '#FFD166', light: '#FFF7CF', dark: '#E09214', glow: 'rgba(255, 209, 102, 0.55)' },
] as const;

const RAINBOW_BANDS = [
  '#FF6E9C',
  '#FFA366',
  '#FFE066',
  '#6CE08A',
  '#6CC4FF',
  '#B388FF',
] as const;

const RIBBON_COLORS = [
  'rgba(255, 122, 180, 0.64)',
  'rgba(255, 198, 102, 0.64)',
  'rgba(116, 234, 178, 0.60)',
  'rgba(116, 204, 255, 0.62)',
  'rgba(188, 148, 255, 0.64)',
] as const;

const HUD_HOOP_COLORS = [
  '#FF6EA8',
  '#FFA266',
  '#FFD447',
  '#5CD89B',
  '#5EC0FF',
  '#AC80FF',
  '#FF7C9C',
  '#4AD8CE',
  '#FF9AD4',
  '#FFB703',
] as const;

/** Normalized wave heights for easy, joyful hoop curves across the sky. */
const HOOP_WAVE_NY = [0.48, 0.30, 0.64, 0.36, 0.68, 0.28, 0.56, 0.34, 0.66, 0.46] as const;

// ============================================================================
// Internal Types
// ============================================================================

type GamePhase = 'hoops' | 'rainbow-approach' | 'victory';

interface ParallaxCloud {
  x: number;
  yRatio: number;
  scale: number;
  speedFactor: number;
  opacity: number;
  layer: 'back' | 'front';
  bobPhase: number;
}

interface BouncyCloud {
  x: number;
  ny: number;
  y: number;
  scale: number;
  speedFactor: number;
  bobPhase: number;
  poofTimer: number;
  cooldown: number;
}

interface SkyHoop {
  readonly id: number;
  x: number;
  ny: number;
  y: number;
  rx: number;
  ry: number;
  readonly palette: HoopPalette;
  readonly bobPhase: number;
  readonly sparkleOffset: number;
  cleared: boolean;
  clearAnim: number;
}

interface GrandRainbow {
  x: number;
  targetX: number;
  cy: number;
  rx: number;
  ry: number;
  bandThickness: number;
  enterProgress: number;
  passed: boolean;
  passGlow: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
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

interface FloatingBadge {
  x: number;
  y: number;
  vy: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
}

interface SkyBounds {
  minX: number;
  maxX: number;
  finaleMaxX: number;
  minY: number;
  maxY: number;
  topHudClearance: number;
  hillsBaseY: number;
  isShortLandscape: boolean;
}

// ============================================================================
// Pure Math & Canvas Drawing Primitives
// ============================================================================

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  rotation = 0,
): void {
  if (radius <= 0.3) return;
  const inner = radius * 0.28;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : inner;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawPillRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

// ============================================================================
// Scoped Styles (Removed cleanly on unmount)
// ============================================================================

const SCOPED_CSS = `
.sky-hoops-screen {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  font-family: 'Fredoka', ui-rounded, 'Nunito', system-ui, -apple-system, sans-serif;
  background: linear-gradient(180deg, #b6c7ff 0%, #f8c6dc 45%, #ffdab8 100%);
}

.sky-hoops-screen .skh-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

.sky-hoops-screen .skh-hud {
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
  box-sizing: border-box;
}

.sky-hoops-screen .skh-back-btn {
  pointer-events: auto;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  min-width: 54px;
  min-height: 54px;
  border-radius: 50%;
  border: 3px solid rgba(255, 255, 255, 0.96);
  background: linear-gradient(180deg, #fffdf9 0%, #ffe8f4 100%);
  box-shadow: 0 5px 14px rgba(90, 61, 102, 0.22), inset 0 -3px 0 rgba(243, 168, 203, 0.55);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
  padding: 0;
  transition: transform 0.13s ease, box-shadow 0.13s ease;
}

.sky-hoops-screen .skh-back-btn:active {
  transform: scale(0.91);
  box-shadow: 0 2px 8px rgba(90, 61, 102, 0.22);
}

.sky-hoops-screen .skh-progress-wrap {
  flex: 1 1 auto;
  display: flex;
  justify-content: center;
  min-width: 0;
  pointer-events: none;
}

.sky-hoops-screen .skh-progress-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  max-width: 100%;
  padding: 7px 12px;
  border-radius: 999px;
  border: 3px solid rgba(255, 255, 255, 0.96);
  background: rgba(255, 253, 249, 0.88);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  box-shadow: 0 5px 16px rgba(90, 61, 102, 0.18);
  box-sizing: border-box;
  transition: background 0.35s ease, box-shadow 0.35s ease, transform 0.25s ease;
}

.sky-hoops-screen .skh-progress-pill.is-rainbow-goal {
  background: linear-gradient(135deg, rgba(255, 246, 252, 0.96) 0%, rgba(255, 249, 214, 0.96) 50%, rgba(226, 246, 255, 0.96) 100%);
  box-shadow: 0 0 22px rgba(255, 200, 92, 0.65), 0 5px 16px rgba(90, 61, 102, 0.2);
  animation: skhGoalPulse 1.5s ease-in-out infinite;
}

.sky-hoops-screen .skh-hoop-icons {
  display: grid;
  grid-template-columns: repeat(10, 16px);
  gap: 5px;
  align-items: center;
  justify-items: center;
}

.sky-hoops-screen .skh-hoop-slot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  box-sizing: border-box;
  border: 3.5px solid rgba(154, 128, 178, 0.32);
  background: rgba(255, 255, 255, 0.35);
  transform: scale(0.86);
  transition: transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1), border-color 0.24s ease, box-shadow 0.24s ease;
}

.sky-hoops-screen .skh-hoop-slot.is-cleared {
  border-color: var(--hoop-color, #ff85c0);
  background: radial-gradient(circle at 35% 35%, rgba(255, 255, 255, 0.9), rgba(255, 245, 200, 0.35));
  box-shadow: 0 0 7px var(--hoop-color, #ff85c0);
  transform: scale(1.06);
}

.sky-hoops-screen .skh-hoop-slot.is-popping {
  animation: skhHoopPop 0.48s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.sky-hoops-screen .skh-count-badge {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 54px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 2px solid #ffffff;
  background: linear-gradient(180deg, #fff8d6 0%, #ffe066 100%);
  box-shadow: 0 2px 6px rgba(214, 137, 0, 0.24);
  font-weight: 700;
  font-size: 16px;
  line-height: 1.2;
  color: #5a3d66;
  white-space: nowrap;
}

.sky-hoops-screen .skh-count-badge.is-rainbow {
  min-width: 48px;
  font-size: 20px;
  background: linear-gradient(135deg, #ff9ec8 0%, #ffe066 48%, #7cc6fe 100%);
  box-shadow: 0 0 12px rgba(255, 174, 214, 0.7);
}

.sky-hoops-screen .skh-count-badge.is-pop {
  animation: skhBadgePop 0.36s cubic-bezier(0.22, 1.4, 0.36, 1);
}

@keyframes skhHoopPop {
  0% { transform: scale(0.65); }
  55% { transform: scale(1.42); }
  100% { transform: scale(1.06); }
}

@keyframes skhBadgePop {
  0% { transform: scale(1); }
  45% { transform: scale(1.24); }
  100% { transform: scale(1); }
}

@keyframes skhGoalPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.04); }
}

@media (max-width: 520px) {
  .sky-hoops-screen .skh-hud {
    gap: 6px;
    padding-right: calc(env(safe-area-inset-right, 0px) + 136px);
  }
  .sky-hoops-screen .skh-progress-pill {
    padding: 6px 9px;
    border-radius: 22px;
    gap: 6px;
  }
  .sky-hoops-screen .skh-hoop-icons {
    grid-template-columns: repeat(5, 13px);
    gap: 4px;
  }
  .sky-hoops-screen .skh-hoop-slot {
    width: 13px;
    height: 13px;
    border-width: 3px;
  }
  .sky-hoops-screen .skh-count-badge {
    min-width: 46px;
    padding: 2px 7px;
    font-size: 14px;
  }
}

@media (min-width: 768px) {
  .sky-hoops-screen .skh-hud {
    padding-right: calc(env(safe-area-inset-right, 0px) + 176px);
  }
  .sky-hoops-screen .skh-hoop-icons {
    grid-template-columns: repeat(10, 18px);
    gap: 6px;
  }
  .sky-hoops-screen .skh-hoop-slot {
    width: 18px;
    height: 18px;
    border-width: 4px;
  }
  .sky-hoops-screen .skh-count-badge {
    font-size: 18px;
    padding: 4px 12px;
  }
}
`;

// ============================================================================
// Sky Hoops Mini-Game Controller
// ============================================================================

export function createSkyHoopsGame(ctx: AppContext): ScreenController {
  const meta = getChallengeMeta(CHALLENGE_ID);
  const targetCount = meta.targetCount;

  let mounted = false;
  let root: HTMLDivElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let canvasCtx: CanvasRenderingContext2D | null = null;
  let backBtnEl: HTMLButtonElement | null = null;
  let progressPillEl: HTMLDivElement | null = null;
  let countBadgeEl: HTMLSpanElement | null = null;
  let hoopSlots: HTMLSpanElement[] = [];

  let resizeObserver: ResizeObserver | null = null;
  let rafId = 0;
  let lastTimestamp = 0;
  let elapsed = 0;
  let pendingTimeouts: number[] = [];

  let width = 390;
  let height = 844;
  let dpr = 1;

  // Game progression & world state
  const particles = new ParticleSystem();
  let phase: GamePhase = 'hoops';
  let hoopsCleared = 0;
  let nextHoopId = 1;
  let waveIndex = 0;
  let scrollDistance = 0;
  let timeSinceLastClear = 0;
  let hasTouchedOnce = false;
  let giggleCooldown = 0;
  let victoryElapsed = 0;
  let celebrationOpened = false;

  // Entities
  let parallaxClouds: ParallaxCloud[] = [];
  let bouncyClouds: BouncyCloud[] = [];
  let hoops: SkyHoop[] = [];
  let grandRainbow: GrandRainbow | null = null;
  let shockwaves: ShockwaveRing[] = [];
  let trail: TrailPoint[] = [];
  let touchGlows: TouchGlow[] = [];
  let floatingBadges: FloatingBadge[] = [];

  // Flying unicorn state (stored in both normalized sky coords and screen px)
  let unicornNx = 0.24;
  let unicornNy = 0.50;
  let unicornX = 0;
  let unicornY = 0;
  let prevUnicornX = 0;
  let unicornVx = 0;
  let unicornVy = 0;
  let targetNx = 0.24;
  let targetNy = 0.50;
  let targetX = 0;
  let targetY = 0;
  let unicornTilt = 0;
  let unicornScale = 0.85;
  let happyTimer = 0;
  let trailSampleTimer = 0;
  let sparkleTrailTimer = 0;

  // Pointer drag state (touch-only, zero keyboard listeners)
  let isPointerDown = false;
  let activePointerId: number | null = null;
  let pointerScreenX = 0;
  let pointerScreenY = 0;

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
    const topHudClearance = isShortLandscape ? 74 : 92;
    const minX = clamp(width * 0.16, 56, 175);
    const maxX = clamp(width * 0.66, minX + 120, width - 90);
    const finaleMaxX = clamp(width * 0.84, maxX + 32, width - 48);

    const hillsBaseY = height - clamp(height * 0.085, 34, 72);
    const minY = topHudClearance + (isShortLandscape ? 44 : 42);
    const maxY = Math.max(minY + 110, hillsBaseY - (isShortLandscape ? 28 : 52));

    return {
      minX,
      maxX,
      finaleMaxX,
      minY,
      maxY,
      topHudClearance,
      hillsBaseY,
      isShortLandscape,
    };
  }

  function getActiveMaxX(bounds: SkyBounds): number {
    return phase === 'hoops' ? bounds.maxX : bounds.finaleMaxX;
  }

  function mapNormToSky(nx: number, ny: number, bounds: SkyBounds): { x: number; y: number } {
    const rightLimit = getActiveMaxX(bounds);
    return {
      x: bounds.minX + clamp(nx, 0, 1) * Math.max(1, rightLimit - bounds.minX),
      y: bounds.minY + clamp(ny, 0, 1) * Math.max(1, bounds.maxY - bounds.minY),
    };
  }

  function mapSkyToNorm(x: number, y: number, bounds: SkyBounds): { nx: number; ny: number } {
    const rightLimit = getActiveMaxX(bounds);
    const spanX = Math.max(1, rightLimit - bounds.minX);
    const spanY = Math.max(1, bounds.maxY - bounds.minY);
    return {
      nx: clamp((x - bounds.minX) / spanX, 0, 1),
      ny: clamp((y - bounds.minY) / spanY, 0, 1),
    };
  }

  function computeHoopRadius(bounds: SkyBounds): number {
    const skyH = Math.max(160, bounds.maxY - bounds.minY);
    return clamp(Math.min(width, skyH) * 0.22, 46, 76);
  }

  function computeHoopSpacing(): number {
    return clamp(width * 0.62, 275, 440);
  }

  function computeScrollSpeed(): number {
    return clamp(width * 0.225, 118, 192);
  }

  function computeGrandRainbowGeometry(bounds: SkyBounds): {
    rx: number;
    ry: number;
    bandThickness: number;
    targetX: number;
    cy: number;
  } {
    const skyH = Math.max(150, bounds.maxY - bounds.minY);
    const ry = clamp(Math.min(width * 0.42, skyH * 0.44), 84, 185);
    const rx = Math.min(ry * 0.58, width * 0.23);
    const bandThickness = clamp(ry * 0.27, 26, 52);
    const maxCenterX = width - rx - bandThickness * 0.65 - 16;
    const minCenterX = Math.min(maxCenterX, rx + 64);
    const targetX = clamp(width * 0.65, minCenterX, maxCenterX);

    const archSpanH = ry * 1.48 + bandThickness * 0.55;
    const extraY = Math.max(0, skyH - archSpanH);
    const cy = bounds.minY + ry + bandThickness * 0.52 + extraY * 0.52;

    return { rx, ry, bandThickness, targetX, cy };
  }

  function updateResponsiveLayout(prevWidth = width): void {
    const bounds = computeBounds();
    const skyH = Math.max(160, bounds.maxY - bounds.minY);
    unicornScale = clamp(Math.min(width, skyH) / 480, 0.56, 0.98);

    const uPos = mapNormToSky(unicornNx, unicornNy, bounds);
    unicornX = uPos.x;
    unicornY = uPos.y;
    prevUnicornX = unicornX;

    const tPos = mapNormToSky(targetNx, targetNy, bounds);
    targetX = tPos.x;
    targetY = tPos.y;

    const hoopR = computeHoopRadius(bounds);
    const widthRatio = prevWidth > 0 ? width / prevWidth : 1;

    for (const h of hoops) {
      h.x *= widthRatio;
      h.ry = hoopR;
      h.rx = hoopR * 0.43;
      h.y = computeHoopCenterY(h.ny, h.ry, bounds);
    }

    for (const bc of bouncyClouds) {
      bc.x *= widthRatio;
      bc.y = bounds.minY + bc.ny * (bounds.maxY - bounds.minY);
    }

    if (grandRainbow) {
      const geom = computeGrandRainbowGeometry(bounds);
      grandRainbow.ry = geom.ry;
      grandRainbow.rx = geom.rx;
      grandRainbow.bandThickness = geom.bandThickness;
      grandRainbow.targetX = geom.targetX;
      grandRainbow.cy = geom.cy;
      if (grandRainbow.enterProgress >= 1) {
        grandRainbow.x = grandRainbow.targetX;
      } else {
        grandRainbow.x *= widthRatio;
      }
    }
  }

  function computeHoopCenterY(ny: number, ry: number, bounds: SkyBounds): number {
    const pad = Math.min(ry * 0.72, (bounds.maxY - bounds.minY) * 0.22);
    const safeMin = bounds.minY + pad;
    const safeMax = Math.max(safeMin + 20, bounds.maxY - pad);
    return safeMin + clamp(ny, 0.08, 0.92) * (safeMax - safeMin);
  }

  function initClouds(bounds: SkyBounds): void {
    parallaxClouds = [
      { x: width * 0.12, yRatio: 0.18, scale: 0.84, speedFactor: 0.20, opacity: 0.68, layer: 'back', bobPhase: 0.4 },
      { x: width * 0.46, yRatio: 0.28, scale: 1.06, speedFactor: 0.26, opacity: 0.76, layer: 'back', bobPhase: 1.8 },
      { x: width * 0.82, yRatio: 0.16, scale: 0.74, speedFactor: 0.16, opacity: 0.62, layer: 'back', bobPhase: 3.1 },
      { x: width * 1.08, yRatio: 0.36, scale: 0.95, speedFactor: 0.24, opacity: 0.72, layer: 'back', bobPhase: 4.5 },
      { x: width * 0.24, yRatio: 0.86, scale: 1.18, speedFactor: 0.52, opacity: 0.80, layer: 'front', bobPhase: 1.1 },
      { x: width * 0.78, yRatio: 0.90, scale: 1.28, speedFactor: 0.60, opacity: 0.84, layer: 'front', bobPhase: 2.9 },
    ];

    bouncyClouds = [
      {
        x: width * 0.74,
        ny: 0.22,
        y: bounds.minY + 0.22 * (bounds.maxY - bounds.minY),
        scale: 0.72,
        speedFactor: 0.62,
        bobPhase: 0.8,
        poofTimer: 0,
        cooldown: 0,
      },
      {
        x: width * 1.28,
        ny: 0.76,
        y: bounds.minY + 0.76 * (bounds.maxY - bounds.minY),
        scale: 0.76,
        speedFactor: 0.56,
        bobPhase: 3.2,
        poofTimer: 0,
        cooldown: 0,
      },
    ];
  }

  function spawnNextHoop(bounds: SkyBounds, startX?: number): void {
    const ry = computeHoopRadius(bounds);
    const rx = ry * 0.43;
    const spacing = computeHoopSpacing();

    let x = startX;
    if (x === undefined) {
      let rightmostX = width + 40;
      for (const h of hoops) {
        rightmostX = Math.max(rightmostX, h.x);
      }
      x = Math.max(width + ry + 32, rightmostX + spacing);
    }

    const nyBase = HOOP_WAVE_NY[waveIndex % HOOP_WAVE_NY.length];
    const jitter = ((waveIndex * 37) % 11 - 5) * 0.012;
    const ny = clamp(nyBase + jitter, 0.16, 0.84);
    const palette = HOOP_PALETTES[(nextHoopId - 1) % HOOP_PALETTES.length];

    hoops.push({
      id: nextHoopId++,
      x,
      ny,
      y: computeHoopCenterY(ny, ry, bounds),
      rx,
      ry,
      palette,
      bobPhase: waveIndex * 1.15,
      sparkleOffset: waveIndex * 0.85,
      cleared: false,
      clearAnim: 0,
    });
    waveIndex += 1;
  }

  function ensureUpcomingHoops(bounds: SkyBounds): void {
    if (phase !== 'hoops') return;
    const remainingNeeded = targetCount - hoopsCleared;
    if (remainingNeeded <= 0) return;

    const desiredActive = Math.min(3, Math.max(2, remainingNeeded));
    while (hoops.filter((h) => !h.cleared).length < desiredActive) {
      spawnNextHoop(bounds);
    }
  }

  function updateHud(popLatest = false): void {
    for (let i = 0; i < hoopSlots.length; i++) {
      const slot = hoopSlots[i];
      const cleared = i < hoopsCleared;
      const wasCleared = slot.dataset.cleared === 'true';
      slot.dataset.cleared = cleared ? 'true' : 'false';

      if (cleared) {
        slot.classList.add('is-cleared');
        if (!wasCleared && popLatest) {
          slot.classList.remove('is-popping');
          void slot.offsetWidth;
          slot.classList.add('is-popping');
        }
      } else {
        slot.classList.remove('is-cleared', 'is-popping');
      }
    }

    if (progressPillEl) {
      progressPillEl.classList.toggle('is-rainbow-goal', phase !== 'hoops');
    }

    if (countBadgeEl) {
      if (phase !== 'hoops') {
        countBadgeEl.textContent = '🌈';
        countBadgeEl.classList.add('is-rainbow');
      } else {
        countBadgeEl.textContent = `${hoopsCleared} / ${targetCount}`;
        countBadgeEl.classList.remove('is-rainbow');
      }

      if (popLatest) {
        countBadgeEl.classList.remove('is-pop');
        void countBadgeEl.offsetWidth;
        countBadgeEl.classList.add('is-pop');
      }
    }
  }

  function startGrandRainbowFinale(bounds: SkyBounds): void {
    if (phase !== 'hoops') return;
    phase = 'rainbow-approach';
    timeSinceLastClear = 0;

    // Dissolve any remaining uncleared hoops into shimmering sparkles
    for (const h of hoops) {
      if (!h.cleared) {
        particles.emitSparkles(h.x, h.y, 12, h.palette.main);
      }
    }
    hoops = hoops.filter((h) => h.cleared);

    const geom = computeGrandRainbowGeometry(bounds);
    const skyH = Math.max(150, bounds.maxY - bounds.minY);

    grandRainbow = {
      x: width + geom.rx + 90,
      targetX: geom.targetX,
      cy: geom.cy,
      rx: geom.rx,
      ry: geom.ry,
      bandThickness: geom.bandThickness,
      enterProgress: 0,
      passed: false,
      passGlow: 0,
    };

    ctx.sound.playSparkle();
    ctx.sound.speak('Woohoo! Fly through the giant rainbow!');
    updateHud(true);

    // Floating celebratory sparkle prompt
    floatingBadges.push({
      x: width * 0.5,
      y: bounds.minY + skyH * 0.22,
      vy: -22,
      text: '🌈✨',
      life: 0,
      maxLife: 1.25,
      color: '#FF6EA8',
    });
  }

  function triggerVictorySequence(): void {
    if (phase === 'victory' || !grandRainbow) return;
    phase = 'victory';
    grandRainbow.passed = true;
    grandRainbow.passGlow = 1;
    victoryElapsed = 0;
    happyTimer = 6;
    isPointerDown = false;
    activePointerId = null;

    const rx = grandRainbow.x;
    const ry = grandRainbow.cy - grandRainbow.ry * 0.25;
    const maxWaveR = Math.hypot(width, height) * 0.72;

    ctx.sound.playFanfare();
    ctx.sound.playGiggle();

    // Expanding rainbow shockwave #1 + immediate grand firework burst
    shockwaves.push({ x: rx, y: ry, age: 0, duration: 1.25, maxRadius: maxWaveR });
    particles.emitConfetti(rx, ry, 46);
    particles.emitSparkles(rx, ry, 34, '#FFE066');
    particles.emitHearts(unicornX, unicornY - 26 * unicornScale, 12);

    // Shockwave #2 + twin sky fireworks
    scheduleTimeout(() => {
      if (!grandRainbow) return;
      shockwaves.push({ x: rx, y: ry, age: 0, duration: 1.2, maxRadius: maxWaveR * 0.95 });
      const leftX = clamp(width * 0.28, 80, width - 80);
      const rightX = clamp(width * 0.76, 80, width - 80);
      const upperY = clamp(height * 0.30, 110, height * 0.5);
      particles.emitConfetti(leftX, upperY, 30);
      particles.emitSparkles(leftX, upperY, 18, '#FF85C0');
      particles.emitConfetti(rightX, upperY + 24, 30);
      particles.emitSparkles(rightX, upperY + 24, 18, '#6EC8FF');
      particles.emitHearts(unicornX, unicornY - 24 * unicornScale, 8);
      ctx.sound.playSparkle();
    }, 340);

    // Shockwave #3 + radiant golden starburst fireworks
    scheduleTimeout(() => {
      shockwaves.push({ x: width * 0.52, y: height * 0.44, age: 0, duration: 1.15, maxRadius: maxWaveR });
      particles.emitConfetti(width * 0.5, height * 0.36, 44);
      particles.emitSparkles(width * 0.5, height * 0.36, 30, '#FFE066');
      particles.emitHearts(width * 0.42, height * 0.42, 10);
      ctx.sound.playStar();
    }, 760);

    // Final celebration modal (~1.65s after soaring through the giant rainbow!)
    scheduleTimeout(() => {
      if (celebrationOpened) return;
      celebrationOpened = true;
      ctx.recordChallengeComplete(CHALLENGE_ID, 3);
      ctx.showCelebration({
        challengeId: CHALLENGE_ID,
        title: 'Rainbow Sky Flyer!',
        voiceLine: `Woohoo! You flew through all ${targetCount} sky hoops and soared through the giant rainbow!`,
        starsEarned: 3,
        stickerEmoji: meta.stickerEmoji,
        onReplay: () => {
          resetGame();
        },
        onMap: () => {
          ctx.navigate('map');
        },
      });
    }, 1650);
  }

  function clearHoop(hoop: SkyHoop, bounds: SkyBounds): void {
    if (hoop.cleared) return;
    hoop.cleared = true;
    hoop.clearAnim = 0.001;

    hoopsCleared = Math.min(targetCount, hoopsCleared + 1);
    timeSinceLastClear = 0;
    happyTimer = 0.72;

    ctx.sound.playStar();
    ctx.sound.playSparkle();

    particles.emitSparkles(hoop.x, hoop.y, 18, '#FFE066');
    particles.emitSparkles(hoop.x, hoop.y, 10, hoop.palette.main);
    particles.emitHearts(unicornX, unicornY - 30 * unicornScale, 6);

    floatingBadges.push({
      x: hoop.x,
      y: hoop.y - hoop.ry * 0.55,
      vy: -48,
      text: '+1 ✨',
      life: 0,
      maxLife: 0.92,
      color: '#FF6EA8',
    });

    updateHud(true);

    if (hoopsCleared >= targetCount) {
      startGrandRainbowFinale(bounds);
    } else if (hoopsCleared === Math.floor(targetCount / 2)) {
      ctx.sound.speak('Yay! Halfway through the sky hoops!');
    } else if (hoopsCleared === targetCount - 1) {
      ctx.sound.speak('One more hoop to reach the giant rainbow!');
    }
  }

  function resetGame(): void {
    clearAllTimeouts();
    particles.clear();

    phase = 'hoops';
    hoopsCleared = 0;
    nextHoopId = 1;
    waveIndex = 0;
    scrollDistance = 0;
    timeSinceLastClear = 0;
    hasTouchedOnce = false;
    giggleCooldown = 0;
    victoryElapsed = 0;
    celebrationOpened = false;

    hoops = [];
    grandRainbow = null;
    shockwaves = [];
    trail = [];
    touchGlows = [];
    floatingBadges = [];

    unicornNx = 0.16;
    unicornNy = 0.50;
    targetNx = 0.16;
    targetNy = 0.50;
    unicornVx = 0;
    unicornVy = 0;
    unicornTilt = 0;
    happyTimer = 0;
    isPointerDown = false;
    activePointerId = null;

    const bounds = computeBounds();
    initClouds(bounds);
    updateResponsiveLayout(width);

    // Spawn initial gentle wave of hoops starting comfortably ahead of the unicorn
    const firstX = clamp(width * 0.88, width * 0.78, width + 30);
    const spacing = computeHoopSpacing();
    spawnNextHoop(bounds, firstX);
    spawnNextHoop(bounds, firstX + spacing);
    spawnNextHoop(bounds, firstX + spacing * 2);

    updateHud(false);

    scheduleTimeout(() => {
      ctx.sound.speak(meta.shortVoiceIntro);
    }, 260);
  }

  // ==========================================================================
  // Touch-Only Drag-to-Fly Pointer Input (Zero Keyboard Listeners!)
  // ==========================================================================

  function updateTargetFromClient(clientX: number, clientY: number, emitRipple: boolean): void {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const bounds = computeBounds();
    const rightLimit = getActiveMaxX(bounds);

    pointerScreenX = px;
    pointerScreenY = py;

    targetX = clamp(px, bounds.minX, rightLimit);
    targetY = clamp(py, bounds.minY, bounds.maxY);

    const norm = mapSkyToNorm(targetX, targetY, bounds);
    targetNx = norm.nx;
    targetNy = norm.ny;

    if (emitRipple) {
      touchGlows.push({
        x: px,
        y: py,
        age: 0,
        duration: 0.55,
      });
    }
  }

  function handlePointerDown(e: PointerEvent): void {
    if (!canvas || phase === 'victory') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    ctx.sound.unlock();
    hasTouchedOnce = true;
    isPointerDown = true;
    activePointerId = e.pointerId;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events where pointer capture is unavailable
    }

    updateTargetFromClient(e.clientX, e.clientY, true);
    particles.emitSparkles(pointerScreenX, pointerScreenY, 5, '#FFE066');
  }

  function handlePointerMove(e: PointerEvent): void {
    if (!canvas || !isPointerDown || phase === 'victory') return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    e.preventDefault();
    updateTargetFromClient(e.clientX, e.clientY, false);
  }

  function handlePointerUp(e: PointerEvent): void {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    isPointerDown = false;
    activePointerId = null;
  }

  function handleBackClick(): void {
    ctx.sound.unlock();
    ctx.sound.playTap();
    ctx.navigate('map');
  }

  // ==========================================================================
  // Game Update Loop
  // ==========================================================================

  function update(dt: number): void {
    elapsed += dt;
    const bounds = computeBounds();
    const scrollSpeed = computeScrollSpeed();
    const worldSpeed = phase === 'victory' ? scrollSpeed * 1.45 : scrollSpeed;

    scrollDistance += worldSpeed * dt;

    if (giggleCooldown > 0) {
      giggleCooldown = Math.max(0, giggleCooldown - dt);
    }
    if (happyTimer > 0) {
      happyTimer = Math.max(0, happyTimer - dt);
    }
    if (phase === 'hoops') {
      timeSinceLastClear += dt;
    }

    // 1. Update multi-layer parallax clouds
    for (const cl of parallaxClouds) {
      cl.x -= worldSpeed * cl.speedFactor * dt;
      if (cl.x < -140) {
        cl.x = width + 120 + Math.random() * 90;
      }
    }

    // 2. Update unicorn springy drag-to-fly motion
    prevUnicornX = unicornX;

    if (phase === 'victory') {
      victoryElapsed += dt;
      const soarT = clamp(victoryElapsed / 1.55, 0, 1);
      const startSoarX = grandRainbow ? grandRainbow.x + grandRainbow.rx * 0.2 : width * 0.65;
      const goalX = clamp(startSoarX + soarT * width * 0.24, bounds.minX, width - 58);
      const goalY =
        bounds.minY +
        (bounds.maxY - bounds.minY) * (0.44 - Math.sin(soarT * Math.PI) * 0.16) +
        Math.sin(elapsed * 5.2) * 10;

      unicornX += (goalX - unicornX) * Math.min(1, dt * 4.5);
      unicornY += (goalY - unicornY) * Math.min(1, dt * 4.5);
      unicornTilt = -0.14 + Math.sin(elapsed * 6.5) * 0.08;
    } else {
      const rightLimit = getActiveMaxX(bounds);
      targetX = clamp(targetX, bounds.minX, rightLimit);
      targetY = clamp(targetY, bounds.minY, bounds.maxY);

      const dx = targetX - unicornX;
      const dy = targetY - unicornY;
      const springRate = 8.4;
      const maxSpeed = clamp(Math.max(width, height) * 0.95, 420, 740);
      let desiredVx = dx * springRate;
      let desiredVy = dy * springRate;
      const mag = Math.hypot(desiredVx, desiredVy);
      if (mag > maxSpeed) {
        desiredVx = (desiredVx / mag) * maxSpeed;
        desiredVy = (desiredVy / mag) * maxSpeed;
      }

      const blend = Math.min(1, dt * 12.5);
      unicornVx += (desiredVx - unicornVx) * blend;
      unicornVy += (desiredVy - unicornVy) * blend;

      unicornX = clamp(unicornX + unicornVx * dt, bounds.minX, rightLimit);
      unicornY = clamp(unicornY + unicornVy * dt, bounds.minY, bounds.maxY);

      const norm = mapSkyToNorm(unicornX, unicornY, bounds);
      unicornNx = norm.nx;
      unicornNy = norm.ny;

      // Expressive pitch tilt: nose tilts up when climbing (vy < 0), gentle dive when descending (vy > 0)
      const desiredTilt = clamp((unicornVy / 440) * 0.26, -0.28, 0.24);
      unicornTilt += (desiredTilt - unicornTilt) * Math.min(1, dt * 10);
    }

    // 3. Update silky pastel wind/stardust ribbon trail behind the unicorn
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].x -= worldSpeed * 0.85 * dt;
      trail[i].age += dt;
      if (trail[i].age > 0.62) {
        trail.splice(i, 1);
      }
    }

    trailSampleTimer -= dt;
    if (trailSampleTimer <= 0) {
      trailSampleTimer = 0.02;
      const tailX = unicornX - 38 * unicornScale;
      const tailY = unicornY + 4 * unicornScale + Math.sin(elapsed * 3.6) * 3;
      trail.unshift({ x: tailX, y: tailY, age: 0 });
      if (trail.length > 28) {
        trail.pop();
      }
    }

    sparkleTrailTimer -= dt;
    const sparkleInterval = phase === 'victory' ? 0.045 : 0.095;
    if (sparkleTrailTimer <= 0) {
      sparkleTrailTimer = sparkleInterval;
      particles.emitSparkles(
        unicornX - 34 * unicornScale,
        unicornY + 6 * unicornScale,
        phase === 'victory' ? 3 : 1,
        phase === 'victory' ? '#FFE066' : undefined,
      );
    }

    // 4. Update interactive fluffy bouncy clouds (harmless giggle + cloud puff!)
    for (const bc of bouncyClouds) {
      bc.x -= worldSpeed * bc.speedFactor * dt;
      if (bc.poofTimer > 0) {
        bc.poofTimer = Math.max(0, bc.poofTimer - dt);
      }
      if (bc.cooldown > 0) {
        bc.cooldown = Math.max(0, bc.cooldown - dt);
      }

      if (bc.x < -110) {
        bc.x = width + 90 + Math.random() * 180;
        bc.ny = 0.16 + Math.random() * 0.68;
      }

      bc.y =
        bounds.minY +
        bc.ny * (bounds.maxY - bounds.minY) +
        Math.sin(elapsed * 1.8 + bc.bobPhase) * 8;

      if (bc.cooldown <= 0 && phase !== 'victory') {
        const dist = Math.hypot(unicornX - bc.x, unicornY - bc.y);
        if (dist < 48 * bc.scale + 30 * unicornScale) {
          bc.poofTimer = 0.55;
          bc.cooldown = 1.8;
          particles.emitCloudPuff(bc.x, bc.y, 10);
          particles.emitSparkles(bc.x, bc.y - 8, 5, '#FFFFFF');
          if (giggleCooldown <= 0) {
            giggleCooldown = 2.2;
            ctx.sound.playGiggle();
          }
        }
      }
    }

    // 5. Update Sky Hoops & generous kid-friendly pass-through detection
    for (let i = hoops.length - 1; i >= 0; i--) {
      const h = hoops[i];
      const prevHoopX = h.x;
      h.x -= worldSpeed * dt;
      const baseY = computeHoopCenterY(h.ny, h.ry, bounds);
      h.y = baseY + Math.sin(elapsed * 1.9 + h.bobPhase) * 10;

      if (h.cleared) {
        h.clearAnim = Math.min(1, h.clearAnim + dt * 1.8);
      } else if (phase === 'hoops') {
        const verticalMargin = h.ry * 0.94 + 24 * unicornScale;
        const horizontalMargin = Math.max(h.rx + 26 * unicornScale, 46);
        const insideY = Math.abs(unicornY - h.y) <= verticalMargin;

        // Check both proximity and sweep crossing so fast drags never miss a hoop
        const nearCenter = Math.abs(unicornX - h.x) <= horizontalMargin;
        const crossedCenter =
          prevUnicornX <= prevHoopX + 12 && unicornX >= h.x - 18;

        if (insideY && (nearCenter || crossedCenter)) {
          clearHoop(h, bounds);
        }
      }

      if (h.x < -h.ry - 90) {
        hoops.splice(i, 1);
      }
    }

    // 100% Forgiving: always keep hoops coming until all 10 are cleared!
    ensureUpcomingHoops(bounds);

    // 6. Update Grand Giant Rainbow Finale Arch
    if (grandRainbow) {
      if (grandRainbow.enterProgress < 1) {
        grandRainbow.enterProgress = Math.min(1, grandRainbow.enterProgress + dt * 0.72);
        const easeOut = 1 - Math.pow(1 - grandRainbow.enterProgress, 3);
        const startX = width + grandRainbow.rx + 90;
        grandRainbow.x = startX + (grandRainbow.targetX - startX) * easeOut;
      } else {
        grandRainbow.x = grandRainbow.targetX + Math.sin(elapsed * 1.3) * 5;
      }

      if (grandRainbow.passGlow > 0 && phase === 'victory') {
        grandRainbow.passGlow = Math.max(0.45, grandRainbow.passGlow - dt * 0.25);
      }

      // Check pass-through into the giant glowing rainbow arch!
      if (phase === 'rainbow-approach' && grandRainbow.enterProgress >= 0.55) {
        const archLeft = grandRainbow.x - grandRainbow.rx * 0.55 - 16 * unicornScale;
        const archRight = grandRainbow.x + grandRainbow.rx * 0.95 + 24 * unicornScale;
        const archTop = grandRainbow.cy - grandRainbow.ry * 0.95 - 20 * unicornScale;
        const archBottom = grandRainbow.cy + grandRainbow.ry * 0.52 + 24 * unicornScale;

        if (
          unicornX >= archLeft &&
          unicornX <= archRight &&
          unicornY >= archTop &&
          unicornY <= archBottom
        ) {
          triggerVictorySequence();
        }
      }
    }

    // 7. Update expanding pastel rainbow shockwave rings
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      shockwaves[i].age += dt;
      if (shockwaves[i].age >= shockwaves[i].duration) {
        shockwaves.splice(i, 1);
      }
    }

    // 8. Update touch ripples & floating badges
    for (let i = touchGlows.length - 1; i >= 0; i--) {
      touchGlows[i].age += dt;
      if (touchGlows[i].age >= touchGlows[i].duration) {
        touchGlows.splice(i, 1);
      }
    }

    for (let i = floatingBadges.length - 1; i >= 0; i--) {
      const b = floatingBadges[i];
      b.life += dt;
      b.y += b.vy * dt;
      if (b.life >= b.maxLife) {
        floatingBadges.splice(i, 1);
      }
    }

    particles.update(dt);
  }

  // ==========================================================================
  // Storybook Canvas Rendering Helpers
  // ==========================================================================

  function drawGoldenSun(c: CanvasRenderingContext2D): void {
    // Align directly onto drawStorybookSky(..., 'sunrise') sun at (0.5w, 0.66h)
    const sunX = width * 0.5;
    const sunY = height * 0.66;
    const sunR = Math.min(width, height) * 0.12;

    c.save();
    c.translate(sunX, sunY);

    // Soft rotating pastel golden sunbeams radiating behind the sunrise sun
    c.save();
    c.rotate(elapsed * 0.12);
    const rayCount = 14;
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * Math.PI * 2;
      const rayLen = sunR * (2.65 + (i % 2) * 0.55);
      c.save();
      c.rotate(a);
      const rayGrad = c.createLinearGradient(sunR * 0.45, 0, rayLen, 0);
      rayGrad.addColorStop(0, 'rgba(255, 250, 212, 0.30)');
      rayGrad.addColorStop(1, 'rgba(255, 250, 212, 0)');
      c.fillStyle = rayGrad;
      c.beginPath();
      c.moveTo(sunR * 0.45, -sunR * 0.18);
      c.lineTo(rayLen, -sunR * 0.08);
      c.lineTo(rayLen, sunR * 0.08);
      c.lineTo(sunR * 0.45, sunR * 0.18);
      c.closePath();
      c.fill();
      c.restore();
    }
    c.restore();

    // Soft warm golden shimmer aligned exactly onto the sunrise sun disc
    const discGrad = c.createRadialGradient(-sunR * 0.14, -sunR * 0.14, sunR * 0.08, 0, 0, sunR * 0.78);
    discGrad.addColorStop(0, 'rgba(255, 253, 240, 0.92)');
    discGrad.addColorStop(0.65, 'rgba(255, 242, 178, 0.65)');
    discGrad.addColorStop(1, 'rgba(255, 224, 130, 0)');
    c.fillStyle = discGrad;
    c.beginPath();
    c.arc(0, 0, sunR * 0.78, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }

  function drawBouncyClouds(c: CanvasRenderingContext2D): void {
    for (const bc of bouncyClouds) {
      const squish =
        bc.poofTimer > 0 ? Math.sin((bc.poofTimer / 0.55) * Math.PI * 3) * 0.16 * (bc.poofTimer / 0.55) : 0;
      const sx = bc.scale * (1 + squish);
      const sy = bc.scale * (1 - squish * 0.7);

      c.save();
      c.translate(bc.x, bc.y);
      c.scale(sx, sy);

      // Soft pastel blush aura so kids notice these playful mid-sky clouds
      const glow = c.createRadialGradient(0, 0, 10, 0, 0, 56);
      glow.addColorStop(0, 'rgba(255, 232, 248, 0.55)');
      glow.addColorStop(1, 'rgba(255, 232, 248, 0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, 0, 56, 0, Math.PI * 2);
      c.fill();

      drawFluffyCloud(c, 0, 0, 1, 0.94);

      // Cute tiny smiling face on the bouncy cloud!
      c.fillStyle = '#6A4D7A';
      c.strokeStyle = '#6A4D7A';
      c.lineWidth = 2;
      c.lineCap = 'round';
      if (bc.poofTimer > 0) {
        // Giggling ^ ^ eyes
        c.beginPath();
        c.arc(-10, -2, 3.6, Math.PI * 1.1, Math.PI * 1.9);
        c.stroke();
        c.beginPath();
        c.arc(10, -2, 3.6, Math.PI * 1.1, Math.PI * 1.9);
        c.stroke();
      } else {
        c.beginPath();
        c.arc(-10, -3, 2.5, 0, Math.PI * 2);
        c.arc(10, -3, 2.5, 0, Math.PI * 2);
        c.fill();
      }
      // Rosy cheeks
      c.fillStyle = 'rgba(255, 140, 184, 0.45)';
      c.beginPath();
      c.ellipse(-17, 2, 4, 2.3, 0, 0, Math.PI * 2);
      c.ellipse(17, 2, 4, 2.3, 0, 0, Math.PI * 2);
      c.fill();
      // Sweet smile
      c.beginPath();
      c.arc(0, 0, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();

      c.restore();
    }
  }

  /**
   * 2-Pass Hoop Rendering — PASS 1 (Back Arc, drawn BEFORE the unicorn).
   * Right half (-PI/2 to +PI/2) sits behind the flying unicorn so the unicorn
   * emerges cleanly in front of the far rim as it flies through the center!
   */
  function drawHoopBack(
    c: CanvasRenderingContext2D,
    h: SkyHoop,
    isGuidedNext: boolean,
  ): void {
    const clearT = h.cleared ? h.clearAnim : 0;
    const scale = h.cleared ? 1 + clearT * 0.28 : 1 + Math.sin(elapsed * 3.2 + h.bobPhase) * 0.03;
    const alpha = h.cleared ? Math.max(0, 1 - clearT * 0.92) : 1;
    if (alpha <= 0.02) return;

    const ringThickness = clamp(h.ry * 0.21, 10, 15);

    c.save();
    c.translate(h.x, h.y);
    c.scale(scale, scale);
    c.globalAlpha = alpha;

    // Gentle golden guide pulse ring when child hasn't cleared a hoop in ~5s
    if (isGuidedNext && !h.cleared) {
      const pulse = (elapsed * 1.35) % 1;
      const guideAlpha = (1 - pulse) * 0.72;
      c.save();
      c.strokeStyle = `rgba(255, 224, 96, ${guideAlpha.toFixed(2)})`;
      c.lineWidth = 5;
      c.beginPath();
      c.ellipse(0, 0, h.rx * (1.22 + pulse * 0.5), h.ry * (1.12 + pulse * 0.35), 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Soft dreamy inner-to-outer hoop aura
    const auraR = h.ry * 1.48;
    const aura = c.createRadialGradient(0, 0, h.ry * 0.35, 0, 0, auraR);
    aura.addColorStop(0, h.cleared ? 'rgba(255, 232, 118, 0.38)' : 'rgba(255, 255, 255, 0.14)');
    aura.addColorStop(0.65, h.cleared ? 'rgba(255, 214, 96, 0.45)' : h.palette.glow);
    aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = aura;
    c.beginPath();
    c.ellipse(0, 0, h.rx * 1.9, auraR, 0, 0, Math.PI * 2);
    c.fill();

    // Back arc (-PI/2 -> +PI/2) — slightly deeper tone for instant 3D depth
    const startA = -Math.PI / 2;
    const endA = Math.PI / 2;

    c.lineCap = 'round';
    // Storybook outline
    c.beginPath();
    c.ellipse(0, 0, h.rx, h.ry, 0, startA, endA);
    c.lineWidth = ringThickness + 5;
    c.strokeStyle = '#5A3D66';
    c.stroke();

    // Base pastel / radiant gold ring fill
    c.beginPath();
    c.ellipse(0, 0, h.rx, h.ry, 0, startA, endA);
    c.lineWidth = ringThickness;
    c.strokeStyle = h.cleared ? '#FFD95A' : h.palette.dark;
    c.stroke();

    // Soft inner pastel glow stripe on back rim
    c.beginPath();
    c.ellipse(0, 0, h.rx, h.ry, 0, startA, endA);
    c.lineWidth = ringThickness * 0.56;
    c.strokeStyle = h.cleared ? '#FFF6B8' : h.palette.main;
    c.stroke();

    // Back-side orbiting twinkling sparkles
    for (let s = 0; s < 5; s++) {
      const angle = elapsed * 2.1 + h.sparkleOffset + (s / 5) * Math.PI * 2;
      if (Math.cos(angle) < 0) continue; // Front-side sparkles drawn in pass 2
      const sx = Math.cos(angle) * (h.rx + 4);
      const sy = Math.sin(angle) * (h.ry + 4);
      const twinkle = 0.6 + 0.4 * Math.sin(elapsed * 6 + s * 1.7);
      drawFourPointSparkle(
        c,
        sx,
        sy,
        (4.5 + twinkle * 3.5) * (h.cleared ? 1.3 : 1),
        h.cleared ? '#FFF8B8' : '#FFFFFF',
        elapsed + s,
      );
    }

    c.restore();
  }

  /**
   * 2-Pass Hoop Rendering — PASS 2 (Front Arc, drawn AFTER the unicorn).
   * Left half (+PI/2 to 1.5*PI) overlaps the unicorn's body so it visibly flies
   * RIGHT THROUGH the middle of each hoop!
   */
  function drawHoopFront(
    c: CanvasRenderingContext2D,
    h: SkyHoop,
    isGuidedNext: boolean,
  ): void {
    const clearT = h.cleared ? h.clearAnim : 0;
    const scale = h.cleared ? 1 + clearT * 0.28 : 1 + Math.sin(elapsed * 3.2 + h.bobPhase) * 0.03;
    const alpha = h.cleared ? Math.max(0, 1 - clearT * 0.92) : 1;
    if (alpha <= 0.02) return;

    const ringThickness = clamp(h.ry * 0.21, 10, 15);
    const startA = Math.PI / 2;
    const endA = Math.PI * 1.5;

    c.save();
    c.translate(h.x, h.y);
    c.scale(scale, scale);
    c.globalAlpha = alpha;
    c.lineCap = 'round';

    // Storybook outline
    c.beginPath();
    c.ellipse(0, 0, h.rx, h.ry, 0, startA, endA);
    c.lineWidth = ringThickness + 5;
    c.strokeStyle = '#5A3D66';
    c.stroke();

    // Radiant front rim color
    const rimGrad = c.createLinearGradient(0, -h.ry, 0, h.ry);
    if (h.cleared) {
      rimGrad.addColorStop(0, '#FFF8C4');
      rimGrad.addColorStop(0.5, '#FFD95A');
      rimGrad.addColorStop(1, '#FF9EC8');
    } else {
      rimGrad.addColorStop(0, h.palette.light);
      rimGrad.addColorStop(0.5, h.palette.main);
      rimGrad.addColorStop(1, h.palette.dark);
    }
    c.beginPath();
    c.ellipse(0, 0, h.rx, h.ry, 0, startA, endA);
    c.lineWidth = ringThickness;
    c.strokeStyle = rimGrad;
    c.stroke();

    // Glossy sunlit highlight crescent along front edge
    c.beginPath();
    c.ellipse(0, 0, h.rx, h.ry, 0, Math.PI * 0.72, Math.PI * 1.38);
    c.lineWidth = ringThickness * 0.34;
    c.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    c.stroke();

    // Front-side orbiting twinkling sparkles
    for (let s = 0; s < 5; s++) {
      const angle = elapsed * 2.1 + h.sparkleOffset + (s / 5) * Math.PI * 2;
      if (Math.cos(angle) >= 0) continue; // Back-side sparkles already drawn in pass 1
      const sx = Math.cos(angle) * (h.rx + 5);
      const sy = Math.sin(angle) * (h.ry + 5);
      const twinkle = 0.6 + 0.4 * Math.sin(elapsed * 6 + s * 1.7);
      drawFourPointSparkle(
        c,
        sx,
        sy,
        (5 + twinkle * 3.8) * (h.cleared ? 1.35 : 1),
        h.cleared ? '#FFE066' : '#FFFDF2',
        -elapsed + s,
      );
    }

    // Gentle golden directional arrow when child hasn't cleared a hoop in ~5s
    if (isGuidedNext && !h.cleared) {
      const bobX = -h.rx - 28 + Math.sin(elapsed * 5.2) * 8;
      c.save();
      c.translate(bobX, 0);
      c.fillStyle = '#FFE066';
      c.strokeStyle = '#5A3D66';
      c.lineWidth = 2.6;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(14, 0);
      c.lineTo(-4, -12);
      c.lineTo(-1, -4);
      c.lineTo(-14, -4);
      c.lineTo(-14, 4);
      c.lineTo(-1, 4);
      c.lineTo(-4, 12);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }

    c.restore();
  }

  /**
   * 2-Pass Giant Rainbow Finale — PASS 1 (Back Arch + Golden Sunbeams + Right Cloud Base).
   * Drawn BEFORE the unicorn so the unicorn visibly soars RIGHT THROUGH the giant rainbow!
   */
  function drawGrandRainbowBack(c: CanvasRenderingContext2D, rb: GrandRainbow): void {
    const bandCount = RAINBOW_BANDS.length;
    const bandW = rb.bandThickness / bandCount;
    const footAngle = 0.16 * Math.PI;
    const startA = -Math.PI / 2;
    const endA = footAngle;

    c.save();
    c.translate(rb.x, rb.cy);

    // 1. Radiant rotating golden sunbeams behind the Giant Rainbow!
    c.save();
    c.translate(0, -rb.ry * 0.2);
    c.rotate(elapsed * 0.22);
    const beamCount = 16;
    const beamOuter = rb.ry * (1.85 + rb.passGlow * 0.45);
    for (let i = 0; i < beamCount; i++) {
      const a = (i / beamCount) * Math.PI * 2;
      c.save();
      c.rotate(a);
      const beamGrad = c.createLinearGradient(0, 0, beamOuter, 0);
      beamGrad.addColorStop(0, `rgba(255, 244, 180, ${(0.34 + rb.passGlow * 0.24).toFixed(2)})`);
      beamGrad.addColorStop(1, 'rgba(255, 244, 180, 0)');
      c.fillStyle = beamGrad;
      c.beginPath();
      c.moveTo(0, -10);
      c.lineTo(beamOuter, -28);
      c.lineTo(beamOuter, 28);
      c.lineTo(0, 10);
      c.closePath();
      c.fill();
      c.restore();
    }
    c.restore();

    // 2. Luminous outer dreamy glow behind the arch
    const glowR = rb.ry * 1.55;
    const glow = c.createRadialGradient(0, -rb.ry * 0.18, rb.ry * 0.2, 0, -rb.ry * 0.18, glowR);
    glow.addColorStop(0, `rgba(255, 250, 214, ${(0.42 + rb.passGlow * 0.35).toFixed(2)})`);
    glow.addColorStop(0.55, 'rgba(255, 200, 238, 0.22)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, -rb.ry * 0.18, glowR, 0, Math.PI * 2);
    c.fill();

    // 3. Far/right half of the 6 concentric rainbow bands (-PI/2 -> +0.16*PI)
    c.lineCap = 'butt';
    const halfThick = rb.bandThickness * 0.5;
    // Soft outer white halo outline on back arc
    c.beginPath();
    c.ellipse(0, 0, rb.rx, rb.ry, 0, startA, endA);
    c.lineWidth = rb.bandThickness + 12;
    c.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    c.stroke();

    for (let i = 0; i < bandCount; i++) {
      const offset = halfThick - bandW * 0.5 - i * bandW;
      const bandRx = Math.max(8, rb.rx + offset * 0.72);
      const bandRy = Math.max(8, rb.ry + offset);
      c.beginPath();
      c.ellipse(0, 0, bandRx, bandRy, 0, startA, endA);
      c.lineWidth = bandW + 1.2;
      c.strokeStyle = RAINBOW_BANDS[i];
      c.stroke();
    }

    // 4. Soft fluffy cloud pillow base at the far-right rainbow foot
    const rightFootX = Math.cos(footAngle) * rb.rx;
    const rightFootY = Math.sin(footAngle) * rb.ry + 6;
    const cloudScale = clamp(rb.ry / 145, 0.78, 1.25);
    drawFluffyCloud(c, rightFootX, rightFootY, cloudScale, 0.96);

    // 5. Inviting golden shimmer pulse in the doorway before the unicorn flies through
    if (!rb.passed) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
      const invite = c.createRadialGradient(0, -rb.ry * 0.1, 4, 0, -rb.ry * 0.1, rb.rx * 0.85);
      invite.addColorStop(0, `rgba(255, 252, 210, ${(0.35 + pulse * 0.25).toFixed(2)})`);
      invite.addColorStop(1, 'rgba(255, 252, 210, 0)');
      c.fillStyle = invite;
      c.beginPath();
      c.ellipse(0, -rb.ry * 0.1, rb.rx * 0.85, rb.ry * 0.72, 0, 0, Math.PI * 2);
      c.fill();
    }

    c.restore();
  }

  /**
   * 2-Pass Giant Rainbow Finale — PASS 2 (Front Arch + Prismatic Curtain + Left Cloud Base).
   * Drawn AFTER the unicorn so the unicorn dramatically threads RIGHT THROUGH the rainbow!
   */
  function drawGrandRainbowFront(c: CanvasRenderingContext2D, rb: GrandRainbow): void {
    const bandCount = RAINBOW_BANDS.length;
    const bandW = rb.bandThickness / bandCount;
    const footAngle = 0.16 * Math.PI;
    const startA = Math.PI - footAngle;
    const endA = Math.PI * 1.5;

    c.save();
    c.translate(rb.x, rb.cy);
    c.lineCap = 'butt';

    // 1. Soft sunlit white outer sheen along front rainbow arch
    c.beginPath();
    c.ellipse(0, 0, rb.rx, rb.ry, 0, startA, endA);
    c.lineWidth = rb.bandThickness + 14;
    c.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    c.stroke();

    // 2. Near/left half of the 6 radiant rainbow bands (PI - 0.16*PI -> 1.5*PI)
    const halfThick = rb.bandThickness * 0.5;
    for (let i = 0; i < bandCount; i++) {
      const offset = halfThick - bandW * 0.5 - i * bandW;
      const bandRx = Math.max(8, rb.rx + offset * 0.72);
      const bandRy = Math.max(8, rb.ry + offset);
      c.beginPath();
      c.ellipse(0, 0, bandRx, bandRy, 0, startA, endA);
      c.lineWidth = bandW + 1.2;
      c.strokeStyle = RAINBOW_BANDS[i];
      c.stroke();
    }

    // 3. Glossy prismatic shimmer wave running along the front arch
    const shimmerPhase = (elapsed * 0.85) % 1;
    const shimA = startA + shimmerPhase * (endA - startA);
    const shimX = Math.cos(shimA) * rb.rx;
    const shimY = Math.sin(shimA) * rb.ry;
    const shimGrad = c.createRadialGradient(shimX, shimY, 2, shimX, shimY, rb.bandThickness * 0.9);
    shimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
    shimGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = shimGrad;
    c.beginPath();
    c.arc(shimX, shimY, rb.bandThickness * 0.9, 0, Math.PI * 2);
    c.fill();

    // 4. Soft fluffy cloud pillow base at the near-left rainbow foot
    const leftFootX = Math.cos(startA) * rb.rx;
    const leftFootY = Math.sin(startA) * rb.ry + 6;
    const cloudScale = clamp(rb.ry / 140, 0.82, 1.3);
    drawFluffyCloud(c, leftFootX, leftFootY, cloudScale, 0.98);

    // 5. Shimmering twinkling stars crowning the giant rainbow!
    for (let s = 0; s < 8; s++) {
      const frac = s / 7;
      const angle = startA + frac * (endA - startA + 0.5 * Math.PI);
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 5.2 + s * 1.3);
      const sx = Math.cos(angle) * (rb.rx + halfThick * 0.85);
      const sy = Math.sin(angle) * (rb.ry + halfThick * 0.85);
      drawFourPointSparkle(
        c,
        sx,
        sy,
        (6 + twinkle * 6) * (rb.passed ? 1.3 : 1),
        s % 2 === 0 ? '#FFFDF0' : '#FFE066',
        elapsed * 0.9 + s,
      );
    }

    // 6. Gentle pulsing golden arrow pointing into the giant rainbow!
    if (!rb.passed && rb.enterProgress > 0.65) {
      const bobX = -rb.rx - 44 + Math.sin(elapsed * 5.5) * 10;
      const arrowY = -rb.ry * 0.12;
      c.save();
      c.translate(bobX, arrowY);
      c.fillStyle = '#FFE066';
      c.strokeStyle = '#5A3D66';
      c.lineWidth = 3;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(18, 0);
      c.lineTo(-4, -15);
      c.lineTo(-1, -5);
      c.lineTo(-18, -5);
      c.lineTo(-18, 5);
      c.lineTo(-1, 5);
      c.lineTo(-4, 15);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }

    c.restore();
  }

  /**
   * Subtle shimmering magical stardust aura wings drawn when the player's
   * customized unicorn has `wingStyle === 'none'` so every unicorn feels
   * magical flying in the sky!
   */
  function drawMagicAuraWings(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    tilt: number,
  ): void {
    const flap = Math.sin(elapsed * 11.5) * 0.36;
    const shimmer = 0.6 + 0.4 * Math.sin(elapsed * 6.0);

    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(scale, scale);

    // Draw both a far translucent aura wing and a slightly brighter near aura wing
    for (const isFar of [true, false]) {
      c.save();
      const rootX = isFar ? 4 : -4;
      const rootY = isFar ? -8 : -4;
      c.translate(rootX, rootY);
      c.rotate((isFar ? -0.22 : -0.05) + flap * (isFar ? 0.75 : 1));
      if (isFar) c.scale(0.84, 0.84);

      const wingGrad = c.createLinearGradient(0, 0, -40, -38);
      wingGrad.addColorStop(0, `rgba(255, 253, 240, ${(isFar ? 0.42 : 0.62).toFixed(2)})`);
      wingGrad.addColorStop(0.45, `rgba(255, 206, 240, ${(isFar ? 0.34 : 0.52).toFixed(2)})`);
      wingGrad.addColorStop(0.8, `rgba(182, 236, 255, ${(isFar ? 0.32 : 0.48).toFixed(2)})`);
      wingGrad.addColorStop(1, `rgba(218, 196, 255, ${(isFar ? 0.25 : 0.42).toFixed(2)})`);

      // Upper graceful stardust wing plume
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-12, -10, -44, -18, -42, -36);
      c.bezierCurveTo(-36, -48, -12, -36, -3, -14);
      c.closePath();
      c.fillStyle = wingGrad;
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = `rgba(255, 255, 255, ${(0.55 + shimmer * 0.3).toFixed(2)})`;
      c.stroke();

      // Lower dainty stardust plume
      c.beginPath();
      c.moveTo(0, 2);
      c.bezierCurveTo(-10, 12, -30, 10, -28, -2);
      c.bezierCurveTo(-24, -10, -10, -4, 0, 0);
      c.closePath();
      c.fillStyle = wingGrad;
      c.fill();

      if (!isFar) {
        drawFourPointSparkle(c, -28, -28, 3.2 + shimmer * 2.2, '#FFFDF0', elapsed * 1.4);
        drawFourPointSparkle(c, -18, -16, 2.2 + shimmer * 1.5, '#FFE47A', -elapsed);
      }

      c.restore();
    }

    c.restore();
  }

  function drawRainbowRibbonTrail(c: CanvasRenderingContext2D): void {
    if (trail.length < 2) return;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    const victoryBoost = phase === 'victory' ? 1.55 : 1;
    const bandSpacing = 4.6 * unicornScale * victoryBoost;
    const halfBands = (RIBBON_COLORS.length - 1) / 2;

    for (let b = 0; b < RIBBON_COLORS.length; b++) {
      const yOffset = (b - halfBands) * bandSpacing;
      for (let i = 0; i < trail.length - 1; i++) {
        const p0 = trail[i];
        const p1 = trail[i + 1];
        const life = 1 - i / (trail.length - 1);
        c.strokeStyle = RIBBON_COLORS[b];
        c.globalAlpha = life * (phase === 'victory' ? 0.92 : 0.72);
        c.lineWidth = Math.max(1.4, 5.4 * unicornScale * victoryBoost * life);
        c.beginPath();
        c.moveTo(p0.x, p0.y + yOffset);
        c.lineTo(p1.x, p1.y + yOffset);
        c.stroke();
      }
    }
    c.restore();
  }

  function drawShockwaves(c: CanvasRenderingContext2D): void {
    for (const sw of shockwaves) {
      const t = clamp(sw.age / sw.duration, 0, 1);
      const easeOut = 1 - Math.pow(1 - t, 2.4);
      const radius = 26 + easeOut * sw.maxRadius;
      const alpha = (1 - t) * 0.82;

      c.save();
      c.globalAlpha = alpha;
      const bandW = clamp(24 * (1 - t * 0.55), 5, 24);
      for (let i = 0; i < RAINBOW_BANDS.length; i++) {
        const r = radius - i * (bandW * 0.34);
        if (r <= 4) continue;
        c.beginPath();
        c.arc(sw.x, sw.y, r, 0, Math.PI * 2);
        c.lineWidth = bandW * 0.42;
        c.strokeStyle = RAINBOW_BANDS[i];
        c.stroke();
      }
      c.restore();
    }
  }

  function drawFirstDragHint(c: CanvasRenderingContext2D, bounds: SkyBounds): void {
    if (hasTouchedOnce || phase !== 'hoops' || elapsed < 0.4 || elapsed > 5.5) return;

    const fade =
      elapsed < 0.85
        ? (elapsed - 0.4) / 0.45
        : elapsed > 4.8
          ? (5.5 - elapsed) / 0.7
          : 1;
    const hintCx = unicornX + 18 * unicornScale;
    const hintCy = unicornY + 46 * unicornScale;
    const waveY = Math.sin(elapsed * 2.8) * 38;
    const fy = clamp(hintCy + waveY, bounds.minY + 30, bounds.maxY - 26);

    c.save();
    c.globalAlpha = clamp(fade, 0, 1) * 0.92;

    // Gentle vertical dashed drag track
    c.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    c.lineWidth = 4;
    c.setLineDash([7, 7]);
    c.beginPath();
    c.moveTo(hintCx, clamp(hintCy - 42, bounds.minY + 24, bounds.maxY - 24));
    c.lineTo(hintCx, clamp(hintCy + 42, bounds.minY + 24, bounds.maxY - 24));
    c.stroke();
    c.setLineDash([]);

    // Soft fingertip badge
    c.fillStyle = 'rgba(255, 253, 249, 0.92)';
    c.strokeStyle = '#FF85C0';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(hintCx, fy, 22, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.font = '22px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('👆', hintCx, fy + 1);
    c.restore();
  }

  function render(): void {
    if (!canvasCtx || width <= 0 || height <= 0) return;
    const c = canvasCtx;
    const bounds = computeBounds();

    c.save();
    c.scale(dpr, dpr);

    // 1. Bright pastel storybook sunrise sky
    drawStorybookSky(c, width, height, 'sunrise', elapsed);

    // 2. Soft rotating golden sunbeams aligned with the sunrise sun
    drawGoldenSun(c);

    // 3. Background parallax fluffy clouds
    for (const cl of parallaxClouds) {
      if (cl.layer !== 'back') continue;
      const cy = height * cl.yRatio + Math.sin(elapsed * 1.1 + cl.bobPhase) * 6;
      drawFluffyCloud(c, cl.x, cy, cl.scale * clamp(unicornScale * 1.12, 0.68, 1.15), cl.opacity);
    }

    // 4. Distant low pastel rolling hills along the very bottom edge (high-in-the-sky feel!)
    drawRollingHills(
      c,
      width,
      height,
      bounds.hillsBaseY,
      ['#D6E6FF', '#C2EBD5', '#A3E1BE'],
      scrollDistance * 0.24,
    );

    // 5. Playful mid-sky bouncy clouds
    drawBouncyClouds(c);

    // 6. Determine which upcoming hoop gets the gentle ~5s visual guide
    let guidedHoopId = -1;
    if (phase === 'hoops' && timeSinceLastClear >= 4.8) {
      let bestDist = Infinity;
      for (const h of hoops) {
        if (h.cleared) continue;
        if (h.x >= unicornX - 40 && h.x < bestDist) {
          bestDist = h.x;
          guidedHoopId = h.id;
        }
      }
    }

    // 7. PASS 1 (BACK): Draw back arc of every Sky Hoop BEFORE unicorn
    for (const h of hoops) {
      drawHoopBack(c, h, h.id === guidedHoopId);
    }

    // 8. PASS 1 (BACK): Draw back half of Grand Giant Rainbow Arch BEFORE unicorn
    if (grandRainbow) {
      drawGrandRainbowBack(c, grandRainbow);
    }

    // 9. Touch ripples & glowing fingertip sparkle halo while dragging
    for (const tg of touchGlows) {
      const t = tg.age / tg.duration;
      c.save();
      c.strokeStyle = `rgba(255, 240, 170, ${(1 - t) * 0.85})`;
      c.lineWidth = 3.2 * (1 - t * 0.35);
      c.beginPath();
      c.arc(tg.x, tg.y, 12 + t * 34, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    if (isPointerDown && phase !== 'victory') {
      c.save();
      const pulse = 20 + Math.sin(elapsed * 9) * 3.5;
      const halo = c.createRadialGradient(
        pointerScreenX,
        pointerScreenY,
        2,
        pointerScreenX,
        pointerScreenY,
        pulse * 1.45,
      );
      halo.addColorStop(0, 'rgba(255, 248, 198, 0.72)');
      halo.addColorStop(0.55, 'rgba(255, 194, 232, 0.32)');
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      c.fillStyle = halo;
      c.beginPath();
      c.arc(pointerScreenX, pointerScreenY, pulse * 1.45, 0, Math.PI * 2);
      c.fill();

      drawFourPointSparkle(
        c,
        pointerScreenX,
        pointerScreenY,
        7 + Math.sin(elapsed * 10) * 2,
        '#FFFDF2',
        elapsed * 2.2,
      );
      c.restore();
    }

    // 10. Silky multi-color pastel wind/stardust ribbon behind the unicorn
    drawRainbowRibbonTrail(c);

    // 11. Customized Flying Unicorn (+ magical stardust aura wings if wingStyle === 'none')
    const unicornCfg: UnicornConfig = ctx.getUnicorn();
    const hoverBob = Math.sin(elapsed * 3.8) * 5;
    const anim: UnicornAnim = happyTimer > 0 || phase === 'victory' ? 'happy' : 'jump';

    if (unicornCfg.wingStyle === 'none') {
      drawMagicAuraWings(c, unicornX, unicornY + hoverBob, unicornScale, unicornTilt);
    }

    const pose: UnicornPose = {
      x: unicornX,
      y: unicornY,
      scale: unicornScale,
      facing: 1,
      anim,
      time: elapsed,
      tilt: unicornTilt,
      bounceOffset: hoverBob,
    };
    drawUnicorn(c, unicornCfg, pose);

    // 12. PASS 2 (FRONT): Draw front arc of every Sky Hoop AFTER unicorn!
    for (const h of hoops) {
      drawHoopFront(c, h, h.id === guidedHoopId);
    }

    // 13. PASS 2 (FRONT): Draw front half of Grand Giant Rainbow Arch AFTER unicorn!
    if (grandRainbow) {
      drawGrandRainbowFront(c, grandRainbow);
    }

    // 14. Foreground passing soft clouds near bottom edge for rich depth parallax
    for (const cl of parallaxClouds) {
      if (cl.layer !== 'front') continue;
      const cy = height * cl.yRatio + Math.sin(elapsed * 1.3 + cl.bobPhase) * 5;
      drawFluffyCloud(c, cl.x, cy, cl.scale * clamp(unicornScale * 1.15, 0.72, 1.2), cl.opacity);
    }

    // 15. Expanding pastel rainbow shockwave rings (during Giant Rainbow victory!)
    drawShockwaves(c);

    // 16. Floating crisp '+1 ✨' badges & finale shimmer banners
    for (const b of floatingBadges) {
      const t = clamp(b.life / b.maxLife, 0, 1);
      const alpha = t < 0.18 ? t / 0.18 : clamp(1 - (t - 0.35) / 0.65, 0, 1);
      const pop = 0.85 + 0.3 * Math.sin(Math.min(1, t * 2.6) * Math.PI * 0.5);
      const fontSize = Math.round(clamp(26 * unicornScale, 20, 32));

      c.save();
      c.globalAlpha = alpha;
      c.translate(b.x, b.y);
      c.scale(pop, pop);

      // Soft cream pill shimmer behind '+1 ✨'
      c.fillStyle = 'rgba(255, 253, 249, 0.88)';
      c.strokeStyle = '#FFD95A';
      c.lineWidth = 2.6;
      drawPillRect(c, -42, -19, 84, 38, 19);
      c.fill();
      c.stroke();

      c.font = `700 ${fontSize}px 'Fredoka', ui-rounded, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = b.color;
      c.fillText(b.text, 0, 1);
      c.restore();
    }

    // 17. Gentle first-touch drag hint before the child touches the sky
    drawFirstDragHint(c, bounds);

    // 18. Sparkles, hearts, confetti & cloud puffs
    particles.draw(c);

    c.restore();
  }

  // ==========================================================================
  // Resize & Animation Frame Loop
  // ==========================================================================

  function resizeCanvas(): void {
    if (!root || !canvas) return;
    const prevWidth = width;
    const rect = root.getBoundingClientRect();
    width = Math.max(320, Math.round(rect.width || window.innerWidth));
    height = Math.max(320, Math.round(rect.height || window.innerHeight));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    updateResponsiveLayout(prevWidth);
  }

  function tick(timestamp: number): void {
    if (!mounted) return;
    const dt = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 0.016;
    lastTimestamp = timestamp;

    update(dt);
    render();

    rafId = window.requestAnimationFrame(tick);
  }

  // ==========================================================================
  // DOM Assembly & Lifecycle
  // ==========================================================================

  function buildDom(): HTMLDivElement {
    const screen = document.createElement('div');
    screen.className = 'game-screen sky-hoops-screen';

    const styleEl = document.createElement('style');
    styleEl.textContent = SCOPED_CSS;
    screen.appendChild(styleEl);

    const gameCanvas = document.createElement('canvas');
    gameCanvas.className = 'game-canvas skh-canvas';
    screen.appendChild(gameCanvas);

    // Non-reader Top HUD with guaranteed top-right clearance for .global-audio-hud
    const hud = document.createElement('header');
    hud.className = 'game-hud skh-hud';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'hud-back-btn skh-back-btn';
    backBtn.setAttribute('aria-label', 'Back to Map');
    backBtn.textContent = '🗺️';
    backBtn.addEventListener('click', handleBackClick);
    hud.appendChild(backBtn);
    backBtnEl = backBtn;

    const progressWrap = document.createElement('div');
    progressWrap.className = 'skh-progress-wrap';

    const progressPill = document.createElement('div');
    progressPill.className = 'hud-progress hud-pill skh-progress-pill';
    progressPillEl = progressPill;

    const iconsGrid = document.createElement('div');
    iconsGrid.className = 'skh-hoop-icons';
    iconsGrid.setAttribute('aria-hidden', 'true');

    hoopSlots = [];
    for (let i = 0; i < targetCount; i++) {
      const slot = document.createElement('span');
      slot.className = 'skh-hoop-slot';
      slot.style.setProperty('--hoop-color', HUD_HOOP_COLORS[i % HUD_HOOP_COLORS.length]);
      slot.dataset.cleared = 'false';
      hoopSlots.push(slot);
      iconsGrid.appendChild(slot);
    }

    const badge = document.createElement('span');
    badge.className = 'skh-count-badge';
    badge.textContent = `0 / ${targetCount}`;
    countBadgeEl = badge;

    progressPill.appendChild(iconsGrid);
    progressPill.appendChild(badge);
    progressWrap.appendChild(progressPill);
    hud.appendChild(progressWrap);
    screen.appendChild(hud);

    canvas = gameCanvas;
    canvasCtx = gameCanvas.getContext('2d');
    return screen;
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

      if (backBtnEl) {
        backBtnEl.removeEventListener('click', handleBackClick);
        backBtnEl = null;
      }

      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('orientationchange', handleWindowResize);

      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }

      particles.clear();
      hoops = [];
      grandRainbow = null;
      shockwaves = [];
      trail = [];
      touchGlows = [];
      floatingBadges = [];

      if (root && root.parentElement) {
        root.parentElement.removeChild(root);
      }

      root = null;
      canvas = null;
      canvasCtx = null;
      progressPillEl = null;
      countBadgeEl = null;
      hoopSlots = [];
    },
  };
}
