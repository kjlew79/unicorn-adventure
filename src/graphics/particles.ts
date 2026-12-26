/**
 * Storybook Particle System & Scenery Drawing Helpers for Unicorn Adventure.
 *
 * Keeps particle counts capped (<= 250) for smooth 60fps mobile Safari
 * performance on iPhone & iPad, and provides lush pastel storybook skies,
 * fluffy clouds, rainbow arcs, and parallax rolling hills.
 */

import type {
  DrawFluffyCloudFn,
  DrawRainbowArcFn,
  DrawRollingHillsFn,
  DrawStorybookSkyFn,
  ParticleSystemContract,
  SkyTheme,
} from '../types';

// ============================================================================
// Particle System
// ============================================================================

type ParticleKind = 'sparkle' | 'confetti' | 'heart' | 'crunch' | 'cloud';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  rotation: number;
  vRot: number;
  tumblePhase: number;
  tumbleSpeed: number;
  swayAmp: number;
  swayPhase: number;
  age: number;
  life: number;
  color: string;
  secondaryColor: string;
}

const MAX_PARTICLES = 250;

const SPARKLE_PALETTE = [
  '#FFF5B8',
  '#FFE066',
  '#FF9EC8',
  '#C79BFF',
  '#90E0EF',
  '#FFFFFF',
] as const;

const CONFETTI_PALETTE = [
  '#FF6B9D',
  '#FFB703',
  '#FFE066',
  '#6BCB77',
  '#4EA8DE',
  '#B388FF',
  '#FF9E64',
] as const;

const HEART_PALETTE = [
  '#FF6B9D',
  '#FF8FC2',
  '#FFA6C9',
  '#C79BFF',
  '#FFB5A7',
] as const;

const CRUNCH_PALETTE = [
  '#FF8C42',
  '#FFA94D',
  '#FF7033',
  '#FFD166',
  '#6BCB77',
  '#8CE99A',
] as const;

const RAINBOW_ARC_COLORS = [
  '#FF7AA2',
  '#FFA96E',
  '#FFE270',
  '#7AE582',
  '#74C7FF',
  '#B78BFF',
] as const;

const DEFAULT_HILL_COLORS = ['#B7F0AC', '#8EE388', '#68CF73'] as const;

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  radius: number,
): void {
  const inner = radius * 0.28;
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
}

function drawHeartShape(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.beginPath();
  ctx.moveTo(0, size * 0.38);
  ctx.bezierCurveTo(
    -size * 0.72,
    -size * 0.14,
    -size * 0.72,
    -size * 0.88,
    0,
    -size * 0.3,
  );
  ctx.bezierCurveTo(
    size * 0.72,
    -size * 0.88,
    size * 0.72,
    -size * 0.14,
    0,
    size * 0.38,
  );
  ctx.closePath();
}

export class ParticleSystem implements ParticleSystemContract {
  private particles: Particle[] = [];

  private pushParticle(p: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) {
      // Evict oldest particle so new bursts always feel snappy and responsive
      this.particles.shift();
    }
    this.particles.push(p);
  }

  emitSparkles(x: number, y: number, count = 12, color?: string): void {
    const n = Math.min(Math.max(1, Math.round(count)), 60);
    for (let i = 0; i < n; i++) {
      const angle = randRange(0, Math.PI * 2);
      const speed = randRange(24, 115);
      const chosenColor =
        color && i % 3 !== 0 ? color : pick(SPARKLE_PALETTE);
      this.pushParticle({
        kind: 'sparkle',
        x: x + randRange(-8, 8),
        y: y + randRange(-8, 8),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randRange(12, 42),
        gravity: 22,
        drag: 0.94,
        size: randRange(4.5, 10.5),
        rotation: randRange(0, Math.PI),
        vRot: randRange(-2.6, 2.6),
        tumblePhase: randRange(0, Math.PI * 2),
        tumbleSpeed: randRange(5, 9),
        swayAmp: 0,
        swayPhase: 0,
        age: 0,
        life: randRange(0.55, 1.05),
        color: chosenColor,
        secondaryColor: '#FFFFFF',
      });
    }
  }

  emitConfetti(x: number, y: number, count = 28): void {
    const n = Math.min(Math.max(1, Math.round(count)), 80);
    for (let i = 0; i < n; i++) {
      const angle = randRange(-Math.PI * 0.92, -Math.PI * 0.08);
      const speed = randRange(95, 250);
      const c1 = pick(CONFETTI_PALETTE);
      const c2 = pick(CONFETTI_PALETTE);
      this.pushParticle({
        kind: 'confetti',
        x: x + randRange(-14, 14),
        y: y + randRange(-10, 10),
        vx: Math.cos(angle) * speed + randRange(-35, 35),
        vy: Math.sin(angle) * speed - randRange(10, 50),
        gravity: 210,
        drag: 0.97,
        size: randRange(5.5, 10.5),
        rotation: randRange(0, Math.PI * 2),
        vRot: randRange(-6.5, 6.5),
        tumblePhase: randRange(0, Math.PI * 2),
        tumbleSpeed: randRange(6, 12),
        swayAmp: randRange(18, 42),
        swayPhase: randRange(0, Math.PI * 2),
        age: 0,
        life: randRange(1.2, 2.2),
        color: c1,
        secondaryColor: c2,
      });
    }
  }

  emitHearts(x: number, y: number, count = 8): void {
    const n = Math.min(Math.max(1, Math.round(count)), 40);
    for (let i = 0; i < n; i++) {
      this.pushParticle({
        kind: 'heart',
        x: x + randRange(-16, 16),
        y: y + randRange(-10, 10),
        vx: randRange(-28, 28),
        vy: -randRange(45, 95),
        gravity: -14, // Gentle buoyant float upward
        drag: 0.97,
        size: randRange(8, 15),
        rotation: randRange(-0.25, 0.25),
        vRot: randRange(-0.6, 0.6),
        tumblePhase: 0,
        tumbleSpeed: 0,
        swayAmp: randRange(16, 36),
        swayPhase: randRange(0, Math.PI * 2),
        age: 0,
        life: randRange(0.9, 1.55),
        color: pick(HEART_PALETTE),
        secondaryColor: '#FFF0F6',
      });
    }
  }

  emitCrunch(x: number, y: number, count = 12, color?: string): void {
    const n = Math.min(Math.max(1, Math.round(count)), 45);
    for (let i = 0; i < n; i++) {
      const angle = randRange(-Math.PI * 0.95, -Math.PI * 0.05);
      const speed = randRange(55, 165);
      const chosen =
        color && i % 4 !== 0 ? color : pick(CRUNCH_PALETTE);
      this.pushParticle({
        kind: 'crunch',
        x: x + randRange(-6, 6),
        y: y + randRange(-6, 6),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randRange(15, 45),
        gravity: 340,
        drag: 0.96,
        size: randRange(3.8, 7.8),
        rotation: randRange(0, Math.PI * 2),
        vRot: randRange(-9, 9),
        tumblePhase: 0,
        tumbleSpeed: 0,
        swayAmp: 0,
        swayPhase: 0,
        age: 0,
        life: randRange(0.45, 0.85),
        color: chosen,
        secondaryColor: '#FFE5B4',
      });
    }
  }

  emitCloudPuff(x: number, y: number, count = 7): void {
    const n = Math.min(Math.max(1, Math.round(count)), 30);
    for (let i = 0; i < n; i++) {
      const angle = randRange(0, Math.PI * 2);
      const speed = randRange(14, 58);
      this.pushParticle({
        kind: 'cloud',
        x: x + randRange(-14, 14),
        y: y + randRange(-6, 8),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.55 - randRange(6, 22),
        gravity: -8,
        drag: 0.93,
        size: randRange(9, 17),
        rotation: randRange(0, Math.PI * 2),
        vRot: randRange(-0.4, 0.4),
        tumblePhase: 0,
        tumbleSpeed: 0,
        swayAmp: 0,
        swayPhase: 0,
        age: 0,
        life: randRange(0.55, 1.05),
        color: '#FFFFFF',
        secondaryColor: '#EAE6F8',
      });
    }
  }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // Clamp large frame jumps (e.g., returning from background tab)
    const step = Math.min(dt, 0.1);
    const frameDragFactor = step * 60;

    let writeIdx = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.age += step;
      if (p.age >= p.life) continue;

      const damping = Math.pow(p.drag, frameDragFactor);
      p.vx *= damping;
      p.vy = p.vy * damping + p.gravity * step;

      p.x += p.vx * step;
      if (p.swayAmp > 0) {
        p.x += Math.sin(p.age * 4.5 + p.swayPhase) * p.swayAmp * step;
      }
      p.y += p.vy * step;
      p.rotation += p.vRot * step;
      p.tumblePhase += p.tumbleSpeed * step;

      this.particles[writeIdx++] = p;
    }
    this.particles.length = writeIdx;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length === 0) return;

    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const t = p.age / p.life; // 0 -> 1
      const fadeIn = Math.min(1, t * 7);
      const fadeOut = 1 - t * t;
      const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
      if (alpha <= 0.01) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      switch (p.kind) {
        case 'sparkle': {
          const twinkle = 0.72 + 0.35 * Math.sin(p.tumblePhase);
          const r = p.size * twinkle * (0.4 + 0.6 * fadeIn);
          // Soft pastel halo
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = alpha * 0.25;
          ctx.fill();

          // Crisp 4-point sparkle star
          ctx.globalAlpha = alpha;
          drawFourPointStar(ctx, r);
          ctx.fillStyle = p.color;
          ctx.fill();

          // Bright white center dot
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = p.secondaryColor;
          ctx.fill();
          break;
        }

        case 'confetti': {
          const flip = Math.cos(p.tumblePhase);
          ctx.scale(1, Math.abs(flip) * 0.85 + 0.15);
          ctx.fillStyle = flip >= 0 ? p.color : p.secondaryColor;
          // Rounded pastel confetti ribbon (universal path, no roundRect dependency)
          const hw = p.size * 0.58;
          const hh = p.size * 0.28;
          const r = hh * 0.75;
          ctx.beginPath();
          ctx.moveTo(-hw + r, -hh);
          ctx.lineTo(hw - r, -hh);
          ctx.quadraticCurveTo(hw, -hh, hw, -hh + r);
          ctx.lineTo(hw, hh - r);
          ctx.quadraticCurveTo(hw, hh, hw - r, hh);
          ctx.lineTo(-hw + r, hh);
          ctx.quadraticCurveTo(-hw, hh, -hw, hh - r);
          ctx.lineTo(-hw, -hh + r);
          ctx.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
          ctx.closePath();
          ctx.fill();
          break;
        }

        case 'heart': {
          const pop = 0.5 + 0.5 * Math.min(1, t * 5);
          const s = p.size * pop;
          drawHeartShape(ctx, s);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = 'rgba(90, 61, 102, 0.45)';
          ctx.stroke();

          // Tiny glossy shine dot on left heart lobe
          ctx.beginPath();
          ctx.arc(-s * 0.22, -s * 0.22, s * 0.13, 0, Math.PI * 2);
          ctx.fillStyle = p.secondaryColor;
          ctx.fill();
          break;
        }

        case 'crunch': {
          const s = p.size * (1 - t * 0.35);
          ctx.beginPath();
          ctx.moveTo(-s, -s * 0.4);
          ctx.lineTo(s * 0.4, -s * 0.9);
          ctx.lineTo(s, s * 0.5);
          ctx.lineTo(-s * 0.5, s * 0.85);
          ctx.closePath();
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = 'rgba(90, 61, 102, 0.45)';
          ctx.stroke();
          break;
        }

        case 'cloud': {
          const expand = 0.65 + t * 0.7;
          const r = p.size * expand;
          ctx.globalAlpha = alpha * 0.75;
          // Soft lavender underside puff
          ctx.beginPath();
          ctx.arc(0, r * 0.16, r * 0.72, 0, Math.PI * 2);
          ctx.fillStyle = p.secondaryColor;
          ctx.fill();
          // Fluffy white cloud cluster
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
          ctx.arc(-r * 0.48, r * 0.12, r * 0.52, 0, Math.PI * 2);
          ctx.arc(r * 0.48, r * 0.12, r * 0.5, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          break;
        }
      }

      ctx.restore();
    }
    ctx.restore();
  }

  clear(): void {
    this.particles.length = 0;
  }
}

// ============================================================================
// Storybook Scenery Helpers
// ============================================================================

/** Deterministic pseudo-random in [0, 1) so starfields never jitter. */
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export const drawStorybookSky: DrawStorybookSkyFn = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: SkyTheme = 'meadow',
  time = 0,
): void => {
  const t = Number.isFinite(time) ? time : 0;

  ctx.save();

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (theme === 'meadow') {
    grad.addColorStop(0, '#9AD9FF');
    grad.addColorStop(0.52, '#D5F1FF');
    grad.addColorStop(1, '#FFF7DF');
  } else if (theme === 'rainbow') {
    grad.addColorStop(0, '#B9E2FF');
    grad.addColorStop(0.35, '#ECD6FF');
    grad.addColorStop(0.7, '#FFE2EF');
    grad.addColorStop(1, '#FFF6D4');
  } else if (theme === 'starlight') {
    grad.addColorStop(0, '#282258');
    grad.addColorStop(0.45, '#4A3A8A');
    grad.addColorStop(0.78, '#7A5EB8');
    grad.addColorStop(1, '#C59CE8');
  } else {
    // 'sunrise'
    grad.addColorStop(0, '#B6C7FF');
    grad.addColorStop(0.38, '#F8C6DC');
    grad.addColorStop(0.72, '#FFDAB8');
    grad.addColorStop(1, '#FFF4C7');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (theme === 'starlight') {
    // Soft glowing storybook crescent moon
    const moonX = width * 0.82;
    const moonY = height * 0.17;
    const moonR = Math.min(width, height) * 0.055;

    const moonHalo = ctx.createRadialGradient(
      moonX,
      moonY,
      moonR * 0.4,
      moonX,
      moonY,
      moonR * 3.0,
    );
    moonHalo.addColorStop(0, 'rgba(255, 245, 195, 0.36)');
    moonHalo.addColorStop(1, 'rgba(255, 245, 195, 0)');
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 3.0, 0, Math.PI * 2);
    ctx.fill();

    // True geometric storybook crescent moon (no background-color cutout)
    ctx.save();
    ctx.translate(moonX, moonY);
    ctx.rotate(-0.32);
    const tipAngle = Math.PI * 0.42;
    const tipX = Math.cos(tipAngle) * moonR;
    const tipY = Math.sin(tipAngle) * moonR;
    ctx.beginPath();
    ctx.arc(0, 0, moonR, -tipAngle, tipAngle, true);
    ctx.bezierCurveTo(
      -moonR * 0.42,
      moonR * 0.52,
      -moonR * 0.42,
      -moonR * 0.52,
      tipX,
      -tipY,
    );
    ctx.closePath();
    ctx.fillStyle = '#FFF7C8';
    ctx.fill();
    ctx.restore();

    // Softly twinkling storybook starfield
    const starCount = 46;
    for (let i = 0; i < starCount; i++) {
      const sx = hash01(i * 3.1 + 1) * width;
      const sy = hash01(i * 7.3 + 2) * height * 0.72;
      const baseR = 1.4 + hash01(i * 5.7 + 3) * 3.2;
      const speed = 1.6 + hash01(i * 2.9 + 4) * 2.8;
      const phase = hash01(i * 9.1 + 5) * Math.PI * 2;
      const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * speed + phase));

      ctx.save();
      ctx.translate(sx, sy);
      ctx.globalAlpha = twinkle;
      if (i % 3 === 0) {
        // 4-point twinkling star
        drawFourPointStar(ctx, baseR * (1.25 + twinkle * 0.45));
        ctx.fillStyle = i % 6 === 0 ? '#FFE88A' : '#FFFFFF';
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, baseR * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#FFF7D6' : '#DCE8FF';
        ctx.fill();
      }
      ctx.restore();
    }
  } else {
    // Warm soft sun glow for meadow / rainbow / sunrise
    const sunX = theme === 'sunrise' ? width * 0.5 : width * 0.84;
    const sunY = theme === 'sunrise' ? height * 0.66 : height * 0.16;
    const sunR = Math.min(width, height) * (theme === 'sunrise' ? 0.12 : 0.07);

    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 3.4);
    halo.addColorStop(0, 'rgba(255, 248, 200, 0.72)');
    halo.addColorStop(0.45, 'rgba(255, 242, 185, 0.25)');
    halo.addColorStop(1, 'rgba(255, 242, 185, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.4, 0, Math.PI * 2);
    ctx.fill();

    // Soft cream sun disc
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 251, 224, 0.88)';
    ctx.fill();

    // Gentle floating daylight magic sparkles in rainbow theme
    if (theme === 'rainbow') {
      for (let i = 0; i < 16; i++) {
        const sx = hash01(i * 4.3 + 11) * width;
        const sy = hash01(i * 6.7 + 13) * height * 0.62;
        const phase = hash01(i * 8.1 + 17) * Math.PI * 2;
        const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.5 + phase));
        ctx.save();
        ctx.translate(sx, sy + Math.sin(t * 1.2 + phase) * 4);
        ctx.globalAlpha = pulse;
        drawFourPointStar(ctx, 3.2 + hash01(i * 2.3) * 3.0);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.restore();
      }
    }
  }

  ctx.restore();
};

export const drawFluffyCloud: DrawFluffyCloudFn = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  opacity = 1,
): void => {
  if (opacity <= 0.01 || scale <= 0.01) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = opacity;

  const traceCloud = (offsetY: number): void => {
    ctx.beginPath();
    ctx.moveTo(-42, 14 + offsetY);
    ctx.bezierCurveTo(-54, 14 + offsetY, -54, -4 + offsetY, -38, -6 + offsetY);
    ctx.bezierCurveTo(-36, -24 + offsetY, -14, -28 + offsetY, -4, -18 + offsetY);
    ctx.bezierCurveTo(6, -34 + offsetY, 32, -30 + offsetY, 34, -10 + offsetY);
    ctx.bezierCurveTo(52, -8 + offsetY, 54, 14 + offsetY, 38, 14 + offsetY);
    ctx.closePath();
  };

  // Soft lavender-blue cloud shadow base
  traceCloud(4);
  ctx.fillStyle = 'rgba(202, 210, 240, 0.55)';
  ctx.fill();

  // Main creamy storybook cloud
  traceCloud(0);
  const cloudGrad = ctx.createLinearGradient(0, -30, 0, 16);
  cloudGrad.addColorStop(0, '#FFFFFF');
  cloudGrad.addColorStop(0.75, '#FAF8FF');
  cloudGrad.addColorStop(1, '#E8ECF9');
  ctx.fillStyle = cloudGrad;
  ctx.fill();

  // Gentle pastel storybook contour
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(155, 142, 194, 0.28)';
  ctx.stroke();

  // Soft top puff highlights
  ctx.beginPath();
  ctx.arc(-18, -11, 10, Math.PI * 1.1, Math.PI * 1.85);
  ctx.arc(16, -15, 11, Math.PI * 1.1, Math.PI * 1.85);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.stroke();

  ctx.restore();
};

export const drawRainbowArc: DrawRainbowArcFn = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  thickness = 42,
  opacity = 0.72,
): void => {
  if (radius <= 0 || thickness <= 0 || opacity <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.lineCap = 'butt';

  const bandCount = RAINBOW_ARC_COLORS.length;
  const bandW = thickness / bandCount;

  // Soft outer dreamy glow behind rainbow
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2);
  ctx.lineWidth = thickness + 12;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.stroke();

  // Draw concentric pastel bands from outermost (pink) to innermost (violet)
  const outerStart = radius + thickness * 0.5 - bandW * 0.5;
  for (let i = 0; i < bandCount; i++) {
    const bandRadius = outerStart - i * bandW;
    if (bandRadius <= 1) continue;
    ctx.beginPath();
    ctx.arc(cx, cy, bandRadius, Math.PI, Math.PI * 2);
    ctx.lineWidth = bandW + 0.8; // Tiny overlap eliminates subpixel hairlines
    ctx.strokeStyle = RAINBOW_ARC_COLORS[i];
    ctx.stroke();
  }

  ctx.restore();
};

export const drawRollingHills: DrawRollingHillsFn = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  baseY: number,
  colors: readonly string[] = DEFAULT_HILL_COLORS,
  scrollOffset = 0,
): void => {
  const palette = colors.length > 0 ? colors : DEFAULT_HILL_COLORS;
  const layerCount = palette.length;

  ctx.save();

  const stepX = Math.max(12, Math.min(28, Math.floor(width / 24)));

  for (let layer = 0; layer < layerCount; layer++) {
    const depthFrac = layerCount === 1 ? 1 : layer / (layerCount - 1);
    const parallax = 0.25 + depthFrac * 0.75;
    const layerY = baseY - (layerCount - 1 - layer) * 26;
    const amp1 = 18 + (1 - depthFrac) * 14;
    const amp2 = 9 + depthFrac * 6;
    const freq1 = 0.0045 + layer * 0.0014;
    const freq2 = 0.0095 + layer * 0.0022;
    const phase = scrollOffset * parallax;

    const evalY = (x: number): number =>
      layerY +
      Math.sin((x + phase) * freq1 + layer * 1.9) * amp1 +
      Math.cos((x + phase) * freq2 + layer * 3.1) * amp2;

    ctx.beginPath();
    ctx.moveTo(0, height + 4);
    ctx.lineTo(0, evalY(0));

    for (let x = stepX; x < width; x += stepX) {
      ctx.lineTo(x, evalY(x));
    }
    ctx.lineTo(width, evalY(width));
    ctx.lineTo(width, height + 4);
    ctx.closePath();

    ctx.fillStyle = palette[layer];
    ctx.fill();

    // Soft sunlit highlight rim along the ridge of each hill
    ctx.beginPath();
    ctx.moveTo(0, evalY(0));
    for (let x = stepX; x < width; x += stepX) {
      ctx.lineTo(x, evalY(x));
    }
    ctx.lineTo(width, evalY(width));
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 240, 0.34)';
    ctx.stroke();

    // Subtle pastel wildflower dots on the closest foreground hill
    if (layer === layerCount - 1) {
      const spacing = 74;
      const startIndex = Math.floor((phase - spacing) / spacing);
      const endIndex = Math.ceil((phase + width + spacing) / spacing);
      const flowerColors = ['#FFF3B0', '#FFB3D9', '#FFFFFF', '#D7B9FF'] as const;

      for (let idx = startIndex; idx <= endIndex; idx++) {
        const worldX = idx * spacing + hash01(idx * 11.3) * 32;
        const screenX = worldX - phase;
        if (screenX < -10 || screenX > width + 10) continue;
        const ridgeY = evalY(screenX);
        const dotY = ridgeY + 12 + hash01(idx * 5.9 + 2) * Math.max(12, height - ridgeY - 22);
        if (dotY >= height - 6) continue;

        const r = 2.2 + hash01(idx * 3.7) * 1.6;
        ctx.beginPath();
        ctx.arc(screenX, dotY, r, 0, Math.PI * 2);
        ctx.fillStyle = flowerColors[Math.abs(idx) % flowerColors.length];
        ctx.globalAlpha = 0.72;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  ctx.restore();
};
