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
  drawRainbowArc,
  drawRollingHills,
  drawStorybookSky,
} from '../graphics/particles';

// ============================================================================
// Constants & Tuning (5-year-old friendly, responsive world units)
// ============================================================================

const CHALLENGE_ID = 'rainbow-course' as const;

/** Forward running speed in world units per second (~38s total course). */
const RUN_SPEED = 225;
const FINISH_X = 8600;
const MID_CHEER_X = 4150;

/** Forgiving, floaty jump & flutter physics in world units. */
const GRAVITY = 1350;
const JUMP_VELOCITY = 610;
const FLUTTER_MIN_VELOCITY = 420;
const FLUTTER_BOOST = 260;
const FLUTTER_MAX_ALTITUDE = 265;
const TRAMPOLINE_VELOCITY = 730;
const BOING_HOP_VELOCITY = 290;

/** Input forgiveness windows (seconds). */
const JUMP_BUFFER_SECONDS = 0.14;
const COYOTE_TIME_SECONDS = 0.085;
const FLUTTER_MIN_AIR_TIME = 0.11;
const FLUTTER_LANDING_GUARD_ALT = 28;

/** Harmless boing & shimmer immunity durations (seconds). */
const BOING_ANIM_DURATION = 0.58;
const SHIMMER_IMMUNITY_DURATION = 1.15;

/** Vertical offset from unicorn center to hooves at scale = 1. */
const UNICORN_FOOT_OFFSET = 50;
const UNICORN_BODY_CENTER_ALT = 48;

const RAINBOW_STRIPE_COLORS = [
  '#FF9BB8',
  '#FFBE8A',
  '#FFE885',
  '#9BE8B0',
  '#8FD3FE',
  '#C9A4FF',
] as const;

const PENNANT_COLORS = [
  '#FF86B7',
  '#FFD166',
  '#7CE5A3',
  '#7CC6FE',
  '#C89BFF',
  '#FFA97A',
] as const;

const FLOWER_COLORS = [
  '#FF8FB8',
  '#FFE066',
  '#A5D8FF',
  '#D0BFFF',
  '#FFFFFF',
  '#FFC078',
] as const;

const STAR_COLORS = [
  '#FFD93D',
  '#FF85C0',
  '#74C0FC',
  '#B197FC',
  '#63E6BE',
  '#FFA94D',
] as const;

// ============================================================================
// Internal Data Structures
// ============================================================================

type ObstacleKind = 'puddle' | 'log' | 'hurdle' | 'trampoline';

interface ObstacleBlueprint {
  readonly x: number;
  readonly kind: ObstacleKind;
}

interface CourseObstacle {
  readonly id: number;
  readonly x: number;
  readonly kind: ObstacleKind;
  readonly hitHalfWidth: number;
  readonly hitHeight: number;
  bumped: boolean;
  cleared: boolean;
  reactTime: number;
  bounceCooldown: number;
}

interface StarBlueprint {
  readonly x: number;
  readonly alt: number;
  readonly colorIndex: number;
}

interface CourseStar {
  readonly id: number;
  readonly baseX: number;
  readonly baseAlt: number;
  x: number;
  alt: number;
  readonly color: string;
  readonly phase: number;
  collected: boolean;
  collectAnim: number;
}

interface RainbowBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  hue: number;
}

interface FloatingBadge {
  x: number;
  y: number;
  vy: number;
  text: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface ParallaxCloud {
  offset: number;
  yRatio: number;
  scale: number;
  speed: number;
  opacity: number;
}

interface MeadowFlower {
  x: number;
  row: 'top' | 'bottom';
  offsetY: number;
  color: string;
  size: number;
  phase: number;
}

type GamePhase = 'running' | 'celebrating';

// ============================================================================
// Handcrafted Storybook Course Layout (13 obstacles/toys + 12 Rainbow Stars)
// ============================================================================

const OBSTACLE_LAYOUT: readonly ObstacleBlueprint[] = [
  { x: 760, kind: 'puddle' },
  { x: 1320, kind: 'log' },
  { x: 1900, kind: 'trampoline' },
  { x: 2680, kind: 'hurdle' },
  { x: 3240, kind: 'puddle' },
  { x: 3800, kind: 'log' },
  { x: 4420, kind: 'trampoline' },
  { x: 5200, kind: 'hurdle' },
  { x: 5760, kind: 'puddle' },
  { x: 6320, kind: 'log' },
  { x: 6900, kind: 'trampoline' },
  { x: 7580, kind: 'hurdle' },
  { x: 8060, kind: 'puddle' },
];

const STAR_LAYOUT: readonly StarBlueprint[] = [
  { x: 760, alt: 152, colorIndex: 0 },
  { x: 1320, alt: 162, colorIndex: 1 },
  { x: 2010, alt: 258, colorIndex: 2 },
  { x: 2095, alt: 212, colorIndex: 3 },
  { x: 2680, alt: 166, colorIndex: 4 },
  { x: 3240, alt: 152, colorIndex: 5 },
  { x: 4530, alt: 258, colorIndex: 0 },
  { x: 4615, alt: 212, colorIndex: 1 },
  { x: 5200, alt: 166, colorIndex: 2 },
  { x: 6320, alt: 162, colorIndex: 3 },
  { x: 7015, alt: 256, colorIndex: 4 },
  { x: 8060, alt: 152, colorIndex: 5 },
];

const PARALLAX_CLOUDS: readonly ParallaxCloud[] = [
  { offset: 90, yRatio: 0.16, scale: 0.85, speed: 14, opacity: 0.78 },
  { offset: 370, yRatio: 0.24, scale: 1.05, speed: 19, opacity: 0.84 },
  { offset: 690, yRatio: 0.13, scale: 0.72, speed: 11, opacity: 0.72 },
  { offset: 980, yRatio: 0.27, scale: 0.94, speed: 22, opacity: 0.82 },
  { offset: 1290, yRatio: 0.19, scale: 1.15, speed: 16, opacity: 0.76 },
];

// ============================================================================
// Pure Helpers
// ============================================================================

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createObstacles(): CourseObstacle[] {
  return OBSTACLE_LAYOUT.map((bp, index) => {
    let hitHalfWidth = 26;
    let hitHeight = 36;
    switch (bp.kind) {
      case 'puddle':
        hitHalfWidth = 30;
        hitHeight = 20;
        break;
      case 'log':
        hitHalfWidth = 24;
        hitHeight = 40;
        break;
      case 'hurdle':
        hitHalfWidth = 22;
        hitHeight = 48;
        break;
      case 'trampoline':
        hitHalfWidth = 48;
        hitHeight = 62;
        break;
    }
    return {
      id: index,
      x: bp.x,
      kind: bp.kind,
      hitHalfWidth,
      hitHeight,
      bumped: false,
      cleared: false,
      reactTime: 0,
      bounceCooldown: 0,
    };
  });
}

function createStars(): CourseStar[] {
  return STAR_LAYOUT.map((bp, index) => ({
    id: index,
    baseX: bp.x,
    baseAlt: bp.alt,
    x: bp.x,
    alt: bp.alt,
    color: STAR_COLORS[bp.colorIndex % STAR_COLORS.length],
    phase: index * 0.9,
    collected: false,
    collectAnim: 0,
  }));
}

function createMeadowFlowers(): MeadowFlower[] {
  const flowers: MeadowFlower[] = [];
  for (let i = 0; i < 42; i++) {
    const pseudo = ((i * 73 + 19) % 100) / 100;
    const pseudo2 = ((i * 41 + 7) % 100) / 100;
    flowers.push({
      x: i * 95 + pseudo * 64,
      row: i % 2 === 0 ? 'top' : 'bottom',
      offsetY: pseudo2,
      color: FLOWER_COLORS[i % FLOWER_COLORS.length],
      size: 5 + (i % 3) * 1.8,
      phase: i * 1.15,
    });
  }
  return flowers;
}

// ============================================================================
// Scoped Component Styles (removed cleanly when root unmounts)
// ============================================================================

const SCOPED_CSS = `
.rc-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  font-family: 'Fredoka', ui-rounded, 'Nunito', system-ui, -apple-system, sans-serif;
  background: linear-gradient(180deg, #b8e4ff 0%, #ffe4f4 100%);
}

.rc-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

.rc-hud {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 10;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: max(12px, env(safe-area-inset-top))
           max(134px, calc(env(safe-area-inset-right) + 134px))
           8px
           max(12px, env(safe-area-inset-left));
  box-sizing: border-box;
}

.rc-back-btn {
  pointer-events: auto;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  min-width: 54px;
  min-height: 54px;
  border-radius: 50%;
  border: 3px solid #ffffff;
  background: linear-gradient(180deg, #fffdf9 0%, #ffe8f5 100%);
  box-shadow: 0 4px 12px rgba(90, 61, 102, 0.22), inset 0 -3px 0 rgba(243, 168, 203, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 27px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.rc-back-btn:active {
  transform: scale(0.9);
  box-shadow: 0 2px 6px rgba(90, 61, 102, 0.22);
}

.rc-center-hud {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 450px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(255, 253, 249, 0.88);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 3px solid rgba(255, 255, 255, 0.96);
  border-radius: 999px;
  padding: 6px 10px 6px 12px;
  box-shadow: 0 4px 14px rgba(90, 61, 102, 0.16);
  box-sizing: border-box;
}

.rc-track-wrap {
  position: relative;
  flex: 1 1 auto;
  min-width: 50px;
  height: 24px;
  display: flex;
  align-items: center;
  padding-right: 14px;
}

.rc-track-bg {
  position: relative;
  width: 100%;
  height: 12px;
  border-radius: 999px;
  background: #f0e4fa;
  box-shadow: inset 0 2px 4px rgba(90, 61, 102, 0.14);
  overflow: hidden;
}

.rc-track-fill {
  height: 100%;
  width: 0%;
  border-radius: 999px;
  background: linear-gradient(90deg, #ff85b8 0%, #ffb703 25%, #ffe066 45%, #5ce1a5 68%, #6ec6ff 84%, #b388ff 100%);
  transition: width 0.08s linear;
}

.rc-track-unicorn {
  position: absolute;
  top: 50%;
  left: 0%;
  transform: translate(-50%, -54%);
  font-size: 20px;
  line-height: 1;
  filter: drop-shadow(0 2px 3px rgba(90, 61, 102, 0.25));
  pointer-events: none;
  will-change: left;
}

.rc-track-flag {
  position: absolute;
  right: -2px;
  top: 50%;
  transform: translateY(-54%);
  font-size: 18px;
  line-height: 1;
  filter: drop-shadow(0 2px 2px rgba(90, 61, 102, 0.2));
  pointer-events: none;
}

.rc-star-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: linear-gradient(180deg, #fff8d6 0%, #ffe066 100%);
  border: 2px solid #ffffff;
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 17px;
  font-weight: 700;
  color: #5a3d66;
  box-shadow: 0 2px 6px rgba(214, 137, 0, 0.26);
  white-space: nowrap;
}

.rc-star-pill.is-pop {
  animation: rc-star-pop 0.36s cubic-bezier(0.22, 1.4, 0.36, 1);
}

@keyframes rc-star-pop {
  0% { transform: scale(1); }
  45% { transform: scale(1.26); }
  100% { transform: scale(1); }
}

.rc-jump-btn {
  position: absolute;
  z-index: 12;
  pointer-events: auto;
  right: max(18px, calc(env(safe-area-inset-right) + 14px));
  bottom: max(20px, calc(env(safe-area-inset-bottom) + 16px));
  width: 78px;
  height: 78px;
  min-width: 68px;
  min-height: 68px;
  border-radius: 50%;
  border: 4px solid #ffffff;
  background: radial-gradient(circle at 32% 26%, #fff5fb 0%, #ff8fd1 44%, #a879ff 100%);
  box-shadow:
    0 8px 22px rgba(155, 93, 229, 0.38),
    0 0 0 6px rgba(255, 255, 255, 0.35),
    inset 0 -5px 0 rgba(108, 56, 196, 0.24);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  -webkit-tap-highlight-color: transparent;
  animation: rc-jump-pulse 1.9s ease-in-out infinite;
  transition: transform 0.09s ease;
}

.rc-jump-btn.is-pressed {
  animation: none;
  transform: scale(0.88);
}

.rc-jump-btn svg {
  width: 40px;
  height: 40px;
  filter: drop-shadow(0 2px 4px rgba(90, 61, 102, 0.3));
  pointer-events: none;
}

@keyframes rc-jump-pulse {
  0%, 100% {
    transform: scale(1);
    box-shadow:
      0 8px 22px rgba(155, 93, 229, 0.38),
      0 0 0 5px rgba(255, 255, 255, 0.38),
      inset 0 -5px 0 rgba(108, 56, 196, 0.24);
  }
  50% {
    transform: scale(1.07);
    box-shadow:
      0 10px 26px rgba(255, 110, 199, 0.45),
      0 0 0 11px rgba(255, 224, 102, 0.34),
      inset 0 -5px 0 rgba(108, 56, 196, 0.24);
  }
}

@media (min-width: 768px) {
  .rc-hud {
    padding-right: max(172px, calc(env(safe-area-inset-right) + 172px));
  }
}

@media (max-width: 400px) {
  .rc-hud {
    gap: 6px;
    padding-right: max(132px, calc(env(safe-area-inset-right) + 132px));
  }
  .rc-center-hud {
    padding: 5px 8px 5px 10px;
    gap: 6px;
  }
  .rc-track-wrap {
    min-width: 44px;
    padding-right: 12px;
  }
  .rc-star-pill {
    font-size: 15px;
    padding: 3px 8px;
  }
  .rc-jump-btn {
    width: 72px;
    height: 72px;
  }
}
`;

// ============================================================================
// Canvas Drawing Helpers (Storybook Obstacles, Track, Stars & Finish Arch)
// ============================================================================

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rotation: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = rotation + (i * Math.PI) / 5 - Math.PI / 2;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

function drawRainbowTrackAndMeadow(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  groundY: number,
  worldScale: number,
  worldX: number,
  elapsed: number,
  flowers: readonly MeadowFlower[],
): void {
  const trackHalfH = 26 * worldScale;
  const trackTopY = groundY - trackHalfH;
  const trackBottomY = groundY + trackHalfH;
  const vergeTopY = trackTopY - 34 * worldScale;

  // Back sunlit meadow verge behind the rainbow track
  const topMeadowGrad = ctx.createLinearGradient(0, vergeTopY, 0, trackTopY + 6);
  topMeadowGrad.addColorStop(0, '#A6E8AE');
  topMeadowGrad.addColorStop(1, '#82D896');
  ctx.fillStyle = topMeadowGrad;
  ctx.fillRect(0, vergeTopY, width, trackTopY - vergeTopY + 8);

  // Soft pastel curved meadow edge highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(0, vergeTopY, width, 4 * worldScale);

  // Foreground lush meadow below the track
  const bottomMeadowGrad = ctx.createLinearGradient(0, trackBottomY, 0, height);
  bottomMeadowGrad.addColorStop(0, '#7ED692');
  bottomMeadowGrad.addColorStop(0.55, '#68C882');
  bottomMeadowGrad.addColorStop(1, '#54B773');
  ctx.fillStyle = bottomMeadowGrad;
  ctx.fillRect(0, trackBottomY - 2, width, height - trackBottomY + 4);

  // Cream storybook track border shadow & rim
  const borderPad = 5 * worldScale;
  ctx.fillStyle = 'rgba(90, 61, 102, 0.16)';
  ctx.fillRect(
    0,
    trackBottomY + borderPad - 1,
    width,
    5 * worldScale,
  );

  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(
    0,
    trackTopY - borderPad,
    width,
    trackHalfH * 2 + borderPad * 2,
  );

  // 6 candy-pastel rainbow bands running horizontally along the track
  const bandHeight = (trackHalfH * 2) / RAINBOW_STRIPE_COLORS.length;
  for (let i = 0; i < RAINBOW_STRIPE_COLORS.length; i++) {
    ctx.fillStyle = RAINBOW_STRIPE_COLORS[i];
    ctx.fillRect(0, trackTopY + i * bandHeight, width, bandHeight + 0.8);
  }

  // Scrolling diagonal candy shimmer & sparkly pebbles along the rainbow lane
  const shimmerSpacing = 128 * worldScale;
  const scrollPx = (worldX * worldScale) % shimmerSpacing;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, trackTopY, width, trackHalfH * 2);
  ctx.clip();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  for (let sx = -scrollPx - shimmerSpacing; sx < width + shimmerSpacing; sx += shimmerSpacing) {
    ctx.beginPath();
    ctx.moveTo(sx, trackBottomY);
    ctx.lineTo(sx + 24 * worldScale, trackBottomY);
    ctx.lineTo(sx + 48 * worldScale, trackTopY);
    ctx.lineTo(sx + 24 * worldScale, trackTopY);
    ctx.closePath();
    ctx.fill();
  }

  // Tiny twinkling dots on the rainbow track
  const dotSpacing = 96 * worldScale;
  const dotScroll = (worldX * worldScale) % dotSpacing;
  for (let dx = -dotScroll; dx < width + dotSpacing; dx += dotSpacing) {
    const twinkle = 0.45 + 0.45 * Math.sin(elapsed * 4.2 + dx * 0.05);
    ctx.fillStyle = `rgba(255, 255, 255, ${twinkle.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(dx + 16 * worldScale, groundY - 8 * worldScale, 2.5 * worldScale, 0, Math.PI * 2);
    ctx.arc(dx + 58 * worldScale, groundY + 10 * worldScale, 2.2 * worldScale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Gentle scrolling wildflowers in the top and bottom meadow verges
  const patternSpan = 42 * 95;
  const bottomRange = Math.max(24, height - trackBottomY - 22 * worldScale);

  for (const flower of flowers) {
    const parallax = flower.row === 'top' ? 0.92 : 1.08;
    const rawWorld = (flower.x - worldX * parallax) % patternSpan;
    const wrappedWorld = rawWorld < -120 ? rawWorld + patternSpan : rawWorld;
    const sx = wrappedWorld * worldScale;
    if (sx < -30 || sx > width + 30) continue;

    const sy =
      flower.row === 'top'
        ? vergeTopY + 8 * worldScale + flower.offsetY * (20 * worldScale)
        : trackBottomY + 16 * worldScale + flower.offsetY * Math.min(bottomRange, 95 * worldScale);

    const sway = Math.sin(elapsed * 2.4 + flower.phase) * 2.2 * worldScale;
    const fSize = flower.size * worldScale * (flower.row === 'bottom' ? 1.15 : 0.86);

    // Little stem + leaves
    ctx.strokeStyle = '#4AA96C';
    ctx.lineWidth = Math.max(1.4, 2 * worldScale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy + fSize * 1.45);
    ctx.quadraticCurveTo(sx + sway * 0.5, sy + fSize * 0.6, sx + sway, sy);
    ctx.stroke();

    // Petals
    ctx.fillStyle = flower.color;
    for (let p = 0; p < 5; p++) {
      const a = (p * Math.PI * 2) / 5 + elapsed * 0.25;
      ctx.beginPath();
      ctx.arc(
        sx + sway + Math.cos(a) * fSize * 0.58,
        sy + Math.sin(a) * fSize * 0.58,
        fSize * 0.44,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Sunny center
    ctx.fillStyle = '#FFD43B';
    ctx.beginPath();
    ctx.arc(sx + sway, sy, fSize * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSmilingPuddle(
  ctx: CanvasRenderingContext2D,
  sx: number,
  groundY: number,
  s: number,
  elapsed: number,
  obs: CourseObstacle,
): void {
  ctx.save();
  ctx.translate(sx, groundY + 4 * s);

  const splashWave = obs.reactTime > 0 ? Math.sin(obs.reactTime * 22) * obs.reactTime * 0.16 : 0;
  ctx.scale(1 + splashWave, 1 - splashWave * 0.6);

  // Soft outer ripple ring
  const ripple = (elapsed * 0.9 + obs.id * 0.4) % 1;
  ctx.strokeStyle = `rgba(124, 212, 255, ${(1 - ripple) * 0.55})`;
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.ellipse(0, 0, (44 + ripple * 16) * s, (14 + ripple * 5) * s, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Main puddle body
  const puddleGrad = ctx.createRadialGradient(-10 * s, -4 * s, 4 * s, 0, 0, 46 * s);
  puddleGrad.addColorStop(0, '#B9ECFF');
  puddleGrad.addColorStop(0.55, '#6FD0FF');
  puddleGrad.addColorStop(1, '#4AB6F5');

  ctx.fillStyle = puddleGrad;
  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.ellipse(0, 0, 44 * s, 15.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glossy specular shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.beginPath();
  ctx.ellipse(-18 * s, -5 * s, 11 * s, 3.6 * s, -0.18, 0, Math.PI * 2);
  ctx.fill();

  // Cute kawaii smiling face on the puddle!
  ctx.strokeStyle = '#4B3259';
  ctx.fillStyle = '#4B3259';
  ctx.lineWidth = 2.1 * s;
  ctx.lineCap = 'round';

  if (obs.bumped) {
    // Giggling happy ^ ^ eyes!
    ctx.beginPath();
    ctx.arc(-10 * s, -1 * s, 4 * s, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(10 * s, -1 * s, 4 * s, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    // Cute sparkling eyes
    ctx.beginPath();
    ctx.arc(-10 * s, -2 * s, 2.7 * s, 0, Math.PI * 2);
    ctx.arc(10 * s, -2 * s, 2.7 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-11 * s, -3 * s, 1.0 * s, 0, Math.PI * 2);
    ctx.arc(9 * s, -3 * s, 1.0 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 132, 178, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-17 * s, 2 * s, 4.2 * s, 2.5 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(17 * s, 2 * s, 4.2 * s, 2.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Happy smile
  ctx.strokeStyle = '#4B3259';
  ctx.beginPath();
  ctx.arc(0, 0.5 * s, 5 * s, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Little bouncing water droplets
  for (let d = 0; d < 3; d++) {
    const phase = (elapsed * 2.2 + d * 1.1 + obs.id) % 1;
    const dx = (d - 1) * 20 * s + Math.sin(elapsed * 2 + d) * 3 * s;
    const dy = -12 * s - Math.sin(phase * Math.PI) * 16 * s;
    ctx.fillStyle = '#99E3FF';
    ctx.strokeStyle = '#5A3D66';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(dx, dy - 5 * s);
    ctx.quadraticCurveTo(dx + 4 * s, dy + 1 * s, dx, dy + 4 * s);
    ctx.quadraticCurveTo(dx - 4 * s, dy + 1 * s, dx, dy - 5 * s);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawMushroomLog(
  ctx: CanvasRenderingContext2D,
  sx: number,
  groundY: number,
  s: number,
  elapsed: number,
  obs: CourseObstacle,
): void {
  ctx.save();
  ctx.translate(sx, groundY + 6 * s);

  const wobble = obs.reactTime > 0 ? Math.sin(obs.reactTime * 28) * obs.reactTime * 0.2 : 0;
  ctx.rotate(wobble);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(90, 61, 102, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 2 * s, 38 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Storybook mossy log body
  const logGrad = ctx.createLinearGradient(0, -34 * s, 0, 2 * s);
  logGrad.addColorStop(0, '#D49A6A');
  logGrad.addColorStop(0.55, '#B97C4F');
  logGrad.addColorStop(1, '#966039');

  ctx.fillStyle = logGrad;
  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.8 * s;
  ctx.beginPath();
  ctx.roundRect(-34 * s, -30 * s, 66 * s, 30 * s, 14 * s);
  ctx.fill();
  ctx.stroke();

  // Wood end-grain swirl on right side
  ctx.fillStyle = '#F3D2AE';
  ctx.beginPath();
  ctx.ellipse(26 * s, -15 * s, 8 * s, 14 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#C48B5C';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.ellipse(26 * s, -15 * s, 4 * s, 7.5 * s, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Soft pastel moss blanket along top of log
  ctx.fillStyle = '#83DF97';
  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.moveTo(-26 * s, -28 * s);
  ctx.quadraticCurveTo(-12 * s, -38 * s, 2 * s, -31 * s);
  ctx.quadraticCurveTo(13 * s, -36 * s, 21 * s, -27 * s);
  ctx.quadraticCurveTo(12 * s, -18 * s, 0, -23 * s);
  ctx.quadraticCurveTo(-14 * s, -17 * s, -26 * s, -28 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Two cute spotted toadstool mushrooms
  const bob = Math.sin(elapsed * 3.1 + obs.id) * 1.4 * s;
  const drawToadstool = (mx: number, my: number, mScale: number, capColor: string) => {
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(mScale, mScale);
    // Stem
    ctx.fillStyle = '#FFF7EA';
    ctx.strokeStyle = '#5A3D66';
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.roundRect(-5 * s, -14 * s, 10 * s, 16 * s, 4 * s);
    ctx.fill();
    ctx.stroke();
    // Cap
    ctx.fillStyle = capColor;
    ctx.beginPath();
    ctx.arc(0, -14 * s, 14 * s, Math.PI, 0, false);
    ctx.quadraticCurveTo(14 * s, -9 * s, 0, -9 * s);
    ctx.quadraticCurveTo(-14 * s, -9 * s, -14 * s, -14 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Polka dots
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.arc(-6 * s, -18 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.arc(4 * s, -21 * s, 2.8 * s, 0, Math.PI * 2);
    ctx.arc(7 * s, -14 * s, 2.1 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawToadstool(-12 * s, -28 * s + bob, 1.0, '#FF6B8B');
  drawToadstool(9 * s, -27 * s - bob * 0.7, 0.78, '#FF8FA3');

  ctx.restore();
}

function drawRainbowHurdle(
  ctx: CanvasRenderingContext2D,
  sx: number,
  groundY: number,
  s: number,
  elapsed: number,
  obs: CourseObstacle,
): void {
  ctx.save();
  ctx.translate(sx, groundY + 6 * s);

  const jiggle = obs.reactTime > 0 ? Math.sin(obs.reactTime * 30) * obs.reactTime * 0.22 : 0;
  ctx.rotate(jiggle);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(90, 61, 102, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 2 * s, 34 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const postH = 60 * s;
  const barW = 54 * s;

  // Candy-colored jump posts
  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.6 * s;

  const drawPost = (px: number) => {
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.roundRect(px - 6 * s, -postH, 12 * s, postH, 5 * s);
    ctx.fill();
    ctx.stroke();

    // Pastel cuff base
    ctx.fillStyle = '#FFB6DC';
    ctx.beginPath();
    ctx.roundRect(px - 9 * s, -10 * s, 18 * s, 11 * s, 5 * s);
    ctx.fill();
    ctx.stroke();
  };

  drawPost(-barW * 0.44);
  drawPost(barW * 0.44);

  // Striped candy rainbow jump bar (upper + lower rail)
  const drawStripedBar = (barY: number, barH: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-barW * 0.56, barY, barW * 1.12, barH, 6 * s);
    ctx.clip();

    const stripeCount = 6;
    const stripeW = (barW * 1.12) / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = RAINBOW_STRIPE_COLORS[i % RAINBOW_STRIPE_COLORS.length];
      ctx.fillRect(-barW * 0.56 + i * stripeW, barY, stripeW + 1, barH);
    }

    // Gloss highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(-barW * 0.56, barY + 1.5 * s, barW * 1.12, barH * 0.34);
    ctx.restore();

    ctx.strokeStyle = '#5A3D66';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.roundRect(-barW * 0.56, barY, barW * 1.12, barH, 6 * s);
    ctx.stroke();
  };

  drawStripedBar(-postH + 8 * s, 14 * s);
  drawStripedBar(-postH + 30 * s, 10 * s);

  // Twinkling golden star toppers on each post
  const starPulse = 1 + Math.sin(elapsed * 4.5 + obs.id) * 0.1;
  for (const px of [-barW * 0.44, barW * 0.44]) {
    ctx.save();
    ctx.translate(px, -postH - 5 * s);
    ctx.scale(starPulse, starPulse);
    drawFivePointStar(ctx, 0, 0, 10.5 * s, 5 * s, Math.sin(elapsed * 2) * 0.15);
    ctx.fillStyle = '#FFE066';
    ctx.fill();
    ctx.strokeStyle = '#5A3D66';
    ctx.lineWidth = 2.1 * s;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawCloudTrampoline(
  ctx: CanvasRenderingContext2D,
  sx: number,
  groundY: number,
  s: number,
  elapsed: number,
  obs: CourseObstacle,
): void {
  ctx.save();
  ctx.translate(sx, groundY + 4 * s);

  // Springy squash & stretch when bounced!
  const spring =
    obs.reactTime > 0
      ? Math.sin(obs.reactTime * 26) * Math.exp(-(1 - obs.reactTime) * 2.5) * 0.28
      : Math.sin(elapsed * 3.4 + obs.id) * 0.03;

  // Glowing pastel rainbow bounce pad halo beneath the cloud
  const haloGrad = ctx.createRadialGradient(0, -4 * s, 6 * s, 0, -4 * s, 54 * s);
  haloGrad.addColorStop(0, 'rgba(255, 224, 102, 0.55)');
  haloGrad.addColorStop(0.55, 'rgba(255, 133, 192, 0.34)');
  haloGrad.addColorStop(1, 'rgba(179, 136, 255, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.ellipse(0, -2 * s, 54 * s, 18 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Upward pulsing pastel bounce chevrons hovering gently above the cloud
  for (let i = 0; i < 2; i++) {
    const cycle = (elapsed * 1.45 + i * 0.5) % 1;
    const cy = -44 * s - cycle * 26 * s;
    const alpha = Math.sin(cycle * Math.PI) * 0.82;
    ctx.strokeStyle = i === 0 ? `rgba(255, 110, 199, ${alpha.toFixed(2)})` : `rgba(116, 192, 252, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 3.2 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-11 * s, cy + 5 * s);
    ctx.lineTo(0, cy - 4 * s);
    ctx.lineTo(11 * s, cy + 5 * s);
    ctx.stroke();
  }

  // Apply bouncy spring scale to the cloud cushion itself
  ctx.scale(1 - spring, 1 + spring);

  // Cute pastel rainbow stripe cushion base
  ctx.fillStyle = '#FFD6EC';
  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.roundRect(-40 * s, -16 * s, 80 * s, 16 * s, 8 * s);
  ctx.fill();
  ctx.stroke();

  // Fluffy multi-puff storybook cloud pillow
  const cloudGrad = ctx.createLinearGradient(0, -42 * s, 0, -4 * s);
  cloudGrad.addColorStop(0, '#FFFFFF');
  cloudGrad.addColorStop(0.7, '#FFF5FD');
  cloudGrad.addColorStop(1, '#E9DCFF');
  ctx.fillStyle = cloudGrad;

  ctx.beginPath();
  ctx.arc(-28 * s, -18 * s, 17 * s, Math.PI * 0.5, Math.PI * 1.65);
  ctx.arc(-11 * s, -28 * s, 20 * s, Math.PI * 1.05, Math.PI * 1.9);
  ctx.arc(13 * s, -27 * s, 19 * s, Math.PI * 1.1, Math.PI * 1.95);
  ctx.arc(29 * s, -18 * s, 16 * s, Math.PI * 1.3, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Soft glossy highlight puffs
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(-13 * s, -32 * s, 7 * s, 0, Math.PI * 2);
  ctx.arc(11 * s, -31 * s, 6 * s, 0, Math.PI * 2);
  ctx.fill();

  // Joyful smiling cloud face
  ctx.strokeStyle = '#5A3D66';
  ctx.fillStyle = '#5A3D66';
  ctx.lineWidth = 2.2 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-10 * s, -19 * s, 3.6 * s, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(10 * s, -19 * s, 3.6 * s, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 133, 184, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-18 * s, -14 * s, 4.5 * s, 2.8 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(18 * s, -14 * s, 4.5 * s, 2.8 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#5A3D66';
  ctx.beginPath();
  ctx.arc(0, -15 * s, 5 * s, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

function drawRainbowStar(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  s: number,
  elapsed: number,
  star: CourseStar,
): void {
  if (star.collected) return;

  ctx.save();
  ctx.translate(sx, sy);

  const pulse = 1 + Math.sin(elapsed * 4.5 + star.phase) * 0.11;
  const spin = Math.sin(elapsed * 2.2 + star.phase) * 0.18;
  ctx.scale(pulse, pulse);

  // Dreamy rainbow aura glow
  const glow = ctx.createRadialGradient(0, 0, 4 * s, 0, 0, 32 * s);
  glow.addColorStop(0, 'rgba(255, 244, 179, 0.92)');
  glow.addColorStop(0.55, `${star.color}66`);
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 32 * s, 0, Math.PI * 2);
  ctx.fill();

  // Twinkling cross rays behind star
  ctx.save();
  ctx.rotate(elapsed * 0.9 + star.phase);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 2.2 * s;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 16 * s, Math.sin(a) * 16 * s);
    ctx.lineTo(Math.cos(a) * 26 * s, Math.sin(a) * 26 * s);
    ctx.stroke();
  }
  ctx.restore();

  // Star body
  const starGrad = ctx.createLinearGradient(-16 * s, -18 * s, 16 * s, 18 * s);
  starGrad.addColorStop(0, '#FFFDF0');
  starGrad.addColorStop(0.38, '#FFE066');
  starGrad.addColorStop(1, star.color);

  drawFivePointStar(ctx, 0, 0, 20 * s, 9.5 * s, spin);
  ctx.fillStyle = starGrad;
  ctx.fill();
  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.4 * s;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Specular sparkle dot inside star
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-4.5 * s, -5 * s, 3.2 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawFinishArchBack(
  ctx: CanvasRenderingContext2D,
  sx: number,
  groundY: number,
  s: number,
  elapsed: number,
): void {
  ctx.save();
  ctx.translate(sx, groundY);

  // Soft magical golden light curtain behind the arch
  const curtain = ctx.createRadialGradient(0, -90 * s, 12 * s, 0, -90 * s, 145 * s);
  curtain.addColorStop(0, 'rgba(255, 240, 166, 0.42)');
  curtain.addColorStop(0.6, 'rgba(255, 168, 224, 0.18)');
  curtain.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = curtain;
  ctx.beginPath();
  ctx.arc(0, -90 * s, 145 * s, 0, Math.PI * 2);
  ctx.fill();

  // Back candy-striped pillar (slightly behind track top)
  const pillarH = 165 * s;
  ctx.save();
  ctx.translate(-14 * s, -22 * s);
  ctx.beginPath();
  ctx.roundRect(-10 * s, -pillarH, 20 * s, pillarH, 9 * s);
  ctx.clip();
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(-10 * s, -pillarH, 20 * s, pillarH);
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = RAINBOW_STRIPE_COLORS[i % RAINBOW_STRIPE_COLORS.length];
    ctx.fillRect(-10 * s, -pillarH + i * 18 * s, 20 * s, 9 * s);
  }
  ctx.restore();

  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.roundRect(-24 * s, -22 * s - pillarH, 20 * s, pillarH, 9 * s);
  ctx.stroke();

  // Fluttering back pennant string
  const wave = Math.sin(elapsed * 4.5) * 4 * s;
  for (let i = 0; i < 5; i++) {
    const px = -14 * s + i * 16 * s;
    const py = -pillarH + 14 * s + Math.sin(i * 0.9 + elapsed * 4) * 3 * s;
    ctx.fillStyle = PENNANT_COLORS[i % PENNANT_COLORS.length];
    ctx.strokeStyle = '#5A3D66';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(px - 7 * s, py);
    ctx.lineTo(px + 7 * s, py);
    ctx.lineTo(px + wave * 0.5, py + 17 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawFinishArchFront(
  ctx: CanvasRenderingContext2D,
  sx: number,
  groundY: number,
  s: number,
  elapsed: number,
): void {
  ctx.save();
  ctx.translate(sx, groundY);

  const pillarH = 165 * s;

  // Glittering Rainbow Arch overhead!
  const archCenterY = -pillarH + 12 * s;
  const archRadius = 56 * s;
  for (let i = 0; i < RAINBOW_STRIPE_COLORS.length; i++) {
    ctx.strokeStyle = RAINBOW_STRIPE_COLORS[i];
    ctx.lineWidth = 6.5 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, archCenterY, archRadius - i * 5.2 * s, Math.PI, 0, false);
    ctx.stroke();
  }

  // Soft cream outline & sparkles along the rainbow arch
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.arc(0, archCenterY, archRadius + 3.5 * s, Math.PI, 0, false);
  ctx.stroke();

  // Front candy-striped pillar
  ctx.save();
  ctx.translate(22 * s, 22 * s);
  ctx.beginPath();
  ctx.roundRect(-10 * s, -pillarH - 22 * s, 20 * s, pillarH + 22 * s, 9 * s);
  ctx.clip();
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(-10 * s, -pillarH - 22 * s, 20 * s, pillarH + 22 * s);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = RAINBOW_STRIPE_COLORS[(i + 2) % RAINBOW_STRIPE_COLORS.length];
    ctx.fillRect(-10 * s, -pillarH - 22 * s + i * 18 * s, 20 * s, 9 * s);
  }
  ctx.restore();

  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.roundRect(12 * s, -pillarH, 20 * s, pillarH + 22 * s, 9 * s);
  ctx.stroke();

  // Big glittering star crown at the apex of the arch
  const crownScale = 1 + Math.sin(elapsed * 5.2) * 0.1;
  ctx.save();
  ctx.translate(0, archCenterY - archRadius - 4 * s);
  ctx.scale(crownScale, crownScale);
  drawFivePointStar(ctx, 0, 0, 21 * s, 10 * s, Math.sin(elapsed * 2.5) * 0.12);
  ctx.fillStyle = '#FFE066';
  ctx.fill();
  ctx.strokeStyle = '#5A3D66';
  ctx.lineWidth = 2.5 * s;
  ctx.stroke();
  ctx.restore();

  // Fluttering pastel pennants along front edge
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const angle = Math.PI + t * Math.PI;
    const px = Math.cos(angle) * (archRadius - 12 * s);
    const py = archCenterY + Math.sin(angle) * (archRadius - 12 * s);
    const flutter = Math.sin(elapsed * 6.2 + i * 1.1) * 4 * s;

    ctx.fillStyle = PENNANT_COLORS[(i + 1) % PENNANT_COLORS.length];
    ctx.strokeStyle = '#5A3D66';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(px - 6 * s, py);
    ctx.lineTo(px + 6 * s, py);
    ctx.lineTo(px + flutter, py + 15 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Twinkling sparkles orbiting the arch
  for (let k = 0; k < 5; k++) {
    const ang = Math.PI + ((k + 0.5) / 5) * Math.PI;
    const sparkleAlpha = 0.4 + 0.6 * Math.abs(Math.sin(elapsed * 4 + k * 1.3));
    const spX = Math.cos(ang) * (archRadius + 14 * s);
    const spY = archCenterY + Math.sin(ang) * (archRadius + 14 * s);
    ctx.fillStyle = `rgba(255, 255, 255, ${sparkleAlpha.toFixed(2)})`;
    drawFivePointStar(ctx, spX, spY, 7 * s, 2.5 * s, elapsed * 1.5 + k);
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================================
// Screen Controller Factory
// ============================================================================

export function createRainbowCourseGame(ctx: AppContext): ScreenController {
  const meta = getChallengeMeta(CHALLENGE_ID);

  let root: HTMLDivElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let canvasCtx: CanvasRenderingContext2D | null = null;
  let progressFillEl: HTMLDivElement | null = null;
  let progressUnicornEl: HTMLSpanElement | null = null;
  let starCountEl: HTMLSpanElement | null = null;
  let starPillEl: HTMLDivElement | null = null;
  let jumpBtnEl: HTMLButtonElement | null = null;

  let resizeObserver: ResizeObserver | null = null;
  let rafId: number | null = null;
  let celebrationTimeoutId: number | null = null;
  let starPopTimeoutId: number | null = null;
  let jumpPressTimeoutId: number | null = null;
  let mounted = false;

  // Viewport geometry (logical CSS pixels)
  let viewWidth = 800;
  let viewHeight = 600;
  let worldScale = 1;
  let groundY = 450;
  let unicornScreenX = 192;

  // Game simulation state
  const particles = new ParticleSystem();
  const meadowFlowers = createMeadowFlowers();
  let unicornConfig: UnicornConfig = ctx.getUnicorn();
  let obstacles: CourseObstacle[] = [];
  let stars: CourseStar[] = [];
  let bubbles: RainbowBubble[] = [];
  let floatingBadges: FloatingBadge[] = [];

  let phase: GamePhase = 'running';
  let elapsed = 0;
  let lastFrameTime = 0;

  let worldX = 0;
  let speed = RUN_SPEED;
  let altitude = 0;
  let vy = 0;
  let airTime = 0;
  let coyoteTimer = 0;
  let jumpBufferTimer = 0;
  let flutterUsed = false;
  let flutterRingTimer = 0;

  let boingTimer = 0;
  let shimmerTimer = 0;
  let hoofSparkleTimer = 0;
  let confettiWaveTimer = 0;

  let starsCollected = 0;
  let midCheerTriggered = false;
  let hasTappedOnce = false;
  let midCheerBannerTimer = 0;

  // Bound event listeners for clean teardown
  let onWindowResize: (() => void) | null = null;
  let onRootPointerDown: ((e: PointerEvent) => void) | null = null;
  let onJumpBtnPointerDown: ((e: PointerEvent) => void) | null = null;
  let onBackBtnPointerDown: ((e: PointerEvent) => void) | null = null;
  let onBackBtnClick: (() => void) | null = null;

  function updateLayoutMetrics(): void {
    if (!root || !canvas) return;
    const rect = root.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    viewWidth = rect.width;
    viewHeight = rect.height;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(viewWidth * dpr);
    const targetH = Math.round(viewHeight * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    if (canvasCtx) {
      canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const isPortrait = viewHeight > viewWidth;
    groundY = Math.round(viewHeight * (isPortrait ? 0.74 : 0.77));
    unicornScreenX = Math.round(clamp(viewWidth * 0.24, 68, 280));

    const hScale = clamp(viewHeight / 660, 0.56, 1.2);
    const wScale = clamp(viewWidth / 430, 0.74, 1.2);
    worldScale = Math.min(hScale, wScale);
  }

  function worldToScreenX(wx: number): number {
    return unicornScreenX + (wx - worldX) * worldScale;
  }

  function altToScreenY(alt: number): number {
    return groundY - alt * worldScale;
  }

  function updateHud(force = false): void {
    const progress = clamp(worldX / FINISH_X, 0, 1);
    const pct = `${(progress * 100).toFixed(1)}%`;
    if (progressFillEl) {
      progressFillEl.style.width = pct;
    }
    if (progressUnicornEl) {
      progressUnicornEl.style.left = pct;
    }
    if (force && starCountEl) {
      starCountEl.textContent = String(starsCollected);
    }
  }

  function bumpStarHud(): void {
    if (starCountEl) {
      starCountEl.textContent = String(starsCollected);
    }
    if (!starPillEl) return;
    starPillEl.classList.remove('is-pop');
    // Force reflow so rapid star pickups re-trigger the bounce pop cleanly
    void starPillEl.offsetWidth;
    starPillEl.classList.add('is-pop');
    if (starPopTimeoutId !== null) {
      window.clearTimeout(starPopTimeoutId);
    }
    starPopTimeoutId = window.setTimeout(() => {
      starPillEl?.classList.remove('is-pop');
      starPopTimeoutId = null;
    }, 380);
  }

  function flashJumpButton(): void {
    if (!jumpBtnEl) return;
    jumpBtnEl.classList.add('is-pressed');
    if (jumpPressTimeoutId !== null) {
      window.clearTimeout(jumpPressTimeoutId);
    }
    jumpPressTimeoutId = window.setTimeout(() => {
      jumpBtnEl?.classList.remove('is-pressed');
      jumpPressTimeoutId = null;
    }, 130);
  }

  function spawnRainbowBubbles(sx: number, sy: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 45 + Math.random() * 115;
      bubbles.push({
        x: sx + (Math.random() - 0.5) * 32,
        y: sy + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 35,
        radius: (6 + Math.random() * 8) * worldScale,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.55,
        hue: Math.floor(Math.random() * 360),
      });
    }
  }

  function executeGroundJump(): void {
    vy = JUMP_VELOCITY;
    altitude = Math.max(altitude, 1);
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    airTime = 0;
    flutterUsed = false;

    ctx.sound.playJump();
    particles.emitCloudPuff(unicornScreenX - 10 * worldScale, groundY, 6);
    particles.emitSparkles(
      unicornScreenX,
      groundY - 14 * worldScale,
      8,
      '#FFE066',
    );
  }

  function executeFlutterBoost(): void {
    flutterUsed = true;
    flutterRingTimer = 0.36;
    if (altitude < FLUTTER_MAX_ALTITUDE) {
      vy = Math.max(vy + FLUTTER_BOOST, FLUTTER_MIN_VELOCITY);
    } else {
      vy = Math.max(vy, 180);
    }
    ctx.sound.playSparkle();
    const uniY = altToScreenY(altitude + UNICORN_BODY_CENTER_ALT * 0.6);
    particles.emitSparkles(unicornScreenX, uniY, 12, '#FF8FD1');
    particles.emitCloudPuff(unicornScreenX, uniY + 12 * worldScale, 4);
  }

  function requestJump(): void {
    if (!mounted) return;
    ctx.sound.unlock();
    hasTappedOnce = true;
    flashJumpButton();

    if (phase !== 'running') {
      // Allow joyful little celebration hops even after crossing the finish arch!
      if (altitude <= 2) {
        vy = JUMP_VELOCITY * 0.72;
        altitude = 1;
        ctx.sound.playJump();
        particles.emitSparkles(unicornScreenX, groundY - 12 * worldScale, 10);
      }
      return;
    }

    // Immediate jump if grounded or inside forgiving coyote window
    if (altitude <= 2 || coyoteTimer > 0) {
      executeGroundJump();
      return;
    }

    // If descending very close to the ground, buffer the jump (140ms) for a crisp landing bounce
    if (vy < 0 && altitude <= FLUTTER_LANDING_GUARD_ALT) {
      jumpBufferTimer = JUMP_BUFFER_SECONDS;
      return;
    }

    // Midair sparkle flutter boost once per jump!
    if (!flutterUsed && airTime >= FLUTTER_MIN_AIR_TIME) {
      executeFlutterBoost();
      return;
    }

    // Otherwise store in the 140ms jump buffer so early taps right before landing still work!
    jumpBufferTimer = JUMP_BUFFER_SECONDS;
  }

  function resetCourse(speakIntro: boolean): void {
    if (celebrationTimeoutId !== null) {
      window.clearTimeout(celebrationTimeoutId);
      celebrationTimeoutId = null;
    }

    unicornConfig = ctx.getUnicorn();
    obstacles = createObstacles();
    stars = createStars();
    bubbles = [];
    floatingBadges = [];
    particles.clear();

    phase = 'running';
    worldX = 0;
    speed = RUN_SPEED;
    altitude = 0;
    vy = 0;
    airTime = 0;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    flutterUsed = false;
    flutterRingTimer = 0;
    boingTimer = 0;
    shimmerTimer = 0;
    hoofSparkleTimer = 0;
    confettiWaveTimer = 0;

    starsCollected = 0;
    midCheerTriggered = false;
    midCheerBannerTimer = 0;
    hasTappedOnce = false;

    updateHud(true);

    if (speakIntro) {
      ctx.sound.speak(meta.shortVoiceIntro);
    }
  }

  function triggerFinishCelebration(): void {
    phase = 'celebrating';
    confettiWaveTimer = 0.01;
    ctx.sound.playFanfare();
    ctx.recordChallengeComplete(CHALLENGE_ID, 3);

    // Big initial celebratory bursts!
    particles.emitConfetti(viewWidth * 0.35, viewHeight * 0.28, 44);
    particles.emitConfetti(viewWidth * 0.65, viewHeight * 0.26, 44);
    particles.emitSparkles(unicornScreenX, altToScreenY(altitude + 45), 26, '#FFE066');
    particles.emitHearts(unicornScreenX, altToScreenY(altitude + 70), 10);

    floatingBadges.push({
      x: unicornScreenX + 24 * worldScale,
      y: altToScreenY(altitude + 115),
      vy: -26,
      text: '🌈✨',
      life: 0,
      maxLife: 1.5,
      scale: 1.4,
    });

    celebrationTimeoutId = window.setTimeout(() => {
      celebrationTimeoutId = null;
      if (!mounted) return;
      ctx.showCelebration({
        challengeId: CHALLENGE_ID,
        title: meta.badgeName,
        voiceLine: 'Hooray! You finished the Rainbow Course! Amazing jumping!',
        starsEarned: 3,
        stickerEmoji: meta.stickerEmoji,
        onReplay: () => {
          if (!mounted) return;
          resetCourse(true);
        },
        onMap: () => {
          ctx.navigate('map');
        },
      });
    }, 850);
  }

  // ==========================================================================
  // Simulation Update
  // ==========================================================================

  function update(dt: number): void {
    elapsed += dt;

    if (boingTimer > 0) boingTimer = Math.max(0, boingTimer - dt);
    if (shimmerTimer > 0) shimmerTimer = Math.max(0, shimmerTimer - dt);
    if (flutterRingTimer > 0) flutterRingTimer = Math.max(0, flutterRingTimer - dt);
    if (midCheerBannerTimer > 0) midCheerBannerTimer = Math.max(0, midCheerBannerTimer - dt);
    if (jumpBufferTimer > 0) jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);

    // Forward motion
    if (phase === 'running') {
      speed = RUN_SPEED;
      worldX += speed * dt;
    } else {
      // Gently prance to a joyful stop just past the Rainbow Finish Arch
      speed = Math.max(0, speed - 240 * dt);
      worldX += speed * dt;

      confettiWaveTimer -= dt;
      if (confettiWaveTimer <= 0) {
        confettiWaveTimer = 0.52;
        particles.emitConfetti(
          viewWidth * (0.2 + Math.random() * 0.6),
          viewHeight * (0.18 + Math.random() * 0.2),
          22,
        );
      }
    }

    // Vertical physics (altitude >= 0 above ground)
    const wasGrounded = altitude <= 0;
    if (altitude > 0 || vy > 0) {
      vy -= GRAVITY * dt;
      altitude += vy * dt;
      airTime += dt;

      if (altitude <= 0) {
        altitude = 0;
        vy = 0;
        airTime = 0;
        flutterUsed = false;

        // Soft cloud dust when landing back on the rainbow track
        if (!wasGrounded) {
          particles.emitCloudPuff(unicornScreenX, groundY + 2 * worldScale, 4);
        }

        // Honor the 140ms jump input buffer immediately upon touchdown!
        if (phase === 'running' && jumpBufferTimer > 0) {
          executeGroundJump();
        }
      }
    } else {
      coyoteTimer = COYOTE_TIME_SECONDS;
    }

    if (altitude > 0 && coyoteTimer > 0) {
      coyoteTimer = Math.max(0, coyoteTimer - dt);
    }

    // Cheerful trailing hoof sparkles while running
    if (phase === 'running') {
      hoofSparkleTimer -= dt;
      if (hoofSparkleTimer <= 0) {
        hoofSparkleTimer = altitude > 8 ? 0.08 : 0.14;
        const trailColor =
          RAINBOW_STRIPE_COLORS[Math.floor(elapsed * 5) % RAINBOW_STRIPE_COLORS.length];
        particles.emitSparkles(
          unicornScreenX - 30 * worldScale,
          altToScreenY(altitude + 14),
          2,
          trailColor,
        );
      }
    }

    // Mid-course cheer around halfway!
    if (phase === 'running' && !midCheerTriggered && worldX >= MID_CHEER_X) {
      midCheerTriggered = true;
      midCheerBannerTimer = 2.0;
      ctx.sound.playSparkle();
      ctx.sound.speak('Woo-hoo! Keep going!');
      particles.emitConfetti(viewWidth * 0.5, viewHeight * 0.26, 26);
      particles.emitHearts(unicornScreenX + 20 * worldScale, altToScreenY(altitude + 75), 6);
    }

    // Update obstacles & forgiving collisions
    for (const obs of obstacles) {
      if (obs.reactTime > 0) obs.reactTime = Math.max(0, obs.reactTime - dt * 1.4);
      if (obs.bounceCooldown > 0) obs.bounceCooldown = Math.max(0, obs.bounceCooldown - dt);

      if (phase !== 'running') continue;

      const dx = Math.abs(worldX - obs.x);

      if (obs.kind === 'trampoline') {
        // Super friendly Cloud Trampoline — bounces the unicorn sky-high!
        if (dx <= obs.hitHalfWidth && altitude <= obs.hitHeight && obs.bounceCooldown <= 0) {
          vy = TRAMPOLINE_VELOCITY;
          altitude = Math.max(altitude, 24);
          airTime = 0.04;
          flutterUsed = false;
          obs.bounceCooldown = 0.5;
          obs.reactTime = 1.0;

          ctx.sound.playBoing();
          const sx = worldToScreenX(obs.x);
          particles.emitCloudPuff(sx, groundY - 12 * worldScale, 18);
          particles.emitSparkles(sx, groundY - 26 * worldScale, 16, '#FFE066');
          floatingBadges.push({
            x: sx,
            y: groundY - 62 * worldScale,
            vy: -42,
            text: 'BOING! ☁️',
            life: 0,
            maxLife: 0.9,
            scale: 1.0,
          });
        }
        continue;
      }

      // Check clean hurdle/puddle/log clear for a subtle happy sparkle!
      if (!obs.cleared && !obs.bumped && worldX > obs.x + obs.hitHalfWidth + 16) {
        obs.cleared = true;
        if (altitude > 8) {
          particles.emitSparkles(
            unicornScreenX,
            altToScreenY(altitude + 18),
            6,
            '#FFE066',
          );
        }
      }

      // 100% Forgiving bump — harmless silly 'boing' + giggle + shimmer immunity, NEVER fails!
      if (
        !obs.bumped &&
        shimmerTimer <= 0 &&
        dx <= obs.hitHalfWidth &&
        altitude < obs.hitHeight
      ) {
        obs.bumped = true;
        obs.reactTime = 1.0;
        boingTimer = BOING_ANIM_DURATION;
        shimmerTimer = SHIMMER_IMMUNITY_DURATION;
        vy = Math.max(vy, BOING_HOP_VELOCITY);
        altitude = Math.max(altitude, 6);

        ctx.sound.playBoing();
        ctx.sound.playGiggle();

        const sx = worldToScreenX(obs.x);
        particles.emitSparkles(sx, groundY - 22 * worldScale, 14, '#FF8FD1');
        if (obs.kind === 'puddle') {
          particles.emitCloudPuff(sx, groundY - 6 * worldScale, 8);
          spawnRainbowBubbles(sx, groundY - 10 * worldScale, 12);
        } else {
          spawnRainbowBubbles(unicornScreenX, altToScreenY(altitude + 30), 9);
        }
      }
    }

    // Update collectible Rainbow Stars (gentle magnetic pull + sparkling pickup!)
    const unicornCenterAlt = altitude + UNICORN_BODY_CENTER_ALT;
    for (const star of stars) {
      if (star.collected) continue;

      const bobAlt = star.baseAlt + Math.sin(elapsed * 3.2 + star.phase) * 9;
      const distX = worldX - star.x;
      const distAlt = unicornCenterAlt - star.alt;
      const dist = Math.hypot(distX, distAlt);

      if (phase === 'running' && dist < 96) {
        // Soft joyful magnetic glide right into the unicorn!
        const pull = clamp(dt * 9.5, 0, 1);
        star.x += (worldX - star.x) * pull;
        star.alt += (unicornCenterAlt - star.alt) * pull;
      } else {
        star.x = star.baseX;
        star.alt = bobAlt;
      }

      if (phase === 'running' && dist < 58) {
        star.collected = true;
        starsCollected += 1;
        bumpStarHud();
        ctx.sound.playStar();

        const sx = worldToScreenX(star.x);
        const sy = altToScreenY(star.alt);
        particles.emitSparkles(sx, sy, 16, star.color);
        particles.emitSparkles(sx, sy, 8, '#FFE066');
        floatingBadges.push({
          x: sx,
          y: sy - 10 * worldScale,
          vy: -48,
          text: '⭐',
          life: 0,
          maxLife: 0.78,
          scale: 1.15,
        });
      }
    }

    // Finish line check!
    if (phase === 'running' && worldX >= FINISH_X) {
      triggerFinishCelebration();
    }

    // Update local iridescent rainbow bubbles
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        bubbles.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.96;
      b.vy -= 28 * dt; // Gently float upward like soap bubbles!
    }

    // Update floating joyful canvas badges
    for (let i = floatingBadges.length - 1; i >= 0; i--) {
      const badge = floatingBadges[i];
      badge.life += dt;
      if (badge.life >= badge.maxLife) {
        floatingBadges.splice(i, 1);
        continue;
      }
      badge.y += badge.vy * dt;
    }

    particles.update(dt);
    updateHud(false);
  }

  // ==========================================================================
  // Canvas Render
  // ==========================================================================

  function render(): void {
    if (!canvasCtx || viewWidth <= 0 || viewHeight <= 0) return;
    const g = canvasCtx;

    // 1. Pastel storybook rainbow sky
    drawStorybookSky(g, viewWidth, viewHeight, 'rainbow', elapsed);

    // 2. Distant dreamy pastel rainbow arc (slow parallax)
    const rainbowSpan = viewWidth + 640;
    const rainbowOffset = (worldX * 0.045) % rainbowSpan;
    const rainbowCx = viewWidth * 0.72 - rainbowOffset * 0.25;
    const rainbowRadius = Math.max(viewWidth, viewHeight) * 0.44;
    drawRainbowArc(
      g,
      rainbowCx,
      groundY + 10 * worldScale,
      rainbowRadius,
      46 * worldScale,
      0.52,
    );

    // 3. Parallax fluffy drifting clouds across the sky
    const cloudWrap = Math.max(viewWidth + 320, 1450);
    for (const c of PARALLAX_CLOUDS) {
      const rawX = (c.offset - (worldX * 0.08 + elapsed * c.speed)) % cloudWrap;
      const cx = rawX < -160 ? rawX + cloudWrap : rawX;
      const cy = viewHeight * c.yRatio;
      drawFluffyCloud(g, cx, cy, c.scale * worldScale, c.opacity);
    }

    // 4. Scrolling pastel rolling hills (3 depth layers handled cleanly by drawRollingHills)
    const hillBaseY = groundY - 52 * worldScale;
    drawRollingHills(
      g,
      viewWidth,
      viewHeight,
      hillBaseY,
      ['#CDE8FF', '#BCEBC9', '#9BE0AD'],
      worldX * 0.32 * worldScale,
    );

    // 5. Pastel Rainbow Track & Wildflower Meadow (bottom third)
    drawRainbowTrackAndMeadow(
      g,
      viewWidth,
      viewHeight,
      groundY,
      worldScale,
      worldX,
      elapsed,
      meadowFlowers,
    );

    // 6. Finish Arch back layer (so unicorn runs THROUGH the arch!)
    const finishScreenX = worldToScreenX(FINISH_X);
    if (finishScreenX > -240 && finishScreenX < viewWidth + 240) {
      drawFinishArchBack(g, finishScreenX, groundY, worldScale, elapsed);
    }

    // 7. Course Obstacles & Cloud Trampolines
    for (const obs of obstacles) {
      const sx = worldToScreenX(obs.x);
      if (sx < -120 || sx > viewWidth + 120) continue;

      switch (obs.kind) {
        case 'puddle':
          drawSmilingPuddle(g, sx, groundY, worldScale, elapsed, obs);
          break;
        case 'log':
          drawMushroomLog(g, sx, groundY, worldScale, elapsed, obs);
          break;
        case 'hurdle':
          drawRainbowHurdle(g, sx, groundY, worldScale, elapsed, obs);
          break;
        case 'trampoline':
          drawCloudTrampoline(g, sx, groundY, worldScale, elapsed, obs);
          break;
      }
    }

    // 8. Collectible Floating Rainbow Stars
    for (const star of stars) {
      if (star.collected) continue;
      const sx = worldToScreenX(star.x);
      if (sx < -80 || sx > viewWidth + 80) continue;
      const sy = altToScreenY(star.alt);
      drawRainbowStar(g, sx, sy, worldScale, elapsed, star);
    }

    // 9. Soft unicorn shadow on the rainbow track (depth cue for jumping!)
    const shadowScale = clamp(1 - altitude / 340, 0.36, 1);
    const shadowAlpha = clamp(0.24 - altitude / 1100, 0.06, 0.24);
    g.fillStyle = `rgba(90, 61, 102, ${shadowAlpha.toFixed(3)})`;
    g.beginPath();
    g.ellipse(
      unicornScreenX,
      groundY + 6 * worldScale,
      44 * worldScale * shadowScale,
      10 * worldScale * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    g.fill();

    // 10. Midair sparkle flutter ring visual
    if (flutterRingTimer > 0) {
      const progress = 1 - flutterRingTimer / 0.36;
      const ringY = altToScreenY(altitude + 12);
      g.save();
      g.strokeStyle = `rgba(255, 168, 224, ${(1 - progress) * 0.8})`;
      g.lineWidth = 3.5 * worldScale;
      g.beginPath();
      g.ellipse(
        unicornScreenX,
        ringY,
        (26 + progress * 44) * worldScale,
        (10 + progress * 14) * worldScale,
        0,
        0,
        Math.PI * 2,
      );
      g.stroke();
      g.restore();
    }

    // 11. Customized Unicorn Hero!
    const uniScale = worldScale * 0.94;
    const uniCenterY = altToScreenY(altitude) - UNICORN_FOOT_OFFSET * uniScale;

    let anim: UnicornAnim = 'trot';
    let tilt = 0;
    if (phase === 'celebrating') {
      anim = 'happy';
      tilt = Math.sin(elapsed * 7) * 0.06;
    } else if (boingTimer > 0) {
      anim = 'boing';
      tilt = Math.sin(elapsed * 26) * 0.14;
    } else if (altitude > 4) {
      anim = 'jump';
      tilt = clamp(-vy / 2600, -0.18, 0.12);
    } else {
      anim = 'trot';
      tilt = Math.sin(elapsed * 9) * 0.025;
    }

    const pose: UnicornPose = {
      x: unicornScreenX,
      y: uniCenterY,
      scale: uniScale,
      facing: 1,
      anim,
      time: elapsed,
      tilt,
      bounceOffset: 0,
    };

    g.save();
    if (shimmerTimer > 0) {
      // Gentle magical rainbow shimmer aura during brief harmless immunity
      const shimmerGrad = g.createRadialGradient(
        unicornScreenX,
        uniCenterY,
        12 * uniScale,
        unicornScreenX,
        uniCenterY,
        74 * uniScale,
      );
      shimmerGrad.addColorStop(0, 'rgba(255, 240, 166, 0.45)');
      shimmerGrad.addColorStop(0.55, 'rgba(255, 143, 209, 0.28)');
      shimmerGrad.addColorStop(1, 'rgba(179, 136, 255, 0)');
      g.fillStyle = shimmerGrad;
      g.beginPath();
      g.arc(unicornScreenX, uniCenterY, 74 * uniScale, 0, Math.PI * 2);
      g.fill();

      g.globalAlpha = 0.78 + 0.22 * Math.sin(elapsed * 28);
    }
    drawUnicorn(g, unicornConfig, pose);
    g.restore();

    // 12. Finish Arch front layer (arch, front pillar, fluttering pennants)
    if (finishScreenX > -240 && finishScreenX < viewWidth + 240) {
      drawFinishArchFront(g, finishScreenX, groundY, worldScale, elapsed);
    }

    // 13. Iridescent Rainbow Bubbles (from puddles / harmless boings)
    for (const b of bubbles) {
      const alpha = clamp(1 - b.life / b.maxLife, 0, 1);
      g.save();
      g.globalAlpha = alpha * 0.85;
      g.fillStyle = `hsla(${b.hue}, 90%, 82%, 0.34)`;
      g.strokeStyle = `hsla(${(b.hue + 40) % 360}, 92%, 74%, 0.92)`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      // Cute bubble gleam
      g.fillStyle = 'rgba(255, 255, 255, 0.9)';
      g.beginPath();
      g.arc(b.x - b.radius * 0.32, b.y - b.radius * 0.32, b.radius * 0.24, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 14. Floating cheerful badges (+⭐, BOING!, etc.)
    for (const badge of floatingBadges) {
      const t = badge.life / badge.maxLife;
      const alpha = t < 0.2 ? t / 0.2 : clamp(1 - (t - 0.35) / 0.65, 0, 1);
      const pop = badge.scale * (0.85 + 0.3 * Math.sin(Math.min(1, t * 2.5) * Math.PI * 0.5));
      g.save();
      g.globalAlpha = alpha;
      g.translate(badge.x, badge.y);
      g.scale(pop, pop);
      g.font = `700 ${Math.round(24 * worldScale)}px 'Fredoka', ui-rounded, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 5 * worldScale;
      g.strokeStyle = '#FFFFFF';
      g.strokeText(badge.text, 0, 0);
      g.fillStyle = '#5A3D66';
      g.fillText(badge.text, 0, 0);
      g.restore();
    }

    // 15. Mid-course joyful cheer visual burst ("Woo-hoo!" non-reader starburst)
    if (midCheerBannerTimer > 0) {
      const progress = 1 - midCheerBannerTimer / 2.0;
      const fade =
        progress < 0.15
          ? progress / 0.15
          : progress > 0.78
            ? (1 - progress) / 0.22
            : 1;
      const bounce = 0.85 + 0.18 * Math.sin(progress * Math.PI * 3) * (1 - progress);
      g.save();
      g.globalAlpha = clamp(fade, 0, 1);
      g.translate(viewWidth * 0.5, viewHeight * 0.27);
      g.scale(bounce, bounce);

      g.fillStyle = 'rgba(255, 253, 249, 0.94)';
      g.strokeStyle = '#FFB6DC';
      g.lineWidth = 4 * worldScale;
      g.beginPath();
      g.roundRect(-118 * worldScale, -28 * worldScale, 236 * worldScale, 56 * worldScale, 28 * worldScale);
      g.fill();
      g.stroke();

      g.font = `700 ${Math.round(24 * worldScale)}px 'Fredoka', ui-rounded, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#FF5FA2';
      g.fillText('🌈 Woo-hoo! ✨', 0, 1 * worldScale);
      g.restore();
    }

    // 16. Gentle visual tap-anywhere ripple hint before the first jump
    if (phase === 'running' && !hasTappedOnce && elapsed > 0.45 && elapsed < 5.0) {
      const hintX = viewWidth * 0.54;
      const hintY = groundY - 82 * worldScale;
      const cycle = (elapsed * 1.15) % 1;
      const ringAlpha = (1 - cycle) * 0.75;

      g.save();
      g.strokeStyle = `rgba(255, 255, 255, ${ringAlpha.toFixed(2)})`;
      g.lineWidth = 4 * worldScale;
      g.beginPath();
      g.arc(hintX, hintY, (18 + cycle * 36) * worldScale, 0, Math.PI * 2);
      g.stroke();

      g.fillStyle = 'rgba(255, 253, 249, 0.88)';
      g.strokeStyle = '#FF85C0';
      g.lineWidth = 3 * worldScale;
      g.beginPath();
      g.arc(hintX, hintY, 22 * worldScale, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      g.font = `${Math.round(22 * worldScale)}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('👆', hintX, hintY + 1 * worldScale);
      g.restore();
    }

    // 17. Shared ParticleSystem (sparkles, cloud puffs, hearts, giant confetti)
    particles.draw(g);
  }

  function loop(now: number): void {
    if (!mounted) return;
    if (lastFrameTime === 0) {
      lastFrameTime = now;
    }
    const dt = clamp((now - lastFrameTime) / 1000, 0, 0.05);
    lastFrameTime = now;

    update(dt);
    render();

    rafId = window.requestAnimationFrame(loop);
  }

  // ==========================================================================
  // ScreenController Lifecycle
  // ==========================================================================

  function mount(container: HTMLElement): void {
    if (mounted) {
      unmount();
    }
    mounted = true;

    root = document.createElement('div');
    root.className = 'rc-root';

    const styleEl = document.createElement('style');
    styleEl.textContent = SCOPED_CSS;
    root.appendChild(styleEl);

    canvas = document.createElement('canvas');
    canvas.className = 'rc-canvas';
    root.appendChild(canvas);
    canvasCtx = canvas.getContext('2d');

    // Non-reader Top HUD (respecting safe-area-inset-top & keeping top-right clear for audio controls)
    const hud = document.createElement('div');
    hud.className = 'rc-hud';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'rc-back-btn';
    backBtn.setAttribute('aria-label', 'Back to Map');
    backBtn.textContent = '🗺️';
    hud.appendChild(backBtn);

    const centerHud = document.createElement('div');
    centerHud.className = 'rc-center-hud';

    const trackWrap = document.createElement('div');
    trackWrap.className = 'rc-track-wrap';
    trackWrap.setAttribute('aria-hidden', 'true');

    const trackBg = document.createElement('div');
    trackBg.className = 'rc-track-bg';

    progressFillEl = document.createElement('div');
    progressFillEl.className = 'rc-track-fill';
    trackBg.appendChild(progressFillEl);

    progressUnicornEl = document.createElement('span');
    progressUnicornEl.className = 'rc-track-unicorn';
    progressUnicornEl.textContent = '🦄';

    const trackFlag = document.createElement('span');
    trackFlag.className = 'rc-track-flag';
    trackFlag.textContent = '🌈';

    trackWrap.appendChild(trackBg);
    trackWrap.appendChild(progressUnicornEl);
    trackWrap.appendChild(trackFlag);
    centerHud.appendChild(trackWrap);

    starPillEl = document.createElement('div');
    starPillEl.className = 'rc-star-pill';
    starPillEl.setAttribute('aria-label', 'Stars collected');
    const starIcon = document.createElement('span');
    starIcon.textContent = '⭐';
    starCountEl = document.createElement('span');
    starCountEl.textContent = '0';
    starPillEl.appendChild(starIcon);
    starPillEl.appendChild(starCountEl);
    centerHud.appendChild(starPillEl);

    hud.appendChild(centerHud);
    root.appendChild(hud);

    // Big friendly pulsing circular jump button (>= 68px) in bottom-right corner
    jumpBtnEl = document.createElement('button');
    jumpBtnEl.type = 'button';
    jumpBtnEl.className = 'rc-jump-btn';
    jumpBtnEl.setAttribute('aria-label', 'Jump');
    jumpBtnEl.innerHTML = `
      <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M24 7L38 22H30V32H18V22H10L24 7Z" fill="#FFFFFF" stroke="#5A3D66" stroke-width="3" stroke-linejoin="round"/>
        <path d="M16 37.5C20 35.2 28 35.2 32 37.5" stroke="#FFF8D6" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M18.5 42.5C21.5 41 26.5 41 29.5 42.5" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>
      </svg>
    `;
    root.appendChild(jumpBtnEl);

    container.appendChild(root);

    // Event wiring: Tap ANYWHERE on canvas OR the big jump button triggers the exact same jump!
    onRootPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target === backBtn || backBtn.contains(e.target as Node)) return;
      if (e.target === jumpBtnEl || jumpBtnEl?.contains(e.target as Node)) return;
      e.preventDefault();
      requestJump();
    };
    root.addEventListener('pointerdown', onRootPointerDown);

    onJumpBtnPointerDown = (e: PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();
      requestJump();
    };
    jumpBtnEl.addEventListener('pointerdown', onJumpBtnPointerDown);

    onBackBtnPointerDown = (e: PointerEvent) => {
      e.stopPropagation();
    };
    backBtn.addEventListener('pointerdown', onBackBtnPointerDown);

    onBackBtnClick = () => {
      ctx.sound.unlock();
      ctx.sound.playTap();
      ctx.navigate('map');
    };
    backBtn.addEventListener('click', onBackBtnClick);

    onWindowResize = () => {
      updateLayoutMetrics();
    };
    window.addEventListener('resize', onWindowResize);
    window.addEventListener('orientationchange', onWindowResize);

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateLayoutMetrics();
      });
      resizeObserver.observe(root);
    }

    updateLayoutMetrics();
    resetCourse(true);

    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(loop);
  }

  function unmount(): void {
    mounted = false;

    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (celebrationTimeoutId !== null) {
      window.clearTimeout(celebrationTimeoutId);
      celebrationTimeoutId = null;
    }
    if (starPopTimeoutId !== null) {
      window.clearTimeout(starPopTimeoutId);
      starPopTimeoutId = null;
    }
    if (jumpPressTimeoutId !== null) {
      window.clearTimeout(jumpPressTimeoutId);
      jumpPressTimeoutId = null;
    }

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    if (onWindowResize) {
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('orientationchange', onWindowResize);
      onWindowResize = null;
    }
    if (root && onRootPointerDown) {
      root.removeEventListener('pointerdown', onRootPointerDown);
      onRootPointerDown = null;
    }
    if (jumpBtnEl && onJumpBtnPointerDown) {
      jumpBtnEl.removeEventListener('pointerdown', onJumpBtnPointerDown);
      onJumpBtnPointerDown = null;
    }

    const backBtn = root?.querySelector('.rc-back-btn');
    if (backBtn && onBackBtnPointerDown) {
      backBtn.removeEventListener('pointerdown', onBackBtnPointerDown as EventListener);
      onBackBtnPointerDown = null;
    }
    if (backBtn && onBackBtnClick) {
      backBtn.removeEventListener('click', onBackBtnClick);
      onBackBtnClick = null;
    }

    particles.clear();
    bubbles = [];
    floatingBadges = [];

    if (root && root.parentElement) {
      root.parentElement.removeChild(root);
    }

    root = null;
    canvas = null;
    canvasCtx = null;
    progressFillEl = null;
    progressUnicornEl = null;
    starCountEl = null;
    starPillEl = null;
    jumpBtnEl = null;
  }

  return { mount, unmount };
}
