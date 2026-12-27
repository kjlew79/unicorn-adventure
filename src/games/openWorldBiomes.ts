/**
 * Storybook Open World Biomes, Landmarks & Interactive Entities for Unicorn Adventure.
 *
 * Pure Canvas 2D drawing helpers designed for 60fps mobile Safari performance
 * (Safari-safe paths, viewport culling, warm #5A3D66 berry-plum outlines,
 * bright pastel storybook gradients, and glossy highlights).
 *
 * Coordinate conventions:
 * - `drawOpenWorldBackdrop` draws in screen space (`(0, 0)`..`(viewW, viewH)`),
 *   mapping world points `(wx, wy)` to `(wx - camX, wy - camY)`.
 * - Ground entities (`Carrot`, `Bush`, `Flower`, `Mushroom`, `Geyser`, `Bunny`,
 *   `Dragon`) use `(x, y)` as their bottom-center ground contact point.
 * - Sky entities (`Fairy`, `Star`, `Bubble`, `ShootingStar`) use `(x, y)` as
 *   their center.
 */

import {
  drawFluffyCloud,
  drawRainbowArc,
  drawRollingHills,
} from '../graphics/particles';

const OUTLINE = '#5A3D66';
const OUTLINE_SOFT = '#725282';

const RAINBOW_PASTEL = [
  '#FF7AA2',
  '#FFA96E',
  '#FFE270',
  '#7AE582',
  '#74C7FF',
  '#B78BFF',
] as const;

const FLOWER_PALETTES = [
  { petal: '#FF85B8', petalLight: '#FFD1E6', center: '#FFE066' },
  { petal: '#C79BFF', petalLight: '#ECDCFF', center: '#FFF099' },
  { petal: '#74D4FF', petalLight: '#D6F3FF', center: '#FFE066' },
  { petal: '#FFAC75', petalLight: '#FFE0C7', center: '#FFF4A3' },
  { petal: '#FFE066', petalLight: '#FFF7C2', center: '#FF85B8' },
] as const;

// ============================================================================
// Shared Math & Shape Utilities
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function lerpRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): string {
  const f = clamp(t, 0, 1);
  const r = Math.round(a[0] + (b[0] - a[0]) * f);
  const g = Math.round(a[1] + (b[1] - a[1]) * f);
  const bl = Math.round(a[2] + (b[2] - a[2]) * f);
  return `rgb(${r}, ${g}, ${bl})`;
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  rotation = 0,
): void {
  if (radius <= 0.25) return;
  const inner = radius * 0.28;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : inner;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawFivePointStarPath(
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
    const a = rotation + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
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
  ctx.moveTo(x, y + size * 0.36);
  ctx.bezierCurveTo(
    x - size * 0.7,
    y - size * 0.14,
    x - size * 0.7,
    y - size * 0.86,
    x,
    y - size * 0.3,
  );
  ctx.bezierCurveTo(
    x + size * 0.7,
    y - size * 0.86,
    x + size * 0.7,
    y - size * 0.14,
    x,
    y + size * 0.36,
  );
  ctx.closePath();
}

// ============================================================================
// Backdrop Landmarks (Internal Helpers)
// ============================================================================

function drawCloudCastle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  time: number,
): void {
  const floatY = Math.sin(time * 1.1) * 5;
  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft luminous golden-lilac storybook aura behind the castle
  const aura = ctx.createRadialGradient(0, -45, 25, 0, -45, 210);
  aura.addColorStop(0, 'rgba(255, 248, 224, 0.55)');
  aura.addColorStop(0.55, 'rgba(235, 206, 255, 0.25)');
  aura.addColorStop(1, 'rgba(216, 186, 255, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, -45, 210, 0, Math.PI * 2);
  ctx.fill();

  // Delicate rainbow halo arching gracefully behind the upper spires
  drawRainbowArc(ctx, 0, 12, 138, 24, 0.58);

  // Back cloud bed supporting castle
  drawFluffyCloud(ctx, -92, 46, 1.35, 0.92);
  drawFluffyCloud(ctx, 94, 46, 1.35, 0.92);
  drawFluffyCloud(ctx, 0, 52, 1.8, 0.96);

  // Helper to draw a storybook turret spire
  const drawSpire = (
    tx: number,
    baseY: number,
    towerW: number,
    towerH: number,
    roofH: number,
    roofTop: string,
    roofBot: string,
    flagColor: string,
    phase: number,
  ): void => {
    const hw = towerW * 0.5;
    // Tower shaft
    const wallGrad = ctx.createLinearGradient(tx - hw, baseY - towerH, tx + hw, baseY);
    wallGrad.addColorStop(0, '#FFFFFF');
    wallGrad.addColorStop(0.6, '#FBF3FF');
    wallGrad.addColorStop(1, '#E6D6F8');
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.moveTo(tx - hw, baseY);
    ctx.lineTo(tx - hw * 0.94, baseY - towerH);
    ctx.lineTo(tx + hw * 0.94, baseY - towerH);
    ctx.lineTo(tx + hw, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Cute glowing arched turret window
    ctx.beginPath();
    const wy = baseY - towerH * 0.52;
    const wr = Math.max(4.5, towerW * 0.22);
    ctx.arc(tx, wy, wr, Math.PI, 0);
    ctx.lineTo(tx + wr, wy + wr * 1.45);
    ctx.lineTo(tx - wr, wy + wr * 1.45);
    ctx.closePath();
    ctx.fillStyle = '#FFF0A8';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Conical pastel storybook roof
    const roofBaseY = baseY - towerH + 3;
    const tipY = roofBaseY - roofH;
    const roofGrad = ctx.createLinearGradient(tx - hw, tipY, tx + hw, roofBaseY);
    roofGrad.addColorStop(0, roofTop);
    roofGrad.addColorStop(1, roofBot);
    ctx.beginPath();
    ctx.moveTo(tx - hw * 1.24, roofBaseY);
    ctx.quadraticCurveTo(tx - hw * 0.45, roofBaseY - roofH * 0.55, tx, tipY);
    ctx.quadraticCurveTo(tx + hw * 0.45, roofBaseY - roofH * 0.55, tx + hw * 1.24, roofBaseY);
    ctx.quadraticCurveTo(tx, roofBaseY + 5, tx - hw * 1.24, roofBaseY);
    ctx.closePath();
    ctx.fillStyle = roofGrad;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Fluttering golden pennant flag at roof peak
    const wave = Math.sin(time * 4.2 + phase) * 3.5;
    ctx.beginPath();
    ctx.moveTo(tx, tipY);
    ctx.lineTo(tx, tipY - 17);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tx, tipY - 17);
    ctx.quadraticCurveTo(tx + 9, tipY - 19 + wave * 0.5, tx + 17, tipY - 13 + wave);
    ctx.quadraticCurveTo(tx + 9, tipY - 10 + wave * 0.4, tx, tipY - 9);
    ctx.closePath();
    ctx.fillStyle = flagColor;
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  };

  // Outer twin turrets
  drawSpire(-92, 26, 30, 68, 44, '#BCEBFF', '#72C2FF', '#FFE066', 0.4);
  drawSpire(92, 26, 30, 68, 44, '#BCEBFF', '#72C2FF', '#FFE066', 1.8);

  // Main central castle curtain wall
  const keepGrad = ctx.createLinearGradient(-74, -52, 74, 34);
  keepGrad.addColorStop(0, '#FFFFFF');
  keepGrad.addColorStop(0.55, '#FDF6FF');
  keepGrad.addColorStop(1, '#E9DBF9');
  ctx.fillStyle = keepGrad;
  ctx.beginPath();
  ctx.moveTo(-78, 32);
  ctx.lineTo(-78, -36);
  // Battlement crenellations
  for (let bx = -78; bx < 78; bx += 26) {
    ctx.lineTo(bx, -45);
    ctx.lineTo(bx + 14, -45);
    ctx.lineTo(bx + 14, -36);
    ctx.lineTo(bx + 26, -36);
  }
  ctx.lineTo(78, 32);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Mid twin rose-pink spires
  drawSpire(-52, 24, 36, 94, 54, '#FFB8DC', '#FF78B8', '#FFF099', 1.0);
  drawSpire(52, 24, 36, 94, 54, '#FFB8DC', '#FF78B8', '#FFF099', 2.4);

  // Grand central lavender royal keep spire
  drawSpire(0, 10, 46, 118, 68, '#DEC4FF', '#A777F2', '#FFE066', 0.0);

  // Grand glowing golden arched castle gate
  ctx.beginPath();
  ctx.arc(0, 8, 22, Math.PI, 0);
  ctx.lineTo(22, 34);
  ctx.lineTo(-22, 34);
  ctx.closePath();
  const gateGrad = ctx.createLinearGradient(0, -14, 0, 34);
  gateGrad.addColorStop(0, '#FFF8C8');
  gateGrad.addColorStop(0.55, '#FFD970');
  gateGrad.addColorStop(1, '#F5A623');
  ctx.fillStyle = gateGrad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Heart crest above castle gate
  drawHeartPath(ctx, 0, -24, 9.5);
  ctx.fillStyle = '#FF7AB8';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Front fluffy foreground clouds tucking around castle base
  drawFluffyCloud(ctx, -64, 48, 1.15, 1.0);
  drawFluffyCloud(ctx, 66, 48, 1.15, 1.0);
  drawFluffyCloud(ctx, 0, 58, 1.38, 1.0);

  // Twinkling sparkles around the Cloud Castle spires
  const s1 = 0.55 + 0.45 * Math.sin(time * 3.8);
  const s2 = 0.55 + 0.45 * Math.sin(time * 3.8 + 2.1);
  drawFourPointSparkle(ctx, 0, -198, 4.5 + s1 * 3.5, '#FFFDF0', time * 0.6);
  drawFourPointSparkle(ctx, -78, -118, 3.2 + s2 * 2.8, '#FFE88A', -time * 0.5);
  drawFourPointSparkle(ctx, 80, -124, 3.2 + s1 * 2.8, '#FFD6EE', time * 0.5);

  ctx.restore();
}

function drawPicketFence(
  ctx: CanvasRenderingContext2D,
  startX: number,
  endX: number,
  groundScreenY: number,
): void {
  const fenceH = 44;
  const postSpacing = 22;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Horizontal rails
  ctx.fillStyle = '#FFF7F0';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;

  ctx.fillRect(startX, groundScreenY - fenceH + 12, endX - startX, 7);
  ctx.strokeRect(startX, groundScreenY - fenceH + 12, endX - startX, 7);
  ctx.fillRect(startX, groundScreenY - 14, endX - startX, 7);
  ctx.strokeRect(startX, groundScreenY - 14, endX - startX, 7);

  // Cute rounded picket posts
  for (let px = startX; px <= endX; px += postSpacing) {
    ctx.beginPath();
    ctx.moveTo(px - 5.5, groundScreenY + 2);
    ctx.lineTo(px - 5.5, groundScreenY - fenceH + 7);
    ctx.quadraticCurveTo(px, groundScreenY - fenceH - 4, px + 5.5, groundScreenY - fenceH + 7);
    ctx.lineTo(px + 5.5, groundScreenY + 2);
    ctx.closePath();
    const pGrad = ctx.createLinearGradient(px - 5, groundScreenY - fenceH, px + 5, groundScreenY);
    pGrad.addColorStop(0, '#FFFFFF');
    pGrad.addColorStop(1, '#F2E7F5');
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawStorybookWindmill(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundScreenY: number,
  scale: number,
  wallColor: string,
  roofColor: string,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, groundScreenY);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Tapered cozy windmill tower
  ctx.beginPath();
  ctx.moveTo(-34, 4);
  ctx.lineTo(-22, -108);
  ctx.lineTo(22, -108);
  ctx.lineTo(34, 4);
  ctx.closePath();
  const wGrad = ctx.createLinearGradient(-32, -108, 32, 4);
  wGrad.addColorStop(0, '#FFFDF9');
  wGrad.addColorStop(0.55, wallColor);
  wGrad.addColorStop(1, '#E5D3EB');
  ctx.fillStyle = wGrad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Cute rounded cottage door
  ctx.beginPath();
  ctx.arc(0, -14, 11, Math.PI, 0);
  ctx.lineTo(11, 3);
  ctx.lineTo(-11, 3);
  ctx.closePath();
  ctx.fillStyle = '#E59D6C';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Warm glowing round window
  ctx.beginPath();
  ctx.arc(0, -56, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF2A6';
  ctx.fill();
  ctx.stroke();

  // Storybook domed cap roof
  ctx.beginPath();
  ctx.moveTo(-28, -106);
  ctx.quadraticCurveTo(0, -152, 28, -106);
  ctx.quadraticCurveTo(0, -100, -28, -106);
  ctx.closePath();
  ctx.fillStyle = roofColor;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Gently turning windmill sails
  ctx.save();
  ctx.translate(0, -104);
  ctx.rotate(time * 0.55 + x * 0.01);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    // Wooden arm
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -64);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Pastel cream lattice sail
    ctx.beginPath();
    ctx.moveTo(2, -16);
    ctx.lineTo(18, -19);
    ctx.lineTo(16, -61);
    ctx.lineTo(2, -59);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 250, 232, 0.92)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Cross-bars
    ctx.beginPath();
    ctx.moveTo(2, -31);
    ctx.lineTo(17, -33);
    ctx.moveTo(2, -46);
    ctx.lineTo(16.5, -47);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = OUTLINE_SOFT;
    ctx.stroke();
  }

  // Center hub button
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFE066';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawStorybookTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundScreenY: number,
  scale: number,
  canopyTop: string,
  canopyMid: string,
  canopyBot: string,
  time: number,
  phase: number,
): void {
  ctx.save();
  ctx.translate(x, groundScreenY);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Cozy curved storybook trunk & branches
  ctx.beginPath();
  ctx.moveTo(-24, 6);
  ctx.bezierCurveTo(-16, -34, -14, -92, -18, -142);
  ctx.lineTo(-42, -162);
  ctx.lineTo(-34, -172);
  ctx.lineTo(-8, -152);
  ctx.lineTo(12, -152);
  ctx.lineTo(44, -170);
  ctx.lineTo(50, -158);
  ctx.lineTo(18, -138);
  ctx.bezierCurveTo(14, -88, 16, -34, 26, 6);
  ctx.closePath();

  const trunkGrad = ctx.createLinearGradient(-22, -150, 24, 0);
  trunkGrad.addColorStop(0, '#D4A58E');
  trunkGrad.addColorStop(0.55, '#B7816E');
  trunkGrad.addColorStop(1, '#936258');
  ctx.fillStyle = trunkGrad;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Gentle swaying pastel cloud-like leafy canopy
  const sway = Math.sin(time * 1.4 + phase) * 3.5;
  const puffs: readonly [number, number, number][] = [
    [-58 + sway * 0.7, -176, 46],
    [60 + sway * 0.7, -174, 48],
    [-34 + sway * 0.85, -216, 52],
    [36 + sway * 0.85, -214, 52],
    [0 + sway, -238, 56],
    [0 + sway * 0.6, -184, 54],
  ];

  const canopyGrad = ctx.createLinearGradient(0, -295, 0, -130);
  canopyGrad.addColorStop(0, canopyTop);
  canopyGrad.addColorStop(0.55, canopyMid);
  canopyGrad.addColorStop(1, canopyBot);

  ctx.beginPath();
  for (const [px, py, pr] of puffs) {
    ctx.moveTo(px + pr, py);
    ctx.arc(px, py, pr, 0, Math.PI * 2);
  }
  ctx.fillStyle = canopyGrad;
  ctx.fill();

  // Outer scalloped outlines on main canopy lobes
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  const outlineArcs: readonly [number, number, number, number, number][] = [
    [-58 + sway * 0.7, -176, 46, Math.PI * 0.45, Math.PI * 1.45],
    [-34 + sway * 0.85, -216, 52, Math.PI * 0.9, Math.PI * 1.65],
    [0 + sway, -238, 56, Math.PI * 1.05, Math.PI * 1.95],
    [36 + sway * 0.85, -214, 52, Math.PI * 1.35, Math.PI * 2.1],
    [60 + sway * 0.7, -174, 48, -Math.PI * 0.45, Math.PI * 0.55],
  ];
  for (const [px, py, pr, a0, a1] of outlineArcs) {
    ctx.beginPath();
    ctx.arc(px, py, pr, a0, a1);
    ctx.stroke();
  }

  // Sunlit glossy highlight arcs inside canopy
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(-28 + sway * 0.85, -222, 30, Math.PI * 1.15, Math.PI * 1.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(6 + sway, -242, 34, Math.PI * 1.15, Math.PI * 1.75);
  ctx.stroke();

  // Glowing hanging golden storybook lanterns swaying beneath branches
  const drawLantern = (lx: number, ly: number, stringLen: number, lPhase: number): void => {
    const swing = Math.sin(time * 2.0 + lPhase) * 0.12;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(swing);

    // Golden thread
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, stringLen);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    const by = stringLen + 11;
    const pulse = 0.86 + 0.14 * Math.sin(time * 3.6 + lPhase);

    // Warm radial lantern glow
    const halo = ctx.createRadialGradient(0, by, 3, 0, by, 34 * pulse);
    halo.addColorStop(0, 'rgba(255, 245, 175, 0.78)');
    halo.addColorStop(0.5, 'rgba(255, 214, 118, 0.28)');
    halo.addColorStop(1, 'rgba(255, 214, 118, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, by, 34 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Cute glowing teardrop lantern glass
    ctx.beginPath();
    ctx.ellipse(0, by, 8.5, 11, 0, 0, Math.PI * 2);
    const lGrad = ctx.createRadialGradient(-2, by - 3, 1.5, 0, by, 11);
    lGrad.addColorStop(0, '#FFFFFF');
    lGrad.addColorStop(0.5, '#FFF099');
    lGrad.addColorStop(1, '#FFB84D');
    ctx.fillStyle = lGrad;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Cute lantern cap
    ctx.beginPath();
    ctx.ellipse(0, stringLen + 1.5, 6.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#D6A4E8';
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  };

  drawLantern(-54 + sway * 0.5, -138, 22, phase + 0.3);
  drawLantern(52 + sway * 0.5, -136, 30, phase + 2.1);

  ctx.restore();
}

function drawCrystalWaterfallAndPond(
  ctx: CanvasRenderingContext2D,
  camX: number,
  groundScreenY: number,
  viewW: number,
  time: number,
): void {
  const pondStart = 2820 - camX;
  const cliffEnd = 3980 - camX;
  if (cliffEnd < -180 || pondStart > viewW + 180) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Pastel storybook rocky waterfall cliff (world x: 3640..3960)
  const cliffX = 3720 - camX;
  if (cliffX > -280 && cliffX < viewW + 280) {
    ctx.save();
    ctx.translate(cliffX, groundScreenY);

    // Layered soft lilac-slate storybook cliff boulders
    const rockGrad = ctx.createLinearGradient(-70, -210, 140, 20);
    rockGrad.addColorStop(0, '#E8DEFA');
    rockGrad.addColorStop(0.5, '#CBBCE6');
    rockGrad.addColorStop(1, '#A493C8');
    ctx.fillStyle = rockGrad;

    ctx.beginPath();
    ctx.moveTo(-78, 12);
    ctx.bezierCurveTo(-72, -62, -46, -132, -10, -172);
    ctx.bezierCurveTo(22, -206, 86, -212, 142, -196);
    ctx.lineTo(188, -162);
    ctx.lineTo(192, 16);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Grassy mossy ledge capping the cliff top
    ctx.beginPath();
    ctx.moveTo(-26, -164);
    ctx.bezierCurveTo(18, -198, 92, -202, 154, -182);
    ctx.bezierCurveTo(146, -164, 96, -158, 34, -160);
    ctx.quadraticCurveTo(-8, -156, -26, -164);
    ctx.closePath();
    ctx.fillStyle = '#8AE59E';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Cascading shimmering turquoise-pastel waterfall ribbon
    const wfGrad = ctx.createLinearGradient(0, -170, 0, 18);
    wfGrad.addColorStop(0, '#D4FCFF');
    wfGrad.addColorStop(0.35, '#8CE8F5');
    wfGrad.addColorStop(0.75, '#5BC8E8');
    wfGrad.addColorStop(1, '#B8F7FF');

    ctx.beginPath();
    ctx.moveTo(-8, -166);
    ctx.bezierCurveTo(-18, -110, -28, -50, -34, 16);
    ctx.lineTo(44, 16);
    ctx.bezierCurveTo(40, -50, 32, -110, 26, -166);
    ctx.closePath();
    ctx.fillStyle = wfGrad;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = 'rgba(90, 61, 102, 0.55)';
    ctx.stroke();

    // Animated falling water sheen streaks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 3.0;
    for (let i = 0; i < 4; i++) {
      const lx = -14 + i * 14;
      const offset = ((time * 130 + i * 48) % 168);
      const y0 = -160 + offset;
      const y1 = Math.min(8, y0 + 28);
      if (y1 > y0 + 4) {
        ctx.beginPath();
        ctx.moveTo(lx, y0);
        ctx.lineTo(lx - 2, y1);
        ctx.stroke();
      }
    }

    // Mini rainbow mist arching joyfully out of the waterfall splash!
    drawRainbowArc(ctx, -28, 10, 82, 18, 0.65);

    // Foamy billowing mist puffs at waterfall base
    const puffPulse = Math.sin(time * 4.2) * 3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    const foams: readonly [number, number, number][] = [
      [-30, 12, 16 + puffPulse * 0.4],
      [-6, 10, 21 - puffPulse * 0.4],
      [20, 12, 18 + puffPulse * 0.5],
      [42, 14, 14 - puffPulse * 0.3],
    ];
    for (const [fx, fy, fr] of foams) {
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // 2. Shimmering Turquoise Crystal Pond nestled along the ground (world x: 2860..3780)
  const pondCx = 3320 - camX;
  const pondCy = groundScreenY + 28;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(pondCx, pondCy, 440, 34, 0, 0, Math.PI * 2);
  const pondGrad = ctx.createLinearGradient(pondCx, pondCy - 32, pondCx, pondCy + 34);
  pondGrad.addColorStop(0, '#A5F3FC');
  pondGrad.addColorStop(0.45, '#5CE1E6');
  pondGrad.addColorStop(1, '#38B6D9');
  ctx.fillStyle = pondGrad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.stroke();

  // Gentle animated shimmering water ripples
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 7; i++) {
    const rx = 2940 + i * 118 - camX + Math.sin(time * 1.8 + i) * 8;
    if (rx < -60 || rx > viewW + 60) continue;
    const ry = pondCy - 8 + (i % 2) * 14;
    ctx.beginPath();
    ctx.moveTo(rx - 22, ry);
    ctx.quadraticCurveTo(rx, ry - 3, rx + 22, ry);
    ctx.stroke();
  }

  // Cute green lily pads & pastel pink lotus flowers floating on the pond
  const lilySpots: readonly [number, number, boolean][] = [
    [2990, 16, true],
    [3135, 34, false],
    [3260, 18, true],
    [3545, 28, true],
    [3630, 14, false],
  ];
  for (let i = 0; i < lilySpots.length; i++) {
    const [wx, dy, hasLotus] = lilySpots[i];
    const lx = wx - camX;
    if (lx < -50 || lx > viewW + 50) continue;
    const ly = groundScreenY + dy + Math.sin(time * 2.1 + i * 1.4) * 1.8;

    // Lily pad disc with cute wedge notch
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.ellipse(lx, ly, 22, 8.5, 0, 0.25, Math.PI * 1.85);
    ctx.closePath();
    ctx.fillStyle = '#6BD983';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    if (hasLotus) {
      // Soft pink lotus blossom
      ctx.fillStyle = '#FFA3CE';
      for (let p = -1; p <= 1; p++) {
        ctx.beginPath();
        ctx.ellipse(lx + p * 5, ly - 5, 4.5, 7, p * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(lx, ly - 5, 3.0, 0, Math.PI * 2);
      ctx.fillStyle = '#FFE066';
      ctx.fill();
    }
  }

  // Cozy sunny lavender-stone resting rock near x = 3420 for the Sleepy Baby Dragon
  const rockX = 3420 - camX;
  if (rockX > -120 && rockX < viewW + 120) {
    ctx.beginPath();
    ctx.ellipse(rockX, groundScreenY + 4, 58, 16, 0, 0, Math.PI * 2);
    const stoneGrad = ctx.createLinearGradient(rockX, groundScreenY - 12, rockX, groundScreenY + 20);
    stoneGrad.addColorStop(0, '#F1EAFA');
    stoneGrad.addColorStop(0.6, '#D5C7EA');
    stoneGrad.addColorStop(1, '#B3A1D1');
    ctx.fillStyle = stoneGrad;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

function drawBoundaryRainbowGate(
  ctx: CanvasRenderingContext2D,
  sx: number,
  groundScreenY: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(sx, groundScreenY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Arching pastel rainbow sign overhead
  drawRainbowArc(ctx, 0, -68, 42, 16, 0.9);

  // Twin candy-pastel storybook signpost pillars
  for (const dir of [-1, 1]) {
    const px = dir * 40;
    ctx.beginPath();
    ctx.moveTo(px - 6, 4);
    ctx.lineTo(px - 5, -70);
    ctx.lineTo(px + 5, -70);
    ctx.lineTo(px + 6, 4);
    ctx.closePath();
    const pGrad = ctx.createLinearGradient(px - 6, -70, px + 6, 4);
    pGrad.addColorStop(0, '#FFFDF9');
    pGrad.addColorStop(0.5, '#FFE0F0');
    pGrad.addColorStop(1, '#E2C6F8');
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Little golden star finial on top of each pillar
    const pulse = 0.9 + 0.1 * Math.sin(time * 3.8 + dir);
    drawFivePointStarPath(ctx, px, -76, 9 * pulse, 4.2 * pulse);
    ctx.fillStyle = '#FFE066';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// 1. Open World Seamless Backdrop
// ============================================================================

export function drawOpenWorldBackdrop(
  ctx: CanvasRenderingContext2D,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  worldW: number,
  groundY: number,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const groundScreenY = groundY - camY;

  // Altitude factor: 0 near meadow ground, smoothly blending -> 1 up in Cloud Kingdom
  const altitudePx = Math.max(0, groundScreenY - viewH * 0.74);
  const skyBlend = clamp(altitudePx / 520, 0, 1);

  ctx.save();

  // 1. Seamless sky gradient transitioning organically from sunny pastel sky to dreamy starry lilac Cloud Kingdom
  const topColor = lerpRgb([138, 212, 255], [88, 74, 162], skyBlend);
  const midColor = lerpRgb([212, 240, 255], [168, 140, 226], skyBlend);
  const lowColor = lerpRgb([255, 247, 222], [250, 200, 232], skyBlend);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewH);
  skyGrad.addColorStop(0, topColor);
  skyGrad.addColorStop(0.54, midColor);
  skyGrad.addColorStop(1, lowColor);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Twinkling Cloud Kingdom starfield (fades in gently as unicorn flies higher!)
  const starVisibility = clamp((skyBlend - 0.12) / 0.65, 0, 1);
  if (starVisibility > 0.01) {
    const starCount = 44;
    for (let i = 0; i < starCount; i++) {
      const rawX = hash01(i * 4.7 + 1.3) * (viewW + 180) - (camX * 0.1) % (viewW + 180);
      const sx = ((rawX % (viewW + 180)) + (viewW + 180)) % (viewW + 180) - 90;
      const sy = hash01(i * 9.1 + 2.7) * viewH * 0.85;
      const baseR = 1.6 + hash01(i * 6.3 + 5.1) * 3.0;
      const phase = hash01(i * 3.9 + 7.2) * Math.PI * 2;
      const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (1.8 + (i % 4) * 0.5) + phase));

      ctx.save();
      ctx.globalAlpha = starVisibility * twinkle * 0.92;
      if (i % 3 === 0) {
        drawFourPointSparkle(
          ctx,
          sx,
          sy,
          baseR * (1.25 + twinkle * 0.4),
          i % 6 === 0 ? '#FFE88A' : '#FFFFFF',
          t * 0.25 + phase,
        );
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, baseR * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#FFF7D6' : '#E3EAFF';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 3. Glowing golden sun with gentle rotating sunlit beams
  const sunAlpha = clamp(1 - skyBlend * 0.48, 0.35, 1);
  const sunX = viewW * 0.83 - camX * 0.035;
  const sunY = viewH * 0.16 + altitudePx * 0.14;
  const sunR = Math.min(viewW, viewH) * 0.068;

  if (sunY < viewH + sunR * 3.5) {
    ctx.save();
    ctx.globalAlpha = sunAlpha;

    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.25, sunX, sunY, sunR * 3.6);
    halo.addColorStop(0, 'rgba(255, 250, 206, 0.82)');
    halo.addColorStop(0.42, 'rgba(255, 240, 178, 0.32)');
    halo.addColorStop(1, 'rgba(255, 240, 178, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Gentle rotating sunbeams
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(t * 0.08);
    ctx.fillStyle = 'rgba(255, 250, 212, 0.22)';
    for (let i = 0; i < 10; i++) {
      ctx.rotate((Math.PI * 2) / 10);
      ctx.beginPath();
      ctx.moveTo(-sunR * 0.16, sunR * 0.85);
      ctx.lineTo(sunR * 0.16, sunR * 0.85);
      ctx.lineTo(sunR * 0.36, sunR * 2.45);
      ctx.lineTo(-sunR * 0.36, sunR * 2.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Creamy golden sun disc
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 0.76, 0, Math.PI * 2);
    const sunDisc = ctx.createRadialGradient(
      sunX - sunR * 0.2,
      sunY - sunR * 0.2,
      sunR * 0.1,
      sunX,
      sunY,
      sunR * 0.8,
    );
    sunDisc.addColorStop(0, '#FFFDF0');
    sunDisc.addColorStop(0.7, '#FFF2A8');
    sunDisc.addColorStop(1, '#FFD966');
    ctx.fillStyle = sunDisc;
    ctx.fill();
    ctx.restore();
  }

  // 4. Distant grand storybook rainbow arc across the horizon
  const arcScreenX = worldW * 0.48 - camX * 0.28;
  if (groundScreenY > -260 && groundScreenY < viewH + 520) {
    drawRainbowArc(ctx, arcScreenX, groundScreenY + 12, 460, 44, 0.42 * (1 - skyBlend * 0.35));
  }

  // 5. Far parallax drifting storybook clouds (span meadow sky AND upper Cloud Kingdom!)
  const farCloudCount = 14;
  for (let i = 0; i < farCloudCount; i++) {
    const spanW = worldW * 0.55;
    const baseWx = ((i * (spanW / farCloudCount) + t * (6 + (i % 3) * 3)) % spanW);
    const cx = baseWx - camX * 0.22;
    if (cx < -160 || cx > viewW + 160) continue;
    const wy = groundY - 140 - hash01(i * 5.3 + 1) * 580;
    const cy = wy - camY * 0.45;
    if (cy < -100 || cy > viewH + 100) continue;
    const sc = 0.72 + hash01(i * 3.1 + 4) * 0.75;
    drawFluffyCloud(ctx, cx, cy, sc, 0.72);
  }

  // 6. Mid-altitude Cloud Kingdom fluffy cloud stepping-islands (world space, culled)
  for (let i = 0; i < 16; i++) {
    const wx = 180 + i * 245 + Math.sin(i * 2.1) * 45;
    const sx = wx - camX;
    if (sx < -170 || sx > viewW + 170) continue;
    const wy = groundY - 230 - (i % 4) * 115 + Math.sin(t * 0.9 + i * 1.4) * 7;
    const sy = wy - camY;
    if (sy < -110 || sy > viewH + 110) continue;
    const sc = 1.05 + (i % 3) * 0.28;
    drawFluffyCloud(ctx, sx, sy, sc, 0.94);
  }

  // 7. Dreamy Pastel Cloud Castle floating high in the Cloud Kingdom sky!
  const castleScreenX = worldW * 0.5 - camX;
  const castleScreenY = groundY - 620 - camY;
  if (
    castleScreenX > -320 &&
    castleScreenX < viewW + 320 &&
    castleScreenY > -340 &&
    castleScreenY < viewH + 260
  ) {
    drawCloudCastle(ctx, castleScreenX, castleScreenY, t);
  }

  // 8. Distant Pastel Storybook Mountains, Rolling Hills & Biome Ground
  if (groundScreenY < viewH + 260) {
    // Soft distant pastel lilac-blue storybook mountain peaks (parallax 0.20)
    const mBaseY = groundScreenY - 36;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, viewH + 20);
    const mStep = 28;
    const mPhase = camX * 0.2;
    for (let x = 0; x <= viewW + mStep; x += mStep) {
      const wx = x + mPhase;
      const peak =
        Math.abs(Math.sin(wx * 0.0028 + 0.8)) * 78 +
        Math.sin(wx * 0.0062 + 1.5) * 26;
      ctx.lineTo(x, mBaseY - peak);
    }
    ctx.lineTo(viewW, viewH + 20);
    ctx.closePath();
    const mGrad = ctx.createLinearGradient(0, mBaseY - 110, 0, groundScreenY + 20);
    mGrad.addColorStop(0, '#D8CEF8');
    mGrad.addColorStop(0.65, '#E4DDFC');
    mGrad.addColorStop(1, '#CCF0D6');
    ctx.fillStyle = mGrad;
    ctx.fill();
    ctx.restore();

    // Multi-layer parallax rolling pastel hills via shared scenery helper
    drawRollingHills(
      ctx,
      viewW,
      Math.max(viewH, groundScreenY + 120),
      groundScreenY - 8,
      ['#C8F3BE', '#9CE896', '#72D67B'],
      camX * 0.55,
    );

    // Connected Biome Ground Turf below groundY
    const groundTop = groundScreenY - 16;
    const groundBottom = Math.max(viewH + 40, groundScreenY + 280);
    const turfH = groundBottom - groundTop;

    if (turfH > 0) {
      // Smooth biome-blended horizontal grass tint across the 3 zones
      const turfGrad = ctx.createLinearGradient(-camX, groundTop, worldW - camX, groundTop);
      turfGrad.addColorStop(0, '#8BE37F');
      turfGrad.addColorStop(0.32, '#82DE7C');
      turfGrad.addColorStop(0.38, '#72D98D');
      turfGrad.addColorStop(0.65, '#6CD68E');
      turfGrad.addColorStop(0.72, '#80E2B0');
      turfGrad.addColorStop(1, '#7CE0B8');
      ctx.fillStyle = turfGrad;
      ctx.fillRect(0, groundTop, viewW, turfH);

      // Vertical sunlit-to-lush meadow depth overlay
      const depthGrad = ctx.createLinearGradient(0, groundTop, 0, groundBottom);
      depthGrad.addColorStop(0, 'rgba(255, 255, 224, 0.28)');
      depthGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0)');
      depthGrad.addColorStop(1, 'rgba(42, 132, 74, 0.24)');
      ctx.fillStyle = depthGrad;
      ctx.fillRect(0, groundTop, viewW, turfH);

      // Gentle storybook meadow path ribbon along groundY
      ctx.beginPath();
      ctx.moveTo(0, groundScreenY - 4);
      ctx.lineTo(viewW, groundScreenY - 4);
      ctx.lineTo(viewW, groundScreenY + 18);
      ctx.lineTo(0, groundScreenY + 18);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 245, 206, 0.34)';
      ctx.fill();

      // Sunlit grassy horizon rim highlight
      ctx.beginPath();
      ctx.moveTo(0, groundTop);
      ctx.lineTo(viewW, groundTop);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(255, 255, 232, 0.55)';
      ctx.stroke();
    }

    // 9. Biome Landmarks across the 3 connected ground zones (viewport-culled!)

    // Zone 1: Carrot Meadow (0..1350) — cozy picket fences & spinning windmills
    const fence1Start = 150 - camX;
    const fence1End = 430 - camX;
    if (fence1End > -40 && fence1Start < viewW + 40) {
      drawPicketFence(ctx, fence1Start, fence1End, groundScreenY - 12);
    }
    const fence2Start = 830 - camX;
    const fence2End = 1130 - camX;
    if (fence2End > -40 && fence2Start < viewW + 40) {
      drawPicketFence(ctx, fence2Start, fence2End, groundScreenY - 12);
    }

    const mill1X = 330 - camX;
    if (mill1X > -120 && mill1X < viewW + 120) {
      drawStorybookWindmill(ctx, mill1X, groundScreenY - 14, 0.92, '#FFE6D4', '#FF8AB8', t);
    }
    const mill2X = 1050 - camX;
    if (mill2X > -120 && mill2X < viewW + 120) {
      drawStorybookWindmill(ctx, mill2X, groundScreenY - 14, 0.82, '#FFF2CC', '#B992FA', t + 1.5);
    }

    // Zone 2: Whispering Flower Woods (1350..2700) — giant pastel storybook trees & glowing lanterns
    const woodlandTrees: readonly [number, number, string, string, string, number][] = [
      [1480, 0.92, '#FFD1EA', '#FFA3CE', '#E876B0', 0.2],
      [1780, 1.05, '#D4F7C5', '#9CE6A8', '#68C98A', 1.4],
      [2080, 0.98, '#EBD6FF', '#CCA6FA', '#A67CE6', 2.7],
      [2380, 1.04, '#FFE2C7', '#FFC094', '#F0986E', 3.9],
      [2630, 0.90, '#CCF7E8', '#8FE6CD', '#5CC8AD', 5.1],
    ];
    for (const [wx, sc, cTop, cMid, cBot, ph] of woodlandTrees) {
      const tx = wx - camX;
      if (tx < -170 || tx > viewW + 170) continue;
      drawStorybookTree(ctx, tx, groundScreenY - 10, sc, cTop, cMid, cBot, t, ph);
    }

    // Zone 3: Crystal Pond & Waterfall (2700..4000) — shimmering pond, waterfall, lily pads & rainbow mist
    drawCrystalWaterfallAndPond(ctx, camX, groundScreenY, viewW, t);

    // Subtle decorative grass tufts scattered across the ground
    const tuftSpacing = 120;
    const firstTuft = Math.max(1, Math.floor((camX - 40) / tuftSpacing));
    const lastTuft = Math.min(Math.floor(worldW / tuftSpacing) - 1, Math.ceil((camX + viewW + 40) / tuftSpacing));
    ctx.strokeStyle = 'rgba(72, 156, 86, 0.55)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (let idx = firstTuft; idx <= lastTuft; idx++) {
      const wx = idx * tuftSpacing + hash01(idx * 9.3) * 55;
      // Skip tufts directly inside Crystal Pond water
      if (wx > 2890 && wx < 3740) continue;
      const sx = wx - camX;
      const sy = groundScreenY + 6 + hash01(idx * 4.1) * 28;
      const sway = Math.sin(t * 2.2 + idx) * 2.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx - 5 + sway, sy - 9, sx - 7 + sway, sy - 12);
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + sway, sy - 11, sx + 1 + sway, sy - 14);
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 5 + sway, sy - 8, sx + 7 + sway, sy - 11);
      ctx.stroke();
    }

    // 10. Magical Rainbow-Arch Boundary Signposts at far left & right edges
    const leftGateX = 56 - camX;
    if (leftGateX > -90 && leftGateX < viewW + 90) {
      drawBoundaryRainbowGate(ctx, leftGateX, groundScreenY - 4, t);
    }
    const rightGateX = worldW - 56 - camX;
    if (rightGateX > -90 && rightGateX < viewW + 90) {
      drawBoundaryRainbowGate(ctx, rightGateX, groundScreenY - 4, t + 1.6);
    }
  }

  ctx.restore();
}

// ============================================================================
// 2. World Carrot (Normal Orange or Shimmering Golden!)
// ============================================================================

export function drawWorldCarrot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  golden: boolean,
  time: number,
  bounce = 0,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const idleBob = Math.sin(t * 2.8 + x * 0.03) * 1.8;
  const bounceLift = clamp(bounce * 12, -10, 40);
  const popScale = 1 + Math.min(0.18, Math.abs(bounce) * 0.09);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft ground shadow
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 14 * (1 - bounceLift * 0.008), 4.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90, 61, 102, 0.16)';
  ctx.fill();

  ctx.translate(x, y - bounceLift + idleBob);
  ctx.scale(popScale, popScale);

  // Soft radiant aura behind golden carrots
  if (golden) {
    const pulse = 0.88 + 0.14 * Math.sin(t * 4.5);
    const aura = ctx.createRadialGradient(0, -18, 4, 0, -18, 32 * pulse);
    aura.addColorStop(0, 'rgba(255, 246, 170, 0.72)');
    aura.addColorStop(0.55, 'rgba(255, 214, 92, 0.28)');
    aura.addColorStop(1, 'rgba(255, 214, 92, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -18, 32 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slight cheerful tilt
  ctx.rotate(0.18 + Math.sin(t * 2.2 + x * 0.02) * 0.05);

  // Lush 3-frond leafy green carrot crown
  const leafSway = Math.sin(t * 3.6 + x * 0.04) * 0.08;
  const leaves: readonly [number, number, number][] = [
    [-0.48 + leafSway, 16, 5.2],
    [0 + leafSway * 0.6, 19, 5.6],
    [0.48 + leafSway, 15, 5.0],
  ];
  for (const [ang, len, wid] of leaves) {
    ctx.save();
    ctx.translate(0, -30);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(-wid, -len * 0.45, -wid * 0.7, -len, 0, -len - 2);
    ctx.bezierCurveTo(wid * 0.7, -len, wid, -len * 0.45, 0, 2);
    ctx.closePath();
    const lGrad = ctx.createLinearGradient(0, -len, 0, 2);
    lGrad.addColorStop(0, golden ? '#C2FF9E' : '#8EEB8F');
    lGrad.addColorStop(1, golden ? '#5BD472' : '#43B861');
    ctx.fillStyle = lGrad;
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.restore();
  }

  // Plump tapered storybook carrot body
  ctx.beginPath();
  ctx.moveTo(-9.5, -26);
  ctx.bezierCurveTo(-11.2, -32, 11.2, -32, 9.5, -26);
  ctx.bezierCurveTo(8.5, -14, 4.2, -3, 0, 1);
  ctx.bezierCurveTo(-4.2, -3, -8.5, -14, -9.5, -26);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(-10, -30, 10, 0);
  if (golden) {
    bodyGrad.addColorStop(0, '#FFFDF0');
    bodyGrad.addColorStop(0.35, '#FFE066');
    bodyGrad.addColorStop(0.75, '#FFB703');
    bodyGrad.addColorStop(1, '#E08E00');
  } else {
    bodyGrad.addColorStop(0, '#FFC478');
    bodyGrad.addColorStop(0.45, '#FF8A38');
    bodyGrad.addColorStop(1, '#E65B1C');
  }
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Horizontal storybook carrot ridges
  ctx.strokeStyle = golden ? 'rgba(182, 110, 0, 0.45)' : 'rgba(166, 58, 18, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-6.2, -22);
  ctx.quadraticCurveTo(-1, -20.5, 4.5, -22);
  ctx.moveTo(-4.6, -15);
  ctx.quadraticCurveTo(0, -13.8, 3.8, -15);
  ctx.moveTo(-2.8, -8.5);
  ctx.quadraticCurveTo(0, -7.6, 2.2, -8.5);
  ctx.stroke();

  // Glossy specular highlight streak
  ctx.beginPath();
  ctx.ellipse(-4.2, -21, 2.2, 6.2, 0.16, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.fill();

  if (golden) {
    const gl = 0.55 + 0.45 * Math.sin(t * 5.6 + x);
    drawFourPointSparkle(ctx, 10, -28, 3.2 + gl * 2.4, '#FFFFFF', t * 0.9);
    drawFourPointSparkle(ctx, -11, -14, 2.2 + gl * 1.8, '#FFF5A3', -t * 0.7);
  }

  ctx.restore();
}

// ============================================================================
// 3. Rustling Berry / Flower Bush
// ============================================================================

export function drawWorldBush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rustleAmt: number,
  hasCarrotHint: boolean,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const rAmt = clamp(rustleAmt, 0, 1.5);
  const wiggle = Math.sin(t * 28) * rAmt;
  const scaleX = 1 + wiggle * 0.08;
  const scaleY = 1 - wiggle * 0.07;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft ground shadow
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 36, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90, 61, 102, 0.16)';
  ctx.fill();

  ctx.translate(x, y);
  ctx.rotate(wiggle * 0.09);
  ctx.scale(scaleX, scaleY);

  // Cute wiggling green carrot sprout peeking out when a carrot is hiding inside!
  if (hasCarrotHint) {
    const peekWave = Math.sin(t * 5.2 + x * 0.05) * 0.16;
    ctx.save();
    ctx.translate(4, -36);
    ctx.rotate(peekWave);

    // Tiny peek of orange carrot top
    ctx.beginPath();
    ctx.ellipse(0, 1, 5.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FF903B';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Wiggling green carrot leaves
    for (const ang of [-0.45, 0, 0.45]) {
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-4, -8, 0, -14);
      ctx.quadraticCurveTo(4, -8, 0, 0);
      ctx.closePath();
      ctx.fillStyle = '#7EE887';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    const hintPulse = 0.5 + 0.5 * Math.sin(t * 4.5);
    drawFourPointSparkle(ctx, 10, -12, 2.4 + hintPulse * 2.0, '#FFF5B2', t * 0.8);
    ctx.restore();
  }

  // Lush multi-puff pastel storybook bush silhouette
  const puffs: readonly [number, number, number][] = [
    [-22, -13, 17],
    [22, -13, 17],
    [-11, -24, 19],
    [12, -23, 18],
    [0, -15, 20],
  ];
  const bushGrad = ctx.createLinearGradient(0, -44, 0, 2);
  bushGrad.addColorStop(0, '#9CF09B');
  bushGrad.addColorStop(0.55, '#5DC973');
  bushGrad.addColorStop(1, '#3D9E5B');

  ctx.beginPath();
  for (const [px, py, pr] of puffs) {
    ctx.moveTo(px + pr, py);
    ctx.arc(px, py, pr, 0, Math.PI * 2);
  }
  ctx.fillStyle = bushGrad;
  ctx.fill();

  // Crisp outer storybook contour arcs
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = OUTLINE;
  const contours: readonly [number, number, number, number, number][] = [
    [-22, -13, 17, Math.PI * 0.5, Math.PI * 1.4],
    [-11, -24, 19, Math.PI * 0.95, Math.PI * 1.72],
    [12, -23, 18, Math.PI * 1.28, Math.PI * 2.05],
    [22, -13, 17, -Math.PI * 0.4, Math.PI * 0.5],
  ];
  for (const [px, py, pr, a0, a1] of contours) {
    ctx.beginPath();
    ctx.arc(px, py, pr, a0, a1);
    ctx.stroke();
  }
  // Bottom ground curve
  ctx.beginPath();
  ctx.moveTo(-28, 1);
  ctx.quadraticCurveTo(0, 5, 28, 1);
  ctx.stroke();

  // Soft sunlit leaf highlights
  ctx.beginPath();
  ctx.arc(-12, -26, 10, Math.PI * 1.1, Math.PI * 1.75);
  ctx.strokeStyle = 'rgba(255, 255, 232, 0.52)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Cute glossy pastel berries & blossoms tucked into the bush
  const berries: readonly [number, number, string][] = [
    [-17, -14, '#FF7EB6'],
    [-3, -24, '#FFE066'],
    [14, -18, '#FF7EB6'],
    [6, -9, '#C79BFF'],
    [-8, -8, '#FFE066'],
  ];
  for (const [bx, by, bCol] of berries) {
    ctx.beginPath();
    ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = bCol;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(bx - 1.1, by - 1.1, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================================
// 4. Magic Blooming Flower
// ============================================================================

export function drawWorldFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bloomed: boolean,
  colorIndex: number,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const pal = FLOWER_PALETTES[Math.abs(Math.floor(colorIndex)) % FLOWER_PALETTES.length];
  const sway = Math.sin(t * 2.3 + x * 0.025) * (bloomed ? 4.5 : 3.0);
  const stemH = bloomed ? 38 : 26;

  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Curved pastel green stem
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(sway * 0.5, -stemH * 0.5, sway, -stemH);
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(sway * 0.5, -stemH * 0.5, sway, -stemH);
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = '#6AD97E';
  ctx.stroke();

  // Twin rounded stem leaves
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(sway * 0.35, -stemH * 0.36);
    ctx.rotate(dir * 0.65);
    ctx.beginPath();
    ctx.ellipse(dir * 7, 0, 7.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7BE38E';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.restore();
  }

  ctx.translate(sway, -stemH);

  if (!bloomed) {
    // Cozy sleeping flower bud inviting touch/sparkle!
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(-9, -1, -9, -12, 0, -16);
    ctx.bezierCurveTo(9, -12, 9, -1, 0, 3);
    ctx.closePath();
    const budGrad = ctx.createLinearGradient(0, -16, 0, 3);
    budGrad.addColorStop(0, pal.petalLight);
    budGrad.addColorStop(1, pal.petal);
    ctx.fillStyle = budGrad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Cute green sepal hug at base of bud
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(0, 5, 6, 0);
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = '#52BD6D';
    ctx.stroke();
  } else {
    // Radiant big bloomed magical storybook flower!
    const pulse = 0.94 + 0.08 * Math.sin(t * 3.8 + colorIndex);
    ctx.scale(pulse, pulse);

    // Soft pastel glow behind bloomed flower
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 26);
    glow.addColorStop(0, 'rgba(255, 250, 210, 0.72)');
    glow.addColorStop(0.6, 'rgba(255, 198, 232, 0.28)');
    glow.addColorStop(1, 'rgba(255, 198, 232, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    // 6 plump rounded petals
    const petalCount = 6;
    for (let i = 0; i < petalCount; i++) {
      const a = (i * Math.PI * 2) / petalCount + Math.sin(t * 1.4) * 0.08;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, -11.5, 6.2, 8.8, 0, 0, Math.PI * 2);
      const pGrad = ctx.createRadialGradient(0, -14, 1, 0, -11, 10);
      pGrad.addColorStop(0, pal.petalLight);
      pGrad.addColorStop(1, pal.petal);
      ctx.fillStyle = pGrad;
      ctx.fill();
      ctx.lineWidth = 1.65;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.restore();
    }

    // Sunny glowing center with cute happy eyes & smile
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
    ctx.fillStyle = pal.center;
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Glossy highlight & tiny joyful smile
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(-2.4, -1.2, 1.1, 0, Math.PI * 2);
    ctx.arc(2.4, -1.2, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0.6, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Sparkling bloom twinkle
    const sp = 0.55 + 0.45 * Math.sin(t * 5.0 + x);
    drawFourPointSparkle(ctx, 13, -14, 2.4 + sp * 2.0, '#FFFFFF', t * 0.8);
  }

  ctx.restore();
}

// ============================================================================
// 5. Bouncy Spotted Mushroom
// ============================================================================

export function drawWorldMushroom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bounceAmt: number,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const b = clamp(bounceAmt, 0, 1.4);
  const springWave = Math.sin(t * 22) * b * 0.12;
  const scaleX = 1 + b * 0.28 + springWave;
  const scaleY = 1 - b * 0.24 - springWave;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft shadow
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 30 * scaleX, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90, 61, 102, 0.18)';
  ctx.fill();

  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  // Subtle ambient bouncy fairy glow
  const glow = ctx.createRadialGradient(0, -32, 6, 0, -32, 42);
  glow.addColorStop(0, 'rgba(255, 226, 244, 0.42)');
  glow.addColorStop(1, 'rgba(255, 166, 214, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -32, 42, 0, Math.PI * 2);
  ctx.fill();

  // Plump cream storybook stem
  ctx.beginPath();
  ctx.moveTo(-14, 1);
  ctx.bezierCurveTo(-15, -10, -12, -22, -10, -28);
  ctx.lineTo(10, -28);
  ctx.bezierCurveTo(12, -22, 15, -10, 14, 1);
  ctx.quadraticCurveTo(0, 4, -14, 1);
  ctx.closePath();

  const stemGrad = ctx.createLinearGradient(-14, -26, 14, 2);
  stemGrad.addColorStop(0, '#FFFDF5');
  stemGrad.addColorStop(0.6, '#FAF0DA');
  stemGrad.addColorStop(1, '#E6D0B5');
  ctx.fillStyle = stemGrad;
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Soft underside gill rim
  ctx.beginPath();
  ctx.ellipse(0, -24, 30, 8.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFE8D2';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Big bouncy domed pastel-berry mushroom cap
  ctx.beginPath();
  ctx.moveTo(-34, -23);
  ctx.bezierCurveTo(-36, -54, -16, -64, 0, -64);
  ctx.bezierCurveTo(16, -64, 36, -54, 34, -23);
  ctx.quadraticCurveTo(0, -14, -34, -23);
  ctx.closePath();

  const capGrad = ctx.createLinearGradient(-26, -64, 26, -18);
  capGrad.addColorStop(0, '#FFA6CC');
  capGrad.addColorStop(0.45, '#FF5E9C');
  capGrad.addColorStop(1, '#D6387C');
  ctx.fillStyle = capGrad;
  ctx.fill();

  // Cream-white storybook spots clipped to cap
  ctx.save();
  ctx.clip();
  const spots: readonly [number, number, number, number][] = [
    [-20, -36, 7.5, 6.2],
    [-4, -52, 8.5, 6.8],
    [16, -42, 7.8, 6.4],
    [26, -28, 5.5, 4.6],
    [-28, -26, 5.0, 4.2],
    [4, -30, 5.8, 4.8],
  ];
  ctx.fillStyle = '#FFFDF5';
  for (const [sx, sy, rx, ry] of spots) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy specular top sheen
  ctx.beginPath();
  ctx.ellipse(-10, -54, 14, 5.2, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.fill();
  ctx.restore();

  // Crisp plum cap outline
  ctx.beginPath();
  ctx.moveTo(-34, -23);
  ctx.bezierCurveTo(-36, -54, -16, -64, 0, -64);
  ctx.bezierCurveTo(16, -64, 36, -54, 34, -23);
  ctx.quadraticCurveTo(0, -14, -34, -23);
  ctx.closePath();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Gentle inviting twinkle sparkle above cap
  const twinkle = 0.5 + 0.5 * Math.sin(t * 4.2 + x * 0.04);
  drawFourPointSparkle(ctx, 18, -60, 2.4 + twinkle * 2.2, '#FFF8C8', t * 0.7);

  ctx.restore();
}

// ============================================================================
// 6. Rainbow Water Geyser
// ============================================================================

export function drawWorldGeyser(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  activeAmt: number,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const act = clamp(activeAmt, 0, 1.25);

  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Ring of smooth pastel lavender-gray spring pebbles
  const stones: readonly [number, number, number, number][] = [
    [-34, 2, 12, 7.5],
    [-20, 7, 13, 7],
    [0, 9, 15, 7.5],
    [22, 7, 13, 7],
    [35, 1, 11, 7],
    [-26, -6, 10, 6],
    [26, -6, 10, 6],
  ];
  for (const [sx, sy, rx, ry] of stones) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    const sg = ctx.createLinearGradient(sx, sy - ry, sx, sy + ry);
    sg.addColorStop(0, '#F0EAFA');
    sg.addColorStop(1, '#B8A8D6');
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  // Shimmering turquoise bubbling spring pool
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 10.5, 0, 0, Math.PI * 2);
  const poolGrad = ctx.createRadialGradient(0, -2, 3, 0, 0, 30);
  poolGrad.addColorStop(0, '#E2FFFF');
  poolGrad.addColorStop(0.5, '#68E8EE');
  poolGrad.addColorStop(1, '#36B8DB');
  ctx.fillStyle = poolGrad;
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Animated calm bubbling ring inviting interaction
  const ripplePhase = (t * 1.1) % 1;
  ctx.beginPath();
  ctx.ellipse(0, 0, 6 + ripplePhase * 20, 2.2 + ripplePhase * 6.5, 0, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - ripplePhase) * 0.78})`;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Towering rainbow water & sparkle jet when active!
  if (act > 0.01) {
    const jetH = 290 * act;
    const baseHalfW = 16;
    const topHalfW = 28;
    const bandCount = RAINBOW_PASTEL.length;

    // Soft bright white-aqua outer mist glow
    const mistGrad = ctx.createLinearGradient(0, 0, 0, -jetH);
    mistGrad.addColorStop(0, 'rgba(180, 250, 255, 0.55)');
    mistGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.35)');
    mistGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.beginPath();
    ctx.moveTo(-baseHalfW - 8, 0);
    ctx.lineTo(-topHalfW - 14, -jetH);
    ctx.lineTo(topHalfW + 14, -jetH);
    ctx.lineTo(baseHalfW + 8, 0);
    ctx.closePath();
    ctx.fillStyle = mistGrad;
    ctx.fill();

    // Flowing rainbow vertical streams
    for (let i = 0; i < bandCount; i++) {
      const f = (i + 0.5) / bandCount - 0.5;
      const bx = f * baseHalfW * 1.85;
      const tx = f * topHalfW * 1.85 + Math.sin(t * 9 + i) * 3.5;
      const sway = Math.sin(t * 7 + i * 1.2) * 5;

      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.quadraticCurveTo(bx + sway, -jetH * 0.5, tx, -jetH);
      ctx.lineWidth = 7.5;
      ctx.strokeStyle = RAINBOW_PASTEL[i];
      ctx.globalAlpha = 0.76 * Math.min(1, act * 1.6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Animated rising white foam highlights inside the jet
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 2.8;
    for (let i = 0; i < 6; i++) {
      const frac = ((t * 2.4 + i * 0.17) % 1);
      const sy = -frac * jetH;
      const sx = (hash01(i * 7.3) - 0.5) * 28;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 16);
      ctx.stroke();
    }

    // Fluffy foamy crown burst at top of jet
    const capY = -jetH;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    for (let i = -2; i <= 2; i++) {
      const r = 13 - Math.abs(i) * 2.4 + Math.sin(t * 10 + i) * 2;
      ctx.beginPath();
      ctx.arc(i * 12, capY + Math.abs(i) * 3, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Twinkling sparkles dancing along the rainbow column
    for (let i = 0; i < 5; i++) {
      const frac = ((t * 1.6 + i * 0.21) % 1);
      const sx = Math.sin(t * 4 + i * 2.2) * (18 + frac * 18);
      const sy = -frac * jetH - 6;
      drawFourPointSparkle(ctx, sx, sy, 3.2 + (1 - frac) * 3.0, '#FFFDF0', t + i);
    }
  } else {
    // Gentle tiny idle water droplets popping from spring
    for (let i = 0; i < 3; i++) {
      const p = (t * 1.3 + i * 0.33) % 1;
      const dx = (i - 1) * 10;
      const dy = -Math.sin(p * Math.PI) * 18;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.8 * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(214, 252, 255, 0.85)';
      ctx.fill();
    }
  }

  ctx.restore();
}

// ============================================================================
// 7. Cute Hopping Storybook Bunny
// ============================================================================

export function drawWorldBunny(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hopAmt: number,
  happyTimer: number,
  facing: 1 | -1,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const hop = clamp(hopAmt, 0, 1.5);
  const isHappy = happyTimer > 0;
  const happyBounce = isHappy ? Math.abs(Math.sin(t * 12)) * 8 : 0;
  const liftY = hop * 30 + happyBounce;
  const dir = facing < 0 ? -1 : 1;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft ground shadow (shrinks when bunny hops up)
  const shadowScale = clamp(1 - liftY * 0.01, 0.45, 1);
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 18 * shadowScale, 5.2 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90, 61, 102, 0.16)';
  ctx.fill();

  ctx.translate(x, y - liftY);
  ctx.scale(dir, 1);
  if (isHappy) {
    ctx.rotate(Math.sin(t * 12) * 0.14);
  } else {
    ctx.rotate(-hop * 0.14);
  }

  // Fluffy cotton-ball tail
  ctx.beginPath();
  ctx.arc(-16, -12, 6.8, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Plump rounded pastel-cream bunny body
  ctx.beginPath();
  ctx.ellipse(-2, -13, 15.5, 13.5, -0.1, 0, Math.PI * 2);
  const bodyGrad = ctx.createLinearGradient(-14, -26, 12, 0);
  bodyGrad.addColorStop(0, '#FFFFFF');
  bodyGrad.addColorStop(0.65, '#FFF5FB');
  bodyGrad.addColorStop(1, '#F3DCF0');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Cute back foot & little front paws
  ctx.beginPath();
  ctx.ellipse(-6, -1.5, 7.5, 4.0, 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF8FC';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(9, -4.5, 4.8, 3.6, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive long bunny ears (far + near) with soft pink lining
  const earWiggle = Math.sin(t * (isHappy ? 12 : 3.2)) * 0.12 + hop * 0.25;
  const drawBunnyEar = (ex: number, ey: number, baseRot: number, sc: number): void => {
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(baseRot - earWiggle);
    ctx.scale(sc, sc);
    ctx.beginPath();
    ctx.ellipse(0, -13, 4.8, 13.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF9FC';
    ctx.fill();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0.4, -12.5, 2.5, 9.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFBAD8';
    ctx.fill();
    ctx.restore();
  };

  drawBunnyEar(7, -30, 0.22, 0.9);

  // Adorable round bunny head
  ctx.beginPath();
  ctx.ellipse(7, -25, 11.5, 10.5, 0.05, 0, Math.PI * 2);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  drawBunnyEar(1, -31, -0.24, 1.0);

  // Rosy cheek & cute pink twitchy nose
  ctx.beginPath();
  ctx.ellipse(11, -21.5, 3.4, 2.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 138, 182, 0.52)';
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(17.5, -24, 2.1, 1.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FF7EB6';
  ctx.fill();

  // Sparkling eye or joyful happy crescent eye
  if (isHappy) {
    ctx.beginPath();
    ctx.arc(11.5, -25.5, 3.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(11.5, -26, 2.7, 0, Math.PI * 2);
    ctx.fillStyle = OUTLINE;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(10.8, -26.8, 1.0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Sweet little smile
  ctx.beginPath();
  ctx.moveTo(15.5, -21.5);
  ctx.quadraticCurveTo(17.2, -19.8, 18.8, -21.6);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Floating joyful pink hearts when petted/greeted!
  if (isHappy) {
    ctx.save();
    ctx.scale(dir, 1); // Keep hearts upright
    const hf = (t * 1.8) % 1;
    ctx.globalAlpha = 1 - hf * 0.7;
    drawHeartPath(ctx, 10, -44 - hf * 18, 7.5);
    ctx.fillStyle = '#FF7EB6';
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// 8. Adorable Sleepy / Awake Pastel Baby Dragon
// ============================================================================

export function drawWorldDragon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  awakeTimer: number,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const isAwake = awakeTimer > 0;
  const breathe = Math.sin(t * (isAwake ? 5.0 : 1.9)) * (isAwake ? 1.8 : 1.2);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft ground shadow
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 38, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90, 61, 102, 0.18)';
  ctx.fill();

  ctx.translate(x, y);

  // Curled pastel mint dragon tail wrapping around with cute lavender heart tip
  const tailWag = isAwake ? Math.sin(t * 9.0) * 4.5 : 0;
  ctx.beginPath();
  ctx.moveTo(-24, -10);
  ctx.bezierCurveTo(-46, -8, -48, -28 + tailWag, -30, -32 + tailWag);
  ctx.bezierCurveTo(-22, -33 + tailWag, -24, -22 + tailWag * 0.6, -30, -22 + tailWag * 0.6);
  ctx.bezierCurveTo(-36, -21, -34, -14, -20, -14);
  ctx.closePath();
  ctx.fillStyle = '#8FE8C7';
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Cute lavender heart tail-spade tip
  ctx.save();
  ctx.translate(-29, -31 + tailWag);
  ctx.rotate(-0.4);
  drawHeartPath(ctx, 0, 0, 8.2);
  ctx.fillStyle = '#C79BFF';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Tiny lavender scalloped baby dragon wing on back
  const wingFlap = isAwake ? Math.sin(t * 14.0) * 0.42 - 0.25 : Math.sin(t * 1.9) * 0.05;
  ctx.save();
  ctx.translate(-8, -26 - breathe * 0.6);
  ctx.rotate(wingFlap);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-12, -16, -28, -18, -28, -4);
  ctx.quadraticCurveTo(-20, -6, -18, 2);
  ctx.quadraticCurveTo(-10, -2, 0, 4);
  ctx.closePath();
  const wGrad = ctx.createLinearGradient(-26, -16, 0, 4);
  wGrad.addColorStop(0, '#E3C8FF');
  wGrad.addColorStop(1, '#B388FF');
  ctx.fillStyle = wGrad;
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.restore();

  // Cute lavender dorsal back spines
  const spines: readonly [number, number][] = [
    [-20, -24],
    [-12, -29],
    [-2, -30],
  ];
  ctx.fillStyle = '#C79BFF';
  for (const [sx, sy] of spines) {
    ctx.beginPath();
    ctx.arc(sx, sy - breathe * 0.5, 4.4, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  // Plump curled pastel mint dragon torso
  ctx.beginPath();
  ctx.ellipse(-4, -15 - breathe * 0.4, 26, 16 + breathe * 0.35, -0.05, 0, Math.PI * 2);
  const bodyGrad = ctx.createLinearGradient(-26, -32, 22, 2);
  bodyGrad.addColorStop(0, '#CCFCE8');
  bodyGrad.addColorStop(0.55, '#8EE8C8');
  bodyGrad.addColorStop(1, '#5AC9A7');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Soft buttercream belly patch
  ctx.beginPath();
  ctx.ellipse(2, -10 - breathe * 0.25, 16, 8.5, 0.06, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF6C8';
  ctx.fill();

  // Cozy front paws tucked under chin
  for (const px of [12, 24]) {
    ctx.beginPath();
    ctx.ellipse(px, -3, 6.8, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#9CEFD0';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }

  // Dragon Head (curled down when sleepy, perked cheerfully up when awake!)
  const headX = isAwake ? 19 : 17;
  const headY = isAwake ? -28 - Math.abs(Math.sin(t * 7)) * 3.5 : -17 - breathe * 0.4;
  const headRot = isAwake ? -0.14 + Math.sin(t * 6) * 0.08 : 0.14;

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(headRot);

  // Cute tiny rounded buttercream horns
  for (const [hx, hRot] of [[-5, -0.35], [2, 0.12]] as const) {
    ctx.save();
    ctx.translate(hx, -11);
    ctx.rotate(hRot);
    ctx.beginPath();
    ctx.moveTo(-3.2, 2);
    ctx.quadraticCurveTo(0, -10, 3.2, 2);
    ctx.closePath();
    ctx.fillStyle = '#FFE58A';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.restore();
  }

  // Cute pastel mint rounded dragon head & sweet snout
  ctx.beginPath();
  ctx.ellipse(0, 0, 14.5, 12.2, 0.05, 0, Math.PI * 2);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Rosy blush cheek
  ctx.beginPath();
  ctx.ellipse(5.5, 4.2, 4.0, 2.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 134, 178, 0.54)';
  ctx.fill();

  // Tiny cute nostrils
  ctx.fillStyle = OUTLINE_SOFT;
  ctx.beginPath();
  ctx.arc(10.5, -1.0, 1.15, 0, Math.PI * 2);
  ctx.fill();

  if (isAwake) {
    // Big sparkling joyful awake eye!
    ctx.beginPath();
    ctx.ellipse(3.5, -2.5, 4.2, 4.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(4.1, -2.3, 2.8, 3.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5B348A';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(3.0, -3.6, 1.35, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Big cheerful baby dragon smile
    ctx.beginPath();
    ctx.moveTo(5.5, 4.0);
    ctx.quadraticCurveTo(9.8, 7.8, 13.0, 3.2);
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  } else {
    // Peaceful sleepy curved closed eye
    ctx.beginPath();
    ctx.arc(4.0, -2.0, 3.8, Math.PI * 0.15, Math.PI * 0.85);
    ctx.lineWidth = 2.1;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Gentle peaceful smile
    ctx.beginPath();
    ctx.moveTo(7.5, 4.2);
    ctx.quadraticCurveTo(10.2, 5.8, 12.4, 4.0);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();

  // Floating sleepy "z z" OR joyful awake floating hearts & sparkles!
  if (isAwake) {
    for (let i = 0; i < 3; i++) {
      const f = (t * 0.9 + i * 0.33) % 1;
      const hx = 12 + Math.sin(t * 3 + i * 2.1) * 14 + (i - 1) * 10;
      const hy = -44 - f * 30;
      ctx.save();
      ctx.globalAlpha = Math.sin(f * Math.PI);
      drawHeartPath(ctx, hx, hy, 7.5 + (i % 2) * 2);
      ctx.fillStyle = i % 2 === 0 ? '#FF7EB6' : '#C79BFF';
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.restore();
    }
  } else {
    ctx.save();
    ctx.font = '700 13px "Fredoka", "Nunito", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 2; i++) {
      const f = (t * 0.42 + i * 0.5) % 1;
      const zx = 24 + f * 14 + Math.sin(f * Math.PI * 2) * 3;
      const zy = -32 - f * 30;
      const alpha = Math.sin(f * Math.PI) * 0.85;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(zx, zy);
      ctx.scale(0.85 + f * 0.45, 0.85 + f * 0.45);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeText(i === 0 ? 'z' : 'Z', 0, 0);
      ctx.fillStyle = '#8B62B8';
      ctx.fillText(i === 0 ? 'z' : 'Z', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// 9. Friendly Cloud Fairy with Star Wand
// ============================================================================

export function drawWorldFairy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  waveTimer: number,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const isWaving = waveTimer > 0;
  const bob = Math.sin(t * 2.8) * 5.5;
  const wingBeat = Math.sin(t * (isWaving ? 18 : 11)) * 0.35;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft magical stardust aura behind fairy
  const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 40);
  aura.addColorStop(0, 'rgba(255, 248, 200, 0.62)');
  aura.addColorStop(0.55, 'rgba(255, 196, 236, 0.28)');
  aura.addColorStop(1, 'rgba(196, 224, 255, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.fill();

  // Fluttering translucent pastel fairy wings (left & right)
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.translate(4, -2);
    ctx.rotate(wingBeat);

    const wg = ctx.createLinearGradient(0, -22, 26, 12);
    wg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    wg.addColorStop(0.5, 'rgba(186, 240, 255, 0.78)');
    wg.addColorStop(1, 'rgba(255, 198, 236, 0.82)');

    // Upper wing lobe
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(10, -20, 30, -22, 26, -4);
    ctx.bezierCurveTo(22, 4, 8, 4, 0, 0);
    ctx.closePath();
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(124, 94, 160, 0.72)';
    ctx.stroke();

    // Lower wing lobe
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(10, 4, 20, 14, 12, 18);
    ctx.bezierCurveTo(4, 20, 0, 10, 0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // Cute pastel petal fairy dress
  ctx.beginPath();
  ctx.moveTo(-6, -2);
  ctx.lineTo(6, -2);
  ctx.bezierCurveTo(12, 8, 15, 18, 11, 21);
  ctx.quadraticCurveTo(5, 17, 0, 22);
  ctx.quadraticCurveTo(-5, 17, -11, 21);
  ctx.bezierCurveTo(-15, 18, -12, 8, -6, -2);
  ctx.closePath();
  const dressGrad = ctx.createLinearGradient(0, -2, 0, 22);
  dressGrad.addColorStop(0, '#FFB5DC');
  dressGrad.addColorStop(0.55, '#E29EFF');
  dressGrad.addColorStop(1, '#B388FF');
  ctx.fillStyle = dressGrad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Sweet smiling fairy head & curly golden-peach hair bun
  // Top bun
  ctx.beginPath();
  ctx.arc(0, -24, 6.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFD17A';
  ctx.fill();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Face
  ctx.beginPath();
  ctx.arc(0, -11, 10.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFE8D9';
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.stroke();

  // Cute swooping golden bangs
  ctx.beginPath();
  ctx.arc(0, -12.5, 10.4, Math.PI * 1.05, Math.PI * 1.95);
  ctx.quadraticCurveTo(3, -13, 0, -16);
  ctx.quadraticCurveTo(-4, -12.5, -10, -12.5);
  ctx.closePath();
  ctx.fillStyle = '#FFD17A';
  ctx.fill();
  ctx.stroke();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 134, 178, 0.5)';
  ctx.beginPath();
  ctx.ellipse(-5.2, -9.2, 2.3, 1.4, 0, 0, Math.PI * 2);
  ctx.ellipse(5.2, -9.2, 2.3, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyes & happy smile
  if (isWaving) {
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = OUTLINE;
    for (const ex of [-3.6, 3.6]) {
      ctx.beginPath();
      ctx.arc(ex, -10.5, 2.1, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(-3.6, -11, 1.7, 0, Math.PI * 2);
    ctx.arc(3.6, -11, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-4.1, -11.6, 0.65, 0, Math.PI * 2);
    ctx.arc(3.1, -11.6, 0.65, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, -8.5, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Waving arm + gleaming magic star wand!
  const wandSwing = isWaving ? Math.sin(t * 12) * 0.45 - 0.35 : Math.sin(t * 2.5) * 0.12;
  ctx.save();
  ctx.translate(8, 2);
  ctx.rotate(wandSwing);

  // Wand stick
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, -14);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, -14);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#FFE066';
  ctx.stroke();

  // Glowing star tip on wand
  drawFivePointStarPath(ctx, 16, -16, 6.4, 2.9, -Math.PI / 2 + t * 0.6);
  ctx.fillStyle = '#FFE566';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  const sp = 0.55 + 0.45 * Math.sin(t * 6.5);
  drawFourPointSparkle(ctx, 22, -22, 2.5 + sp * (isWaving ? 3.2 : 1.6), '#FFFFFF', t);
  if (isWaving) {
    drawFourPointSparkle(ctx, 10, -25, 2.2 + sp * 2.4, '#FFE57F', -t);
  }
  ctx.restore();

  ctx.restore();
}

// ============================================================================
// 10. Collectible Glowing Sky Star
// ============================================================================

export function drawWorldStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  scale = 1,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const bob = Math.sin(t * 3.1 + x * 0.02) * 4.0;
  const pulse = 0.94 + 0.09 * Math.sin(t * 4.4 + y * 0.02);
  const s = scale * pulse;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(Math.sin(t * 2.2 + x * 0.01) * 0.14);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Radiant golden-cream star halo
  const halo = ctx.createRadialGradient(0, 0, 3, 0, 0, 28);
  halo.addColorStop(0, 'rgba(255, 250, 194, 0.85)');
  halo.addColorStop(0.5, 'rgba(255, 222, 102, 0.34)');
  halo.addColorStop(1, 'rgba(255, 222, 102, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.fill();

  // Plump gleaming 5-point storybook star
  drawFivePointStarPath(ctx, 0, 0, 16.5, 7.8, -Math.PI / 2);
  const starGrad = ctx.createRadialGradient(-3, -4, 1.5, 0, 0, 16);
  starGrad.addColorStop(0, '#FFFDF2');
  starGrad.addColorStop(0.48, '#FFE266');
  starGrad.addColorStop(1, '#FFA600');
  ctx.fillStyle = starGrad;
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Glossy specular shine dot
  ctx.beginPath();
  ctx.ellipse(-3.5, -4.5, 2.8, 1.8, -0.45, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.fill();

  // Tiny twinkling satellite sparkle
  const tw = 0.5 + 0.5 * Math.sin(t * 5.8 + x);
  drawFourPointSparkle(ctx, 13, -12, 2.0 + tw * 2.2, '#FFFFFF', t * 0.9);

  ctx.restore();
}

// ============================================================================
// 11. Iridescent Floating Treasure Bubble
// ============================================================================

export function drawTreasureBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
): void {
  const t = Number.isFinite(time) ? time : 0;
  const r = Math.max(10, radius);
  const wobbleX = 1 + Math.sin(t * 2.9 + x * 0.03) * 0.045;
  const wobbleY = 1 - Math.sin(t * 2.9 + x * 0.03) * 0.045;
  const bob = Math.sin(t * 2.1 + x * 0.02) * 3.5;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Glowing surprise star & heart floating gently inside the bubble!
  const innerBob = Math.sin(t * 3.6 + x) * 2.2;
  ctx.save();
  ctx.translate(0, innerBob);
  const innerGlow = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 0.68);
  innerGlow.addColorStop(0, 'rgba(255, 248, 196, 0.85)');
  innerGlow.addColorStop(1, 'rgba(255, 198, 232, 0)');
  ctx.fillStyle = innerGlow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.fill();

  // Alternating golden star + pink heart treasure emblem
  drawFivePointStarPath(ctx, -r * 0.14, -r * 0.06, r * 0.36, r * 0.17, -Math.PI / 2 + Math.sin(t * 2) * 0.2);
  ctx.fillStyle = '#FFE066';
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  drawHeartPath(ctx, r * 0.22, r * 0.16, r * 0.36);
  ctx.fillStyle = '#FF7EB6';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Iridescent translucent soap-bubble shell
  ctx.save();
  ctx.scale(wobbleX, wobbleY);

  const shellGrad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.1, 0, 0, r);
  shellGrad.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
  shellGrad.addColorStop(0.55, 'rgba(216, 242, 255, 0.16)');
  shellGrad.addColorStop(0.82, 'rgba(255, 186, 234, 0.34)');
  shellGrad.addColorStop(1, 'rgba(176, 224, 255, 0.56)');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = shellGrad;
  ctx.fill();

  // Iridescent rainbow rim highlight
  const rimGrad = ctx.createLinearGradient(-r, -r, r, r);
  rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  rimGrad.addColorStop(0.35, 'rgba(255, 170, 224, 0.85)');
  rimGrad.addColorStop(0.7, 'rgba(140, 234, 255, 0.85)');
  rimGrad.addColorStop(1, 'rgba(255, 236, 150, 0.9)');
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = rimGrad;
  ctx.stroke();

  // Curved glossy soap-bubble window reflection
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.76, Math.PI * 1.12, Math.PI * 1.44);
  ctx.lineWidth = Math.max(2.4, r * 0.14);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.84)';
  ctx.stroke();

  // Tiny secondary lower-right specular dot
  ctx.beginPath();
  ctx.arc(r * 0.44, r * 0.46, Math.max(1.8, r * 0.09), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// 12. Streaking Rainbow-Gold Shooting Star
// ============================================================================

export function drawShootingStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vx: number,
  vy: number,
  alpha: number,
): void {
  const a = clamp(alpha, 0, 1);
  if (a <= 0.01) return;

  const speed = Math.hypot(vx, vy);
  const angle = speed > 0.001 ? Math.atan2(vy, vx) : 0.25;
  const tailLen = clamp(speed * 0.38, 72, 165);

  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Luminous tapered pastel-rainbow comet tail streaming behind (-x direction)
  const tailGrad = ctx.createLinearGradient(0, 0, -tailLen, 0);
  tailGrad.addColorStop(0, 'rgba(255, 252, 224, 0.95)');
  tailGrad.addColorStop(0.28, 'rgba(255, 224, 108, 0.72)');
  tailGrad.addColorStop(0.62, 'rgba(255, 152, 212, 0.42)');
  tailGrad.addColorStop(0.85, 'rgba(148, 214, 255, 0.18)');
  tailGrad.addColorStop(1, 'rgba(196, 162, 255, 0)');

  ctx.beginPath();
  ctx.moveTo(4, -5.5);
  ctx.quadraticCurveTo(-tailLen * 0.45, -2.5, -tailLen, 0);
  ctx.quadraticCurveTo(-tailLen * 0.45, 2.5, 4, 5.5);
  ctx.closePath();
  ctx.fillStyle = tailGrad;
  ctx.fill();

  // Bright central stardust core streak
  const coreGrad = ctx.createLinearGradient(0, 0, -tailLen * 0.72, 0);
  coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(-tailLen * 0.72, 0);
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = coreGrad;
  ctx.stroke();

  // Tiny trailing sparkle flecks along the tail
  const flecks: readonly [number, number, number, string][] = [
    [-tailLen * 0.25, -4, 3.4, '#FFFDF0'],
    [-tailLen * 0.48, 4.5, 2.8, '#FFE57F'],
    [-tailLen * 0.7, -3, 2.2, '#FFB5DC'],
  ];
  for (const [fx, fy, fr, fcol] of flecks) {
    drawFourPointSparkle(ctx, fx, fy, fr, fcol, 0.4);
  }

  // Radiant starlight halo around the comet head
  const headHalo = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
  headHalo.addColorStop(0, 'rgba(255, 255, 240, 0.92)');
  headHalo.addColorStop(0.45, 'rgba(255, 232, 132, 0.45)');
  headHalo.addColorStop(1, 'rgba(255, 232, 132, 0)');
  ctx.fillStyle = headHalo;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();

  // Gleaming 5-point shooting star head
  drawFivePointStarPath(ctx, 0, 0, 12.5, 5.6, -Math.PI / 2);
  ctx.fillStyle = '#FFF9C8';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.restore();
}
