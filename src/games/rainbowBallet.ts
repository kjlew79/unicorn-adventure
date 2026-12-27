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
  drawStorybookSky,
} from '../graphics/particles';

// ============================================================================
// Constants & Storybook Ballet Palette
// ============================================================================

const CHALLENGE_ID = 'rainbow-ballet' as const;

/** Cozy, 5-year-old-friendly musical tempo (~1.65s between beats). */
const BEAT_INTERVAL = 1.65;
/** How long each ballet note orb glides gracefully down its lane to the target ring. */
const NOTE_TRAVEL_TIME = 2.35;
/** Generous, forgiving hit window (~840ms total: 450ms early + 390ms late). */
const HIT_EARLY_WINDOW = 0.45;
const HIT_LATE_WINDOW = 0.39;
/** Delay before first beat arrives so the child sees the first orb glide in calmly. */
const FIRST_BEAT_TIME = 2.25;
/** Triumphant rainbow gallop finale duration before celebration modal opens. */
const FINALE_HOP_DURATION = 0.44;
const FINALE_GALLOP_DURATION = 2.02;
const FINALE_PRANCE_DURATION = 0.44;
const FINALE_TOTAL_DURATION =
  FINALE_HOP_DURATION + FINALE_GALLOP_DURATION + FINALE_PRANCE_DURATION; // 2.90s

type BalletMoveId = 'twirl' | 'leap' | 'bow';
type GamePhase = 'playing' | 'finale' | 'celebrating';

interface BalletLaneSpec {
  readonly index: 0 | 1 | 2;
  readonly id: BalletMoveId;
  readonly label: string;
  readonly emoji: string;
  readonly main: string;
  readonly light: string;
  readonly dark: string;
  readonly glow: string;
  readonly ribbonTop: string;
  readonly ribbonBottom: string;
}

const BALLET_LANES: readonly BalletLaneSpec[] = [
  {
    index: 0,
    id: 'twirl',
    label: 'Twirl',
    emoji: '🌀',
    main: '#FF6B9D',
    light: '#FFD1E4',
    dark: '#D44278',
    glow: 'rgba(255, 107, 157, 0.52)',
    ribbonTop: 'rgba(255, 134, 180, 0.08)',
    ribbonBottom: 'rgba(255, 107, 157, 0.32)',
  },
  {
    index: 1,
    id: 'leap',
    label: 'Leap',
    emoji: '✨',
    main: '#FFB703',
    light: '#FFF1B8',
    dark: '#D98600',
    glow: 'rgba(255, 183, 3, 0.54)',
    ribbonTop: 'rgba(255, 214, 102, 0.08)',
    ribbonBottom: 'rgba(255, 183, 3, 0.34)',
  },
  {
    index: 2,
    id: 'bow',
    label: 'Bow',
    emoji: '🎀',
    main: '#9B5DE5',
    light: '#E6D4FF',
    dark: '#6D35B8',
    glow: 'rgba(155, 93, 229, 0.52)',
    ribbonTop: 'rgba(181, 134, 255, 0.08)',
    ribbonBottom: 'rgba(155, 93, 229, 0.32)',
  },
] as const;

const RAINBOW_BANDS = [
  '#FF6B9D',
  '#FFA35C',
  '#FFE066',
  '#6CE08A',
  '#63C5FF',
  '#B388FF',
] as const;

const HUD_GEM_COLORS = [
  '#FF6B9D',
  '#FF8490',
  '#FFA35C',
  '#FFC35E',
  '#FFE066',
  '#B5E56E',
  '#6CE08A',
  '#56DCBA',
  '#63C5FF',
  '#7FA9FF',
  '#A58CFF',
  '#C77DFF',
] as const;

/** Friendly, musical, easy-to-follow single-note choreography phrases. */
const CHOREOGRAPHY_PATTERN: readonly (0 | 1 | 2)[] = [
  0, 1, 2, 0,
  2, 1, 0, 1,
  2, 1, 0, 2,
  1, 0, 2, 1,
  0, 2, 1, 2,
];

const BRAVO_WORDS = ['✨', 'Bravo!', '🌟', '🩰', 'Yay!', '💖'] as const;

// ============================================================================
// Internal Types
// ============================================================================

interface RhythmNote {
  readonly id: number;
  readonly lane: 0 | 1 | 2;
  readonly beatTime: number;
  state: 'falling' | 'hit' | 'faded';
  hitAnim: number;
  fadeAnim: number;
  cuePlayed: boolean;
}

interface DriftingCloud {
  x: number;
  yRatio: number;
  scale: number;
  speed: number;
  opacity: number;
  bobPhase: number;
}

interface FloatingNote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  symbol: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  swayPhase: number;
}

interface FloatingBadge {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface RingBurst {
  x: number;
  y: number;
  color: string;
  age: number;
  duration: number;
  maxRadius: number;
}

interface RainbowTrailPoint {
  x: number;
  y: number;
  age: number;
}

interface BalletChoreography {
  move: BalletMoveId;
  elapsed: number;
  duration: number;
  isFullHit: boolean;
}

interface StageLayout {
  isCompactLandscape: boolean;
  isTablet: boolean;
  topHudBottom: number;
  dockTopY: number;
  stageFloorY: number;
  stageCenterX: number;
  unicornStandY: number;
  unicornScale: number;
  archCx: number;
  archCy: number;
  archRx: number;
  archRy: number;
  archThickness: number;
  curtainWidth: number;
  laneTopY: number;
  hitLineY: number;
  ringRadius: number;
  laneXs: [number, number, number];
  laneWidth: number;
}

// ============================================================================
// Pure Helpers
// ============================================================================

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

function easeInOutSine(t: number): number {
  const u = clamp(t, 0, 1);
  return -(Math.cos(Math.PI * u) - 1) * 0.5;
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
.rainbow-ballet-screen {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  font-family: 'Fredoka', ui-rounded, 'Nunito', system-ui, -apple-system, sans-serif;
  background: linear-gradient(180deg, #c6d8ff 0%, #f9d1ec 50%, #fff4db 100%);
}

.rainbow-ballet-screen .rb-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

/* Top HUD with guaranteed top-right clearance for .global-audio-hud */
.rainbow-ballet-screen .rb-hud {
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

.rainbow-ballet-screen .rb-back-btn {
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

.rainbow-ballet-screen .rb-back-btn:active {
  transform: scale(0.91);
  box-shadow: 0 2px 8px rgba(90, 61, 102, 0.22);
}

.rainbow-ballet-screen .rb-progress-wrap {
  flex: 1 1 auto;
  display: flex;
  justify-content: center;
  min-width: 0;
  pointer-events: none;
}

.rainbow-ballet-screen .rb-progress-pill {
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

.rainbow-ballet-screen .rb-progress-pill.is-complete {
  background: linear-gradient(135deg, rgba(255, 244, 252, 0.96) 0%, rgba(255, 248, 212, 0.96) 50%, rgba(226, 246, 255, 0.96) 100%);
  box-shadow: 0 0 22px rgba(255, 200, 92, 0.68), 0 5px 16px rgba(90, 61, 102, 0.2);
  animation: rbGoalPulse 1.4s ease-in-out infinite;
}

.rainbow-ballet-screen .rb-gem-grid {
  display: grid;
  grid-template-columns: repeat(12, 12px);
  gap: 4px;
  align-items: center;
  justify-items: center;
}

.rainbow-ballet-screen .rb-gem-slot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  box-sizing: border-box;
  border: 2px solid rgba(154, 128, 178, 0.32);
  background: rgba(255, 255, 255, 0.45);
  transform: scale(0.84);
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
}

.rainbow-ballet-screen .rb-gem-slot.is-lit {
  border-color: #ffffff;
  background: var(--gem-color, #ff6b9d);
  box-shadow: 0 0 8px var(--gem-color, #ff6b9d);
  transform: scale(1.08);
}

.rainbow-ballet-screen .rb-gem-slot.is-popping {
  animation: rbGemPop 0.46s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.rainbow-ballet-screen .rb-count-badge {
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

.rainbow-ballet-screen .rb-count-badge.is-rainbow {
  min-width: 48px;
  font-size: 20px;
  background: linear-gradient(135deg, #ff9ec8 0%, #ffe066 48%, #7cc6fe 100%);
  box-shadow: 0 0 12px rgba(255, 174, 214, 0.72);
}

.rainbow-ballet-screen .rb-count-badge.is-pop {
  animation: rbBadgePop 0.36s cubic-bezier(0.22, 1.4, 0.36, 1);
}

/* Bottom Ballet Move Buttons Dock */
.rainbow-ballet-screen .rb-dock {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 25;
  display: flex;
  justify-content: center;
  padding-left: calc(env(safe-area-inset-left, 0px) + 14px);
  padding-right: calc(env(safe-area-inset-right, 0px) + 14px);
  padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 14px);
  padding-top: 6px;
  pointer-events: none;
  box-sizing: border-box;
  transition: opacity 0.42s ease, transform 0.48s cubic-bezier(0.22, 1, 0.36, 1);
}

.rainbow-ballet-screen .rb-dock.is-hidden {
  opacity: 0;
  transform: translateY(34px) scale(0.96);
  pointer-events: none;
}

.rainbow-ballet-screen .rb-btn-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(84px, 1fr));
  gap: 14px;
  width: 100%;
  max-width: 520px;
  pointer-events: none;
}

.rainbow-ballet-screen .rb-move-btn {
  pointer-events: auto;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 84px;
  height: 78px;
  min-height: 64px;
  padding: 6px 8px;
  border-radius: 24px;
  border: 3.5px solid rgba(255, 255, 255, 0.96);
  background: linear-gradient(180deg, var(--btn-light) 0%, var(--btn-main) 100%);
  box-shadow:
    0 6px 0 var(--btn-dark),
    0 10px 22px rgba(84, 46, 114, 0.24),
    inset 0 4px 8px rgba(255, 255, 255, 0.62);
  color: #ffffff;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.1s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.14s ease, filter 0.14s ease;
  box-sizing: border-box;
}

.rainbow-ballet-screen .rb-dock.is-hidden .rb-move-btn {
  pointer-events: none;
}

.rainbow-ballet-screen .rb-move-btn .rb-btn-emoji {
  font-size: 32px;
  line-height: 1;
  filter: drop-shadow(0 2px 3px rgba(72, 34, 96, 0.28));
  pointer-events: none;
}

.rainbow-ballet-screen .rb-move-btn .rb-btn-label {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1.05;
  color: #ffffff;
  text-shadow: 0 1.5px 3px rgba(72, 34, 96, 0.36);
  pointer-events: none;
}

/* Bright golden pulse when a note enters this lane's generous hit window! */
.rainbow-ballet-screen .rb-move-btn.is-beat-ready {
  border-color: #fff6b8;
  box-shadow:
    0 6px 0 var(--btn-dark),
    0 0 0 6px rgba(255, 224, 102, 0.56),
    0 0 26px rgba(255, 214, 70, 0.85),
    inset 0 4px 10px rgba(255, 255, 255, 0.88);
  filter: brightness(1.08);
  animation: rbBeatReadyPulse 0.42s ease-in-out infinite alternate;
}

.rainbow-ballet-screen .rb-move-btn.is-pressed {
  animation: none !important;
  transform: scale(0.91) translateY(4px) !important;
  box-shadow:
    0 2px 0 var(--btn-dark),
    0 4px 10px rgba(84, 46, 114, 0.22),
    inset 0 2px 6px rgba(255, 255, 255, 0.5);
}

.rainbow-ballet-screen .rb-move-btn.is-hit-flash {
  animation: rbHitCelebrate 0.36s cubic-bezier(0.34, 1.56, 0.64, 1);
  border-color: #ffffff;
  box-shadow:
    0 6px 0 var(--btn-dark),
    0 0 0 10px rgba(255, 240, 150, 0.62),
    0 0 32px rgba(255, 224, 102, 0.92),
    inset 0 4px 12px rgba(255, 255, 255, 0.95);
}

@keyframes rbGemPop {
  0% { transform: scale(0.6); }
  55% { transform: scale(1.48); }
  100% { transform: scale(1.08); }
}

@keyframes rbBadgePop {
  0% { transform: scale(1); }
  45% { transform: scale(1.24); }
  100% { transform: scale(1); }
}

@keyframes rbGoalPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.04); }
}

@keyframes rbBeatReadyPulse {
  0% { transform: scale(1.02) translateY(-1px); }
  100% { transform: scale(1.08) translateY(-4px); }
}

@keyframes rbHitCelebrate {
  0% { transform: scale(0.92); }
  55% { transform: scale(1.1); }
  100% { transform: scale(1); }
}

/* Narrow phones (iPhone Portrait <= 520px) */
@media (max-width: 520px) {
  .rainbow-ballet-screen .rb-hud {
    gap: 6px;
    padding-right: calc(env(safe-area-inset-right, 0px) + 136px);
  }
  .rainbow-ballet-screen .rb-progress-pill {
    padding: 5px 8px;
    border-radius: 22px;
    gap: 6px;
  }
  .rainbow-ballet-screen .rb-gem-grid {
    grid-template-columns: repeat(6, 11px);
    gap: 3.5px;
  }
  .rainbow-ballet-screen .rb-gem-slot {
    width: 11px;
    height: 11px;
  }
  .rainbow-ballet-screen .rb-count-badge {
    min-width: 46px;
    padding: 2px 7px;
    font-size: 14px;
  }
  .rainbow-ballet-screen .rb-btn-row {
    gap: 10px;
  }
  .rainbow-ballet-screen .rb-move-btn {
    height: 76px;
    border-radius: 22px;
  }
  .rainbow-ballet-screen .rb-move-btn .rb-btn-emoji {
    font-size: 30px;
  }
}

/* Tablets & iPad (>= 768px) */
@media (min-width: 768px) {
  .rainbow-ballet-screen .rb-hud {
    padding-right: calc(env(safe-area-inset-right, 0px) + 178px);
  }
  .rainbow-ballet-screen .rb-gem-grid {
    grid-template-columns: repeat(12, 14px);
    gap: 5px;
  }
  .rainbow-ballet-screen .rb-gem-slot {
    width: 14px;
    height: 14px;
  }
  .rainbow-ballet-screen .rb-count-badge {
    font-size: 18px;
    padding: 4px 12px;
  }
  .rainbow-ballet-screen .rb-btn-row {
    max-width: 560px;
    gap: 18px;
  }
  .rainbow-ballet-screen .rb-move-btn {
    height: 82px;
    border-radius: 26px;
  }
  .rainbow-ballet-screen .rb-move-btn .rb-btn-emoji {
    font-size: 35px;
  }
  .rainbow-ballet-screen .rb-move-btn .rb-btn-label {
    font-size: 15px;
  }
}

/* Compact Landscape (e.g. iPhone Landscape 844x390) */
@media (max-height: 460px) {
  .rainbow-ballet-screen .rb-hud {
    padding-top: calc(env(safe-area-inset-top, 0px) + 6px);
  }
  .rainbow-ballet-screen .rb-back-btn {
    width: 54px;
    height: 54px;
    min-width: 54px;
    min-height: 54px;
    font-size: 24px;
  }
  .rainbow-ballet-screen .rb-progress-pill {
    padding: 5px 10px;
  }
  .rainbow-ballet-screen .rb-dock {
    padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 8px);
    padding-top: 2px;
  }
  .rainbow-ballet-screen .rb-btn-row {
    max-width: 470px;
    gap: 14px;
  }
  .rainbow-ballet-screen .rb-move-btn {
    flex-direction: row;
    gap: 8px;
    height: 58px;
    min-height: 58px;
    min-width: 100px;
    border-radius: 20px;
    padding: 4px 12px;
  }
  .rainbow-ballet-screen .rb-move-btn .rb-btn-emoji {
    font-size: 26px;
  }
  .rainbow-ballet-screen .rb-move-btn .rb-btn-label {
    font-size: 15px;
  }
}
`;

// ============================================================================
// Rainbow Ballet Mini-Game Controller
// ============================================================================

export function createRainbowBalletGame(ctx: AppContext): ScreenController {
  const meta = getChallengeMeta(CHALLENGE_ID);
  const targetCount = meta.targetCount > 0 ? meta.targetCount : 12;

  let mounted = false;
  let root: HTMLDivElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let canvasCtx: CanvasRenderingContext2D | null = null;
  let backBtnEl: HTMLButtonElement | null = null;
  let progressPillEl: HTMLDivElement | null = null;
  let countBadgeEl: HTMLSpanElement | null = null;
  let gemSlots: HTMLSpanElement[] = [];
  let dockEl: HTMLDivElement | null = null;
  let moveBtnEls: HTMLButtonElement[] = [];
  let moveBtnHandlers: Array<(e: PointerEvent) => void> = [];

  let resizeObserver: ResizeObserver | null = null;
  let rafId = 0;
  let lastTimestamp = 0;
  let elapsed = 0;
  let pendingTimeouts: number[] = [];

  let width = 390;
  let height = 844;
  let dpr = 1;

  // Measured DOM geometry for pixel-perfect lane-to-button alignment
  let measuredDockTopY = 740;
  let measuredLaneXs: [number, number, number] = [95, 195, 295];
  let measuredLaneW = 92;

  // Core game & rhythm state
  const particles = new ParticleSystem();
  let phase: GamePhase = 'playing';
  let songTime = 0;
  let movesCompleted = 0;
  let rainbowFillProgress = 0;
  let rainbowTipFlash = 0;
  let nextBeatIndex = 0;
  let nextNoteId = 1;
  let beatPulse = 0;
  let lanesOpacity = 1;

  // Finale gallop state
  let finaleElapsed = 0;
  let finaleWave1Fired = false;
  let finaleWave2Fired = false;
  let finaleWave3Fired = false;
  let finaleTrailTimer = 0;
  let finaleSparkleTimer = 0;
  let celebrationOpened = false;

  // Unicorn stage choreography state
  let currentMove: BalletChoreography | null = null;
  let idleBouncePhase = 0;

  // Dynamic entities
  let notes: RhythmNote[] = [];
  let clouds: DriftingCloud[] = [];
  let floatingNotes: FloatingNote[] = [];
  let floatingBadges: FloatingBadge[] = [];
  let ringBursts: RingBurst[] = [];
  let rainbowTrail: RainbowTrailPoint[] = [];

  // Per-lane button visual state
  const laneReadyState: [boolean, boolean, boolean] = [false, false, false];
  const laneHitGlow: [number, number, number] = [0, 0, 0];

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

  // ==========================================================================
  // Responsive Layout Calculation (Portrait, Landscape, iPhone & iPad)
  // ==========================================================================

  function measureDockGeometry(): void {
    if (!root) return;
    const rootRect = root.getBoundingClientRect();
    if (rootRect.width <= 0 || rootRect.height <= 0) return;

    if (dockEl) {
      const dockRect = dockEl.getBoundingClientRect();
      if (dockRect.height > 0 && dockRect.top > 0) {
        measuredDockTopY = dockRect.top - rootRect.top;
      } else {
        measuredDockTopY = height - (height < 460 ? 74 : 100);
      }
    } else {
      measuredDockTopY = height - (height < 460 ? 74 : 100);
    }

    if (moveBtnEls.length === 3) {
      const xs: number[] = [];
      let totalW = 0;
      let valid = true;
      for (let i = 0; i < 3; i++) {
        const bRect = moveBtnEls[i].getBoundingClientRect();
        if (bRect.width <= 0) {
          valid = false;
          break;
        }
        xs.push(bRect.left - rootRect.left + bRect.width * 0.5);
        totalW += bRect.width;
      }
      if (valid) {
        measuredLaneXs = [xs[0], xs[1], xs[2]];
        measuredLaneW = clamp(totalW / 3, 72, 150);
        return;
      }
    }

    // Fallback geometric lane centers before DOM finishes painting
    const maxRowW = Math.min(width - 28, height < 460 ? 470 : width >= 768 ? 560 : 520);
    const gap = height < 460 ? 14 : width >= 768 ? 18 : 12;
    const btnW = (maxRowW - gap * 2) / 3;
    const startX = (width - maxRowW) * 0.5;
    measuredLaneXs = [
      startX + btnW * 0.5,
      startX + btnW * 1.5 + gap,
      startX + btnW * 2.5 + gap * 2,
    ];
    measuredLaneW = clamp(btnW, 72, 150);
  }

  function computeLayout(): StageLayout {
    const isCompactLandscape = height < 460 && width > height;
    const isTablet = Math.min(width, height) >= 680;
    const topHudBottom = isCompactLandscape ? 66 : isTablet ? 86 : 78;
    const dockTopY = clamp(measuredDockTopY, height * 0.62, height - 66);

    const curtainWidth = isCompactLandscape
      ? clamp(width * 0.068, 42, 68)
      : clamp(width * 0.095, 32, 84);

    const ringRadius = isCompactLandscape
      ? 24
      : isTablet
        ? 34
        : clamp(Math.min(measuredLaneW * 0.32, 32), 24, 31);

    const hitLineY = dockTopY - ringRadius - (isCompactLandscape ? 8 : 16);

    let stageFloorY: number;
    let laneTopY: number;
    let unicornScale: number;
    let archCy: number;
    let archRx: number;
    let archRy: number;
    let archThickness: number;

    if (isCompactLandscape) {
      // Compact landscape (e.g. 844x390): Rainbow spans gracefully behind stage,
      // unicorn dances center-stage, translucent rhythm lanes glide cleanly to buttons.
      unicornScale = clamp(height / 640, 0.56, 0.62);
      stageFloorY = clamp(height * 0.70, topHudBottom + 145, hitLineY - 6);
      archCy = stageFloorY - 6;
      // Leave full clearance above outer rainbow crest for unicorn's hat & horn during gallop finale
      const archThicknessEst = 26;
      const minCrestY = topHudBottom + 112 * unicornScale + archThicknessEst * 0.45;
      archRy = clamp(archCy - minCrestY, 92, 128);
      archRx = clamp(Math.min(width * 0.34, archRy * 1.62), 145, 240);
      archThickness = clamp(archRy * 0.24, 22, 32);
      laneTopY = topHudBottom + 24;
    } else {
      // Portrait phones (390x844), iPad Portrait (820x1180), iPad Landscape (1024x768)
      const usableH = Math.max(220, hitLineY - topHudBottom);
      const isTallPortrait = height > width * 1.15;
      unicornScale = clamp(
        Math.min(width / 460, usableH / (isTallPortrait ? 600 : 490)),
        0.72,
        1.04,
      );

      // Upper stage holds Rainbow Arch + Dancing Unicorn; lower apron holds clear Rhythm Lanes!
      const stageFraction = isTallPortrait ? 0.54 : 0.61;
      stageFloorY = topHudBottom + usableH * stageFraction;

      archCy = stageFloorY - 10 * unicornScale;
      const maxArchRx = Math.max(115, width * 0.5 - curtainWidth - 32);
      const minCrestY = topHudBottom + 114 * unicornScale + 18;
      const maxArchRy = Math.max(88, archCy - minCrestY);

      // Keep natural semi-circular rainbow proportions (never overly narrow or clipped behind HUD)
      archRx = clamp(Math.min(maxArchRx, isTallPortrait ? maxArchRx : maxArchRy * 1.42), 118, 275);
      archRy = clamp(Math.min(maxArchRy, archRx * 1.04), 88, 225);
      archThickness = clamp(Math.min(archRx, archRy) * 0.24, 26, 46);

      // Start lanes cleanly near the front edge of the stage floor so notes never hide the unicorn!
      const desiredLaneSpan = clamp(hitLineY - (stageFloorY + 12), 130, 340);
      laneTopY = clamp(hitLineY - desiredLaneSpan, topHudBottom + 48, hitLineY - 110);
    }

    const unicornStandY = stageFloorY - 46 * unicornScale;
    const laneWidth = clamp(measuredLaneW * 0.78, 58, 108);

    return {
      isCompactLandscape,
      isTablet,
      topHudBottom,
      dockTopY,
      stageFloorY,
      stageCenterX: width * 0.5,
      unicornStandY,
      unicornScale,
      archCx: width * 0.5,
      archCy,
      archRx,
      archRy,
      archThickness,
      curtainWidth,
      laneTopY,
      hitLineY,
      ringRadius,
      laneXs: measuredLaneXs,
      laneWidth,
    };
  }

  /** Computes point & outward normal along the outer edge of the Rainbow Arch at progress u in [0, 1]. */
  function sampleRainbowSurface(
    layout: StageLayout,
    u: number,
  ): { x: number; y: number; nx: number; ny: number; tangentAngle: number } {
    const theta = Math.PI + clamp(u, 0, 1) * Math.PI;
    const outerRx = layout.archRx + layout.archThickness * 0.45;
    const outerRy = layout.archRy + layout.archThickness * 0.45;

    const x = layout.archCx + Math.cos(theta) * outerRx;
    const y = layout.archCy + Math.sin(theta) * outerRy;

    const dx = -Math.sin(theta) * outerRx;
    const dy = Math.cos(theta) * outerRy;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;

    // Outward normal pointing upward away from the center of the rainbow arch
    const nx = ty;
    const ny = -tx;
    const tangentAngle = Math.atan2(dy, dx);

    return { x, y, nx, ny, tangentAngle };
  }

  function initClouds(): void {
    clouds = [
      { x: width * 0.16, yRatio: 0.22, scale: 0.78, speed: 12, opacity: 0.72, bobPhase: 0.4 },
      { x: width * 0.52, yRatio: 0.16, scale: 0.92, speed: 9, opacity: 0.68, bobPhase: 2.1 },
      { x: width * 0.84, yRatio: 0.26, scale: 0.74, speed: 14, opacity: 0.74, bobPhase: 3.8 },
      { x: width * 0.34, yRatio: 0.34, scale: 0.64, speed: 11, opacity: 0.58, bobPhase: 5.0 },
    ];
  }

  // ==========================================================================
  // HUD Updates & Note Spawning
  // ==========================================================================

  function updateHud(popLatest = false): void {
    for (let i = 0; i < gemSlots.length; i++) {
      const slot = gemSlots[i];
      const lit = i < movesCompleted;
      const wasLit = slot.dataset.lit === 'true';
      slot.dataset.lit = lit ? 'true' : 'false';

      if (lit) {
        slot.classList.add('is-lit');
        if (!wasLit && popLatest) {
          slot.classList.remove('is-popping');
          void slot.offsetWidth;
          slot.classList.add('is-popping');
        }
      } else {
        slot.classList.remove('is-lit', 'is-popping');
      }
    }

    if (progressPillEl) {
      progressPillEl.classList.toggle('is-complete', phase !== 'playing');
    }

    if (countBadgeEl) {
      if (phase !== 'playing') {
        countBadgeEl.textContent = '🌈';
        countBadgeEl.classList.add('is-rainbow');
      } else {
        countBadgeEl.textContent = `${movesCompleted} / ${targetCount}`;
        countBadgeEl.classList.remove('is-rainbow');
      }

      if (popLatest) {
        countBadgeEl.classList.remove('is-pop');
        void countBadgeEl.offsetWidth;
        countBadgeEl.classList.add('is-pop');
      }
    }
  }

  function ensureUpcomingNotes(): void {
    if (phase !== 'playing') return;

    const horizonTime = songTime + NOTE_TRAVEL_TIME + BEAT_INTERVAL * 1.1;
    while (true) {
      const beatTime = FIRST_BEAT_TIME + nextBeatIndex * BEAT_INTERVAL;
      if (beatTime > horizonTime) break;

      const lane = CHOREOGRAPHY_PATTERN[nextBeatIndex % CHOREOGRAPHY_PATTERN.length];
      notes.push({
        id: nextNoteId++,
        lane,
        beatTime,
        state: 'falling',
        hitAnim: 0,
        fadeAnim: 0,
        cuePlayed: false,
      });
      nextBeatIndex += 1;
    }
  }

  function spawnMusicalNotes(x: number, y: number, color: string, count = 4): void {
    const symbols = ['♪', '♫', '🎵', '✨'];
    for (let i = 0; i < count; i++) {
      floatingNotes.push({
        x: x + (Math.random() - 0.5) * 44,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 44,
        vy: -(48 + Math.random() * 48),
        symbol: symbols[i % symbols.length],
        color,
        size: 18 + Math.random() * 10,
        life: 0,
        maxLife: 0.95 + Math.random() * 0.45,
        swayPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  function triggerButtonFlash(laneIndex: 0 | 1 | 2, isHit: boolean): void {
    const btn = moveBtnEls[laneIndex];
    if (!btn) return;

    btn.classList.add('is-pressed');
    scheduleTimeout(() => {
      btn.classList.remove('is-pressed');
    }, 115);

    if (isHit) {
      btn.classList.remove('is-hit-flash');
      void btn.offsetWidth;
      btn.classList.add('is-hit-flash');
      scheduleTimeout(() => {
        btn.classList.remove('is-hit-flash');
      }, 380);
    }
  }

  // ==========================================================================
  // Ballet Move Input Handling (100% Forgiving, Touch-Only!)
  // ==========================================================================

  function handleLaneTap(laneIndex: 0 | 1 | 2): void {
    if (phase !== 'playing') return;

    ctx.sound.unlock();
    const spec = BALLET_LANES[laneIndex];
    const layout = computeLayout();
    const ringX = layout.laneXs[laneIndex];
    const ringY = layout.hitLineY;

    // Look for an active falling note in this lane within the generous timing window
    let bestNote: RhythmNote | null = null;
    let bestAbsDelta = Infinity;

    for (const n of notes) {
      if (n.state !== 'falling' || n.lane !== laneIndex) continue;
      const delta = n.beatTime - songTime; // positive = early, negative = late
      if (delta <= HIT_EARLY_WINDOW && delta >= -HIT_LATE_WINDOW) {
        const absDelta = Math.abs(delta);
        if (absDelta < bestAbsDelta) {
          bestAbsDelta = absDelta;
          bestNote = n;
        }
      }
    }

    if (bestNote) {
      // CORRECT MOVE ON THE BEAT!
      bestNote.state = 'hit';
      bestNote.hitAnim = 0.001;
      bestNote.cuePlayed = true;

      movesCompleted = Math.min(targetCount, movesCompleted + 1);
      rainbowTipFlash = 1;
      beatPulse = 1;
      laneHitGlow[laneIndex] = 1;
      triggerButtonFlash(laneIndex, true);

      // Perform expressive full ballet choreography on the unicorn!
      currentMove = {
        move: spec.id,
        elapsed: 0,
        duration: 0.96,
        isFullHit: true,
      };

      // Move-specific celebratory sound effects
      if (spec.id === 'twirl') {
        ctx.sound.playSparkle();
      } else if (spec.id === 'leap') {
        ctx.sound.playJump();
        scheduleTimeout(() => {
          ctx.sound.playStar();
        }, 120);
      } else {
        ctx.sound.playStar();
        scheduleTimeout(() => {
          ctx.sound.playSparkle();
        }, 110);
      }

      // Visual celebration bursts at target ring, unicorn, AND the growing tip of the rainbow!
      ringBursts.push({
        x: ringX,
        y: ringY,
        color: spec.main,
        age: 0,
        duration: 0.55,
        maxRadius: layout.ringRadius * 2.4,
      });

      particles.emitSparkles(ringX, ringY, 14, spec.main);
      particles.emitSparkles(ringX, ringY, 8, '#FFE066');

      const uX = layout.stageCenterX;
      const uY = layout.unicornStandY;
      if (spec.id === 'twirl') {
        particles.emitSparkles(uX, uY - 12 * layout.unicornScale, 16, '#FF6B9D');
        particles.emitHearts(uX, uY - 24 * layout.unicornScale, 5);
      } else if (spec.id === 'leap') {
        particles.emitSparkles(uX, uY - 30 * layout.unicornScale, 18, '#FFE066');
        particles.emitCloudPuff(uX, layout.stageFloorY - 4, 6);
      } else {
        particles.emitHearts(uX, uY - 24 * layout.unicornScale, 8);
        particles.emitSparkles(uX, uY - 12 * layout.unicornScale, 12, '#C79BFF');
      }
      spawnMusicalNotes(uX, uY - 34 * layout.unicornScale, spec.main, 4);

      // Sparkle burst right at the growing tip of the rainbow!
      const tipSample = sampleRainbowSurface(layout, movesCompleted / targetCount);
      const tipBandColor = RAINBOW_BANDS[(movesCompleted - 1) % RAINBOW_BANDS.length];
      particles.emitSparkles(tipSample.x, tipSample.y, 16, tipBandColor);
      particles.emitSparkles(tipSample.x, tipSample.y, 8, '#FFF5B8');

      // Pop a brief joyful shimmer badge
      floatingBadges.push({
        x: uX + (laneIndex - 1) * 34,
        y: uY - 56 * layout.unicornScale,
        vy: -42,
        text: BRAVO_WORDS[(movesCompleted - 1) % BRAVO_WORDS.length],
        color: spec.main,
        life: 0,
        maxLife: 0.92,
      });

      updateHud(true);

      // Milestone voice cheers & finale trigger
      if (movesCompleted >= targetCount) {
        startRainbowGallopFinale(layout);
      } else if (movesCompleted === Math.floor(targetCount / 2)) {
        ctx.sound.speak('Bravo! Halfway to the rainbow!');
      } else if (movesCompleted === targetCount - 1) {
        ctx.sound.speak('One more move to finish the rainbow!');
      }
    } else {
      // 100% FORGIVING OFF-BEAT TAP: cute little ballet flourish, gentle tap sound, zero penalty!
      triggerButtonFlash(laneIndex, false);
      ctx.sound.playTap();
      laneHitGlow[laneIndex] = Math.max(laneHitGlow[laneIndex], 0.45);

      if (!currentMove || !currentMove.isFullHit || currentMove.elapsed > 0.55) {
        currentMove = {
          move: spec.id,
          elapsed: 0,
          duration: 0.52,
          isFullHit: false,
        };
      }

      particles.emitSparkles(ringX, ringY, 5, spec.light);
      particles.emitSparkles(layout.stageCenterX, layout.unicornStandY, 5, spec.light);
      spawnMusicalNotes(layout.stageCenterX, layout.unicornStandY - 26 * layout.unicornScale, spec.light, 2);
    }
  }

  function handleCanvasPointerDown(e: PointerEvent): void {
    if (!canvas || phase !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const layout = computeLayout();

    // Allow 5-year-olds who tap directly on a glowing Target Ring to trigger that ballet lane!
    const ringHitRadius = layout.ringRadius * 1.65;
    for (let i = 0; i < 3; i++) {
      const dist = Math.hypot(px - layout.laneXs[i], py - layout.hitLineY);
      if (dist <= ringHitRadius) {
        e.preventDefault();
        handleLaneTap(i as 0 | 1 | 2);
        return;
      }
    }

    // Playful extra touch: tapping the unicorn gives a cute happy sparkle & giggle!
    const distUnicorn = Math.hypot(px - layout.stageCenterX, py - layout.unicornStandY);
    if (distUnicorn <= 74 * layout.unicornScale) {
      e.preventDefault();
      ctx.sound.unlock();
      ctx.sound.playGiggle();
      particles.emitHearts(layout.stageCenterX, layout.unicornStandY - 24 * layout.unicornScale, 6);
      particles.emitSparkles(layout.stageCenterX, layout.unicornStandY, 10, '#FFE066');
    }
  }

  // ==========================================================================
  // Triumphant Rainbow Gallop Finale (After 12/12 Moves Complete the Rainbow!)
  // ==========================================================================

  function startRainbowGallopFinale(layout: StageLayout): void {
    if (phase !== 'playing') return;
    phase = 'finale';
    finaleElapsed = 0;
    finaleWave1Fired = false;
    finaleWave2Fired = false;
    finaleWave3Fired = false;
    finaleTrailTimer = 0;
    finaleSparkleTimer = 0;
    rainbowTrail = [];

    // Smoothly hide rhythm buttons dock & clear beat highlights
    if (dockEl) {
      dockEl.classList.add('is-hidden');
    }
    for (let i = 0; i < 3; i++) {
      laneReadyState[i] = false;
      moveBtnEls[i]?.classList.remove('is-beat-ready');
    }

    // Dissolve remaining falling notes into cheerful sparkles
    for (const n of notes) {
      if (n.state === 'falling') {
        const progress = 1 - (n.beatTime - songTime) / NOTE_TRAVEL_TIME;
        const ny = lerp(layout.laneTopY, layout.hitLineY, clamp(progress, 0, 1));
        particles.emitSparkles(layout.laneXs[n.lane], ny, 8, BALLET_LANES[n.lane].main);
        n.state = 'faded';
      }
    }

    // Big radiant completion burst along the right cloud & across the sky!
    const rightEnd = sampleRainbowSurface(layout, 1);
    const leftEnd = sampleRainbowSurface(layout, 0);
    particles.emitConfetti(layout.archCx, layout.archCy - layout.archRy * 0.8, 36);
    particles.emitSparkles(rightEnd.x, rightEnd.y, 22, '#FFE066');
    particles.emitCloudPuff(leftEnd.x, leftEnd.y, 8);
    particles.emitCloudPuff(rightEnd.x, rightEnd.y, 8);

    ctx.sound.playFanfare();
    ctx.sound.playGiggle();
    ctx.sound.speak('Bravo! Your rainbow is complete!');

    floatingBadges.push({
      x: layout.archCx,
      y: Math.max(layout.topHudBottom + 36, layout.archCy - layout.archRy - 18),
      vy: -18,
      text: '🌈 Bravo! ✨',
      color: '#FF6B9D',
      life: 0,
      maxLife: 1.5,
    });

    updateHud(true);
  }

  function finishFinaleAndCelebrate(): void {
    if (celebrationOpened) return;
    celebrationOpened = true;
    phase = 'celebrating';

    ctx.recordChallengeComplete(CHALLENGE_ID, 3);
    ctx.showCelebration({
      challengeId: CHALLENGE_ID,
      title: 'Rainbow Ballerina!',
      voiceLine:
        'Bravo! You danced on the beat, built the whole rainbow, and galloped right over it!',
      starsEarned: 3,
      stickerEmoji: meta.stickerEmoji,
      onReplay: () => {
        resetGame();
      },
      onMap: () => {
        ctx.navigate('map');
      },
    });
  }

  function resetGame(): void {
    clearAllTimeouts();
    particles.clear();

    phase = 'playing';
    songTime = 0;
    movesCompleted = 0;
    rainbowFillProgress = 0;
    rainbowTipFlash = 0;
    nextBeatIndex = 0;
    nextNoteId = 1;
    beatPulse = 0;
    lanesOpacity = 1;

    finaleElapsed = 0;
    finaleWave1Fired = false;
    finaleWave2Fired = false;
    finaleWave3Fired = false;
    finaleTrailTimer = 0;
    finaleSparkleTimer = 0;
    celebrationOpened = false;

    currentMove = null;
    idleBouncePhase = 0;

    notes = [];
    floatingNotes = [];
    floatingBadges = [];
    ringBursts = [];
    rainbowTrail = [];

    for (let i = 0; i < 3; i++) {
      laneReadyState[i] = false;
      laneHitGlow[i] = 0;
      moveBtnEls[i]?.classList.remove('is-beat-ready', 'is-pressed', 'is-hit-flash');
    }

    if (dockEl) {
      dockEl.classList.remove('is-hidden');
    }

    initClouds();
    measureDockGeometry();
    ensureUpcomingNotes();
    updateHud(false);

    scheduleTimeout(() => {
      ctx.sound.speak(meta.shortVoiceIntro);
    }, 260);
  }

  // ==========================================================================
  // Simulation Update
  // ==========================================================================

  function update(dt: number): void {
    elapsed += dt;
    idleBouncePhase += dt;
    beatPulse = Math.max(0, beatPulse - dt * 2.8);
    rainbowTipFlash = Math.max(0, rainbowTipFlash - dt * 2.2);

    for (let i = 0; i < 3; i++) {
      laneHitGlow[i] = Math.max(0, laneHitGlow[i] - dt * 2.4);
    }

    const layout = computeLayout();

    // Smoothly animate the rainbow arch filling toward movesCompleted / targetCount
    const targetFill = clamp(movesCompleted / targetCount, 0, 1);
    rainbowFillProgress += (targetFill - rainbowFillProgress) * Math.min(1, dt * 6.5);
    if (Math.abs(targetFill - rainbowFillProgress) < 0.002) {
      rainbowFillProgress = targetFill;
    }

    // Drift fluffy storybook clouds across the sky
    for (const cl of clouds) {
      cl.x += cl.speed * dt;
      if (cl.x > width + 110) {
        cl.x = -110;
      }
    }

    // Update current ballet move animation
    if (currentMove) {
      currentMove.elapsed += dt;
      if (currentMove.elapsed >= currentMove.duration) {
        currentMove = null;
      }
    }

    if (phase === 'playing') {
      songTime += dt;
      lanesOpacity = Math.min(1, lanesOpacity + dt * 3.5);
      ensureUpcomingNotes();

      const nextReady: [boolean, boolean, boolean] = [false, false, false];

      for (const n of notes) {
        if (n.state === 'falling') {
          const delta = n.beatTime - songTime;

          // Subtle musical beat cue right as note crosses the exact beat center
          if (!n.cuePlayed && delta <= 0) {
            n.cuePlayed = true;
            beatPulse = Math.max(beatPulse, 0.72);
            if (songTime > 1.8) {
              ctx.sound.playTap();
            }
          }

          if (delta <= HIT_EARLY_WINDOW && delta >= -HIT_LATE_WINDOW) {
            nextReady[n.lane] = true;
          }

          // Gently dissolve missed notes with soft sparkles (ZERO buzz, ZERO penalty!)
          if (delta < -HIT_LATE_WINDOW) {
            n.state = 'faded';
            n.fadeAnim = 0.001;
            particles.emitSparkles(
              layout.laneXs[n.lane],
              layout.hitLineY + 14,
              5,
              BALLET_LANES[n.lane].light,
            );
          }
        } else if (n.state === 'hit') {
          n.hitAnim += dt * 2.8;
        } else if (n.state === 'faded') {
          n.fadeAnim += dt * 3.2;
        }
      }

      // Prune completed/faded notes
      notes = notes.filter(
        (n) =>
          n.state === 'falling' ||
          (n.state === 'hit' && n.hitAnim < 1) ||
          (n.state === 'faded' && n.fadeAnim < 1),
      );

      // Sync bright golden beat-ready glow onto the 3 tactile DOM buttons
      for (let i = 0; i < 3; i++) {
        if (nextReady[i] !== laneReadyState[i]) {
          laneReadyState[i] = nextReady[i];
          moveBtnEls[i]?.classList.toggle('is-beat-ready', nextReady[i]);
        }
      }
    } else if (phase === 'finale') {
      finaleElapsed += dt;
      lanesOpacity = Math.max(0, lanesOpacity - dt * 2.6);

      // Continuous gallop trail & joyful firework waves across the sky!
      const gallopU = clamp(
        (finaleElapsed - FINALE_HOP_DURATION) / FINALE_GALLOP_DURATION,
        0,
        1,
      );

      if (finaleElapsed >= FINALE_HOP_DURATION && finaleElapsed <= FINALE_HOP_DURATION + FINALE_GALLOP_DURATION) {
        const easedU = lerp(gallopU, easeInOutSine(gallopU), 0.35);
        const surf = sampleRainbowSurface(layout, easedU);
        const hoofOffset = 42 * layout.unicornScale;
        const hopBounce = Math.abs(Math.sin(gallopU * Math.PI * 6)) * 18 * layout.unicornScale;
        const ux = surf.x + surf.nx * (hoofOffset + hopBounce);
        const uy = surf.y + surf.ny * (hoofOffset + hopBounce);

        finaleTrailTimer += dt;
        if (finaleTrailTimer >= 0.025) {
          finaleTrailTimer = 0;
          rainbowTrail.push({ x: ux, y: uy + 10 * layout.unicornScale, age: 0 });
          if (rainbowTrail.length > 36) {
            rainbowTrail.shift();
          }
        }

        finaleSparkleTimer += dt;
        if (finaleSparkleTimer >= 0.07) {
          finaleSparkleTimer = 0;
          const color = RAINBOW_BANDS[Math.floor(easedU * RAINBOW_BANDS.length) % RAINBOW_BANDS.length];
          particles.emitSparkles(surf.x, surf.y, 4, color);
          if (Math.random() < 0.42) {
            particles.emitHearts(ux, uy - 16 * layout.unicornScale, 1);
          }
          if (Math.random() < 0.32) {
            spawnMusicalNotes(ux, uy - 18 * layout.unicornScale, color, 1);
          }
        }
      }

      // Wave 1: Left cloud takeoff burst
      if (!finaleWave1Fired && finaleElapsed >= FINALE_HOP_DURATION) {
        finaleWave1Fired = true;
        const leftEnd = sampleRainbowSurface(layout, 0.04);
        particles.emitCloudPuff(leftEnd.x, leftEnd.y, 9);
        particles.emitSparkles(leftEnd.x, leftEnd.y, 18, '#FF6B9D');
        particles.emitConfetti(leftEnd.x, leftEnd.y - 16, 26);
        ctx.sound.playJump();
      }

      // Wave 2: Soaring over the top crest of the Rainbow!
      if (!finaleWave2Fired && finaleElapsed >= FINALE_HOP_DURATION + FINALE_GALLOP_DURATION * 0.48) {
        finaleWave2Fired = true;
        const crest = sampleRainbowSurface(layout, 0.5);
        particles.emitConfetti(crest.x, crest.y - 24, 48);
        particles.emitSparkles(crest.x, crest.y - 18, 32, '#FFE066');
        particles.emitHearts(crest.x, crest.y - 28, 12);
        spawnMusicalNotes(crest.x, crest.y - 30, '#FFB703', 6);
        ctx.sound.playStar();
      }

      // Wave 3: Triumphant landing at the right cloud pillow!
      if (!finaleWave3Fired && finaleElapsed >= FINALE_HOP_DURATION + FINALE_GALLOP_DURATION) {
        finaleWave3Fired = true;
        const rightEnd = sampleRainbowSurface(layout, 0.96);
        particles.emitCloudPuff(rightEnd.x, rightEnd.y, 10);
        particles.emitConfetti(rightEnd.x, rightEnd.y - 16, 36);
        particles.emitConfetti(layout.archCx - layout.archRx * 0.5, layout.archCy - layout.archRy * 0.7, 26);
        particles.emitSparkles(rightEnd.x, rightEnd.y, 24, '#63C5FF');
        ctx.sound.playSparkle();
      }

      if (finaleElapsed >= FINALE_TOTAL_DURATION) {
        finishFinaleAndCelebrate();
      }
    }

    // Update rainbow gallop trail ages
    for (const pt of rainbowTrail) {
      pt.age += dt;
    }
    rainbowTrail = rainbowTrail.filter((pt) => pt.age < 0.75);

    // Update ring bursts
    for (const b of ringBursts) {
      b.age += dt;
    }
    ringBursts = ringBursts.filter((b) => b.age < b.duration);

    // Update floating musical notes
    for (const fn of floatingNotes) {
      fn.life += dt;
      fn.x += (fn.vx + Math.sin(fn.life * 5 + fn.swayPhase) * 24) * dt;
      fn.y += fn.vy * dt;
      fn.vy *= 0.98;
    }
    floatingNotes = floatingNotes.filter((fn) => fn.life < fn.maxLife);

    // Update floating Bravo badges
    for (const fb of floatingBadges) {
      fb.life += dt;
      fb.y += fb.vy * dt;
      fb.vy *= 0.95;
    }
    floatingBadges = floatingBadges.filter((fb) => fb.life < fb.maxLife);

    particles.update(dt);
  }

  // ==========================================================================
  // Enchanted Storybook Ballet Stage Rendering
  // ==========================================================================

  function drawStageBackdropAndSpotlight(
    c: CanvasRenderingContext2D,
    layout: StageLayout,
  ): void {
    // 1. Pastel storybook rainbow twilight sky
    drawStorybookSky(c, width, height, 'rainbow', elapsed);

    // Soft rosy ballet theater atmospheric tint
    const rosyWash = c.createRadialGradient(
      layout.stageCenterX,
      layout.stageFloorY - 40,
      20,
      layout.stageCenterX,
      layout.stageFloorY - 40,
      Math.max(width, height) * 0.75,
    );
    rosyWash.addColorStop(0, 'rgba(255, 244, 224, 0.36)');
    rosyWash.addColorStop(0.55, 'rgba(255, 206, 234, 0.18)');
    rosyWash.addColorStop(1, 'rgba(174, 146, 232, 0.22)');
    c.fillStyle = rosyWash;
    c.fillRect(0, 0, width, height);

    // 2. Drifting fluffy storybook clouds
    for (const cl of clouds) {
      const cy = height * cl.yRatio + Math.sin(elapsed * 1.1 + cl.bobPhase) * 5;
      drawFluffyCloud(
        c,
        cl.x,
        cy,
        cl.scale * clamp(layout.unicornScale * 0.95, 0.58, 1.05),
        cl.opacity,
      );
    }

    // 3. Gentle pulsing warm stage spotlight cone shining onto center-stage
    const spotPulse = 0.22 + beatPulse * 0.14 + Math.sin(elapsed * 2.1) * 0.03;
    const spotTopW = clamp(width * 0.12, 48, 110);
    const spotBotW = clamp(width * 0.36, 140, 320);

    c.save();
    const spotGrad = c.createLinearGradient(0, 0, 0, layout.stageFloorY + 40);
    spotGrad.addColorStop(0, `rgba(255, 250, 214, ${(spotPulse * 1.15).toFixed(3)})`);
    spotGrad.addColorStop(0.65, `rgba(255, 240, 210, ${(spotPulse * 0.65).toFixed(3)})`);
    spotGrad.addColorStop(1, 'rgba(255, 240, 225, 0)');
    c.fillStyle = spotGrad;
    c.beginPath();
    c.moveTo(layout.stageCenterX - spotTopW * 0.5, 0);
    c.lineTo(layout.stageCenterX + spotTopW * 0.5, 0);
    c.lineTo(layout.stageCenterX + spotBotW, layout.stageFloorY + 40);
    c.lineTo(layout.stageCenterX - spotBotW, layout.stageFloorY + 40);
    c.closePath();
    c.fill();
    c.restore();
  }

  function drawProgressiveRainbowArch(
    c: CanvasRenderingContext2D,
    layout: StageLayout,
  ): void {
    const { archCx, archCy, archRx, archRy, archThickness } = layout;
    const bandCount = RAINBOW_BANDS.length;
    const bandW = archThickness / bandCount;
    const isComplete = phase !== 'playing' || rainbowFillProgress >= 0.995;

    c.save();

    // 1. Faint twinkling dotted magic guide outline for the full arch (visible from 0/12!)
    if (!isComplete) {
      c.save();
      c.beginPath();
      c.ellipse(archCx, archCy, archRx, archRy, 0, Math.PI, Math.PI * 2);
      c.lineWidth = archThickness + 4;
      c.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      c.stroke();

      c.setLineDash([8, 12]);
      c.lineDashOffset = -elapsed * 14;
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(255, 246, 212, 0.72)';
      c.beginPath();
      c.ellipse(
        archCx,
        archCy,
        archRx + archThickness * 0.5,
        archRy + archThickness * 0.5,
        0,
        Math.PI,
        Math.PI * 2,
      );
      c.stroke();
      c.beginPath();
      c.ellipse(
        archCx,
        archCy,
        Math.max(8, archRx - archThickness * 0.5),
        Math.max(8, archRy - archThickness * 0.5),
        0,
        Math.PI,
        Math.PI * 2,
      );
      c.stroke();
      c.setLineDash([]);

      // 12 subtle milestone twinkle dots along the unbuilt magic rainbow outline
      for (let i = 0; i < targetCount; i++) {
        const u = (i + 0.5) / targetCount;
        if (u <= rainbowFillProgress) continue;
        const theta = Math.PI + u * Math.PI;
        const px = archCx + Math.cos(theta) * archRx;
        const py = archCy + Math.sin(theta) * archRy;
        const tw = 0.45 + 0.55 * Math.sin(elapsed * 3.4 + i * 0.9);
        drawFourPointSparkle(c, px, py, 3.2 + tw * 2.4, 'rgba(255, 252, 224, 0.85)', elapsed * 0.8 + i);
      }
      c.restore();
    }

    // 2. Painted vibrant 6-band rainbow arc from left base up to rainbowFillProgress!
    if (rainbowFillProgress > 0.005) {
      const startAngle = Math.PI;
      const endAngle = Math.PI + Math.PI * clamp(rainbowFillProgress, 0, 1);

      // Radiant white-gold halo glow behind painted rainbow
      const glowAlpha = isComplete
        ? 0.48 + 0.16 * Math.sin(elapsed * 4.5)
        : 0.28 + rainbowTipFlash * 0.22;
      c.beginPath();
      c.ellipse(archCx, archCy, archRx, archRy, 0, startAngle, endAngle);
      c.lineWidth = archThickness + (isComplete ? 22 : 14);
      c.lineCap = 'round';
      c.strokeStyle = isComplete
        ? `rgba(255, 246, 186, ${glowAlpha.toFixed(3)})`
        : `rgba(255, 255, 255, ${glowAlpha.toFixed(3)})`;
      c.stroke();

      // 6 concentric pastel-vibrant rainbow bands
      c.lineCap = isComplete ? 'butt' : 'round';
      const outerOffset = archThickness * 0.5 - bandW * 0.5;
      for (let i = 0; i < bandCount; i++) {
        const offset = outerOffset - i * bandW;
        const rx = Math.max(6, archRx + offset);
        const ry = Math.max(6, archRy + offset);
        c.beginPath();
        c.ellipse(archCx, archCy, rx, ry, 0, startAngle, endAngle);
        c.lineWidth = bandW + 1.1;
        c.strokeStyle = RAINBOW_BANDS[i];
        c.stroke();
      }

      // Glossy top sheen highlight along painted arch
      c.beginPath();
      c.ellipse(
        archCx,
        archCy,
        archRx + archThickness * 0.26,
        archRy + archThickness * 0.26,
        0,
        startAngle,
        endAngle,
      );
      c.lineWidth = Math.max(2, bandW * 0.55);
      c.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      c.stroke();

      // Twinkling golden starlight sparkles shimmering along completed rainbow segments
      const sparkleCount = isComplete ? 18 : Math.max(2, Math.floor(rainbowFillProgress * 12));
      for (let i = 0; i < sparkleCount; i++) {
        const u = ((i + 0.5) / sparkleCount) * clamp(rainbowFillProgress, 0, 1);
        const theta = Math.PI + u * Math.PI;
        const radialOffset = ((i % 3) - 1) * archThickness * 0.28;
        const sx = archCx + Math.cos(theta) * (archRx + radialOffset);
        const sy = archCy + Math.sin(theta) * (archRy + radialOffset);
        const pulse = 0.45 + 0.55 * Math.sin(elapsed * 5.2 + i * 1.4);
        drawFourPointSparkle(
          c,
          sx,
          sy,
          (isComplete ? 4.5 : 3.2) + pulse * (isComplete ? 4.2 : 2.6),
          i % 2 === 0 ? '#FFFFFF' : '#FFF2A6',
          elapsed * 1.1 + i,
        );
      }

      // Glowing magic star at the actively growing tip of the rainbow
      if (!isComplete) {
        const tipTheta = endAngle;
        const tipX = archCx + Math.cos(tipTheta) * archRx;
        const tipY = archCy + Math.sin(tipTheta) * archRy;
        const tipR = (8 + rainbowTipFlash * 10 + Math.sin(elapsed * 7) * 2) * clamp(layout.unicornScale, 0.7, 1.1);

        const tipGlow = c.createRadialGradient(tipX, tipY, 2, tipX, tipY, tipR * 2.2);
        tipGlow.addColorStop(0, 'rgba(255, 252, 210, 0.95)');
        tipGlow.addColorStop(0.45, 'rgba(255, 224, 102, 0.55)');
        tipGlow.addColorStop(1, 'rgba(255, 224, 102, 0)');
        c.fillStyle = tipGlow;
        c.beginPath();
        c.arc(tipX, tipY, tipR * 2.2, 0, Math.PI * 2);
        c.fill();

        drawFourPointSparkle(c, tipX, tipY, tipR, '#FFFFFF', elapsed * 2.4);
      }
    }

    // 3. Fluffy cloud pillows anchoring the left & right bases of the rainbow arch!
    const cloudScale = clamp(archThickness / 38, 0.62, 1.12) * (isComplete ? 1.08 : 0.94);
    const leftBaseX = archCx - archRx;
    const rightBaseX = archCx + archRx;
    const baseY = archCy + 4;

    if (isComplete) {
      // Soft golden glow behind both end cloud pillows during finale
      for (const bx of [leftBaseX, rightBaseX]) {
        const cg = c.createRadialGradient(bx, baseY, 8, bx, baseY, 62 * cloudScale);
        cg.addColorStop(0, 'rgba(255, 244, 180, 0.65)');
        cg.addColorStop(1, 'rgba(255, 244, 180, 0)');
        c.fillStyle = cg;
        c.beginPath();
        c.arc(bx, baseY, 62 * cloudScale, 0, Math.PI * 2);
        c.fill();
      }
    }

    drawFluffyCloud(c, leftBaseX, baseY, cloudScale, rainbowFillProgress > 0.02 ? 0.98 : 0.78);
    drawFluffyCloud(c, rightBaseX, baseY, cloudScale, isComplete ? 0.98 : 0.74);

    c.restore();
  }

  function drawBalletStageFloor(
    c: CanvasRenderingContext2D,
    layout: StageLayout,
  ): void {
    const { stageFloorY } = layout;

    c.save();

    // Soft pastel meadow hills peeking behind the ballet stage floor
    c.beginPath();
    c.moveTo(0, height);
    c.lineTo(0, stageFloorY + 6);
    c.quadraticCurveTo(width * 0.25, stageFloorY - 26, width * 0.5, stageFloorY - 8);
    c.quadraticCurveTo(width * 0.75, stageFloorY - 26, width, stageFloorY + 6);
    c.lineTo(width, height);
    c.closePath();
    const hillGrad = c.createLinearGradient(0, stageFloorY - 24, 0, height);
    hillGrad.addColorStop(0, '#C2F2C8');
    hillGrad.addColorStop(0.45, '#9CE4AE');
    hillGrad.addColorStop(1, '#7CD497');
    c.fillStyle = hillGrad;
    c.fill();

    // Cozy pastel rose-cream arched ballet theater dance floor
    const stageTopY = stageFloorY - 14;
    const stageGrad = c.createLinearGradient(0, stageTopY, 0, height);
    stageGrad.addColorStop(0, '#FFF8FB');
    stageGrad.addColorStop(0.28, '#FFE6F3');
    stageGrad.addColorStop(0.72, '#F7D2EC');
    stageGrad.addColorStop(1, '#E6B8E5');

    c.beginPath();
    c.moveTo(0, height);
    c.lineTo(0, stageFloorY + 18);
    c.quadraticCurveTo(width * 0.5, stageFloorY - 22, width, stageFloorY + 18);
    c.lineTo(width, height);
    c.closePath();
    c.fillStyle = stageGrad;
    c.fill();

    // Creamy-gold curved proscenium rim highlight along the dance floor edge
    c.beginPath();
    c.moveTo(0, stageFloorY + 18);
    c.quadraticCurveTo(width * 0.5, stageFloorY - 22, width, stageFloorY + 18);
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    c.stroke();

    // Soft glowing center-stage spotlight pool under the unicorn
    const poolRx = clamp(width * 0.24, 82, 168);
    const poolRy = clamp(poolRx * 0.22, 16, 30);
    const poolGrad = c.createRadialGradient(
      layout.stageCenterX,
      stageFloorY + 6,
      8,
      layout.stageCenterX,
      stageFloorY + 6,
      poolRx,
    );
    poolGrad.addColorStop(0, `rgba(255, 248, 200, ${(0.56 + beatPulse * 0.24).toFixed(3)})`);
    poolGrad.addColorStop(0.65, 'rgba(255, 214, 236, 0.28)');
    poolGrad.addColorStop(1, 'rgba(255, 214, 236, 0)');
    c.fillStyle = poolGrad;
    c.beginPath();
    c.ellipse(layout.stageCenterX, stageFloorY + 6, poolRx, poolRy, 0, 0, Math.PI * 2);
    c.fill();

    // Twinkling mini pastel stage footlights along the curved edge
    const lightCount = width >= 768 ? 11 : 7;
    for (let i = 0; i < lightCount; i++) {
      const t = (i + 0.5) / lightCount;
      const lx = t * width;
      // Evaluate quadratic curve from (0, stageFloorY+18) through (width/2, stageFloorY-22) to (width, stageFloorY+18)
      const inv = 1 - t;
      const ly =
        inv * inv * (stageFloorY + 18) +
        2 * inv * t * (stageFloorY - 22) +
        t * t * (stageFloorY + 18) +
        5;
      const glow = 0.55 + 0.45 * Math.sin(elapsed * 3.6 + i * 0.85) + beatPulse * 0.25;
      c.fillStyle = `rgba(255, 240, 168, ${clamp(glow * 0.55, 0, 0.9).toFixed(3)})`;
      c.beginPath();
      c.arc(lx, ly, 7, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#FFFDF0';
      c.beginPath();
      c.arc(lx, ly, 3.2, 0, Math.PI * 2);
      c.fill();
    }

    c.restore();
  }

  function drawStageCurtainsAndFairyLights(
    c: CanvasRenderingContext2D,
    layout: StageLayout,
  ): void {
    const cw = layout.curtainWidth;

    c.save();

    // 1. Warm fairy lights strung gently across the upper theater arch!
    const archStartX = cw * 0.55;
    const archEndX = width - cw * 0.55;
    const archTopY = layout.isCompactLandscape ? 10 : 14;
    const sagY = layout.isCompactLandscape ? 46 : 68;

    c.beginPath();
    c.moveTo(archStartX, archTopY);
    c.quadraticCurveTo(width * 0.5, sagY, archEndX, archTopY);
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(218, 168, 118, 0.62)';
    c.stroke();

    const bulbCount = width >= 768 ? 15 : 11;
    const bulbColors = ['#FFF6B8', '#FFD1E8', '#FFE066', '#C8EEFF', '#E5C6FF'] as const;
    for (let i = 0; i < bulbCount; i++) {
      const t = (i + 0.5) / bulbCount;
      const inv = 1 - t;
      const bx = inv * inv * archStartX + 2 * inv * t * (width * 0.5) + t * t * archEndX;
      const by = inv * inv * archTopY + 2 * inv * t * sagY + t * t * archTopY;
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 3.8 + i * 0.95) + beatPulse * 0.28;
      const haloR = (8 + twinkle * 5) * (layout.isCompactLandscape ? 0.78 : 1);

      const halo = c.createRadialGradient(bx, by, 1, bx, by, haloR);
      halo.addColorStop(0, `rgba(255, 248, 196, ${clamp(twinkle * 0.85, 0, 1).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(255, 240, 180, 0)');
      c.fillStyle = halo;
      c.beginPath();
      c.arc(bx, by, haloR, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = bulbColors[i % bulbColors.length];
      c.beginPath();
      c.arc(bx, by, layout.isCompactLandscape ? 3.2 : 4, 0, Math.PI * 2);
      c.fill();
    }

    // 2. Soft pastel rose-pink velvet stage curtains framing left & right edges
    const drawSideCurtain = (side: -1 | 1): void => {
      c.save();
      if (side === 1) {
        c.translate(width, 0);
        c.scale(-1, 1);
      }

      const tieY = layout.stageFloorY * 0.66;
      const sway = Math.sin(elapsed * 1.15 + side) * 2.5;

      // Main draped velvet curtain silhouette
      const grad = c.createLinearGradient(0, 0, cw * 1.35, 0);
      grad.addColorStop(0, '#E3689F');
      grad.addColorStop(0.45, '#FF96C4');
      grad.addColorStop(0.82, '#FFB5D7');
      grad.addColorStop(1, '#F27EB2');

      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(cw * 1.28, 0);
      c.bezierCurveTo(cw * 1.18, tieY * 0.42, cw * 0.82 + sway, tieY * 0.82, cw * 0.56, tieY);
      c.bezierCurveTo(cw * 0.92 + sway, tieY + (height - tieY) * 0.35, cw * 0.74, height * 0.82, cw * 0.52, height);
      c.lineTo(0, height);
      c.closePath();
      c.fillStyle = grad;
      c.fill();

      // Soft scalloped velvet fold highlight lines
      c.strokeStyle = 'rgba(255, 240, 248, 0.42)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cw * 0.42, 0);
      c.quadraticCurveTo(cw * 0.52 + sway * 0.5, tieY * 0.65, cw * 0.32, tieY);
      c.quadraticCurveTo(cw * 0.46 + sway * 0.5, tieY + (height - tieY) * 0.45, cw * 0.22, height);
      c.stroke();

      c.strokeStyle = 'rgba(148, 46, 98, 0.25)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(cw * 1.28, 0);
      c.bezierCurveTo(cw * 1.18, tieY * 0.42, cw * 0.82 + sway, tieY * 0.82, cw * 0.56, tieY);
      c.bezierCurveTo(cw * 0.92 + sway, tieY + (height - tieY) * 0.35, cw * 0.74, height * 0.82, cw * 0.52, height);
      c.stroke();

      // Golden satin curtain tie-back sash & bow
      c.strokeStyle = '#FFD166';
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, tieY - 4);
      c.quadraticCurveTo(cw * 0.32, tieY + 5, cw * 0.58, tieY);
      c.stroke();

      c.fillStyle = '#FFE066';
      c.strokeStyle = '#B87A08';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(cw * 0.56, tieY, 5.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.restore();
    };

    drawSideCurtain(-1);
    drawSideCurtain(1);

    c.restore();
  }

  function drawRainbowGallopTrail(c: CanvasRenderingContext2D): void {
    if (rainbowTrail.length < 2) return;

    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    for (let band = 0; band < RAINBOW_BANDS.length; band++) {
      const offset = (band - 2.5) * 4.2;
      for (let i = 1; i < rainbowTrail.length; i++) {
        const prev = rainbowTrail[i - 1];
        const curr = rainbowTrail[i];
        const alpha = clamp(1 - curr.age / 0.75, 0, 1) * 0.65;
        if (alpha <= 0.02) continue;

        c.beginPath();
        c.moveTo(prev.x, prev.y + offset);
        c.lineTo(curr.x, curr.y + offset);
        c.strokeStyle = RAINBOW_BANDS[band];
        c.globalAlpha = alpha;
        c.lineWidth = 4.2 * (0.45 + 0.55 * (i / rainbowTrail.length));
        c.stroke();
      }
    }

    c.restore();
  }

  function drawStageUnicorn(
    c: CanvasRenderingContext2D,
    layout: StageLayout,
  ): void {
    const unicornCfg: UnicornConfig = ctx.getUnicorn();
    const uScale = layout.unicornScale;

    if (phase === 'finale' || phase === 'celebrating') {
      // TRIUMPHANT RAINBOW GALLOP FINALE CHOREOGRAPHY!
      let ux = layout.stageCenterX;
      let uy = layout.unicornStandY;
      let tilt = 0;
      let anim: UnicornAnim = 'happy';
      let bounceOffset = 0;

      if (finaleElapsed < FINALE_HOP_DURATION) {
        // Stage A: Joyful leap from center stage onto the left base of the Rainbow Arch!
        const t = easeInOutSine(finaleElapsed / FINALE_HOP_DURATION);
        const leftStart = sampleRainbowSurface(layout, 0.03);
        const targetX = leftStart.x + leftStart.nx * 44 * uScale;
        const targetY = leftStart.y + leftStart.ny * 44 * uScale;

        ux = lerp(layout.stageCenterX, targetX, t);
        uy = lerp(layout.unicornStandY, targetY, t) - Math.sin(t * Math.PI) * 76 * uScale;
        tilt = lerp(-0.18, clamp(leftStart.tangentAngle, -0.62, 0.62), t);
        anim = 'jump';
      } else if (finaleElapsed < FINALE_HOP_DURATION + FINALE_GALLOP_DURATION) {
        // Stage B: Galloping triumphantly all the way UP, OVER, and DOWN the completed Rainbow!
        const rawU = (finaleElapsed - FINALE_HOP_DURATION) / FINALE_GALLOP_DURATION;
        const easedU = lerp(rawU, easeInOutSine(rawU), 0.35);
        const surf = sampleRainbowSurface(layout, lerp(0.03, 0.97, easedU));
        const hoofOffset = 44 * uScale;
        const gallopHop = Math.abs(Math.sin(rawU * Math.PI * 6)) * 18 * uScale;

        ux = surf.x + surf.nx * (hoofOffset + gallopHop);
        uy = surf.y + surf.ny * (hoofOffset + gallopHop);
        tilt = clamp(surf.tangentAngle, -0.64, 0.64);
        anim = rawU > 0.36 && rawU < 0.64 ? 'jump' : 'trot';
      } else {
        // Stage C: Joyful victory prance on the right cloud base!
        const pranceT = clamp(
          (finaleElapsed - FINALE_HOP_DURATION - FINALE_GALLOP_DURATION) / FINALE_PRANCE_DURATION,
          0,
          1,
        );
        const rightEnd = sampleRainbowSurface(layout, 0.97);
        const startX = rightEnd.x + rightEnd.nx * 44 * uScale;
        const startY = rightEnd.y + rightEnd.ny * 44 * uScale;
        const landX = lerp(startX, Math.min(width - 70, layout.archCx + layout.archRx * 0.72), easeOutCubic(pranceT));
        const landY = lerp(startY, layout.unicornStandY, easeOutCubic(pranceT));

        ux = landX;
        uy = landY - Math.sin(pranceT * Math.PI) * 36 * uScale;
        tilt = lerp(0.28, 0, easeOutCubic(pranceT));
        anim = 'happy';
        bounceOffset = Math.sin(elapsed * 8) * 3;
      }

      drawRainbowGallopTrail(c);

      const pose: UnicornPose = {
        x: ux,
        y: uy,
        scale: uScale,
        facing: 1,
        anim,
        time: elapsed,
        tilt,
        bounceOffset,
      };
      drawUnicorn(c, unicornCfg, pose);
      return;
    }

    // REGULAR STAGE BALLET CHOREOGRAPHY (Idle rhythm sway, Twirl, Leap, Bow)
    let ux = layout.stageCenterX;
    let uy = layout.unicornStandY;
    let anim: UnicornAnim = 'idle';
    let tilt = Math.sin(idleBouncePhase * 2.3) * 0.03;
    let bounceOffset = -Math.abs(Math.sin(idleBouncePhase * (Math.PI / BEAT_INTERVAL))) * 5 * uScale;
    let twirlScaleX = 1;
    let leapHeight = 0;

    if (currentMove) {
      const p = clamp(currentMove.elapsed / currentMove.duration, 0, 1);
      const amp = currentMove.isFullHit ? 1.0 : 0.56;

      if (currentMove.move === 'twirl') {
        // Smooth ballerina pirouette spin (360° horizontal scale spin!)
        const spinEase = easeInOutSine(p);
        const rawCos = Math.cos(spinEase * Math.PI * 2);
        twirlScaleX = Math.abs(rawCos) < 0.08 ? (rawCos >= 0 ? 0.08 : -0.08) : rawCos;
        leapHeight = Math.sin(p * Math.PI) * 26 * uScale * amp;
        uy -= leapHeight;
        anim = 'happy';
        tilt = Math.sin(p * Math.PI * 2) * 0.08 * amp;
        bounceOffset = 0;

        // Orbiting rose-pink ballet ribbon swirl behind/around the pirouette!
        c.save();
        c.strokeStyle = `rgba(255, 107, 157, ${(Math.sin(p * Math.PI) * 0.72).toFixed(3)})`;
        c.lineWidth = 4.5 * uScale;
        c.lineCap = 'round';
        c.beginPath();
        c.ellipse(
          ux,
          uy + 8 * uScale,
          64 * uScale * amp,
          18 * uScale,
          -0.14,
          p * Math.PI * 3,
          p * Math.PI * 3 + Math.PI * 1.25,
        );
        c.stroke();
        c.restore();
      } else if (currentMove.move === 'leap') {
        // Graceful grand jeté ballet leap!
        const arc = Math.sin(p * Math.PI);
        leapHeight = arc * (layout.isCompactLandscape ? 58 : 84) * uScale * amp;
        ux += Math.sin(p * Math.PI * 2) * 22 * uScale * amp;
        uy -= leapHeight;
        anim = 'jump';
        tilt = (0.5 - p) * 0.34 * amp - 0.06;
        bounceOffset = 0;

        // Golden starburst aura under the soaring leap!
        if (currentMove.isFullHit) {
          c.save();
          const auraR = (38 + arc * 34) * uScale;
          const aura = c.createRadialGradient(ux, uy, 4, ux, uy, auraR);
          aura.addColorStop(0, `rgba(255, 240, 148, ${(arc * 0.55).toFixed(3)})`);
          aura.addColorStop(1, 'rgba(255, 214, 70, 0)');
          c.fillStyle = aura;
          c.beginPath();
          c.arc(ux, uy, auraR, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
      } else {
        // Adorable ballet curtsy / révérence & happy prance!
        if (p < 0.56) {
          const dip = Math.sin((p / 0.56) * Math.PI);
          uy += dip * 14 * uScale * amp;
          tilt = dip * 0.22 * amp;
          anim = 'munch';
          bounceOffset = 0;
        } else {
          const riseP = (p - 0.56) / 0.44;
          const hop = Math.sin(riseP * Math.PI);
          leapHeight = hop * 22 * uScale * amp;
          uy -= leapHeight;
          tilt = -hop * 0.08 * amp;
          anim = 'happy';
          bounceOffset = 0;
        }
      }
    }

    // Soft oval stage shadow directly under the unicorn's hooves
    const shadowScale = clamp(1 - leapHeight / (130 * uScale), 0.48, 1);
    c.save();
    c.fillStyle = `rgba(118, 66, 134, ${(0.18 * shadowScale).toFixed(3)})`;
    c.beginPath();
    c.ellipse(
      ux,
      layout.stageFloorY + 2 * uScale,
      48 * uScale * shadowScale,
      11 * uScale * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.restore();

    // Draw customized unicorn (supporting horizontal pirouette spin transform!)
    c.save();
    c.translate(ux, uy);
    c.scale(twirlScaleX, 1);
    const pose: UnicornPose = {
      x: 0,
      y: 0,
      scale: uScale,
      facing: 1,
      anim,
      time: elapsed,
      tilt,
      bounceOffset,
    };
    drawUnicorn(c, unicornCfg, pose);
    c.restore();
  }

  function drawRhythmLanesAndNotes(
    c: CanvasRenderingContext2D,
    layout: StageLayout,
  ): void {
    if (lanesOpacity <= 0.01) return;

    const { laneTopY, hitLineY, ringRadius, laneXs, laneWidth } = layout;
    const laneHeight = Math.max(80, hitLineY - laneTopY);

    c.save();
    c.globalAlpha = lanesOpacity;

    // 1. Draw the 3 soft translucent vertical pastel ribbon lanes & Golden Beat Target Rings
    for (let i = 0; i < 3; i++) {
      const spec = BALLET_LANES[i];
      const lx = laneXs[i];
      const isReady = laneReadyState[i];
      const hitGlow = laneHitGlow[i];
      const ribbonW = laneWidth * 0.64;

      // Soft translucent vertical ribbon (extra airy on compact landscape so unicorn shines through!)
      c.save();
      c.globalAlpha = lanesOpacity * (layout.isCompactLandscape ? 0.52 : 1);
      const ribGrad = c.createLinearGradient(lx, laneTopY, lx, hitLineY + ringRadius);
      ribGrad.addColorStop(0, spec.ribbonTop);
      ribGrad.addColorStop(0.7, spec.ribbonBottom);
      ribGrad.addColorStop(1, 'rgba(255, 255, 255, 0.42)');
      c.fillStyle = ribGrad;
      drawPillRect(
        c,
        lx - ribbonW * 0.5,
        laneTopY,
        ribbonW,
        laneHeight + ringRadius * 0.9,
        ribbonW * 0.5,
      );
      c.fill();

      // Subtle sparkling center guide line down the ribbon
      c.setLineDash([5, 9]);
      c.lineDashOffset = -elapsed * 26;
      c.beginPath();
      c.moveTo(lx, laneTopY + 12);
      c.lineTo(lx, hitLineY - ringRadius);
      c.lineWidth = 2;
      c.strokeStyle = isReady ? 'rgba(255, 232, 128, 0.85)' : 'rgba(255, 255, 255, 0.52)';
      c.stroke();
      c.restore();

      // Golden Beat Target Ring right above each Ballet Move Button!
      const ringPulse = isReady
        ? 1.12 + 0.08 * Math.sin(elapsed * 14)
        : 1 + beatPulse * 0.05;
      const r = ringRadius * ringPulse;

      // Radiant golden glow aura when a note enters the generous timing window!
      if (isReady || hitGlow > 0.02) {
        const glowAmt = Math.max(isReady ? 0.85 : 0, hitGlow);
        const halo = c.createRadialGradient(lx, hitLineY, r * 0.4, lx, hitLineY, r * 2.15);
        halo.addColorStop(0, `rgba(255, 238, 128, ${(glowAmt * 0.85).toFixed(3)})`);
        halo.addColorStop(0.55, `rgba(255, 200, 66, ${(glowAmt * 0.42).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(255, 200, 66, 0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(lx, hitLineY, r * 2.15, 0, Math.PI * 2);
        c.fill();
      }

      // Soft translucent ring backdrop
      c.fillStyle = isReady
        ? 'rgba(255, 250, 206, 0.72)'
        : 'rgba(255, 253, 249, 0.56)';
      c.beginPath();
      c.arc(lx, hitLineY, r, 0, Math.PI * 2);
      c.fill();

      // Outer golden target ring stroke
      c.lineWidth = isReady ? 5.5 : 3.8;
      c.strokeStyle = isReady ? '#FFD43B' : 'rgba(255, 214, 102, 0.86)';
      c.beginPath();
      c.arc(lx, hitLineY, r, 0, Math.PI * 2);
      c.stroke();

      // Crisp inner lane-colored accent ring
      c.lineWidth = 2.2;
      c.strokeStyle = isReady ? '#FFFFFF' : spec.main;
      c.beginPath();
      c.arc(lx, hitLineY, r - 4, 0, Math.PI * 2);
      c.stroke();

      // Subtle ghost icon inside the empty ring so the lane matches the button below
      c.save();
      c.globalAlpha = lanesOpacity * (isReady ? 0.52 : 0.28);
      c.font = `${Math.round(ringRadius * 0.92)}px 'Fredoka', sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(spec.emoji, lx, hitLineY + 1);
      c.restore();

      // Tiny dancing sparkles around the ring when ready to tap!
      if (isReady) {
        for (let s = 0; s < 4; s++) {
          const a = elapsed * 3.8 + (s * Math.PI) / 2;
          const sx = lx + Math.cos(a) * (r + 7);
          const sy = hitLineY + Math.sin(a) * (r + 7);
          drawFourPointSparkle(c, sx, sy, 4.8, '#FFF7B8', a);
        }
      }
    }

    // 2. Draw expanding celebratory ring bursts
    for (const b of ringBursts) {
      const t = clamp(b.age / b.duration, 0, 1);
      const r = lerp(ringRadius, b.maxRadius, easeOutCubic(t));
      c.save();
      c.globalAlpha = lanesOpacity * (1 - t);
      c.strokeStyle = b.color;
      c.lineWidth = 5 * (1 - t * 0.7);
      c.beginPath();
      c.arc(b.x, b.y, r, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // 3. Draw gliding Ballet Note Orbs descending smoothly down their lanes!
    for (const n of notes) {
      const spec = BALLET_LANES[n.lane];
      const lx = laneXs[n.lane];
      const timeToBeat = n.beatTime - songTime;
      const progress = 1 - timeToBeat / NOTE_TRAVEL_TIME;

      if (progress < -0.05) continue;

      const ny = laneTopY + progress * (hitLineY - laneTopY);

      if (n.state === 'hit') {
        const t = clamp(n.hitAnim, 0, 1);
        const popR = ringRadius * (1 + t * 0.85);
        c.save();
        c.globalAlpha = lanesOpacity * (1 - t);
        c.fillStyle = '#FFF5B8';
        c.beginPath();
        c.arc(lx, hitLineY, popR, 0, Math.PI * 2);
        c.fill();
        drawFourPointSparkle(c, lx, hitLineY, popR * 1.1, '#FFE066', t * 2);
        c.restore();
        continue;
      }

      if (n.state === 'faded') {
        const t = clamp(n.fadeAnim, 0, 1);
        const fadeY = hitLineY + 14 + t * 18;
        c.save();
        c.globalAlpha = lanesOpacity * (1 - t) * 0.65;
        c.fillStyle = spec.light;
        c.beginPath();
        c.arc(lx, fadeY, ringRadius * 0.65 * (1 - t * 0.4), 0, Math.PI * 2);
        c.fill();
        c.restore();
        continue;
      }

      const inWindow = timeToBeat <= HIT_EARLY_WINDOW && timeToBeat >= -HIT_LATE_WINDOW;
      const enterFade = clamp(progress * 6, 0, 1);
      const orbScale = inWindow ? 1.14 + 0.06 * Math.sin(elapsed * 16) : 0.94 + enterFade * 0.06;
      const orbR = ringRadius * 0.86 * orbScale;

      c.save();
      c.globalAlpha = lanesOpacity * enterFade;

      // Soft pastel comet tail trailing behind the descending orb
      const tailLen = Math.min(48, Math.max(12, progress * 46));
      const tailGrad = c.createLinearGradient(lx, ny - tailLen, lx, ny);
      tailGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      tailGrad.addColorStop(1, spec.glow);
      c.fillStyle = tailGrad;
      c.beginPath();
      c.moveTo(lx - orbR * 0.55, ny);
      c.quadraticCurveTo(lx, ny - tailLen * 1.2, lx + orbR * 0.55, ny);
      c.closePath();
      c.fill();

      // Golden timing glow when inside the generous hit window
      if (inWindow) {
        const halo = c.createRadialGradient(lx, ny, orbR * 0.4, lx, ny, orbR * 1.75);
        halo.addColorStop(0, 'rgba(255, 246, 168, 0.92)');
        halo.addColorStop(1, 'rgba(255, 214, 70, 0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(lx, ny, orbR * 1.75, 0, Math.PI * 2);
        c.fill();
      }

      // Glossy 3D pastel candy orb body
      const orbGrad = c.createRadialGradient(
        lx - orbR * 0.3,
        ny - orbR * 0.32,
        orbR * 0.14,
        lx,
        ny,
        orbR,
      );
      orbGrad.addColorStop(0, '#FFFFFF');
      orbGrad.addColorStop(0.28, spec.light);
      orbGrad.addColorStop(0.76, spec.main);
      orbGrad.addColorStop(1, spec.dark);

      c.fillStyle = orbGrad;
      c.beginPath();
      c.arc(lx, ny, orbR, 0, Math.PI * 2);
      c.fill();

      // Crisp white/gold rim
      c.lineWidth = inWindow ? 4 : 3;
      c.strokeStyle = inWindow ? '#FFF4A3' : '#FFFFFF';
      c.stroke();

      // Specular glossy candy highlight dot
      c.fillStyle = 'rgba(255, 255, 255, 0.72)';
      c.beginPath();
      c.ellipse(lx - orbR * 0.28, ny - orbR * 0.34, orbR * 0.28, orbR * 0.14, -0.5, 0, Math.PI * 2);
      c.fill();

      // Matching Ballet Move Icon centered cleanly inside the orb
      c.font = `${Math.round(orbR * 1.06)}px 'Fredoka', sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(spec.emoji, lx, ny + 1);

      c.restore();
    }

    c.restore();
  }

  function drawFloatingEffects(
    c: CanvasRenderingContext2D,
    layout: StageLayout,
  ): void {
    // 1. Floating pastel musical notes
    for (const fn of floatingNotes) {
      const t = clamp(fn.life / fn.maxLife, 0, 1);
      const alpha = t < 0.15 ? t / 0.15 : clamp(1 - (t - 0.35) / 0.65, 0, 1);
      c.save();
      c.globalAlpha = alpha;
      c.font = `700 ${Math.round(fn.size)}px 'Fredoka', sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#FFFFFF';
      c.strokeStyle = fn.color;
      c.lineWidth = 3.5;
      c.strokeText(fn.symbol, fn.x, fn.y);
      c.fillText(fn.symbol, fn.x, fn.y);
      c.restore();
    }

    // 2. Joyful Bravo / Sparkle floating shimmer pills
    for (const b of floatingBadges) {
      const t = clamp(b.life / b.maxLife, 0, 1);
      const alpha = t < 0.16 ? t / 0.16 : clamp(1 - (t - 0.4) / 0.6, 0, 1);
      const pop = 0.84 + 0.28 * Math.sin(Math.min(1, t * 2.8) * Math.PI * 0.5);
      const fontSize = Math.round(clamp(22 * layout.unicornScale, 17, 26));

      c.save();
      c.globalAlpha = alpha;
      c.translate(b.x, b.y);
      c.scale(pop, pop);

      c.font = `700 ${fontSize}px 'Fredoka', ui-rounded, sans-serif`;
      const textW = c.measureText(b.text).width;
      const pillW = Math.max(58, textW + 26);
      const pillH = Math.max(32, fontSize + 14);

      c.fillStyle = 'rgba(255, 253, 249, 0.92)';
      c.strokeStyle = '#FFD95A';
      c.lineWidth = 2.6;
      drawPillRect(c, -pillW * 0.5, -pillH * 0.5, pillW, pillH, pillH * 0.5);
      c.fill();
      c.stroke();

      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = b.color;
      c.fillText(b.text, 0, 1);
      c.restore();
    }
  }

  function render(): void {
    const c = canvasCtx;
    if (!c) return;

    const layout = computeLayout();

    c.save();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Enchanted pastel sky, drifting clouds & stage spotlight
    drawStageBackdropAndSpotlight(c, layout);

    // 2. Progressive Rainbow Arch (builds over 12 moves -> shines at 12/12!)
    drawProgressiveRainbowArch(c, layout);

    // 3. Cozy pastel ballet meadow/theater dance floor & footlights
    drawBalletStageFloor(c, layout);

    // 4. Pastel stage curtains & glowing fairy lights framing the proscenium
    drawStageCurtainsAndFairyLights(c, layout);

    // 5. Customized dancing unicorn (center-stage ballet or galloping over the rainbow!)
    drawStageUnicorn(c, layout);

    // 6. 3 Translucent Rhythm Lanes, Golden Beat Target Rings & Gliding Ballet Note Orbs
    drawRhythmLanesAndNotes(c, layout);

    // 7. Floating musical notes & Bravo shimmer badges
    drawFloatingEffects(c, layout);

    // 8. Sparkles, hearts, confetti & cloud puffs
    particles.draw(c);

    c.restore();
  }

  // ==========================================================================
  // Resize & Animation Frame Loop
  // ==========================================================================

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

    measureDockGeometry();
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
  // DOM Assembly & Lifecycle (Zero Keyboard Listeners!)
  // ==========================================================================

  function handleBackClick(): void {
    ctx.sound.unlock();
    ctx.sound.playTap();
    ctx.navigate('map');
  }

  const handleWindowResize = (): void => {
    resizeCanvas();
  };

  function buildDom(): HTMLDivElement {
    const screen = document.createElement('div');
    screen.className = 'game-screen rainbow-ballet-screen';

    const styleEl = document.createElement('style');
    styleEl.textContent = SCOPED_CSS;
    screen.appendChild(styleEl);

    const gameCanvas = document.createElement('canvas');
    gameCanvas.className = 'game-canvas rb-canvas';
    screen.appendChild(gameCanvas);

    // Top HUD with guaranteed clearance for .global-audio-hud
    const hud = document.createElement('header');
    hud.className = 'game-hud rb-hud';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'hud-back-btn rb-back-btn';
    backBtn.setAttribute('aria-label', 'Back to Map');
    backBtn.textContent = '🗺️';
    backBtn.addEventListener('click', handleBackClick);
    hud.appendChild(backBtn);
    backBtnEl = backBtn;

    const progressWrap = document.createElement('div');
    progressWrap.className = 'rb-progress-wrap';

    const progressPill = document.createElement('div');
    progressPill.className = 'hud-progress hud-pill rb-progress-pill';
    progressPillEl = progressPill;

    const gemGrid = document.createElement('div');
    gemGrid.className = 'rb-gem-grid';
    gemGrid.setAttribute('aria-hidden', 'true');

    gemSlots = [];
    for (let i = 0; i < targetCount; i++) {
      const slot = document.createElement('span');
      slot.className = 'rb-gem-slot';
      slot.style.setProperty('--gem-color', HUD_GEM_COLORS[i % HUD_GEM_COLORS.length]);
      slot.dataset.lit = 'false';
      gemSlots.push(slot);
      gemGrid.appendChild(slot);
    }

    const badge = document.createElement('span');
    badge.className = 'rb-count-badge';
    badge.textContent = `0 / ${targetCount}`;
    countBadgeEl = badge;

    progressPill.appendChild(gemGrid);
    progressPill.appendChild(badge);
    progressWrap.appendChild(progressPill);
    hud.appendChild(progressWrap);
    screen.appendChild(hud);

    // Bottom 3 Big Tactile Color-Coded Ballet Move Buttons
    const dock = document.createElement('div');
    dock.className = 'rb-dock';
    dockEl = dock;

    const btnRow = document.createElement('div');
    btnRow.className = 'rb-btn-row';

    moveBtnEls = [];
    moveBtnHandlers = [];

    for (const spec of BALLET_LANES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rb-move-btn';
      btn.dataset.move = spec.id;
      btn.setAttribute('aria-label', spec.label);
      btn.style.setProperty('--btn-main', spec.main);
      btn.style.setProperty('--btn-light', spec.light);
      btn.style.setProperty('--btn-dark', spec.dark);

      const emojiSpan = document.createElement('span');
      emojiSpan.className = 'rb-btn-emoji';
      emojiSpan.setAttribute('aria-hidden', 'true');
      emojiSpan.textContent = spec.emoji;

      const labelSpan = document.createElement('span');
      labelSpan.className = 'rb-btn-label';
      labelSpan.textContent = spec.label;

      btn.appendChild(emojiSpan);
      btn.appendChild(labelSpan);

      const handler = (e: PointerEvent): void => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        handleLaneTap(spec.index);
      };
      btn.addEventListener('pointerdown', handler, { passive: false });

      moveBtnEls.push(btn);
      moveBtnHandlers.push(handler);
      btnRow.appendChild(btn);
    }

    dock.appendChild(btnRow);
    screen.appendChild(dock);

    canvas = gameCanvas;
    canvasCtx = gameCanvas.getContext('2d');
    return screen;
  }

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

      // Re-measure dock after first paint so lanes align with buttons pixel-perfectly
      scheduleTimeout(() => {
        measureDockGeometry();
      }, 32);

      if (canvas) {
        canvas.addEventListener('pointerdown', handleCanvasPointerDown, { passive: false });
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
        canvas.removeEventListener('pointerdown', handleCanvasPointerDown);
      }

      for (let i = 0; i < moveBtnEls.length; i++) {
        const btn = moveBtnEls[i];
        const handler = moveBtnHandlers[i];
        if (btn && handler) {
          btn.removeEventListener('pointerdown', handler);
        }
      }
      moveBtnEls = [];
      moveBtnHandlers = [];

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
      notes = [];
      clouds = [];
      floatingNotes = [];
      floatingBadges = [];
      ringBursts = [];
      rainbowTrail = [];
      currentMove = null;

      if (root && root.parentElement) {
        root.parentElement.removeChild(root);
      }

      root = null;
      canvas = null;
      canvasCtx = null;
      dockEl = null;
      progressPillEl = null;
      countBadgeEl = null;
      gemSlots = [];
    },
  };
}
