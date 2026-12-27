/**
 * Storybook Illustrated Unicorn Renderer for Unicorn Adventure.
 *
 * Draws a bright, expressive picture-book unicorn centered around (0, 0) after
 * applying pose transforms. At `scale = 1`, the silhouette spans roughly
 * 120px wide by 110px tall.
 */

import {
  getBodyColorOption,
  getManeColorOption,
  type AccessoryStyle,
  type ColorOption,
  type DrawUnicornFn,
  type HatStyle,
  type HornStyle,
  type ManeColorId,
  type ManeStyle,
  type UnicornAnim,
  type UnicornConfig,
  type UnicornPose,
  type WingStyle,
} from '../types';

const OUTLINE = '#5A3D66';
const OUTLINE_SOFT = '#6E4C7C';
const CHEEK_PINK = 'rgba(255, 130, 172, 0.52)';
const EAR_INNER = '#FFBAD4';
const RAINBOW_STRIPE_COLORS = [
  '#FF6B9D',
  '#FF9E64',
  '#FFE066',
  '#4AD66D',
  '#4EA8DE',
  '#9B5DE5',
] as const;

interface AnimState {
  bodyBobY: number;
  bodyTilt: number;
  scaleX: number;
  scaleY: number;
  breathe: number;
  headAngle: number;
  headOffsetX: number;
  headOffsetY: number;
  earAngle: number;
  wingFlap: number;
  tailWave: number;
  maneWave: number;
  chewPhase: number;
  eyeMode: 'normal' | 'blink' | 'happy' | 'wide';
  mouthMode: 'smile' | 'happy' | 'munch' | 'boing';
  legAngles: [number, number, number, number]; // [backFar, frontFar, backNear, frontNear]
  legLifts: [number, number, number, number];
}

function computeAnimState(anim: UnicornAnim, time: number): AnimState {
  const t = Number.isFinite(time) ? time : 0;

  // Periodic natural eye blink (~every 3.4s, lasts ~0.16s)
  const blinkCycle = ((t % 3.4) + 3.4) % 3.4;
  const isBlinking = blinkCycle > 3.22;

  const state: AnimState = {
    bodyBobY: Math.sin(t * 2.4) * 1.6,
    bodyTilt: Math.sin(t * 1.7) * 0.018,
    scaleX: 1,
    scaleY: 1,
    breathe: Math.sin(t * 2.4) * 0.018,
    headAngle: Math.sin(t * 2.1 + 0.4) * 0.03,
    headOffsetX: 0,
    headOffsetY: Math.sin(t * 2.4 - 0.5) * 0.8,
    earAngle: Math.sin(t * 2.6) * 0.05,
    wingFlap: Math.sin(t * 4.2) * 0.24,
    tailWave: Math.sin(t * 2.6) * 1.0,
    maneWave: Math.sin(t * 2.3 + 0.8) * 1.0,
    chewPhase: 0,
    eyeMode: isBlinking ? 'blink' : 'normal',
    mouthMode: 'smile',
    legAngles: [0.03, -0.02, -0.02, 0.03],
    legLifts: [0, 0, 0, 0],
  };

  switch (anim) {
    case 'idle': {
      // Already configured cleanly above.
      break;
    }

    case 'trot': {
      const p = t * 9.5;
      const s1 = Math.sin(p);
      const s2 = Math.sin(p + Math.PI);
      const c1 = Math.max(0, Math.cos(p));
      const c2 = Math.max(0, Math.cos(p + Math.PI));

      state.bodyBobY = -Math.abs(Math.sin(p)) * 4.8;
      state.bodyTilt = Math.sin(p) * 0.055;
      state.headAngle = Math.sin(p - 0.5) * 0.075 - 0.03;
      state.headOffsetY = Math.sin(p - 0.4) * 1.6;
      state.earAngle = Math.sin(p * 2) * 0.09;
      state.wingFlap = Math.sin(p * 1.1) * 0.42 - 0.1;
      state.tailWave = Math.sin(p * 1.2) * 1.9 + 0.7;
      state.maneWave = Math.sin(p * 1.1 + 0.6) * 1.7;
      // Diagonal trot pairs: (backFar + frontNear) vs (frontFar + backNear)
      state.legAngles = [s1 * 0.46, s2 * 0.48, s2 * 0.46, s1 * 0.48];
      state.legLifts = [c1 * 4.8, c2 * 5.2, c2 * 4.8, c1 * 5.2];
      break;
    }

    case 'jump': {
      const p = t * 8.0;
      state.bodyBobY = Math.sin(p) * 1.5 - 2.0;
      state.bodyTilt = -0.14 + Math.sin(p) * 0.03;
      state.scaleX = 1.03;
      state.scaleY = 0.98;
      state.headAngle = 0.06;
      state.headOffsetY = -1.5;
      state.earAngle = 0.24; // Perked upward ears
      state.wingFlap = -0.45 + Math.sin(t * 13.0) * 0.45; // Extra wing lift & rapid beat
      state.tailWave = 2.0 + Math.sin(t * 10.0) * 0.8;
      state.maneWave = 1.8 + Math.sin(t * 9.0) * 0.7;
      // Graceful tucked front legs, outstretched back legs
      state.legAngles = [0.68, -0.78, 0.58, -0.92];
      state.legLifts = [2.5, 8.5, 1.5, 9.5];
      state.eyeMode = 'normal';
      state.mouthMode = 'happy';
      break;
    }

    case 'happy': {
      const p = t * 7.8;
      const bounce = Math.abs(Math.sin(p));
      state.bodyBobY = -bounce * 7.5;
      state.bodyTilt = -0.06 + Math.sin(p) * 0.07;
      state.scaleX = 1 + (0.5 - bounce) * 0.06;
      state.scaleY = 1 - (0.5 - bounce) * 0.06;
      state.headAngle = -0.05 + Math.sin(p * 1.5) * 0.08;
      state.headOffsetY = -1.2;
      state.earAngle = 0.12 + Math.sin(p * 2.0) * 0.14;
      state.wingFlap = Math.sin(t * 15.0) * 0.58 - 0.15;
      state.tailWave = Math.sin(t * 9.0) * 2.1 + 0.6;
      state.maneWave = Math.sin(t * 8.0) * 1.5;
      // Joyful prance
      state.legAngles = [
        0.18 + Math.sin(p) * 0.22,
        -0.48 - bounce * 0.26,
        -0.12 - Math.sin(p) * 0.22,
        -0.62 - Math.abs(Math.cos(p)) * 0.28,
      ];
      state.legLifts = [bounce * 3, 5 + bounce * 4, bounce * 2.5, 6 + bounce * 3];
      state.eyeMode = 'happy';
      state.mouthMode = 'happy';
      break;
    }

    case 'munch': {
      const chew = t * 9.0;
      state.bodyBobY = Math.sin(t * 3.0) * 1.1 + 1.0;
      state.bodyTilt = 0.05;
      // Adorable head dip + chewing rhythm
      state.headAngle = 0.3 + Math.sin(chew) * 0.065;
      state.headOffsetX = 3.2;
      state.headOffsetY = 5.5 + Math.sin(chew) * 1.2;
      state.earAngle = -0.05 + Math.sin(chew * 0.5) * 0.08;
      state.wingFlap = Math.sin(t * 5.0) * 0.22;
      state.tailWave = Math.sin(t * 6.5) * 1.6 + 0.2;
      state.maneWave = Math.sin(t * 4.5) * 0.9;
      state.chewPhase = chew;
      state.legAngles = [0.06, -0.08, -0.04, 0.12 + Math.sin(t * 4.5) * 0.08];
      state.legLifts = [0, 0, 0, Math.max(0, Math.sin(t * 4.5)) * 1.8];
      state.eyeMode = 'happy';
      state.mouthMode = 'munch';
      break;
    }

    case 'boing': {
      const wobble = Math.sin(t * 14.5);
      const wobble2 = Math.cos(t * 11.0);
      state.scaleX = 1 + wobble * 0.15;
      state.scaleY = 1 - wobble * 0.15;
      state.bodyBobY = -Math.abs(wobble2) * 5.5;
      state.bodyTilt = wobble2 * 0.14;
      state.headAngle = -wobble * 0.14;
      state.headOffsetY = -wobble * 2.0;
      state.earAngle = 0.2 + wobble * 0.22;
      state.wingFlap = Math.sin(t * 18.0) * 0.65;
      state.tailWave = wobble * 2.4;
      state.maneWave = -wobble * 2.0;
      state.legAngles = [
        0.35 + wobble * 0.24,
        -0.38 - wobble * 0.24,
        0.24 - wobble * 0.24,
        -0.46 + wobble * 0.24,
      ];
      state.legLifts = [3, 4, 3, 4];
      state.eyeMode = 'wide';
      state.mouthMode = 'boing';
      break;
    }
  }

  return state;
}

function getHoofColor(maneOption: ColorOption<ManeColorId>): {
  fill: string;
  highlight: string;
} {
  if (maneOption.id === 'rainbow') {
    return { fill: '#F8A4D8', highlight: '#FFE3F4' };
  }
  return { fill: maneOption.hex, highlight: maneOption.highlightHex };
}

/**
 * Helper to draw a small 4-point storybook sparkle star.
 */
function drawMiniSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  rotation = 0,
): void {
  if (radius <= 0.2) return;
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

/**
 * Helper to draw a 5-point star centered at (x, y).
 */
function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rotation = -Math.PI / 2,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = rotation + (i * Math.PI) / 5;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Helper to draw a tiny cute heart centered at (x, y).
 */
function drawTinyHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.35);
  ctx.bezierCurveTo(
    x - size * 0.65,
    y - size * 0.15,
    x - size * 0.65,
    y - size * 0.85,
    x,
    y - size * 0.32,
  );
  ctx.bezierCurveTo(
    x + size * 0.65,
    y - size * 0.85,
    x + size * 0.65,
    y - size * 0.15,
    x,
    y + size * 0.35,
  );
  ctx.closePath();
}

/**
 * Fill a clipped hair path with either gorgeous multi-band rainbow stripes
 * or a glossy storybook single-color gradient.
 */
function fillHairRegion(
  ctx: CanvasRenderingContext2D,
  maneOption: ColorOption<ManeColorId>,
  bounds: { x0: number; y0: number; x1: number; y1: number },
  stripeAngle: number,
  isStarlight: boolean,
  time: number,
): void {
  ctx.save();
  ctx.clip();

  const cx = (bounds.x0 + bounds.x1) * 0.5;
  const cy = (bounds.y0 + bounds.y1) * 0.5;
  const w = Math.max(20, bounds.x1 - bounds.x0);
  const h = Math.max(20, bounds.y1 - bounds.y0);

  if (maneOption.id === 'rainbow' && maneOption.palette) {
    const bands = maneOption.palette;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(stripeAngle);
    const totalSpan = Math.hypot(w, h) * 1.15;
    const bandHeight = totalSpan / bands.length;
    const startY = -totalSpan * 0.5;
    for (let i = 0; i < bands.length; i++) {
      ctx.fillStyle = bands[i];
      ctx.fillRect(
        -totalSpan,
        startY + i * bandHeight - 0.5,
        totalSpan * 2,
        bandHeight + 1.2,
      );
    }
    // Subtle glossy sheen across rainbow bands
    const sheen = ctx.createLinearGradient(0, -totalSpan * 0.5, 0, totalSpan * 0.5);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.05)');
    sheen.addColorStop(1, 'rgba(90, 61, 102, 0.14)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-totalSpan, -totalSpan * 0.5, totalSpan * 2, totalSpan);
    ctx.restore();
  } else {
    const grad = ctx.createLinearGradient(bounds.x0, bounds.y0, bounds.x1, bounds.y1);
    grad.addColorStop(0, maneOption.highlightHex);
    grad.addColorStop(0.45, maneOption.hex);
    grad.addColorStop(1, maneOption.shadowHex);
    ctx.fillStyle = grad;
    ctx.fillRect(bounds.x0 - 8, bounds.y0 - 8, w + 16, h + 16);

    // Glossy storybook highlight streak
    ctx.beginPath();
    ctx.ellipse(
      bounds.x0 + w * 0.36,
      bounds.y0 + h * 0.28,
      w * 0.28,
      h * 0.14,
      stripeAngle,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fill();
  }

  // Starlight style adds dreamy stardust shimmer + twinkling mini stars inside the hair
  if (isStarlight) {
    const glowGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(w, h) * 0.65);
    glowGrad.addColorStop(0, 'rgba(255, 250, 215, 0.28)');
    glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(bounds.x0 - 6, bounds.y0 - 6, w + 12, h + 12);

    const starOffsets: readonly [number, number, number][] = [
      [0.24, 0.28, 0.0],
      [0.52, 0.45, 1.3],
      [0.72, 0.26, 2.5],
      [0.36, 0.72, 3.8],
      [0.68, 0.74, 5.1],
    ];
    for (let i = 0; i < starOffsets.length; i++) {
      const [ox, oy, phase] = starOffsets[i];
      const pulse = 0.55 + 0.45 * Math.sin(time * 4.8 + phase);
      const sx = bounds.x0 + w * ox;
      const sy = bounds.y0 + h * oy;
      drawMiniSparkle(
        ctx,
        sx,
        sy,
        2.1 + pulse * 2.4,
        i % 2 === 0 ? '#FFFDF0' : '#FFE77A',
        time * 0.6 + phase,
      );
    }
  }

  ctx.restore();
}

// ============================================================================
// Wings
// ============================================================================

function drawWing(
  ctx: CanvasRenderingContext2D,
  wingStyle: WingStyle,
  bodyColor: ColorOption,
  maneColor: ColorOption<ManeColorId>,
  flapAngle: number,
  time: number,
  isFar: boolean,
): void {
  if (wingStyle === 'none') return;

  ctx.save();
  // Wing root sits on upper-mid back
  const rootX = isFar ? 2 : -3;
  const rootY = isFar ? -5 : -2;
  ctx.translate(rootX, rootY);

  const farScale = isFar ? 0.84 : 1.0;
  ctx.scale(farScale, farScale);
  ctx.rotate((isFar ? -0.18 : 0) + flapAngle * (isFar ? 0.8 : 1.0));

  if (isFar) {
    ctx.globalAlpha = 0.82;
  }

  if (wingStyle === 'fairy') {
    // Translucent pastel fairy wings: upper swept teardrop + lower dainty lobe
    const upperGrad = ctx.createLinearGradient(0, 0, -34, -36);
    upperGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    upperGrad.addColorStop(0.45, 'rgba(224, 210, 255, 0.72)');
    upperGrad.addColorStop(0.8, 'rgba(182, 240, 255, 0.68)');
    upperGrad.addColorStop(1, 'rgba(255, 198, 232, 0.78)');

    // Lower fairy lobe
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(-10, 12, -28, 12, -26, 0);
    ctx.bezierCurveTo(-24, -8, -10, -4, 0, 0);
    ctx.closePath();
    ctx.fillStyle = upperGrad;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(130, 102, 168, 0.72)';
    ctx.stroke();

    // Upper fairy lobe
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-14, -6, -42, -16, -38, -32);
    ctx.bezierCurveTo(-34, -44, -14, -34, -4, -14);
    ctx.quadraticCurveTo(-1, -6, 0, 0);
    ctx.closePath();
    ctx.fillStyle = upperGrad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(122, 92, 160, 0.8)';
    ctx.stroke();

    // Iridescent delicate veins
    ctx.beginPath();
    ctx.moveTo(-3, -3);
    ctx.quadraticCurveTo(-18, -14, -32, -28);
    ctx.moveTo(-5, -5);
    ctx.quadraticCurveTo(-14, -18, -22, -32);
    ctx.moveTo(-4, 2);
    ctx.quadraticCurveTo(-14, 6, -21, 3);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.stroke();

    // Fairy shimmer sparkle dots
    const shimmer = 0.55 + 0.45 * Math.sin(time * 5.2 + (isFar ? 1.5 : 0));
    drawMiniSparkle(ctx, -26, -24, 2.2 + shimmer * 1.6, '#FFFFFF', time);
    drawMiniSparkle(ctx, -16, -15, 1.5 + shimmer * 1.1, '#FFF2B2', -time);
  } else if (wingStyle === 'pegasus') {
    // Fluffy feathered angel / pegasus wings with layered scallops
    const featherGrad = ctx.createLinearGradient(0, 4, -36, -38);
    featherGrad.addColorStop(0, bodyColor.highlightHex);
    featherGrad.addColorStop(0.55, '#FFFFFF');
    featherGrad.addColorStop(1, bodyColor.shadowHex);

    // Outer primary feathers silhouette
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.bezierCurveTo(-2, -14, -12, -32, -32, -38);
    // Feather scallop 1 (top tip)
    ctx.bezierCurveTo(-40, -40, -42, -30, -33, -25);
    // Feather scallop 2
    ctx.bezierCurveTo(-42, -24, -40, -14, -30, -13);
    // Feather scallop 3
    ctx.bezierCurveTo(-37, -11, -34, -2, -24, -3);
    // Feather scallop 4
    ctx.bezierCurveTo(-28, 3, -22, 9, -14, 6);
    // Inner curve back to root
    ctx.quadraticCurveTo(-6, 7, 2, 2);
    ctx.closePath();

    ctx.fillStyle = featherGrad;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Soft inner feather tier
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-12, -18, -24, -23);
    ctx.quadraticCurveTo(-20, -14, -16, -12);
    ctx.quadraticCurveTo(-21, -8, -14, -5);
    ctx.quadraticCurveTo(-16, 0, -9, 2);
    ctx.strokeStyle = bodyColor.shadowHex;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Soft sunlit highlight along leading wing arch
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.quadraticCurveTo(-11, -22, -28, -33);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.stroke();
  } else if (wingStyle === 'butterfly') {
    // Vibrant patterned storybook butterfly wings
    const accent1 =
      maneColor.id === 'rainbow' ? '#FF6EC7' : maneColor.hex;
    const accent2 =
      maneColor.id === 'rainbow' ? '#FFE066' : maneColor.highlightHex;
    const accent3 =
      maneColor.id === 'rainbow' ? '#4EA8DE' : maneColor.shadowHex;

    // Lower rounded butterfly wing
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.bezierCurveTo(-6, 15, -24, 18, -28, 6);
    ctx.bezierCurveTo(-31, -2, -20, -6, 0, -1);
    ctx.closePath();
    const lowGrad = ctx.createRadialGradient(-12, 4, 2, -16, 6, 20);
    lowGrad.addColorStop(0, accent2);
    lowGrad.addColorStop(0.65, accent1);
    lowGrad.addColorStop(1, accent3);
    ctx.fillStyle = lowGrad;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Upper wide scalloped butterfly wing
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-14, -2, -36, -6, -40, -20);
    ctx.bezierCurveTo(-44, -34, -28, -44, -14, -34);
    ctx.bezierCurveTo(-6, -28, -2, -14, 0, 0);
    ctx.closePath();
    const topGrad = ctx.createRadialGradient(-14, -14, 3, -24, -22, 30);
    topGrad.addColorStop(0, accent2);
    topGrad.addColorStop(0.55, accent1);
    topGrad.addColorStop(1, accent3);
    ctx.fillStyle = topGrad;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Storybook butterfly spots & wing markings
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.arc(-28, -24, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent2;
    ctx.beginPath();
    ctx.arc(-28, -24, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Tiny white pearl dots along outer wing rim
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    const dots: readonly [number, number, number][] = [
      [-35, -18, 1.8],
      [-33, -29, 1.6],
      [-22, -33, 1.8],
      [-21, 7, 2.3],
      [-15, 11, 1.5],
    ];
    for (const [dx, dy, dr] of dots) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

// ============================================================================
// Tail
// ============================================================================

function drawTail(
  ctx: CanvasRenderingContext2D,
  maneOption: ColorOption<ManeColorId>,
  maneStyle: ManeStyle,
  wave: number,
  time: number,
): void {
  ctx.save();
  // Tail attaches to upper-left rump
  ctx.translate(-30, 5);
  ctx.rotate(wave * 0.08);

  const isStarlight = maneStyle === 'starlight';

  if (maneStyle === 'curly') {
    // Bouncy coiled storybook puff-curl tail
    const puffs: readonly [number, number, number][] = [
      [-6, 2, 9.5],
      [-14, 9, 11.0],
      [-23, 5, 10.5],
      [-26, 16, 10.0],
      [-18, 22, 8.5],
    ];

    ctx.beginPath();
    for (const [px, py, pr] of puffs) {
      ctx.moveTo(px + pr, py);
      ctx.arc(px, py, pr, 0, Math.PI * 2);
    }
    fillHairRegion(
      ctx,
      maneOption,
      { x0: -38, y0: -10, x1: 4, y1: 32 },
      0.45,
      false,
      time,
    );

    // Draw clean curly outline & spiral highlights
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = OUTLINE;
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0.25, Math.PI * 1.75);
      ctx.stroke();

      // Cute inner curl swirl
      ctx.beginPath();
      ctx.arc(px - 1, py, pr * 0.48, 0.5, Math.PI * 1.6);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.stroke();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = OUTLINE;
    }
  } else if (maneStyle === 'braided') {
    // Distinct woven plait segments with ribbon tie and fluffy tassel
    const segments = [
      { x: -6, y: 4, r: 6.4, rot: 0.45 },
      { x: -12, y: 10, r: 6.2, rot: -0.4 },
      { x: -17, y: 16, r: 5.8, rot: 0.45 },
      { x: -22, y: 22, r: 5.2, rot: -0.4 },
    ];

    // Fluffy tassel tip at bottom of braid
    ctx.beginPath();
    ctx.moveTo(-23, 25);
    ctx.bezierCurveTo(-30, 27, -33, 35, -24, 37);
    ctx.bezierCurveTo(-18, 36, -18, 28, -23, 25);
    ctx.closePath();
    fillHairRegion(
      ctx,
      maneOption,
      { x0: -34, y0: 23, x1: -16, y1: 39 },
      0.2,
      false,
      time,
    );
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Woven braid segments
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      ctx.save();
      ctx.translate(seg.x, seg.y);
      ctx.rotate(seg.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, seg.r * 1.25, seg.r * 0.85, 0, 0, Math.PI * 2);
      if (maneOption.id === 'rainbow' && maneOption.palette) {
        ctx.fillStyle = maneOption.palette[i % maneOption.palette.length];
        ctx.fill();
      } else {
        const g = ctx.createLinearGradient(-seg.r, -seg.r, seg.r, seg.r);
        g.addColorStop(0, maneOption.highlightHex);
        g.addColorStop(0.55, maneOption.hex);
        g.addColorStop(1, maneOption.shadowHex);
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.restore();
    }

    // Cute pastel ribbon tie above tassel
    ctx.save();
    ctx.translate(-23, 25);
    ctx.rotate(-0.45);
    ctx.fillStyle = '#FF7EB6';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-4.5, 0, 4.2, 2.5, -0.3, 0, Math.PI * 2);
    ctx.ellipse(4.5, 0, 4.2, 2.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFE066';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    // 'flowing' and 'starlight' — lush sweeping S-curve tail
    const sway = wave * 3.0;
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.bezierCurveTo(-12, -10 - sway * 0.4, -30, -2 - sway * 0.3, -28, 12);
    ctx.bezierCurveTo(-26, 20, -34, 24 + sway * 0.4, -26, 30 + sway * 0.2);
    ctx.bezierCurveTo(-16, 34, -8, 22, -10, 14);
    ctx.bezierCurveTo(-11, 8, -4, 10, 2, 6);
    ctx.closePath();

    fillHairRegion(
      ctx,
      maneOption,
      { x0: -34, y0: -12, x1: 4, y1: 35 },
      0.55,
      isStarlight,
      time,
    );

    ctx.lineWidth = 2.1;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Flowing hair wave detail line
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.bezierCurveTo(-16, 0, -22, 10, -22, 22);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.stroke();

    if (isStarlight) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 5.0);
      drawMiniSparkle(ctx, -31, 18 + sway * 0.2, 2.6 + pulse * 1.8, '#FFF4A3', time);
    }
  }

  ctx.restore();
}

// ============================================================================
// Legs & Painted Hooves
// ============================================================================

function drawLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  angle: number,
  lift: number,
  bodyColor: ColorOption,
  maneOption: ColorOption<ManeColorId>,
  isFar: boolean,
): void {
  const legLen = 25;
  const hoof = getHoofColor(maneOption);

  ctx.save();
  ctx.translate(hipX, hipY - lift);
  ctx.rotate(angle);

  // Tapered cute rounded storybook leg
  ctx.beginPath();
  ctx.moveTo(-5.6, -2);
  ctx.quadraticCurveTo(-5.8, legLen * 0.55, -5.2, legLen - 4);
  ctx.quadraticCurveTo(0, legLen + 1.5, 5.4, legLen - 4);
  ctx.quadraticCurveTo(5.6, legLen * 0.55, 5.4, -2);
  ctx.closePath();

  const legGrad = ctx.createLinearGradient(-6, 0, 6, 0);
  if (isFar) {
    legGrad.addColorStop(0, bodyColor.shadowHex);
    legGrad.addColorStop(1, bodyColor.hex);
  } else {
    legGrad.addColorStop(0, bodyColor.hex);
    legGrad.addColorStop(0.65, bodyColor.highlightHex);
    legGrad.addColorStop(1, bodyColor.shadowHex);
  }
  ctx.fillStyle = legGrad;
  ctx.fill();

  // Cute painted hoof at bottom (clipped to leg silhouette)
  ctx.save();
  ctx.clip();
  ctx.fillStyle = hoof.fill;
  ctx.fillRect(-7, legLen - 9.5, 14, 12);

  // Subtle top border curve on hoof
  ctx.beginPath();
  ctx.moveTo(-6, legLen - 9.2);
  ctx.quadraticCurveTo(0, legLen - 7.8, 6, legLen - 9.2);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUTLINE_SOFT;
  ctx.stroke();

  // Glossy painted hoof highlight
  ctx.beginPath();
  ctx.ellipse(1.6, legLen - 5.2, 1.8, 2.6, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = hoof.highlight;
  ctx.fill();
  ctx.restore();

  // Outer leg stroke
  ctx.beginPath();
  ctx.moveTo(-5.5, 1);
  ctx.quadraticCurveTo(-5.8, legLen * 0.55, -5.2, legLen - 4);
  ctx.quadraticCurveTo(0, legLen + 1.5, 5.4, legLen - 4);
  ctx.quadraticCurveTo(5.6, legLen * 0.55, 5.3, 1);
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// Torso & Neck
// ============================================================================

function drawTorsoAndNeck(
  ctx: CanvasRenderingContext2D,
  bodyColor: ColorOption,
  breathe: number,
): void {
  ctx.save();
  ctx.scale(1 + breathe * 0.5, 1 + breathe);

  // Plump pear-shaped storybook body + curved neck flowing smoothly upward
  ctx.beginPath();
  // Start at top of neck (under head)
  ctx.moveTo(10, -14);
  // Down back of neck to withers
  ctx.bezierCurveTo(6, -6, 4, -2, -6, -3);
  // Across gently dipped back to cute rounded rump
  ctx.bezierCurveTo(-22, -4, -33, 2, -32, 13);
  // Under rump and plump belly
  ctx.bezierCurveTo(-31, 24, -18, 29, -4, 28);
  // Under chest up to front of neck
  ctx.bezierCurveTo(12, 28, 22, 20, 21, 8);
  ctx.bezierCurveTo(21, -2, 23, -8, 24, -13);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(-12, -12, 6, 30);
  bodyGrad.addColorStop(0, bodyColor.highlightHex);
  bodyGrad.addColorStop(0.55, bodyColor.hex);
  bodyGrad.addColorStop(1, bodyColor.shadowHex);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Soft inner shading & belly tint clipped to torso
  ctx.save();
  ctx.clip();

  // Subtle lighter cream belly tint
  ctx.beginPath();
  ctx.ellipse(-4, 24, 18, 9, -0.05, 0, Math.PI * 2);
  ctx.fillStyle = bodyColor.highlightHex;
  ctx.globalAlpha = 0.52;
  ctx.fill();

  // Soft sunlit specular highlight on rump/back
  ctx.beginPath();
  ctx.ellipse(-14, 3, 12, 5, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = 0.45;
  ctx.fill();

  ctx.restore();

  // Warm plum outline
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// Heart Cape (Accessory)
// ============================================================================

function drawHeartCape(
  ctx: CanvasRenderingContext2D,
  wave: number,
): void {
  ctx.save();
  const flutter = wave * 2.2;

  // Flowing royal pastel-magenta storybook cape over the back
  ctx.beginPath();
  ctx.moveTo(15, -6); // Neck clasp
  ctx.bezierCurveTo(4, -5, -10, -6, -24, -3);
  ctx.bezierCurveTo(-35, -1, -43, 8 + flutter * 0.4, -40, 18 + flutter * 0.5);
  // Scalloped hem
  ctx.quadraticCurveTo(-34, 22 + flutter * 0.3, -27, 19 + flutter * 0.2);
  ctx.quadraticCurveTo(-20, 23, -12, 18);
  ctx.quadraticCurveTo(-2, 20, 5, 12);
  ctx.quadraticCurveTo(12, 6, 17, -1);
  ctx.closePath();

  const capeGrad = ctx.createLinearGradient(14, -6, -38, 20);
  capeGrad.addColorStop(0, '#FF79B8');
  capeGrad.addColorStop(0.55, '#F0539E');
  capeGrad.addColorStop(1, '#B34BD9');
  ctx.fillStyle = capeGrad;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Gold ribbon collar strap
  ctx.beginPath();
  ctx.moveTo(9, -6);
  ctx.quadraticCurveTo(15, -1, 20, 0);
  ctx.lineWidth = 3.0;
  ctx.strokeStyle = '#FFD166';
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Golden clasp jewel at chest
  ctx.beginPath();
  ctx.arc(17, -1, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFE066';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Cute bright heart emblem on the cape flank
  ctx.save();
  ctx.translate(-16, 9 + flutter * 0.15);
  ctx.rotate(-0.12);
  drawTinyHeart(ctx, 0, 0, 10.5);
  ctx.fillStyle = '#FFE5F2';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#FFF6A3';
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// ============================================================================
// Neck Mane
// ============================================================================

function drawNeckMane(
  ctx: CanvasRenderingContext2D,
  maneOption: ColorOption<ManeColorId>,
  maneStyle: ManeStyle,
  wave: number,
  time: number,
): void {
  ctx.save();
  const isStarlight = maneStyle === 'starlight';
  const sway = wave * 1.8;

  if (maneStyle === 'curly') {
    const curls: readonly [number, number, number][] = [
      [11, -24, 7.6],
      [6, -16, 8.2],
      [3, -7, 8.0],
      [0, 1, 7.5],
      [8, -5, 6.2],
    ];
    ctx.beginPath();
    for (const [cx, cy, cr] of curls) {
      ctx.moveTo(cx + cr, cy);
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    }
    fillHairRegion(
      ctx,
      maneOption,
      { x0: -9, y0: -32, x1: 20, y1: 10 },
      0.3,
      false,
      time,
    );

    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    for (const [cx, cy, cr] of curls) {
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0.35, Math.PI * 1.7);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, cr * 0.45, 0.4, Math.PI * 1.55);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.stroke();
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = OUTLINE;
    }
  } else if (maneStyle === 'braided') {
    const segs = [
      { x: 10, y: -23, r: 5.8, rot: -0.35 },
      { x: 6, y: -15, r: 6.0, rot: 0.35 },
      { x: 3, y: -7, r: 5.8, rot: -0.35 },
      { x: 0, y: 1, r: 5.2, rot: 0.35 },
    ];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, s.r * 1.25, s.r * 0.85, 0, 0, Math.PI * 2);
      if (maneOption.id === 'rainbow' && maneOption.palette) {
        ctx.fillStyle = maneOption.palette[i % maneOption.palette.length];
        ctx.fill();
      } else {
        const g = ctx.createLinearGradient(-s.r, -s.r, s.r, s.r);
        g.addColorStop(0, maneOption.highlightHex);
        g.addColorStop(0.5, maneOption.hex);
        g.addColorStop(1, maneOption.shadowHex);
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.restore();
    }
    // Little pastel bow tie at end of neck braid
    ctx.save();
    ctx.translate(-1, 6);
    ctx.fillStyle = '#7CE0F9';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-3.5, 0, 3.4, 2.0, -0.3, 0, Math.PI * 2);
    ctx.ellipse(3.5, 0, 3.4, 2.0, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    // 'flowing' and 'starlight'
    ctx.beginPath();
    ctx.moveTo(15, -26);
    ctx.bezierCurveTo(2, -24, -5 - sway * 0.4, -14, -4 - sway * 0.3, -4);
    ctx.bezierCurveTo(-8 - sway * 0.5, 2, -6 - sway * 0.3, 10, 2, 10);
    ctx.bezierCurveTo(9, 10, 12, 3, 12, -5);
    ctx.bezierCurveTo(13, -12, 17, -18, 18, -24);
    ctx.closePath();

    fillHairRegion(
      ctx,
      maneOption,
      { x0: -9, y0: -27, x1: 19, y1: 12 },
      0.35,
      isStarlight,
      time,
    );

    ctx.lineWidth = 2.0;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Inner flowing strand line
    ctx.beginPath();
    ctx.moveTo(11, -20);
    ctx.bezierCurveTo(4, -14, 2, -4, 4, 5);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.stroke();

    if (isStarlight) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 5.4 + 1.2);
      drawMiniSparkle(ctx, -6 - sway * 0.3, -12, 2.3 + pulse * 1.6, '#FFF7B8', time);
      drawMiniSparkle(ctx, -2 - sway * 0.2, 6, 1.9 + pulse * 1.4, '#FFFFFF', -time);
    }
  }

  ctx.restore();
}

// ============================================================================
// Head Assembly (Ears, Head, Snout, Eye, Horn, Forelock, Head Accessories)
// ============================================================================

function drawEar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  bodyColor: ColorOption,
  scale = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Outer ear
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.bezierCurveTo(-7, -8, -3, -17, 2, -16);
  ctx.bezierCurveTo(7, -14, 7, -4, 4, 3);
  ctx.closePath();
  ctx.fillStyle = bodyColor.hex;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Inner soft pink ear
  ctx.beginPath();
  ctx.moveTo(-1.5, 0);
  ctx.bezierCurveTo(-3.5, -6, -1.5, -12, 1.5, -11.5);
  ctx.bezierCurveTo(4, -10.5, 3.8, -4, 2, 0.5);
  ctx.closePath();
  ctx.fillStyle = EAR_INNER;
  ctx.fill();

  ctx.restore();
}

function drawHorn(
  ctx: CanvasRenderingContext2D,
  hornStyle: HornStyle,
  time: number,
): void {
  ctx.save();
  // Emerges cleanly from upper forehead, pointing up-right
  ctx.translate(10, -13);
  ctx.rotate(0.46);

  const hornLen = 28;
  const baseHalfW = 5.2;

  const traceHornPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(-baseHalfW, 0);
    ctx.quadraticCurveTo(-baseHalfW * 0.55, -hornLen * 0.55, 0, -hornLen);
    ctx.quadraticCurveTo(baseHalfW * 0.55, -hornLen * 0.55, baseHalfW, 0);
    ctx.quadraticCurveTo(0, 2.6, -baseHalfW, 0);
    ctx.closePath();
  };

  if (hornStyle === 'gold') {
    traceHornPath();
    const g = ctx.createLinearGradient(-5, -hornLen, 5, 0);
    g.addColorStop(0, '#FFF8CC');
    g.addColorStop(0.45, '#FFD166');
    g.addColorStop(1, '#E59500');
    ctx.fillStyle = g;
    ctx.fill();

    // Spiral ridges clipped inside horn
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = '#C97A00';
    ctx.lineWidth = 1.5;
    for (let y = -5; y >= -23; y -= 5.2) {
      ctx.beginPath();
      ctx.moveTo(-7, y + 2);
      ctx.quadraticCurveTo(0, y - 1, 7, y - 3);
      ctx.stroke();
    }
    // Bright specular highlight strip
    ctx.beginPath();
    ctx.moveTo(-1.5, -2);
    ctx.lineTo(-0.4, -hornLen + 4);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    traceHornPath();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  } else if (hornStyle === 'rainbow') {
    traceHornPath();
    ctx.save();
    ctx.clip();
    const bandH = hornLen / RAINBOW_STRIPE_COLORS.length;
    for (let i = 0; i < RAINBOW_STRIPE_COLORS.length; i++) {
      ctx.fillStyle = RAINBOW_STRIPE_COLORS[i];
      ctx.beginPath();
      const yTop = -hornLen + i * bandH;
      ctx.moveTo(-7, yTop - 1);
      ctx.lineTo(7, yTop - 3);
      ctx.lineTo(7, yTop + bandH + 1);
      ctx.lineTo(-7, yTop + bandH + 3);
      ctx.closePath();
      ctx.fill();
    }
    // Spiral lines
    ctx.strokeStyle = 'rgba(90, 61, 102, 0.4)';
    ctx.lineWidth = 1.1;
    for (let i = 1; i < RAINBOW_STRIPE_COLORS.length; i++) {
      const y = -hornLen + i * bandH;
      ctx.beginPath();
      ctx.moveTo(-6, y + 1);
      ctx.lineTo(6, y - 1.5);
      ctx.stroke();
    }
    // Glossy white highlight
    ctx.beginPath();
    ctx.moveTo(-1.6, -2);
    ctx.lineTo(-0.3, -hornLen + 3);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    traceHornPath();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  } else if (hornStyle === 'crystal') {
    // Translucent faceted crystal prism horn
    ctx.beginPath();
    ctx.moveTo(-baseHalfW, 0);
    ctx.lineTo(-baseHalfW * 0.7, -hornLen * 0.5);
    ctx.lineTo(0, -hornLen - 1.5);
    ctx.lineTo(baseHalfW * 0.7, -hornLen * 0.5);
    ctx.lineTo(baseHalfW, 0);
    ctx.lineTo(0, 2.4);
    ctx.closePath();

    const g = ctx.createLinearGradient(-5, -hornLen, 6, 0);
    g.addColorStop(0, 'rgba(240, 255, 255, 0.96)');
    g.addColorStop(0.45, 'rgba(138, 240, 245, 0.85)');
    g.addColorStop(0.8, 'rgba(164, 198, 255, 0.86)');
    g.addColorStop(1, 'rgba(222, 186, 255, 0.9)');
    ctx.fillStyle = g;
    ctx.fill();

    // Faceted crystal planes
    ctx.beginPath();
    ctx.moveTo(0, -hornLen - 1.5);
    ctx.lineTo(-0.6, 2.0);
    ctx.moveTo(-baseHalfW * 0.7, -hornLen * 0.5);
    ctx.lineTo(0.8, -hornLen * 0.35);
    ctx.lineTo(baseHalfW * 0.7, -hornLen * 0.5);
    ctx.moveTo(-baseHalfW * 0.45, -hornLen * 0.25);
    ctx.lineTo(0.5, -hornLen * 0.65);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Outer crystal edge
    ctx.beginPath();
    ctx.moveTo(-baseHalfW, 0);
    ctx.lineTo(-baseHalfW * 0.7, -hornLen * 0.5);
    ctx.lineTo(0, -hornLen - 1.5);
    ctx.lineTo(baseHalfW * 0.7, -hornLen * 0.5);
    ctx.lineTo(baseHalfW, 0);
    ctx.lineTo(0, 2.4);
    ctx.closePath();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#5D6C9A';
    ctx.stroke();

    // Animated crystal shimmer glint
    const glint = 0.6 + 0.4 * Math.sin(time * 5.2);
    drawMiniSparkle(ctx, -1.5, -hornLen * 0.62, 2.5 + glint * 2.2, '#FFFFFF', time * 0.8);
  } else {
    // 'star' — magical wand horn topped with a glowing 5-point star
    const wandLen = 22;
    ctx.beginPath();
    ctx.moveTo(-4.2, 0);
    ctx.lineTo(-1.8, -wandLen);
    ctx.lineTo(1.8, -wandLen);
    ctx.lineTo(4.2, 0);
    ctx.quadraticCurveTo(0, 2.2, -4.2, 0);
    ctx.closePath();

    const wandGrad = ctx.createLinearGradient(-4, -wandLen, 4, 0);
    wandGrad.addColorStop(0, '#FFF5BF');
    wandGrad.addColorStop(0.5, '#FFB8D2');
    wandGrad.addColorStop(1, '#FF8AC0');
    ctx.fillStyle = wandGrad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Glowing aura behind tip star
    const pulse = 0.88 + 0.16 * Math.sin(time * 5.5);
    const glow = ctx.createRadialGradient(0, -wandLen - 2, 1, 0, -wandLen - 2, 12 * pulse);
    glow.addColorStop(0, 'rgba(255, 244, 150, 0.85)');
    glow.addColorStop(1, 'rgba(255, 224, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -wandLen - 2, 12 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // 5-point golden star topper
    drawFivePointStar(ctx, 0, -wandLen - 2, 8.2 * pulse, 3.8 * pulse, -Math.PI / 2);
    const starGrad = ctx.createRadialGradient(-1, -wandLen - 3, 1, 0, -wandLen - 2, 8);
    starGrad.addColorStop(0, '#FFFDF0');
    starGrad.addColorStop(0.55, '#FFE066');
    starGrad.addColorStop(1, '#FF9F1C');
    ctx.fillStyle = starGrad;
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  ctx.restore();
}

function drawForelock(
  ctx: CanvasRenderingContext2D,
  maneOption: ColorOption<ManeColorId>,
  maneStyle: ManeStyle,
  wave: number,
  time: number,
): void {
  ctx.save();
  const isStarlight = maneStyle === 'starlight';
  const sway = wave * 0.9;

  if (maneStyle === 'curly') {
    const puffs: readonly [number, number, number][] = [
      [-4, -14, 6.2],
      [3, -15, 6.5],
      [10, -11, 5.2],
      [-8, -8, 5.4],
    ];
    ctx.beginPath();
    for (const [px, py, pr] of puffs) {
      ctx.moveTo(px + pr, py);
      ctx.arc(px, py, pr, 0, Math.PI * 2);
    }
    fillHairRegion(
      ctx,
      maneOption,
      { x0: -14, y0: -22, x1: 16, y1: -2 },
      0.2,
      false,
      time,
    );
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = OUTLINE;
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0.2, Math.PI * 1.75);
      ctx.stroke();
    }
  } else if (maneStyle === 'braided') {
    // Neat side-swept braided crown-band bangs
    const segs = [
      { x: -4, y: -14, r: 4.8, rot: 0.35 },
      { x: 2, y: -14, r: 5.0, rot: -0.35 },
      { x: 8, y: -11, r: 4.4, rot: 0.35 },
    ];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, s.r * 1.2, s.r * 0.82, 0, 0, Math.PI * 2);
      ctx.fillStyle =
        maneOption.id === 'rainbow' && maneOption.palette
          ? maneOption.palette[(i + 1) % maneOption.palette.length]
          : maneOption.hex;
      ctx.fill();
      ctx.lineWidth = 1.7;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Swooping storybook forelock
    ctx.beginPath();
    ctx.moveTo(-6, -15);
    ctx.bezierCurveTo(2, -21, 13, -17, 15 + sway * 0.4, -7);
    ctx.bezierCurveTo(10, -8, 6, -11, 1, -9);
    ctx.bezierCurveTo(-4, -7, -9, -10, -6, -15);
    ctx.closePath();

    fillHairRegion(
      ctx,
      maneOption,
      { x0: -9, y0: -21, x1: 17, y1: -5 },
      -0.25,
      isStarlight,
      time,
    );
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  ctx.restore();
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  eyeMode: AnimState['eyeMode'],
): void {
  const ex = 6.5;
  const ey = -1.5;

  ctx.save();
  ctx.translate(ex, ey);

  if (eyeMode === 'happy') {
    // Joyful big smiling crescent eye (^ ^)
    ctx.beginPath();
    ctx.arc(0, 2, 5.2, Math.PI * 1.12, Math.PI * 1.88);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Cute tiny happy lashes
    ctx.beginPath();
    ctx.moveTo(4.2, -1.6);
    ctx.lineTo(6.6, -3.2);
    ctx.moveTo(5.0, 0.2);
    ctx.lineTo(7.4, -0.8);
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else if (eyeMode === 'blink') {
    // Gentle peaceful closed blink
    ctx.beginPath();
    ctx.arc(0, -1, 5.0, Math.PI * 0.14, Math.PI * 0.86);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4.4, 1.5);
    ctx.lineTo(6.8, 2.6);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    const wideScale = eyeMode === 'wide' ? 1.16 : 1.0;
    ctx.scale(wideScale, wideScale);

    // Big sparkling storybook oval eye
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 6.2, -0.06, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Rich plum-violet storybook iris gradient
    ctx.beginPath();
    ctx.ellipse(0.6, 0.3, 4.1, 5.1, -0.06, 0, Math.PI * 2);
    const irisGrad = ctx.createLinearGradient(0, -5, 0, 6);
    irisGrad.addColorStop(0, '#3D2459');
    irisGrad.addColorStop(0.55, '#683E91');
    irisGrad.addColorStop(1, '#A978E0');
    ctx.fillStyle = irisGrad;
    ctx.fill();

    // Deep pupil
    ctx.beginPath();
    ctx.ellipse(0.7, 0.1, 2.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2A183D';
    ctx.fill();

    // Big bright upper-left catchlight
    ctx.beginPath();
    ctx.ellipse(-1.1, -2.0, 1.8, 2.1, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Tiny lower-right sparkle dot
    ctx.beginPath();
    ctx.arc(2.1, 2.2, 1.05, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    if (eyeMode === 'wide') {
      drawMiniSparkle(ctx, 2.0, -2.4, 1.8, '#FFF4A3');
    }

    // Sweet upper eyelashes
    ctx.beginPath();
    ctx.moveTo(-4.4, -3.0);
    ctx.quadraticCurveTo(0.2, -7.2, 5.0, -3.5);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4.2, -4.0);
    ctx.lineTo(6.8, -5.8);
    ctx.moveTo(5.0, -2.2);
    ctx.lineTo(7.4, -3.2);
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }

  ctx.restore();
}

function drawHeadAccessory(
  ctx: CanvasRenderingContext2D,
  accessory: AccessoryStyle,
  time: number,
): void {
  if (accessory === 'none' || accessory === 'heart-cape') return;

  ctx.save();

  if (accessory === 'flower-crown') {
    // Lush wreath of pastel storybook flowers & tiny leaves nestled around forehead
    const leaves: readonly [number, number, number][] = [
      [-10, -14, -0.6],
      [-2, -17, -0.2],
      [6, -15, 0.35],
      [13, -10, 0.8],
    ];
    for (const [lx, ly, lr] of leaves) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(lr);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 2.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#79DC8D';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.restore();
    }

    const flowers: readonly { x: number; y: number; color: string; r: number }[] = [
      { x: -7, y: -15, color: '#FF85B8', r: 4.5 },
      { x: 0.5, y: -17.5, color: '#FFE066', r: 5.0 },
      { x: 7.5, y: -14.5, color: '#C79BFF', r: 4.5 },
      { x: 13, y: -10.5, color: '#7AE5C2', r: 3.8 },
    ];

    for (const f of flowers) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * f.r * 0.52, Math.sin(a) * f.r * 0.52, f.r * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, f.r * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF5B8';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (accessory === 'tiara') {
    // Sparkling royal golden tiara perched behind/around horn base
    ctx.save();
    ctx.translate(2, -16);
    ctx.rotate(0.24);

    ctx.beginPath();
    ctx.moveTo(-11, 2);
    ctx.lineTo(-9, -6);
    ctx.lineTo(-4.5, -2);
    ctx.lineTo(0, -11);
    ctx.lineTo(4.5, -2);
    ctx.lineTo(9, -6);
    ctx.lineTo(11, 2);
    ctx.quadraticCurveTo(0, 4.5, -11, 2);
    ctx.closePath();

    const gold = ctx.createLinearGradient(-10, -11, 10, 4);
    gold.addColorStop(0, '#FFF7C2');
    gold.addColorStop(0.5, '#FFD166');
    gold.addColorStop(1, '#E59A00');
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Sparkling gems
    ctx.beginPath();
    ctx.arc(0, -3.5, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FF5FA2';
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-6.2, -1.5, 1.6, 0, Math.PI * 2);
    ctx.arc(6.2, -1.5, 1.6, 0, Math.PI * 2);
    ctx.fillStyle = '#6CE5FF';
    ctx.fill();
    ctx.stroke();

    const glint = 0.55 + 0.45 * Math.sin(time * 5.0);
    drawMiniSparkle(ctx, 0, -11, 2.0 + glint * 1.8, '#FFFFFF', time);
    ctx.restore();
  } else if (accessory === 'bow') {
    // Big adorable satin ribbon bow nestled right beside the ear
    ctx.save();
    ctx.translate(-6.5, -13.5);
    ctx.rotate(-0.28);

    // Trailing ribbon tails
    ctx.fillStyle = '#FF5FA2';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, 2);
    ctx.lineTo(-7, 11);
    ctx.lineTo(-3, 9);
    ctx.lineTo(-1, 12);
    ctx.lineTo(1, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.lineTo(7, 11);
    ctx.lineTo(3, 9);
    ctx.lineTo(1, 12);
    ctx.lineTo(-1, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Left & right big puffy bow loops
    const bowGrad = ctx.createLinearGradient(-12, -8, 12, 6);
    bowGrad.addColorStop(0, '#FFA3CC');
    bowGrad.addColorStop(0.5, '#FF5FA2');
    bowGrad.addColorStop(1, '#DF3882');

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-5, -10, -15, -8, -13, 1);
    ctx.bezierCurveTo(-12, 8, -4, 6, 0, 1);
    ctx.closePath();
    ctx.fillStyle = bowGrad;
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(5, -10, 15, -8, 13, 1);
    ctx.bezierCurveTo(12, 8, 4, 6, 0, 1);
    ctx.closePath();
    ctx.fillStyle = bowGrad;
    ctx.fill();
    ctx.stroke();

    // Cute bow center knot
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 3.6, 3.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FF90C2';
    ctx.fill();
    ctx.stroke();

    // Soft highlight dots on loops
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-7, -2.5, 2.2, 1.2, -0.3, 0, Math.PI * 2);
    ctx.ellipse(7, -2.5, 2.2, 1.2, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

function drawHat(
  ctx: CanvasRenderingContext2D,
  hat: HatStyle,
  wave: number,
  time: number,
): void {
  if (hat === 'none') return;

  ctx.save();

  if (hat === 'wizard') {
    // Starry lavender-violet pointed wizard hat with golden band & twinkling stars
    ctx.translate(-4.8, -17.0);
    ctx.rotate(-0.27);
    const tipSway = Math.sin(time * 2.8) * 1.1 + wave * 0.55;

    // Back-to-front wide scalloped/curved storybook brim
    ctx.beginPath();
    ctx.moveTo(-16.5, 1.5);
    ctx.bezierCurveTo(-18, -3.2, -8, -4.5, 0, -4.2);
    ctx.bezierCurveTo(8, -4.0, 15.5, -2.6, 14.5, 1.4);
    ctx.bezierCurveTo(13.5, 5.2, 5.5, 5.6, -1.5, 5.4);
    ctx.bezierCurveTo(-9.5, 5.2, -15.5, 4.6, -16.5, 1.5);
    ctx.closePath();

    const brimGrad = ctx.createLinearGradient(-16, -4, 14, 5);
    brimGrad.addColorStop(0, '#B98BFF');
    brimGrad.addColorStop(0.55, '#864EE0');
    brimGrad.addColorStop(1, '#6031B3');
    ctx.fillStyle = brimGrad;
    ctx.fill();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Soft brim edge specular highlight
    ctx.beginPath();
    ctx.moveTo(-11.5, 2.5);
    ctx.quadraticCurveTo(0, 4.2, 10.5, 2.2);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = 'rgba(255, 240, 255, 0.55)';
    ctx.stroke();

    // Tall pointed cone with jaunty curved witch/wizard peak
    const traceCone = (): void => {
      ctx.beginPath();
      ctx.moveTo(-9.8, 0.4);
      ctx.bezierCurveTo(-9.2, -10.5, -7.8, -19.5, -10.5 + tipSway, -27.5);
      ctx.bezierCurveTo(-3.5 + tipSway * 0.6, -24.0, 5.5, -13.5, 9.5, 0.4);
      ctx.quadraticCurveTo(0, 3.0, -9.8, 0.4);
      ctx.closePath();
    };

    traceCone();
    const coneGrad = ctx.createLinearGradient(-10, -26, 9, 2);
    coneGrad.addColorStop(0, '#CEAAFF');
    coneGrad.addColorStop(0.48, '#915AE8');
    coneGrad.addColorStop(1, '#6736BE');
    ctx.fillStyle = coneGrad;
    ctx.fill();

    // Clipped inner sheen + golden hatband + twinkling stars
    ctx.save();
    ctx.clip();

    // Soft pastel highlight along front slope
    ctx.beginPath();
    ctx.ellipse(2.6, -11, 3.0, 10.5, -0.32, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 246, 255, 0.28)';
    ctx.fill();

    // Golden hatband
    ctx.beginPath();
    ctx.moveTo(-11, -4.4);
    ctx.quadraticCurveTo(0, -1.6, 11, -4.4);
    ctx.lineTo(11, 2.2);
    ctx.quadraticCurveTo(0, 4.8, -11, 2.2);
    ctx.closePath();
    const bandGrad = ctx.createLinearGradient(-10, -4, 10, 2);
    bandGrad.addColorStop(0, '#FFF5B8');
    bandGrad.addColorStop(0.5, '#FFD166');
    bandGrad.addColorStop(1, '#E59819');
    ctx.fillStyle = bandGrad;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Twinkling stars on cone
    const p1 = 0.65 + 0.35 * Math.sin(time * 4.5);
    const p2 = 0.65 + 0.35 * Math.sin(time * 4.5 + 2.1);
    drawFivePointStar(ctx, -2.8, -11.5, 3.2, 1.45, -Math.PI / 2 + 0.15);
    ctx.fillStyle = '#FFE566';
    ctx.fill();
    drawMiniSparkle(ctx, 2.4, -7.2, 2.0 + p1 * 1.1, '#FFFDF0', time * 0.7);
    drawMiniSparkle(ctx, -5.6, -18.5, 1.8 + p2 * 1.2, '#FFE875', -time * 0.6);
    ctx.restore();

    // Crisp warm plum outline around cone
    traceCone();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Tiny golden buckle/star clasp on hatband
    drawFivePointStar(ctx, 0.2, -0.6, 3.1, 1.4, -Math.PI / 2);
    ctx.fillStyle = '#FFF7C2';
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Tiny magical twinkle near hat tip
    const tipPulse = 0.6 + 0.4 * Math.sin(time * 5.2 + 1.0);
    drawMiniSparkle(
      ctx,
      -10.5 + tipSway,
      -28.0,
      2.1 + tipPulse * 1.5,
      '#FFF6B3',
      time * 0.8,
    );
  } else if (hat === 'party') {
    // Pastel rainbow-striped polka-dot cone party hat with fluffy sunny pom-pom
    ctx.translate(-4.3, -17.0);
    ctx.rotate(-0.25);

    const traceCone = (): void => {
      ctx.beginPath();
      ctx.moveTo(-9.2, 1.0);
      ctx.lineTo(0, -23.5);
      ctx.lineTo(9.2, 1.0);
      ctx.quadraticCurveTo(0, 3.8, -9.2, 1.0);
      ctx.closePath();
    };

    traceCone();
    ctx.save();
    ctx.clip();

    // Pastel rainbow diagonal bands
    const partyBands = [
      '#FF8DC7',
      '#FFE066',
      '#7CE6C2',
      '#7CC8FF',
      '#C79BFF',
      '#FFAE85',
    ];
    ctx.save();
    ctx.rotate(-0.34);
    for (let i = 0; i < partyBands.length; i++) {
      ctx.fillStyle = partyBands[i];
      ctx.fillRect(-16, -26 + i * 5.2, 34, 5.6);
    }
    ctx.restore();

    // Cheerful cream polka dots
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    const dots: readonly [number, number, number][] = [
      [-4.2, -3.5, 1.6],
      [2.6, -4.5, 1.5],
      [-1.0, -10.0, 1.6],
      [3.2, -11.5, 1.3],
      [-2.2, -16.2, 1.3],
    ];
    for (const [dx, dy, dr] of dots) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft glossy cone highlight
    ctx.beginPath();
    ctx.moveTo(1.2, -21);
    ctx.lineTo(6.4, 1.0);
    ctx.lineTo(3.4, 1.4);
    ctx.lineTo(0.2, -20.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.fill();
    ctx.restore();

    traceCone();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Scalloped pastel ruffle trim along bottom rim
    const trimPuffs: readonly [number, number, string][] = [
      [-8.2, 1.4, '#FFF2B2'],
      [-4.2, 2.3, '#FFB8DC'],
      [0.0, 2.6, '#A8F0D8'],
      [4.2, 2.3, '#B5E2FF'],
      [8.2, 1.4, '#E0C3FF'],
    ];
    for (const [px, py, pColor] of trimPuffs) {
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = pColor;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }

    // Fluffy sunny-yellow pom-pom at peak
    const pomY = -24.5;
    const pomGrad = ctx.createRadialGradient(-1.2, pomY - 1.2, 0.8, 0, pomY, 5.4);
    pomGrad.addColorStop(0, '#FFFDF0');
    pomGrad.addColorStop(0.5, '#FFE066');
    pomGrad.addColorStop(1, '#FFB703');
    ctx.fillStyle = pomGrad;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const cx = Math.cos(a) * 2.5;
      const cy = pomY + Math.sin(a) * 2.5;
      ctx.moveTo(cx + 2.7, cy);
      ctx.arc(cx, cy, 2.7, 0, Math.PI * 2);
    }
    ctx.fill();
    // Outer scalloped pom-pom contour
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const cx = Math.cos(a) * 2.5;
      const cy = pomY + Math.sin(a) * 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.7, a - 1.15, a + 1.15);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, pomY, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = pomGrad;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-1.2, pomY - 1.2, 1.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();
  } else if (hat === 'sun-hat') {
    // Warm straw-cream wide-brim sun hat with pastel pink ribbon & little daisy
    ctx.translate(-4.8, -16.8);
    ctx.rotate(-0.27);

    // Wide gently waving straw brim
    ctx.beginPath();
    ctx.moveTo(-18.8, 2.6);
    ctx.bezierCurveTo(-19.8, -2.5, -10.5, -4.4, 0, -4.2);
    ctx.bezierCurveTo(10.0, -4.0, 16.5, -2.2, 15.6, 2.0);
    ctx.bezierCurveTo(14.8, 5.5, 7.6, 4.7, 0, 5.3);
    ctx.bezierCurveTo(-8.2, 5.9, -17.6, 6.4, -18.8, 2.6);
    ctx.closePath();

    const brimGrad = ctx.createLinearGradient(-17, -4, 15, 6);
    brimGrad.addColorStop(0, '#FFF8DC');
    brimGrad.addColorStop(0.55, '#F5D88E');
    brimGrad.addColorStop(1, '#DFB45E');
    ctx.fillStyle = brimGrad;
    ctx.fill();

    // Subtle woven straw ridges clipped to brim
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(186, 134, 52, 0.32)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 13.5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(0, 0.5, 10.5, 2.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Trailing pastel pink ribbon tails off back-left of brim
    ctx.beginPath();
    ctx.moveTo(-9.0, -1.5);
    ctx.quadraticCurveTo(-15.5, 0.5, -18.2, 5.8);
    ctx.lineTo(-14.8, 5.4);
    ctx.quadraticCurveTo(-12.2, 1.5, -7.8, -0.2);
    ctx.closePath();
    ctx.fillStyle = '#FF8AC4';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Rounded straw dome crown
    const traceDome = (): void => {
      ctx.beginPath();
      ctx.moveTo(-9.6, -0.5);
      ctx.bezierCurveTo(-10.0, -10.5, -5.5, -13.5, 0, -13.5);
      ctx.bezierCurveTo(5.5, -13.5, 10.0, -10.5, 9.6, -0.5);
      ctx.quadraticCurveTo(0, 2.2, -9.6, -0.5);
      ctx.closePath();
    };

    traceDome();
    const domeGrad = ctx.createLinearGradient(-8, -13, 8, 2);
    domeGrad.addColorStop(0, '#FFFBE6');
    domeGrad.addColorStop(0.52, '#F7DD96');
    domeGrad.addColorStop(1, '#E0B562');
    ctx.fillStyle = domeGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Woven crown texture arcs
    ctx.strokeStyle = 'rgba(186, 134, 52, 0.28)';
    ctx.lineWidth = 1.0;
    for (const ry of [-9.5, -6.5]) {
      ctx.beginPath();
      ctx.moveTo(-10, ry);
      ctx.quadraticCurveTo(0, ry + 2.2, 10, ry);
      ctx.stroke();
    }

    // Pastel pink satin ribbon band
    ctx.beginPath();
    ctx.moveTo(-10.5, -4.6);
    ctx.quadraticCurveTo(0, -1.8, 10.5, -4.6);
    ctx.lineTo(10.5, 0.6);
    ctx.quadraticCurveTo(0, 3.2, -10.5, 0.6);
    ctx.closePath();
    const ribGrad = ctx.createLinearGradient(-10, -4, 10, 2);
    ribGrad.addColorStop(0, '#FFB5DA');
    ribGrad.addColorStop(0.5, '#FF79BC');
    ribGrad.addColorStop(1, '#E5509A');
    ctx.fillStyle = ribGrad;
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Sunny dome specular highlight
    ctx.beginPath();
    ctx.ellipse(-2.5, -9.5, 4.0, 2.0, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();
    ctx.restore();

    traceDome();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Cute little daisy perched on the pink ribbon
    ctx.save();
    ctx.translate(4.6, -2.4);
    // Tiny mint leaves behind daisy
    ctx.fillStyle = '#7CE09B';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(-3.2, 1.4, 2.8, 1.3, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(3.0, 1.6, 2.6, 1.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 5 white daisy petals
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 2.4, Math.sin(a) * 2.4, 1.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Sunny daisy center
    ctx.beginPath();
    ctx.arc(0, 0, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD166';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (hat === 'cowboy') {
    // Warm storybook caramel/peach cowboy hat with curved brim & tiny gold star badge
    ctx.translate(-4.6, -17.0);
    ctx.rotate(-0.26);

    // Rolled curved-up cowboy brim
    ctx.beginPath();
    ctx.moveTo(-16.2, -4.6);
    ctx.bezierCurveTo(-15.5, 2.2, -7.8, 5.2, 0, 4.8);
    ctx.bezierCurveTo(7.8, 4.4, 14.5, 1.8, 15.0, -4.8);
    ctx.bezierCurveTo(13.2, -2.0, 7.2, -1.2, 0, -1.4);
    ctx.bezierCurveTo(-7.2, -1.6, -13.8, -2.0, -16.2, -4.6);
    ctx.closePath();

    const brimGrad = ctx.createLinearGradient(-16, -4, 15, 5);
    brimGrad.addColorStop(0, '#FFD4AD');
    brimGrad.addColorStop(0.52, '#E5975E');
    brimGrad.addColorStop(1, '#BF6E3C');
    ctx.fillStyle = brimGrad;
    ctx.fill();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Pinched double-bump cowboy crown
    const traceCrown = (): void => {
      ctx.beginPath();
      ctx.moveTo(-9.6, 0.2);
      ctx.bezierCurveTo(-10.2, -7.5, -8.5, -14.8, -4.4, -15.2);
      ctx.quadraticCurveTo(0, -11.8, 4.4, -15.2);
      ctx.bezierCurveTo(8.5, -14.8, 10.2, -7.5, 9.6, 0.2);
      ctx.quadraticCurveTo(0, 2.6, -9.6, 0.2);
      ctx.closePath();
    };

    traceCrown();
    const crownGrad = ctx.createLinearGradient(-9, -15, 9, 2);
    crownGrad.addColorStop(0, '#FFDEC0');
    crownGrad.addColorStop(0.5, '#E89B62');
    crownGrad.addColorStop(1, '#C47340');
    ctx.fillStyle = crownGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Soft highlight on twin crown bumps
    ctx.fillStyle = 'rgba(255, 250, 240, 0.36)';
    ctx.beginPath();
    ctx.ellipse(-4.4, -11.5, 2.6, 2.2, -0.2, 0, Math.PI * 2);
    ctx.ellipse(4.0, -11.5, 2.5, 2.0, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Berry-rose cowboy hatband with golden stitching
    ctx.beginPath();
    ctx.moveTo(-10.5, -4.2);
    ctx.quadraticCurveTo(0, -1.6, 10.5, -4.2);
    ctx.lineTo(10.5, 0.8);
    ctx.quadraticCurveTo(0, 3.2, -10.5, 0.8);
    ctx.closePath();
    ctx.fillStyle = '#C95486';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.restore();

    traceCrown();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Soft brim front highlight curve
    ctx.beginPath();
    ctx.moveTo(-10.5, 1.8);
    ctx.quadraticCurveTo(0, 3.6, 10.0, 1.6);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = 'rgba(255, 242, 224, 0.55)';
    ctx.stroke();

    // Tiny shiny golden sheriff star badge on front center
    drawFivePointStar(ctx, 0.2, -4.2, 3.8, 1.7, -Math.PI / 2);
    const starGrad = ctx.createRadialGradient(-0.5, -5.0, 0.4, 0.2, -4.2, 3.8);
    starGrad.addColorStop(0, '#FFFDF0');
    starGrad.addColorStop(0.55, '#FFE066');
    starGrad.addColorStop(1, '#F29E0A');
    ctx.fillStyle = starGrad;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  } else if (hat === 'beret') {
    // Soft berry-pink French beret tilted jauntily with cute little top stem
    ctx.translate(-5.4, -16.4);
    ctx.rotate(-0.34);

    // Cute little French beret top stem
    ctx.beginPath();
    ctx.moveTo(-1.5, -11.5);
    ctx.quadraticCurveTo(-2.5, -15.5, -4.2, -16.2);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1.5, -11.5);
    ctx.quadraticCurveTo(-2.5, -15.5, -4.2, -16.2);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#FF90BE';
    ctx.stroke();

    // Snug dark-berry headband cuff along base
    ctx.beginPath();
    ctx.ellipse(-0.4, 1.2, 10.2, 2.8, 0.04, 0, Math.PI * 2);
    ctx.fillStyle = '#B82D68';
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Plush puffed asymmetrical beret pancake dome
    const traceBeret = (): void => {
      ctx.beginPath();
      ctx.moveTo(-10.2, 0.8);
      ctx.bezierCurveTo(-15.5, -1.6, -15.2, -9.2, -7.8, -11.6);
      ctx.bezierCurveTo(-2.2, -13.4, 5.2, -12.6, 9.6, -8.2);
      ctx.bezierCurveTo(13.2, -4.6, 12.2, -0.4, 9.6, 0.8);
      ctx.quadraticCurveTo(0, 2.8, -10.2, 0.8);
      ctx.closePath();
    };

    traceBeret();
    const beretGrad = ctx.createLinearGradient(-12, -12, 10, 3);
    beretGrad.addColorStop(0, '#FFAAD0');
    beretGrad.addColorStop(0.5, '#F25A9B');
    beretGrad.addColorStop(1, '#C73373');
    ctx.fillStyle = beretGrad;
    ctx.fill();

    // Soft specular highlight & cozy fabric fold crease clipped to beret
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(-2.0, -8.2, 6.2, 2.6, -0.14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 240, 248, 0.42)';
    ctx.fill();

    // Soft underside fold shadow
    ctx.beginPath();
    ctx.moveTo(-12, -1.2);
    ctx.quadraticCurveTo(-2, 1.4, 10, -0.8);
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = 'rgba(130, 26, 72, 0.34)';
    ctx.stroke();
    ctx.restore();

    traceBeret();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Tiny golden pearl-star pin accent on front side of beret
    drawMiniSparkle(ctx, 4.8, -4.2, 2.6, '#FFF2A6', 0.3);
  } else if (hat === 'beanie') {
    // Pastel striped knit beanie with ribbed cuff & fluffy white pom-pom
    ctx.translate(-4.8, -16.1);
    ctx.rotate(-0.28);

    // Fluffy white/cream pom-pom sitting on top
    const pomY = -16.8;
    const pomGrad = ctx.createRadialGradient(-1.4, pomY - 1.4, 0.8, 0, pomY, 6.2);
    pomGrad.addColorStop(0, '#FFFFFF');
    pomGrad.addColorStop(0.65, '#FFF7FC');
    pomGrad.addColorStop(1, '#E4D6F2');
    ctx.fillStyle = pomGrad;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.6;

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const cx = Math.cos(a) * 2.8;
      const cy = pomY + Math.sin(a) * 2.8;
      ctx.moveTo(cx + 3.0, cy);
      ctx.arc(cx, cy, 3.0, 0, Math.PI * 2);
    }
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const cx = Math.cos(a) * 2.8;
      const cy = pomY + Math.sin(a) * 2.8;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.0, a - 1.15, a + 1.15);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, pomY, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = pomGrad;
    ctx.fill();

    // Rounded knit dome
    const traceDome = (): void => {
      ctx.beginPath();
      ctx.moveTo(-10.5, -1.2);
      ctx.bezierCurveTo(-11.2, -11.5, -6.4, -15.4, 0, -15.4);
      ctx.bezierCurveTo(6.4, -15.4, 11.2, -11.5, 10.5, -1.2);
      ctx.closePath();
    };

    traceDome();
    ctx.save();
    ctx.clip();

    // Pastel knit stripes
    const stripes: readonly [number, number, string][] = [
      [-16.0, 4.2, '#C8B2FF'],
      [-11.8, 3.8, '#A5E4FF'],
      [-8.0, 3.8, '#FFB8DC'],
      [-4.2, 4.0, '#FFF0A8'],
    ];
    for (const [sy, sh, sColor] of stripes) {
      ctx.fillStyle = sColor;
      ctx.fillRect(-12, sy, 24, sh + 0.4);
    }

    // Subtle vertical knit stitch ribs
    ctx.strokeStyle = 'rgba(90, 61, 102, 0.22)';
    ctx.lineWidth = 1.0;
    for (const rx of [-7.0, -3.5, 0, 3.5, 7.0]) {
      ctx.beginPath();
      ctx.moveTo(rx * 0.45, -15.2);
      ctx.quadraticCurveTo(rx * 1.05, -8.5, rx, -1.0);
      ctx.stroke();
    }

    // Soft dome highlight
    ctx.beginPath();
    ctx.ellipse(-3.2, -10.0, 3.2, 2.0, -0.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fill();
    ctx.restore();

    traceDome();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Cozy thick folded ribbed cuff
    const traceCuff = (): void => {
      ctx.beginPath();
      ctx.moveTo(-11.4, -2.2);
      ctx.quadraticCurveTo(0, -0.2, 11.4, -2.2);
      ctx.bezierCurveTo(12.6, -2.0, 12.6, 2.4, 11.2, 2.8);
      ctx.quadraticCurveTo(0, 4.8, -11.2, 2.8);
      ctx.bezierCurveTo(-12.6, 2.4, -12.6, -2.0, -11.4, -2.2);
      ctx.closePath();
    };

    traceCuff();
    const cuffGrad = ctx.createLinearGradient(0, -2, 0, 4.5);
    cuffGrad.addColorStop(0, '#FFF8FC');
    cuffGrad.addColorStop(0.55, '#FFD6EA');
    cuffGrad.addColorStop(1, '#F2A9CD');
    ctx.fillStyle = cuffGrad;
    ctx.fill();

    // Ribbing strokes clipped to cuff
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(90, 61, 102, 0.34)';
    ctx.lineWidth = 1.2;
    for (let rx = -9; rx <= 9; rx += 3) {
      ctx.beginPath();
      ctx.moveTo(rx, -2.4);
      ctx.lineTo(rx, 4.6);
      ctx.stroke();
    }
    ctx.restore();

    traceCuff();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  ctx.restore();
}

function drawHeadAssembly(
  ctx: CanvasRenderingContext2D,
  config: UnicornConfig,
  bodyColor: ColorOption,
  maneOption: ColorOption<ManeColorId>,
  anim: AnimState,
  time: number,
): void {
  ctx.save();
  // Head pivot centered at (+20, -16)
  ctx.translate(20 + anim.headOffsetX, -16 + anim.headOffsetY);
  ctx.rotate(anim.headAngle);

  // 1. Far ear (slightly behind head)
  drawEar(ctx, 2, -13, 0.16 + anim.earAngle * 0.7, bodyColor, 0.88);

  // 2. Main head & cute rounded muzzle silhouette
  ctx.beginPath();
  // Forehead curve
  ctx.moveTo(-12, -8);
  ctx.bezierCurveTo(-11, -18, 4, -20, 13, -12);
  // Bridge of nose to soft rounded snout
  ctx.bezierCurveTo(17, -9, 25, -7, 26, 0);
  // Soft rounded muzzle front & chin
  ctx.bezierCurveTo(27, 7, 21, 12, 13, 12);
  // Soft plump cheek & jaw
  ctx.bezierCurveTo(3, 14, -10, 12, -14, 4);
  ctx.bezierCurveTo(-16, 0, -15, -4, -12, -8);
  ctx.closePath();

  const headGrad = ctx.createLinearGradient(-10, -18, 22, 14);
  headGrad.addColorStop(0, bodyColor.highlightHex);
  headGrad.addColorStop(0.55, bodyColor.hex);
  headGrad.addColorStop(1, bodyColor.shadowHex);
  ctx.fillStyle = headGrad;
  ctx.fill();

  // Soft muzzle tint & forehead specular clipped to head
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(21, 3, 9.5, 8.5, 0.1, 0, Math.PI * 2);
  ctx.fillStyle = bodyColor.highlightHex;
  ctx.globalAlpha = 0.6;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(1, -11, 7, 3.6, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = 0.52;
  ctx.fill();
  ctx.restore();

  // Warm plum outline around head
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // 3. Cute rosy blush cheek
  ctx.beginPath();
  ctx.ellipse(11.5, 6.2, 4.6, 2.9, 0.1, 0, Math.PI * 2);
  ctx.fillStyle = CHEEK_PINK;
  ctx.fill();

  // 4. Tiny cute nostril
  ctx.beginPath();
  ctx.ellipse(21.5, -0.5, 1.3, 0.9, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = OUTLINE_SOFT;
  ctx.fill();

  // 5. Sweet expressive mouth
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.8;
  if (anim.mouthMode === 'munch') {
    // Adorable rhythmic chewing mouth
    const open = 0.5 + 0.5 * Math.sin(anim.chewPhase);
    ctx.beginPath();
    ctx.ellipse(19.5, 6.4, 2.4 + open * 0.8, 1.2 + open * 1.9, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#FF86AC';
    ctx.fill();
    ctx.stroke();
  } else if (anim.mouthMode === 'boing') {
    // Playful surprised 'o' mouth
    ctx.beginPath();
    ctx.ellipse(19.5, 6.2, 2.6, 3.0, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FF86AC';
    ctx.fill();
    ctx.stroke();
  } else if (anim.mouthMode === 'happy') {
    // Big cheerful open smile
    ctx.beginPath();
    ctx.moveTo(15.5, 5.2);
    ctx.quadraticCurveTo(19.5, 9.8, 23.2, 5.2);
    ctx.quadraticCurveTo(19.5, 6.2, 15.5, 5.2);
    ctx.closePath();
    ctx.fillStyle = '#FF86AC';
    ctx.fill();
    ctx.stroke();
  } else {
    // Gentle storybook smile
    ctx.beginPath();
    ctx.moveTo(16.0, 5.6);
    ctx.quadraticCurveTo(19.5, 8.6, 23.0, 5.4);
    ctx.stroke();
  }

  // 6. Big sparkling expressive eye
  drawEye(ctx, anim.eyeMode);

  // 7. Horn (always prominently visible above forehead!)
  drawHorn(ctx, config.hornStyle, time);

  // 8. Forelock / bangs framing the horn base
  drawForelock(ctx, maneOption, config.maneStyle, anim.maneWave, time);

  // 9. Near ear (perky beside forelock)
  drawEar(ctx, -8.5, -11.5, -0.26 - anim.earAngle, bodyColor, 1.0);

  // 10. Optional storybook hat (perched behind horn so horn stays proudly visible)
  drawHat(ctx, config.hat, anim.maneWave, time);

  // 11. Head accessory (flower-crown, tiara, or bow)
  drawHeadAccessory(ctx, config.accessory, time);

  ctx.restore();
}

// ============================================================================
// Public Renderer Export
// ============================================================================

export const drawUnicorn: DrawUnicornFn = (
  ctx: CanvasRenderingContext2D,
  config: UnicornConfig,
  pose: UnicornPose,
): void => {
  const bodyColor = getBodyColorOption(config.bodyColor);
  const maneOption = getManeColorOption(config.maneColor);
  const time = Number.isFinite(pose.time) ? pose.time : 0;
  const anim = computeAnimState(pose.anim, time);

  const scale = Number.isFinite(pose.scale) ? pose.scale : 1;
  const facing = pose.facing < 0 ? -1 : 1;
  const bounceOffset = pose.bounceOffset ?? 0;
  const poseTilt = pose.tilt ?? 0;

  ctx.save();
  ctx.translate(pose.x, pose.y + bounceOffset + anim.bodyBobY * scale);
  ctx.rotate(poseTilt + anim.bodyTilt * facing);
  ctx.scale(scale * facing * anim.scaleX, scale * anim.scaleY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Far wing (behind body)
  drawWing(
    ctx,
    config.wingStyle,
    bodyColor,
    maneOption,
    anim.wingFlap,
    time,
    true,
  );

  // 2. Tail (behind rump)
  drawTail(ctx, maneOption, config.maneStyle, anim.tailWave, time);

  // 3. Far legs (shaded slightly for depth)
  drawLeg(ctx, -21, 22, anim.legAngles[0], anim.legLifts[0], bodyColor, maneOption, true);
  drawLeg(ctx, 7, 22, anim.legAngles[1], anim.legLifts[1], bodyColor, maneOption, true);

  // 4. Main plump torso & neck
  drawTorsoAndNeck(ctx, bodyColor, anim.breathe);

  // 5. Heart cape accessory (draped across back, beneath near wing)
  if (config.accessory === 'heart-cape') {
    drawHeartCape(ctx, anim.tailWave);
  }

  // 6. Near legs (with cute painted hooves)
  drawLeg(ctx, -13, 23, anim.legAngles[2], anim.legLifts[2], bodyColor, maneOption, false);
  drawLeg(ctx, 15, 23, anim.legAngles[3], anim.legLifts[3], bodyColor, maneOption, false);

  // 7. Near wing (fluttering cleanly in front of torso/cape)
  drawWing(
    ctx,
    config.wingStyle,
    bodyColor,
    maneOption,
    anim.wingFlap,
    time,
    false,
  );

  // 8. Lush neck mane (cascading down neck)
  drawNeckMane(ctx, maneOption, config.maneStyle, anim.maneWave, time);

  // 9. Expressive head, horn, forelock, ears & head accessory
  drawHeadAssembly(ctx, config, bodyColor, maneOption, anim, time);

  ctx.restore();
};
