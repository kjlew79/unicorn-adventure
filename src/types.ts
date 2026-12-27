/**
 * Shared TypeScript contracts, storybook customization catalogs, and graphics
 * module interfaces for Unicorn Adventure.
 *
 * Wave 2 workers (art-engine, screens, mini-games, app shell) import directly
 * from this file so all modules share identical types without collisions.
 */

// ============================================================================
// Unicorn Customization Types & Pastel Storybook Catalogs
// ============================================================================

export type BodyColorId =
  | 'pearl-white'
  | 'cotton-candy'
  | 'lavender-dream'
  | 'sky-blue'
  | 'mint-dew'
  | 'buttercream'
  | 'peach-blossom'
  | 'lilac-cloud';

export type ManeColorId =
  | 'rainbow'
  | 'berry-pink'
  | 'violet-sparkle'
  | 'mermaid-aqua'
  | 'sunshine-gold'
  | 'coral-sunset'
  | 'royal-blue'
  | 'emerald-mint';

export type ManeStyle = 'flowing' | 'curly' | 'braided' | 'starlight';

export type HornStyle = 'gold' | 'rainbow' | 'crystal' | 'star';

export type WingStyle = 'none' | 'fairy' | 'pegasus' | 'butterfly';

export type AccessoryStyle =
  | 'none'
  | 'flower-crown'
  | 'tiara'
  | 'bow'
  | 'heart-cape';

export type HatStyle =
  | 'none'
  | 'wizard'
  | 'party'
  | 'sun-hat'
  | 'cowboy'
  | 'beret'
  | 'beanie';

export interface UnicornConfig {
  bodyColor: BodyColorId;
  maneColor: ManeColorId;
  maneStyle: ManeStyle;
  hornStyle: HornStyle;
  wingStyle: WingStyle;
  accessory: AccessoryStyle;
  hat: HatStyle;
}

export interface ColorOption<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly emoji: string;
  readonly hex: string;
  readonly shadowHex: string;
  readonly highlightHex: string;
  /** CSS color or linear-gradient string for circular UI swatches. */
  readonly swatch: string;
  /** Optional multi-color stripe palette (used by 'rainbow' magic mane). */
  readonly palette?: readonly string[];
}

export interface StyleOption<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly emoji: string;
  /** Optional CSS color or gradient accent for UI chips. */
  readonly swatch?: string;
}

export const BODY_COLORS: readonly ColorOption<BodyColorId>[] = [
  {
    id: 'pearl-white',
    label: 'Pearl White',
    emoji: '🤍',
    hex: '#FFFDF9',
    shadowHex: '#E7DFF0',
    highlightHex: '#FFFFFF',
    swatch: 'linear-gradient(135deg, #FFFFFF 0%, #F4EEFA 100%)',
  },
  {
    id: 'cotton-candy',
    label: 'Cotton Candy Pink',
    emoji: '🩷',
    hex: '#FFD6E8',
    shadowHex: '#F3A8CB',
    highlightHex: '#FFF0F7',
    swatch: 'linear-gradient(135deg, #FFE4F1 0%, #FFB8DA 100%)',
  },
  {
    id: 'lavender-dream',
    label: 'Lavender Dream',
    emoji: '💜',
    hex: '#E2D1FF',
    shadowHex: '#BDA0F2',
    highlightHex: '#F4ECFF',
    swatch: 'linear-gradient(135deg, #EFE5FF 0%, #CFB5FF 100%)',
  },
  {
    id: 'sky-blue',
    label: 'Sky Blue',
    emoji: '🩵',
    hex: '#CBEBFF',
    shadowHex: '#92CCF4',
    highlightHex: '#EDF8FF',
    swatch: 'linear-gradient(135deg, #DFF3FF 0%, #A9DCFF 100%)',
  },
  {
    id: 'mint-dew',
    label: 'Mint Dew',
    emoji: '💚',
    hex: '#CFF7E5',
    shadowHex: '#92DEC0',
    highlightHex: '#EEFFF7',
    swatch: 'linear-gradient(135deg, #E2FFF2 0%, #A6ECCF 100%)',
  },
  {
    id: 'buttercream',
    label: 'Buttercream',
    emoji: '💛',
    hex: '#FFF2B8',
    shadowHex: '#EDD178',
    highlightHex: '#FFFBE3',
    swatch: 'linear-gradient(135deg, #FFF8D6 0%, #FFE48A 100%)',
  },
  {
    id: 'peach-blossom',
    label: 'Peach Blossom',
    emoji: '🧡',
    hex: '#FFDCC6',
    shadowHex: '#F2B18C',
    highlightHex: '#FFF2EA',
    swatch: 'linear-gradient(135deg, #FFEBDD 0%, #FFC29E 100%)',
  },
  {
    id: 'lilac-cloud',
    label: 'Lilac Cloud',
    emoji: '🌸',
    hex: '#F1D4FA',
    shadowHex: '#D3A2E5',
    highlightHex: '#FBF0FF',
    swatch: 'linear-gradient(135deg, #F8E6FF 0%, #E4B5F7 100%)',
  },
] as const;

export const MANE_COLORS: readonly ColorOption<ManeColorId>[] = [
  {
    id: 'rainbow',
    label: 'Rainbow Magic',
    emoji: '🌈',
    hex: '#FF6EC7',
    shadowHex: '#9B5DE5',
    highlightHex: '#FFE066',
    swatch:
      'linear-gradient(135deg, #FF6B9D 0%, #FFB703 25%, #FFE066 45%, #4AD66D 65%, #4EA8DE 82%, #9B5DE5 100%)',
    palette: ['#FF6B9D', '#FF9E64', '#FFE066', '#4AD66D', '#4EA8DE', '#9B5DE5'],
  },
  {
    id: 'berry-pink',
    label: 'Berry Pink',
    emoji: '🍓',
    hex: '#FF5FA2',
    shadowHex: '#D4377C',
    highlightHex: '#FF9EC8',
    swatch: 'linear-gradient(135deg, #FF85B8 0%, #EE3E89 100%)',
  },
  {
    id: 'violet-sparkle',
    label: 'Violet Sparkle',
    emoji: '🔮',
    hex: '#9B5DE5',
    shadowHex: '#6F35B8',
    highlightHex: '#C79BFF',
    swatch: 'linear-gradient(135deg, #B582F5 0%, #8040D1 100%)',
  },
  {
    id: 'mermaid-aqua',
    label: 'Mermaid Aqua',
    emoji: '🧜‍♀️',
    hex: '#2EC4B6',
    shadowHex: '#18968B',
    highlightHex: '#7DE8DD',
    swatch: 'linear-gradient(135deg, #5CE1D4 0%, #1CA99C 100%)',
  },
  {
    id: 'sunshine-gold',
    label: 'Sunshine Gold',
    emoji: '☀️',
    hex: '#FFB703',
    shadowHex: '#D68900',
    highlightHex: '#FFE066',
    swatch: 'linear-gradient(135deg, #FFD447 0%, #F59E0B 100%)',
  },
  {
    id: 'coral-sunset',
    label: 'Coral Sunset',
    emoji: '🌺',
    hex: '#FF7B54',
    shadowHex: '#D9532F',
    highlightHex: '#FFB096',
    swatch: 'linear-gradient(135deg, #FF9C7D 0%, #F25C36 100%)',
  },
  {
    id: 'royal-blue',
    label: 'Starlight Blue',
    emoji: '💙',
    hex: '#4EA8DE',
    shadowHex: '#2A7BB0',
    highlightHex: '#92D0F7',
    swatch: 'linear-gradient(135deg, #74C0FC 0%, #338AC4 100%)',
  },
  {
    id: 'emerald-mint',
    label: 'Fairy Mint',
    emoji: '🍀',
    hex: '#38D39F',
    shadowHex: '#1FA377',
    highlightHex: '#8AEBC9',
    swatch: 'linear-gradient(135deg, #63E6BE 0%, #20B886 100%)',
  },
] as const;

export const MANE_STYLES: readonly StyleOption<ManeStyle>[] = [
  { id: 'flowing', label: 'Flowing', emoji: '🌊' },
  { id: 'curly', label: 'Curly', emoji: '🌀' },
  { id: 'braided', label: 'Braided', emoji: '🎀' },
  { id: 'starlight', label: 'Starlight', emoji: '🌟' },
] as const;

export const HORN_STYLES: readonly StyleOption<HornStyle>[] = [
  {
    id: 'gold',
    label: 'Golden',
    emoji: '✨',
    swatch: 'linear-gradient(135deg, #FFF3B0 0%, #FFB703 100%)',
  },
  {
    id: 'rainbow',
    label: 'Rainbow',
    emoji: '🌈',
    swatch:
      'linear-gradient(135deg, #FF6B9D 0%, #FFE066 35%, #4EA8DE 70%, #9B5DE5 100%)',
  },
  {
    id: 'crystal',
    label: 'Crystal',
    emoji: '💎',
    swatch: 'linear-gradient(135deg, #E0FBFC 0%, #72EFDD 50%, #74C0FC 100%)',
  },
  {
    id: 'star',
    label: 'Star Wand',
    emoji: '⭐',
    swatch: 'linear-gradient(135deg, #FFF0A6 0%, #FF9F1C 100%)',
  },
] as const;

export const WING_STYLES: readonly StyleOption<WingStyle>[] = [
  { id: 'none', label: 'No Wings', emoji: '🚫' },
  { id: 'fairy', label: 'Fairy', emoji: '🧚' },
  { id: 'pegasus', label: 'Pegasus', emoji: '🪽' },
  { id: 'butterfly', label: 'Butterfly', emoji: '🦋' },
] as const;

export const ACCESSORIES: readonly StyleOption<AccessoryStyle>[] = [
  { id: 'none', label: 'None', emoji: '✨' },
  { id: 'flower-crown', label: 'Flowers', emoji: '🌸' },
  { id: 'tiara', label: 'Tiara', emoji: '👑' },
  { id: 'bow', label: 'Bow', emoji: '🎀' },
  { id: 'heart-cape', label: 'Heart Cape', emoji: '💖' },
] as const;

export const HAT_STYLES: readonly StyleOption<HatStyle>[] = [
  {
    id: 'none',
    label: 'No Hat',
    emoji: '🚫',
    swatch: 'linear-gradient(135deg, #FBF6FF 0%, #EADCF6 100%)',
  },
  {
    id: 'wizard',
    label: 'Magic Hat',
    emoji: '🧙',
    swatch: 'linear-gradient(135deg, #C79BFF 0%, #7C4CE0 100%)',
  },
  {
    id: 'party',
    label: 'Party Hat',
    emoji: '🥳',
    swatch: 'linear-gradient(135deg, #FF99C8 0%, #FFE066 52%, #74D4FF 100%)',
  },
  {
    id: 'sun-hat',
    label: 'Sun Hat',
    emoji: '👒',
    swatch: 'linear-gradient(135deg, #FFF5CC 0%, #F4CE84 100%)',
  },
  {
    id: 'cowboy',
    label: 'Cowboy',
    emoji: '🤠',
    swatch: 'linear-gradient(135deg, #FFCCA3 0%, #D98952 100%)',
  },
  {
    id: 'beret',
    label: 'Berry Beret',
    emoji: '🍓',
    swatch: 'linear-gradient(135deg, #FFA3C8 0%, #E84E8A 100%)',
  },
  {
    id: 'beanie',
    label: 'Cozy Beanie',
    emoji: '🧶',
    swatch: 'linear-gradient(135deg, #B5E8FF 0%, #FFB8DC 55%, #FFF0A8 100%)',
  },
] as const;

export const DEFAULT_UNICORN_CONFIG: Readonly<UnicornConfig> = Object.freeze({
  bodyColor: 'pearl-white',
  maneColor: 'rainbow',
  maneStyle: 'flowing',
  hornStyle: 'gold',
  wingStyle: 'fairy',
  accessory: 'flower-crown',
  hat: 'none',
});

export function getBodyColorOption(id: BodyColorId): ColorOption<BodyColorId> {
  return BODY_COLORS.find((c) => c.id === id) ?? BODY_COLORS[0];
}

export function getManeColorOption(id: ManeColorId): ColorOption<ManeColorId> {
  return MANE_COLORS.find((c) => c.id === id) ?? MANE_COLORS[0];
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const index = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[index];
}

export function createRandomUnicornConfig(
  rng: () => number = Math.random,
): UnicornConfig {
  return {
    bodyColor: pickRandom(BODY_COLORS, rng).id,
    maneColor: pickRandom(MANE_COLORS, rng).id,
    maneStyle: pickRandom(MANE_STYLES, rng).id,
    hornStyle: pickRandom(HORN_STYLES, rng).id,
    wingStyle: pickRandom(WING_STYLES, rng).id,
    accessory: pickRandom(ACCESSORIES, rng).id,
    hat: pickRandom(HAT_STYLES, rng).id,
  };
}

// ============================================================================
// Challenges, Navigation, Progress & Audio Settings
// ============================================================================

export type ChallengeId =
  | 'carrot-meadow'
  | 'rainbow-course'
  | 'starlight-hop'
  | 'sky-hoops'
  | 'rainbow-ballet';

export const CHALLENGE_IDS: readonly ChallengeId[] = [
  'carrot-meadow',
  'rainbow-course',
  'starlight-hop',
  'sky-hoops',
  'rainbow-ballet',
] as const;

export type ScreenId = 'customizer' | 'map' | 'open-world' | ChallengeId;

export interface ChallengeMeta {
  readonly id: ChallengeId;
  readonly title: string;
  readonly shortVoiceIntro: string;
  readonly stickerEmoji: string;
  readonly badgeName: string;
  readonly themeColor: string;
  readonly accentColor: string;
  readonly targetCount: number;
}

export const CHALLENGES: readonly ChallengeMeta[] = [
  {
    id: 'carrot-meadow',
    title: 'Carrot Meadow',
    shortVoiceIntro: 'Tap the yummy carrots to help your unicorn munch them all!',
    stickerEmoji: '🥕',
    badgeName: 'Meadow Muncher',
    themeColor: '#7BD88F',
    accentColor: '#FF8C42',
    targetCount: 8,
  },
  {
    id: 'rainbow-course',
    title: 'Rainbow Course',
    shortVoiceIntro: 'Tap to jump over puddles and collect sparkling rainbow stars!',
    stickerEmoji: '🌈',
    badgeName: 'Rainbow Runner',
    themeColor: '#7CC6FE',
    accentColor: '#FF6EC7',
    targetCount: 12,
  },
  {
    id: 'starlight-hop',
    title: 'Starlight Hop',
    shortVoiceIntro: 'Hop from cloud to cloud and catch the glowing magic stars!',
    stickerEmoji: '⭐',
    badgeName: 'Starlight Jumper',
    themeColor: '#B388FF',
    accentColor: '#FFD166',
    targetCount: 10,
  },
  {
    id: 'sky-hoops',
    title: 'Sky Hoops',
    shortVoiceIntro: 'Drag your unicorn to fly through the hoops and reach the rainbow!',
    stickerEmoji: '🦋',
    badgeName: 'Sky Flyer',
    themeColor: '#FF85C0',
    accentColor: '#FFB36B',
    targetCount: 10,
  },
  {
    id: 'rainbow-ballet',
    title: 'Rainbow Ballet',
    shortVoiceIntro: 'Tap the glowing ballet buttons on the beat to build a rainbow!',
    stickerEmoji: '🩰',
    badgeName: 'Ballet Star',
    themeColor: '#F48FB1',
    accentColor: '#CE93D8',
    targetCount: 12,
  },
] as const;

export function getChallengeMeta(id: ChallengeId): ChallengeMeta {
  return CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[0];
}

export interface GameProgress {
  completedCounts: Record<ChallengeId, number>;
  earnedStickers: ChallengeId[];
  totalStars: number;
  hasCustomized: boolean;
}

export function createDefaultGameProgress(): GameProgress {
  return {
    completedCounts: {
      'carrot-meadow': 0,
      'rainbow-course': 0,
      'starlight-hop': 0,
      'sky-hoops': 0,
      'rainbow-ballet': 0,
    },
    earnedStickers: [],
    totalStars: 0,
    hasCustomized: false,
  };
}

// ============================================================================
// Open World Exploration & Royal Progression (Princess -> Queen Unicorn)
// ============================================================================

export type RoyalRank = 'unicorn' | 'princess' | 'queen';

export const ROYAL_THRESHOLDS = {
  princess: 15,
  queen: 35,
} as const;

export type ExploreItemKind = 'carrot' | 'star' | 'surprise';

export interface ExploreProgress {
  carrotsEaten: number;
  starsCollected: number;
  surprisesFound: number;
  royalRank: RoyalRank;
}

export interface ExploreRecordResult {
  progress: ExploreProgress;
  totalCollected: number;
  promotedTo: 'princess' | 'queen' | null;
}

const ROYAL_RANK_ORDER: Record<RoyalRank, number> = {
  unicorn: 0,
  princess: 1,
  queen: 2,
};

export function createDefaultExploreProgress(): ExploreProgress {
  return {
    carrotsEaten: 0,
    starsCollected: 0,
    surprisesFound: 0,
    royalRank: 'unicorn',
  };
}

export function getExploreTotal(progress: ExploreProgress): number {
  return progress.carrotsEaten + progress.starsCollected + progress.surprisesFound;
}

export function computeRoyalRank(
  total: number,
  currentRank: RoyalRank = 'unicorn',
): RoyalRank {
  const fromTotal: RoyalRank =
    total >= ROYAL_THRESHOLDS.queen
      ? 'queen'
      : total >= ROYAL_THRESHOLDS.princess
        ? 'princess'
        : 'unicorn';

  return ROYAL_RANK_ORDER[currentRank] > ROYAL_RANK_ORDER[fromTotal]
    ? currentRank
    : fromTotal;
}

export interface AudioSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  voiceEnabled: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: Readonly<AudioSettings> = Object.freeze({
  sfxEnabled: true,
  musicEnabled: true,
  voiceEnabled: true,
});

// ============================================================================
// Animation, Celebration, Sound & App Shell Contracts
// ============================================================================

export type UnicornAnim = 'idle' | 'trot' | 'jump' | 'happy' | 'munch' | 'boing';

export interface UnicornPose {
  x: number;
  y: number;
  scale: number;
  facing: 1 | -1;
  anim: UnicornAnim;
  time: number;
  tilt?: number;
  bounceOffset?: number;
}

export interface CelebrationOptions {
  challengeId: ChallengeId;
  title: string;
  voiceLine: string;
  starsEarned: number;
  stickerEmoji: string;
  onReplay: () => void;
  onMap: () => void;
}

export interface SoundEngine {
  unlock(): void;
  playTap(): void;
  playSparkle(): void;
  playCrunch(): void;
  playJump(): void;
  playBoing(): void;
  playStar(): void;
  playFanfare(): void;
  playGiggle(): void;
  speak(text: string): void;
  getSettings(): AudioSettings;
  updateSettings(partial: Partial<AudioSettings>): void;
  startMusic(): void;
  stopMusic(): void;
}

export interface AppContext {
  getUnicorn(): UnicornConfig;
  setUnicorn(cfg: UnicornConfig): void;
  getProgress(): GameProgress;
  recordChallengeComplete(id: ChallengeId, stars?: number): void;
  getExploreProgress(): ExploreProgress;
  recordExploreItem(kind: ExploreItemKind, amount?: number): ExploreRecordResult;
  sound: SoundEngine;
  navigate(screen: ScreenId): void;
  showCelebration(opts: CelebrationOptions): void;
}

export interface ScreenController {
  mount(container: HTMLElement): void;
  unmount(): void;
}

// ============================================================================
// Graphics Contracts (implemented in src/graphics/ by art-engine worker)
// ============================================================================

/**
 * Contract for `src/graphics/unicornRenderer.ts`:
 *   export function drawUnicorn(
 *     ctx: CanvasRenderingContext2D,
 *     config: UnicornConfig,
 *     pose: UnicornPose,
 *   ): void
 */
export type DrawUnicornFn = (
  ctx: CanvasRenderingContext2D,
  config: UnicornConfig,
  pose: UnicornPose,
) => void;

/**
 * Contract for `src/graphics/particles.ts`:
 *   export class ParticleSystem implements ParticleSystemContract { ... }
 */
export interface ParticleSystemContract {
  emitSparkles(x: number, y: number, count?: number, color?: string): void;
  emitConfetti(x: number, y: number, count?: number): void;
  emitHearts(x: number, y: number, count?: number): void;
  emitCrunch(x: number, y: number, count?: number, color?: string): void;
  emitCloudPuff(x: number, y: number, count?: number): void;
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  clear(): void;
}

export type SkyTheme = 'meadow' | 'rainbow' | 'starlight' | 'sunrise';

/**
 * Storybook sky & background helper contracts exported from `src/graphics/particles.ts`:
 *   - drawStorybookSky(ctx, width, height, theme?, time?)
 *   - drawFluffyCloud(ctx, x, y, scale?, opacity?)
 *   - drawRainbowArc(ctx, cx, cy, radius, thickness?, opacity?)
 *   - drawRollingHills(ctx, width, height, baseY, colors?, scrollOffset?)
 */
export type DrawStorybookSkyFn = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme?: SkyTheme,
  time?: number,
) => void;

export type DrawFluffyCloudFn = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale?: number,
  opacity?: number,
) => void;

export type DrawRainbowArcFn = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  thickness?: number,
  opacity?: number,
) => void;

export type DrawRollingHillsFn = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  baseY: number,
  colors?: readonly string[],
  scrollOffset?: number,
) => void;
