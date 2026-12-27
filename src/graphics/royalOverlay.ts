/**
 * Royal Progression Overlays & Magic Flight Wings for Unicorn Adventure.
 *
 * Renders the Princess Unicorn and Queen Unicorn royal visual upgrades
 * (glowing pastel auras, orbiting stars/sparkles, seated crowns/tiaras, or
 * floating royal halos when headwear is already equipped) plus luminous
 * translucent pastel-rainbow stardust fairy wings for Open World flight.
 *
 * Uses the exact same pose/animation math and pastel storybook aesthetic
 * (warm #5A3D66 berry-plum outlines, soft gradients, specular highlights,
 * Safari-safe Canvas 2D paths) as `unicornRenderer.ts`.
 */

import type { RoyalRank, UnicornAnim, UnicornPose } from '../types';

const OUTLINE = '#5A3D66';

interface PoseAnimMetrics {
  bodyBobY: number;
  bodyTilt: number;
  scaleX: number;
  scaleY: number;
  headAngle: number;
  headOffsetX: number;
  headOffsetY: number;
}

/**
 * Mirrors the body & head motion equations in `unicornRenderer.ts` so royal
 * crowns, tiaras, halos, and flight wings stay locked to the unicorn across
 * every animation state.
 */
function computePoseMetrics(anim: UnicornAnim, time: number): PoseAnimMetrics {
  const t = Number.isFinite(time) ? time : 0;

  const metrics: PoseAnimMetrics = {
    bodyBobY: Math.sin(t * 2.4) * 1.6,
    bodyTilt: Math.sin(t * 1.7) * 0.018,
    scaleX: 1,
    scaleY: 1,
    headAngle: Math.sin(t * 2.1 + 0.4) * 0.03,
    headOffsetX: 0,
    headOffsetY: Math.sin(t * 2.4 - 0.5) * 0.8,
  };

  switch (anim) {
    case 'idle':
      break;

    case 'trot': {
      const p = t * 9.5;
      metrics.bodyBobY = -Math.abs(Math.sin(p)) * 4.8;
      metrics.bodyTilt = Math.sin(p) * 0.055;
      metrics.headAngle = Math.sin(p - 0.5) * 0.075 - 0.03;
      metrics.headOffsetY = Math.sin(p - 0.4) * 1.6;
      break;
    }

    case 'jump': {
      const p = t * 8.0;
      metrics.bodyBobY = Math.sin(p) * 1.5 - 2.0;
      metrics.bodyTilt = -0.14 + Math.sin(p) * 0.03;
      metrics.scaleX = 1.03;
      metrics.scaleY = 0.98;
      metrics.headAngle = 0.06;
      metrics.headOffsetY = -1.5;
      break;
    }

    case 'happy': {
      const p = t * 7.8;
      const bounce = Math.abs(Math.sin(p));
      metrics.bodyBobY = -bounce * 7.5;
      metrics.bodyTilt = -0.06 + Math.sin(p) * 0.07;
      metrics.scaleX = 1 + (0.5 - bounce) * 0.06;
      metrics.scaleY = 1 - (0.5 - bounce) * 0.06;
      metrics.headAngle = -0.05 + Math.sin(p * 1.5) * 0.08;
      metrics.headOffsetY = -1.2;
      break;
    }

    case 'munch': {
      const chew = t * 9.0;
      metrics.bodyBobY = Math.sin(t * 3.0) * 1.1 + 1.0;
      metrics.bodyTilt = 0.05;
      metrics.headAngle = 0.3 + Math.sin(chew) * 0.065;
      metrics.headOffsetX = 3.2;
      metrics.headOffsetY = 5.5 + Math.sin(chew) * 1.2;
      break;
    }

    case 'boing': {
      const wobble = Math.sin(t * 14.5);
      const wobble2 = Math.cos(t * 11.0);
      metrics.scaleX = 1 + wobble * 0.15;
      metrics.scaleY = 1 - wobble * 0.15;
      metrics.bodyBobY = -Math.abs(wobble2) * 5.5;
      metrics.bodyTilt = wobble2 * 0.14;
      metrics.headAngle = -wobble * 0.14;
      metrics.headOffsetY = -wobble * 2.0;
      break;
    }
  }

  return metrics;
}

function drawSparkleStar(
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

function drawHeartPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.38);
  ctx.bezierCurveTo(
    x - size * 0.68,
    y - size * 0.14,
    x - size * 0.68,
    y - size * 0.86,
    x,
    y - size * 0.3,
  );
  ctx.bezierCurveTo(
    x + size * 0.68,
    y - size * 0.86,
    x + size * 0.68,
    y - size * 0.14,
    x,
    y + size * 0.38,
  );
  ctx.closePath();
}

// ============================================================================
// Princess & Queen Auras + Orbiting Sparkles / Stars
// ============================================================================

function drawPrincessAura(
  ctx: CanvasRenderingContext2D,
  time: number,
): void {
  const pulse = 0.88 + 0.12 * Math.sin(time * 2.6);

  // Soft pulsing rose-pink & warm gold magical glow around unicorn
  const auraGrad = ctx.createRadialGradient(2, -4, 10, 2, -4, 68 * pulse);
  auraGrad.addColorStop(0, 'rgba(255, 240, 200, 0.24)');
  auraGrad.addColorStop(0.45, 'rgba(255, 176, 214, 0.22)');
  auraGrad.addColorStop(0.78, 'rgba(255, 218, 148, 0.10)');
  auraGrad.addColorStop(1, 'rgba(255, 192, 224, 0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(2, -4, 68 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Delicate tilted fairy-gold shimmer ring
  ctx.save();
  ctx.translate(2, 0);
  ctx.rotate(-0.18 + Math.sin(time * 1.1) * 0.05);
  ctx.beginPath();
  ctx.ellipse(0, 0, 56 * pulse, 32 * pulse, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // 4 delicate orbiting rose-pink & gold mini sparkles
  const orbitCount = 4;
  for (let i = 0; i < orbitCount; i++) {
    const a = time * 1.15 + (i * Math.PI * 2) / orbitCount;
    const ox = 2 + Math.cos(a) * 56;
    const oy = -2 + Math.sin(a) * 32;
    const twinkle = 0.55 + 0.45 * Math.sin(time * 4.8 + i * 1.7);
    const r = 3.2 + twinkle * 2.6;
    const color = i % 2 === 0 ? '#FFE27A' : '#FF9ECC';

    ctx.save();
    ctx.globalAlpha = 0.55 + 0.42 * twinkle;
    drawSparkleStar(ctx, ox, oy, r, color, time * 0.9 + i);
    ctx.beginPath();
    ctx.arc(ox, oy, r * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();
  }
}

function drawQueenAura(
  ctx: CanvasRenderingContext2D,
  time: number,
): void {
  const pulse = 0.9 + 0.1 * Math.sin(time * 2.9);

  // Radiant golden-rainbow pearlescent royal aura
  const outerGrad = ctx.createRadialGradient(2, -6, 12, 2, -6, 80 * pulse);
  outerGrad.addColorStop(0, 'rgba(255, 250, 210, 0.32)');
  outerGrad.addColorStop(0.36, 'rgba(255, 216, 118, 0.24)');
  outerGrad.addColorStop(0.62, 'rgba(255, 166, 216, 0.16)');
  outerGrad.addColorStop(0.82, 'rgba(166, 222, 255, 0.10)');
  outerGrad.addColorStop(1, 'rgba(216, 184, 255, 0)');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.arc(2, -6, 80 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Soft pastel-rainbow royal shimmer ribbon ring
  ctx.save();
  ctx.translate(2, -2);
  ctx.rotate(-0.14 + Math.sin(time * 0.9) * 0.06);
  const ringGrad = ctx.createLinearGradient(-64, -20, 64, 20);
  ringGrad.addColorStop(0, 'rgba(255, 130, 188, 0.42)');
  ringGrad.addColorStop(0.28, 'rgba(255, 224, 102, 0.52)');
  ringGrad.addColorStop(0.55, 'rgba(136, 232, 255, 0.44)');
  ringGrad.addColorStop(0.82, 'rgba(198, 152, 255, 0.44)');
  ringGrad.addColorStop(1, 'rgba(255, 224, 102, 0.46)');
  ctx.beginPath();
  ctx.ellipse(0, 0, 63 * pulse, 38 * pulse, 0, 0, Math.PI * 2);
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  // Warm pearlescent drifting micro-sparkles around the unicorn
  const pearlOffsets: readonly [number, number, number, string][] = [
    [-44, -26, 0.3, '#FFF9D6'],
    [46, -24, 1.4, '#FFD6EE'],
    [-36, 28, 2.7, '#C4F0FF'],
    [38, 24, 4.1, '#FFE88A'],
  ];
  for (let i = 0; i < pearlOffsets.length; i++) {
    const [px, py, ph, col] = pearlOffsets[i];
    const tw = 0.45 + 0.55 * Math.sin(time * 4.4 + ph);
    const dy = Math.sin(time * 2.1 + ph) * 3.5;
    ctx.save();
    ctx.globalAlpha = 0.48 + 0.5 * tw;
    drawSparkleStar(ctx, px, py + dy, 2.5 + tw * 2.5, col, -time * 0.7 + ph);
    ctx.restore();
  }

  // 5 orbiting twinkling golden royal stars
  const starCount = 5;
  for (let i = 0; i < starCount; i++) {
    const a = time * 1.05 + (i * Math.PI * 2) / starCount;
    const ox = 2 + Math.cos(a) * 62;
    const oy = -3 + Math.sin(a) * 37;
    const twinkle = 0.65 + 0.35 * Math.sin(time * 5.2 + i * 1.3);
    const outerR = (4.6 + (i % 2) * 1.1) * twinkle;

    ctx.save();
    // Soft golden star glow
    const sGlow = ctx.createRadialGradient(ox, oy, 0.5, ox, oy, outerR * 2.2);
    sGlow.addColorStop(0, 'rgba(255, 244, 170, 0.65)');
    sGlow.addColorStop(1, 'rgba(255, 224, 102, 0)');
    ctx.fillStyle = sGlow;
    ctx.beginPath();
    ctx.arc(ox, oy, outerR * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Crisp 5-point golden star
    drawFivePointStar(ctx, ox, oy, outerR, outerR * 0.46, -Math.PI / 2 + Math.sin(time * 2 + i) * 0.25);
    const starGrad = ctx.createLinearGradient(ox - outerR, oy - outerR, ox + outerR, oy + outerR);
    starGrad.addColorStop(0, '#FFFDF0');
    starGrad.addColorStop(0.5, '#FFE066');
    starGrad.addColorStop(1, '#F5A623');
    ctx.fillStyle = starGrad;
    ctx.fill();
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = 'rgba(130, 82, 42, 0.55)';
    ctx.stroke();
    ctx.restore();
  }
}

// ============================================================================
// Seated Crowns & Floating Royal Halos (Head Space)
// ============================================================================

function drawPrincessTiara(
  ctx: CanvasRenderingContext2D,
  time: number,
): void {
  ctx.save();
  // Seated neatly on top of the head behind the horn base
  ctx.translate(-2.4, -17.2);
  ctx.rotate(-0.16);

  // Soft warm sparkle aura behind tiara
  const glow = ctx.createRadialGradient(0, -6, 2, 0, -6, 17);
  glow.addColorStop(0, 'rgba(255, 244, 194, 0.52)');
  glow.addColorStop(0.6, 'rgba(255, 182, 218, 0.22)');
  glow.addColorStop(1, 'rgba(255, 224, 130, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -6, 17, 0, Math.PI * 2);
  ctx.fill();

  // Curved graceful Princess Tiara arch silhouette
  ctx.beginPath();
  ctx.moveTo(-11.2, 1.4);
  ctx.quadraticCurveTo(-11.8, -4.5, -8.5, -7.8);
  ctx.quadraticCurveTo(-6.2, -3.2, -4.2, -5.8);
  ctx.quadraticCurveTo(-2.4, -12.8, 0, -14.2);
  ctx.quadraticCurveTo(2.4, -12.8, 4.2, -5.8);
  ctx.quadraticCurveTo(6.2, -3.2, 8.5, -7.8);
  ctx.quadraticCurveTo(11.8, -4.5, 11.2, 1.4);
  ctx.quadraticCurveTo(0, 4.2, -11.2, 1.4);
  ctx.closePath();

  const goldGrad = ctx.createLinearGradient(-10, -14, 10, 4);
  goldGrad.addColorStop(0, '#FFFBE0');
  goldGrad.addColorStop(0.45, '#FFD966');
  goldGrad.addColorStop(1, '#E39312');
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.lineWidth = 1.65;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Delicate gold filigree arch highlight
  ctx.beginPath();
  ctx.moveTo(-8.8, 0.2);
  ctx.quadraticCurveTo(0, 2.2, 8.8, 0.2);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255, 255, 240, 0.8)';
  ctx.stroke();

  // Center gleaming rose-pink heart ruby
  drawHeartPath(ctx, 0, -5.2, 5.2);
  const rubyGrad = ctx.createRadialGradient(-0.8, -6.4, 0.5, 0, -5.2, 4.2);
  rubyGrad.addColorStop(0, '#FFB5D6');
  rubyGrad.addColorStop(0.5, '#FF4F9A');
  rubyGrad.addColorStop(1, '#C9256D');
  ctx.fillStyle = rubyGrad;
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Tiny glossy specular dot on heart ruby
  ctx.beginPath();
  ctx.arc(-1.1, -6.5, 0.9, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Pearly cream & rose-petal side gems
  const pearls: readonly [number, number, number, string][] = [
    [-8.5, -8.2, 1.7, '#FFF7FC'],
    [8.5, -8.2, 1.7, '#FFF7FC'],
    [-5.8, -2.0, 1.6, '#FFE3F1'],
    [5.8, -2.0, 1.6, '#FFE3F1'],
    [0, -14.4, 1.9, '#FFF9E0'],
  ];
  for (const [px, py, pr, col] of pearls) {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  // Animated sparkling glint at center peak
  const glint = 0.55 + 0.45 * Math.sin(time * 5.2);
  drawSparkleStar(ctx, 0, -14.8, 2.2 + glint * 2.1, '#FFFFFF', time * 0.9);
  ctx.restore();
}

function drawPrincessHalo(
  ctx: CanvasRenderingContext2D,
  time: number,
): void {
  const floatBob = Math.sin(time * 2.8) * 2.0;

  ctx.save();
  // Hovers gracefully above any hat (including tall wizard/party hats) & horn tip
  ctx.translate(-5.2, -47.5 + floatBob);
  ctx.rotate(-0.08);

  // Soft rose-gold glow behind halo
  const haloGlow = ctx.createRadialGradient(0, 0, 3, 0, 0, 24);
  haloGlow.addColorStop(0, 'rgba(255, 244, 198, 0.48)');
  haloGlow.addColorStop(0.55, 'rgba(255, 178, 214, 0.28)');
  haloGlow.addColorStop(1, 'rgba(255, 194, 224, 0)');
  ctx.fillStyle = haloGlow;
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer warm plum contour + radiant golden ring
  ctx.beginPath();
  ctx.ellipse(0, 0, 16.5, 4.8, 0, 0, Math.PI * 2);
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = 'rgba(255, 220, 128, 0.45)';
  ctx.stroke();

  const ringGrad = ctx.createLinearGradient(-17, -4, 17, 4);
  ringGrad.addColorStop(0, '#FFB5D8');
  ringGrad.addColorStop(0.3, '#FFF5B8');
  ringGrad.addColorStop(0.65, '#FFD25A');
  ringGrad.addColorStop(1, '#FF9AC8');
  ctx.beginPath();
  ctx.ellipse(0, 0, 16.5, 4.8, 0, 0, Math.PI * 2);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = ringGrad;
  ctx.stroke();

  // Tiny center floating rose-pink heart jewel
  drawHeartPath(ctx, 0, -5.8, 4.6);
  ctx.fillStyle = '#FF69AB';
  ctx.fill();
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Delicate sparkles shimmering along halo
  const p1 = 0.55 + 0.45 * Math.sin(time * 5.0);
  const p2 = 0.55 + 0.45 * Math.sin(time * 5.0 + 2.1);
  drawSparkleStar(ctx, -14.5, -1.5, 2.0 + p1 * 1.8, '#FFFDF0', time);
  drawSparkleStar(ctx, 14.5, -1.0, 1.9 + p2 * 1.8, '#FFE57F', -time);
  drawSparkleStar(ctx, 0, -10.5, 1.8 + p1 * 1.6, '#FFFFFF', time * 0.8);
  ctx.restore();
}

function drawQueenCrown(
  ctx: CanvasRenderingContext2D,
  time: number,
): void {
  ctx.save();
  // Grand 5-point Queen Crown seated regally on top of the head behind the horn
  ctx.translate(-3.2, -17.6);
  ctx.rotate(-0.18);

  // Radiant golden royal glow behind the crown
  const glow = ctx.createRadialGradient(0, -9, 3, 0, -9, 24);
  glow.addColorStop(0, 'rgba(255, 248, 196, 0.65)');
  glow.addColorStop(0.55, 'rgba(255, 214, 108, 0.28)');
  glow.addColorStop(1, 'rgba(255, 214, 108, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -9, 24, 0, Math.PI * 2);
  ctx.fill();

  // Plush pastel-pink velvet royal cushion dome nestled inside the crown
  ctx.beginPath();
  ctx.moveTo(-10.5, -1.5);
  ctx.bezierCurveTo(-11.2, -11.5, -4.5, -15.8, 0, -15.8);
  ctx.bezierCurveTo(4.5, -15.8, 11.2, -11.5, 10.5, -1.5);
  ctx.closePath();
  const velvetGrad = ctx.createLinearGradient(-8, -16, 8, 0);
  velvetGrad.addColorStop(0, '#FFC2E2');
  velvetGrad.addColorStop(0.5, '#FF7AB8');
  velvetGrad.addColorStop(1, '#D9438B');
  ctx.fillStyle = velvetGrad;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Soft velvet highlight sheen
  ctx.beginPath();
  ctx.ellipse(-2.6, -11.2, 3.2, 1.8, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 245, 252, 0.45)';
  ctx.fill();

  // Tall 5-point royal gold crown body
  ctx.beginPath();
  ctx.moveTo(-12.6, 1.8);
  ctx.lineTo(-14.2, -10.5); // Point 1 (far left)
  ctx.lineTo(-8.6, -6.2);
  ctx.lineTo(-6.8, -14.8); // Point 2 (mid left)
  ctx.lineTo(-3.2, -7.8);
  ctx.lineTo(0, -18.8); // Point 3 (tall royal center peak)
  ctx.lineTo(3.2, -7.8);
  ctx.lineTo(6.8, -14.8); // Point 4 (mid right)
  ctx.lineTo(8.6, -6.2);
  ctx.lineTo(14.2, -10.5); // Point 5 (far right)
  ctx.lineTo(12.6, 1.8);
  ctx.quadraticCurveTo(0, 5.2, -12.6, 1.8);
  ctx.closePath();

  const crownGrad = ctx.createLinearGradient(-13, -19, 13, 5);
  crownGrad.addColorStop(0, '#FFFCE0');
  crownGrad.addColorStop(0.38, '#FFE066');
  crownGrad.addColorStop(0.75, '#FFB703');
  crownGrad.addColorStop(1, '#D98200');
  ctx.fillStyle = crownGrad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Ornate lower royal headband rim
  ctx.beginPath();
  ctx.moveTo(-12.4, -2.4);
  ctx.quadraticCurveTo(0, 0.8, 12.4, -2.4);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Sunlit specular highlight along rim
  ctx.beginPath();
  ctx.moveTo(-9.5, -0.6);
  ctx.quadraticCurveTo(0, 2.0, 9.5, -0.6);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = 'rgba(255, 255, 235, 0.72)';
  ctx.stroke();

  // Golden pearl orbs crowning each of the 5 points
  const tips: readonly [number, number, number][] = [
    [-14.2, -11.0, 1.8],
    [-6.8, -15.4, 2.0],
    [0, -19.6, 2.5],
    [6.8, -15.4, 2.0],
    [14.2, -11.0, 1.8],
  ];
  for (const [tx, ty, tr] of tips) {
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF7C2';
    ctx.fill();
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  // Royal Crown Jewels: Center Ruby, Flanking Sapphires, Outer Emeralds
  const drawGem = (gx: number, gy: number, gr: number, fill: string, light: string): void => {
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(gx - gr * 0.3, gy - gr * 0.3, gr * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = light;
    ctx.fill();
  };

  // Center faceted diamond ruby
  drawGem(0, -3.5, 2.9, '#FF4785', '#FFD6E8');
  // Sapphires
  drawGem(-6.0, -2.4, 2.1, '#4EA8FF', '#D6F0FF');
  drawGem(6.0, -2.4, 2.1, '#4EA8FF', '#D6F0FF');
  // Emeralds
  drawGem(-10.2, -1.2, 1.65, '#3CD98F', '#D4FFE8');
  drawGem(10.2, -1.2, 1.65, '#3CD98F', '#D4FFE8');

  // Animated royal starlight sparkles on crown peaks
  const p1 = 0.6 + 0.4 * Math.sin(time * 5.6);
  const p2 = 0.6 + 0.4 * Math.sin(time * 5.6 + 2.2);
  drawSparkleStar(ctx, 0, -20.5, 2.8 + p1 * 2.4, '#FFFFFF', time);
  drawSparkleStar(ctx, -7.2, -16.2, 1.8 + p2 * 1.6, '#FFF2A8', -time * 0.9);
  drawSparkleStar(ctx, 7.2, -16.2, 1.8 + p1 * 1.5, '#FFF2A8', time * 0.8);
  ctx.restore();
}

function drawQueenHalo(
  ctx: CanvasRenderingContext2D,
  time: number,
): void {
  const floatBob = Math.sin(time * 2.6) * 2.2;

  ctx.save();
  // Hovers regally above any headwear or tall hat
  ctx.translate(-5.4, -48.8 + floatBob);
  ctx.rotate(-0.07);

  // Radiant golden-rainbow aura behind Queen Halo
  const aura = ctx.createRadialGradient(0, -1, 4, 0, -1, 29);
  aura.addColorStop(0, 'rgba(255, 250, 200, 0.62)');
  aura.addColorStop(0.5, 'rgba(255, 214, 108, 0.32)');
  aura.addColorStop(0.8, 'rgba(255, 168, 224, 0.16)');
  aura.addColorStop(1, 'rgba(180, 224, 255, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(0, -1, 29, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer luminous golden halo glow
  ctx.beginPath();
  ctx.ellipse(0, 0, 19.5, 5.6, 0, 0, Math.PI * 2);
  ctx.lineWidth = 5.6;
  ctx.strokeStyle = 'rgba(255, 224, 102, 0.42)';
  ctx.stroke();

  // Crisp royal golden ring
  const goldRing = ctx.createLinearGradient(-20, -5, 20, 5);
  goldRing.addColorStop(0, '#FFE88A');
  goldRing.addColorStop(0.35, '#FFFCE0');
  goldRing.addColorStop(0.65, '#FFC93C');
  goldRing.addColorStop(1, '#FFE88A');
  ctx.beginPath();
  ctx.ellipse(0, 0, 19.5, 5.6, 0, 0, Math.PI * 2);
  ctx.lineWidth = 3.0;
  ctx.strokeStyle = goldRing;
  ctx.stroke();

  // Miniature radiant royal crown crest hovering at top center of halo
  ctx.beginPath();
  ctx.moveTo(-6.8, -4.6);
  ctx.lineTo(-7.6, -10.4);
  ctx.lineTo(-3.4, -7.6);
  ctx.lineTo(0, -13.2);
  ctx.lineTo(3.4, -7.6);
  ctx.lineTo(7.6, -10.4);
  ctx.lineTo(6.8, -4.6);
  ctx.closePath();
  ctx.fillStyle = '#FFE066';
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Tiny floating crown-jewel sparkles (ruby, sapphire, emerald) around halo
  const jewels: readonly [number, number, string, number][] = [
    [0, -7.2, '#FF4F92', 2.0],
    [-11.5, -2.5, '#55B8FF', 1.65],
    [11.5, -2.5, '#4CE09B', 1.65],
  ];
  for (const [jx, jy, jcol, jr] of jewels) {
    ctx.beginPath();
    ctx.arc(jx, jy, jr, 0, Math.PI * 2);
    ctx.fillStyle = jcol;
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  // Orbiting twinkling sparkles along halo tips
  const p1 = 0.6 + 0.4 * Math.sin(time * 5.8);
  const p2 = 0.6 + 0.4 * Math.sin(time * 5.8 + 2.1);
  drawSparkleStar(ctx, 0, -14.2, 2.4 + p1 * 2.2, '#FFFFFF', time);
  drawSparkleStar(ctx, -18.5, -0.5, 2.0 + p2 * 1.9, '#FFE880', -time * 0.9);
  drawSparkleStar(ctx, 18.5, -0.5, 2.0 + p1 * 1.9, '#FFB5DC', time * 0.9);
  ctx.restore();
}

// ============================================================================
// Public Export 1: drawRoyalUnicornEffect
// ============================================================================

export function drawRoyalUnicornEffect(
  ctx: CanvasRenderingContext2D,
  rank: RoyalRank,
  pose: UnicornPose,
  hasHeadwear: boolean,
): void {
  if (rank === 'unicorn') return;

  const time = Number.isFinite(pose.time) ? pose.time : 0;
  const scale = Number.isFinite(pose.scale) ? pose.scale : 1;
  const facing = pose.facing < 0 ? -1 : 1;
  const bounceOffset = pose.bounceOffset ?? 0;
  const poseTilt = pose.tilt ?? 0;
  const metrics = computePoseMetrics(pose.anim, time);

  ctx.save();
  ctx.translate(pose.x, pose.y + bounceOffset + metrics.bodyBobY * scale);
  ctx.rotate(poseTilt + metrics.bodyTilt * facing);
  ctx.scale(scale * facing * metrics.scaleX, scale * metrics.scaleY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Magical royal aura & orbiting sparkles/stars around the unicorn
  if (rank === 'princess') {
    drawPrincessAura(ctx, time);
  } else {
    drawQueenAura(ctx, time);
  }

  // 2. Transform into exact head space (matching drawHeadAssembly in unicornRenderer.ts)
  ctx.save();
  ctx.translate(20 + metrics.headOffsetX, -16 + metrics.headOffsetY);
  ctx.rotate(metrics.headAngle);

  if (rank === 'princess') {
    if (hasHeadwear) {
      drawPrincessHalo(ctx, time);
    } else {
      drawPrincessTiara(ctx, time);
    }
  } else {
    if (hasHeadwear) {
      drawQueenHalo(ctx, time);
    } else {
      drawQueenCrown(ctx, time);
    }
  }

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// Public Export 2: drawMagicFlightWings
// ============================================================================

function drawSingleMagicWing(
  ctx: CanvasRenderingContext2D,
  rootX: number,
  rootY: number,
  wingScale: number,
  flapAngle: number,
  alpha: number,
  time: number,
  phaseOffset: number,
): void {
  ctx.save();
  ctx.translate(rootX, rootY);
  ctx.scale(wingScale, wingScale);
  ctx.rotate(flapAngle);
  ctx.globalAlpha = alpha;

  // Soft luminous pastel-rainbow stardust glow behind wing
  const glowGrad = ctx.createRadialGradient(-22, -22, 4, -22, -20, 38);
  glowGrad.addColorStop(0, 'rgba(255, 250, 215, 0.45)');
  glowGrad.addColorStop(0.55, 'rgba(255, 194, 234, 0.24)');
  glowGrad.addColorStop(1, 'rgba(176, 232, 255, 0)');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(-22, -20, 38, 0, Math.PI * 2);
  ctx.fill();

  // Translucent iridescent pastel-rainbow wing fill gradient
  const wingGrad = ctx.createLinearGradient(0, 6, -44, -44);
  wingGrad.addColorStop(0, 'rgba(255, 255, 255, 0.90)');
  wingGrad.addColorStop(0.26, 'rgba(255, 200, 234, 0.76)');
  wingGrad.addColorStop(0.52, 'rgba(255, 236, 168, 0.72)');
  wingGrad.addColorStop(0.76, 'rgba(168, 240, 255, 0.74)');
  wingGrad.addColorStop(1, 'rgba(216, 184, 255, 0.82)');

  // Lower fairy wing lobe
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.bezierCurveTo(-12, 16, -34, 16, -32, 1);
  ctx.bezierCurveTo(-30, -8, -12, -5, 0, 0);
  ctx.closePath();
  ctx.fillStyle = wingGrad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(128, 96, 166, 0.68)';
  ctx.stroke();

  // Sweeping luminous upper fairy wing lobe
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-16, -6, -50, -18, -46, -38);
  ctx.bezierCurveTo(-41, -52, -16, -42, -5, -18);
  ctx.quadraticCurveTo(-1, -7, 0, 0);
  ctx.closePath();
  ctx.fillStyle = wingGrad;
  ctx.fill();
  ctx.lineWidth = 1.85;
  ctx.strokeStyle = 'rgba(120, 88, 160, 0.74)';
  ctx.stroke();

  // Delicate pearlescent filigree veins
  ctx.beginPath();
  ctx.moveTo(-3, -3);
  ctx.quadraticCurveTo(-21, -16, -39, -33);
  ctx.moveTo(-6, -7);
  ctx.quadraticCurveTo(-16, -23, -27, -39);
  ctx.moveTo(-5, 2);
  ctx.quadraticCurveTo(-17, 8, -26, 4);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.stroke();

  // Shimmering stardust sparkles along the wingtips
  const shimmer1 = 0.55 + 0.45 * Math.sin(time * 6.0 + phaseOffset);
  const shimmer2 = 0.55 + 0.45 * Math.sin(time * 6.0 + phaseOffset + 2.0);
  drawSparkleStar(ctx, -36, -32, 2.4 + shimmer1 * 2.0, '#FFFFFF', time * 1.1);
  drawSparkleStar(ctx, -23, -20, 1.8 + shimmer2 * 1.5, '#FFF2A8', -time * 0.8);
  drawSparkleStar(ctx, -25, 4, 1.5 + shimmer1 * 1.4, '#FFD6EE', time * 0.7);

  ctx.restore();
}

export function drawMagicFlightWings(
  ctx: CanvasRenderingContext2D,
  pose: UnicornPose,
): void {
  const time = Number.isFinite(pose.time) ? pose.time : 0;
  const scale = Number.isFinite(pose.scale) ? pose.scale : 1;
  const facing = pose.facing < 0 ? -1 : 1;
  const bounceOffset = pose.bounceOffset ?? 0;
  const poseTilt = pose.tilt ?? 0;
  const metrics = computePoseMetrics(pose.anim, time);

  // Smooth joyful flight flutter
  const flapMain = -0.18 + Math.sin(time * 11.5) * 0.42;
  const flapFar = -0.34 + Math.sin(time * 11.5 - 0.35) * 0.36;

  ctx.save();
  ctx.translate(pose.x, pose.y + bounceOffset + metrics.bodyBobY * scale);
  ctx.rotate(poseTilt + metrics.bodyTilt * facing);
  ctx.scale(scale * facing * metrics.scaleX, scale * metrics.scaleY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Far wing (slightly raised and softer for depth behind unicorn shoulders)
  drawSingleMagicWing(ctx, 4, -8, 0.94, flapFar, 0.82, time, 1.4);

  // Near-back sweeping stardust wing
  drawSingleMagicWing(ctx, -3, -4, 1.08, flapMain, 0.94, time, 0);

  ctx.restore();
}
