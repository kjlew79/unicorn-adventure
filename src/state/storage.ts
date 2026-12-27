import {
  ACCESSORIES,
  BODY_COLORS,
  CHALLENGE_IDS,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_UNICORN_CONFIG,
  HAT_STYLES,
  HORN_STYLES,
  MANE_COLORS,
  MANE_STYLES,
  WING_STYLES,
  computeRoyalRank,
  createDefaultExploreProgress,
  createDefaultGameProgress,
  getExploreTotal,
  type AccessoryStyle,
  type AudioSettings,
  type BodyColorId,
  type ChallengeId,
  type ExploreItemKind,
  type ExploreProgress,
  type ExploreRecordResult,
  type GameProgress,
  type HatStyle,
  type HornStyle,
  type ManeColorId,
  type ManeStyle,
  type RoyalRank,
  type UnicornConfig,
  type WingStyle,
} from '../types';

export const STORAGE_KEYS = {
  unicorn: 'unicorn-adventure:unicorn:v1',
  progress: 'unicorn-adventure:progress:v1',
  audio: 'unicorn-adventure:audio:v1',
  explore: 'unicorn-adventure:explore:v1',
} as const;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const VALID_BODY_COLORS = new Set<string>(BODY_COLORS.map((c) => c.id));
const VALID_MANE_COLORS = new Set<string>(MANE_COLORS.map((c) => c.id));
const VALID_MANE_STYLES = new Set<string>(MANE_STYLES.map((s) => s.id));
const VALID_HORN_STYLES = new Set<string>(HORN_STYLES.map((s) => s.id));
const VALID_WING_STYLES = new Set<string>(WING_STYLES.map((s) => s.id));
const VALID_ACCESSORIES = new Set<string>(ACCESSORIES.map((a) => a.id));
const VALID_HATS = new Set<string>(HAT_STYLES.map((h) => h.id));
const VALID_CHALLENGE_IDS = new Set<string>(CHALLENGE_IDS);
const VALID_ROYAL_RANKS = new Set<string>(['unicorn', 'princess', 'queen']);

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    // Accessing localStorage can throw SecurityError in restricted Safari modes.
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function safeReadJson(key: string, storage?: StorageLike | null): unknown {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function safeWriteJson(
  key: string,
  value: unknown,
  storage?: StorageLike | null,
): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore QuotaExceededError / SecurityError so gameplay never crashes.
  }
}

function safeRemove(key: string, storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.removeItem(key);
  } catch {
    // Ignore storage errors safely.
  }
}

export function sanitizeUnicornConfig(raw: unknown): UnicornConfig {
  const source = isRecord(raw) ? raw : {};

  const bodyColor =
    typeof source.bodyColor === 'string' && VALID_BODY_COLORS.has(source.bodyColor)
      ? (source.bodyColor as BodyColorId)
      : DEFAULT_UNICORN_CONFIG.bodyColor;

  const maneColor =
    typeof source.maneColor === 'string' && VALID_MANE_COLORS.has(source.maneColor)
      ? (source.maneColor as ManeColorId)
      : DEFAULT_UNICORN_CONFIG.maneColor;

  const maneStyle =
    typeof source.maneStyle === 'string' && VALID_MANE_STYLES.has(source.maneStyle)
      ? (source.maneStyle as ManeStyle)
      : DEFAULT_UNICORN_CONFIG.maneStyle;

  const hornStyle =
    typeof source.hornStyle === 'string' && VALID_HORN_STYLES.has(source.hornStyle)
      ? (source.hornStyle as HornStyle)
      : DEFAULT_UNICORN_CONFIG.hornStyle;

  const wingStyle =
    typeof source.wingStyle === 'string' && VALID_WING_STYLES.has(source.wingStyle)
      ? (source.wingStyle as WingStyle)
      : DEFAULT_UNICORN_CONFIG.wingStyle;

  const accessory =
    typeof source.accessory === 'string' && VALID_ACCESSORIES.has(source.accessory)
      ? (source.accessory as AccessoryStyle)
      : DEFAULT_UNICORN_CONFIG.accessory;

  const hat =
    typeof source.hat === 'string' && VALID_HATS.has(source.hat)
      ? (source.hat as HatStyle)
      : DEFAULT_UNICORN_CONFIG.hat;

  return {
    bodyColor,
    maneColor,
    maneStyle,
    hornStyle,
    wingStyle,
    accessory,
    hat,
  };
}

export function sanitizeGameProgress(raw: unknown): GameProgress {
  const defaults = createDefaultGameProgress();
  if (!isRecord(raw)) {
    return defaults;
  }

  const rawCounts = isRecord(raw.completedCounts) ? raw.completedCounts : {};
  const completedCounts: Record<ChallengeId, number> = {
    'carrot-meadow': sanitizeNonNegativeInt(rawCounts['carrot-meadow'], 0),
    'rainbow-course': sanitizeNonNegativeInt(rawCounts['rainbow-course'], 0),
    'starlight-hop': sanitizeNonNegativeInt(rawCounts['starlight-hop'], 0),
    'sky-hoops': sanitizeNonNegativeInt(rawCounts['sky-hoops'], 0),
    'rainbow-ballet': sanitizeNonNegativeInt(rawCounts['rainbow-ballet'], 0),
  };

  const earnedStickerSet = new Set<ChallengeId>();
  if (Array.isArray(raw.earnedStickers)) {
    for (const item of raw.earnedStickers) {
      if (typeof item === 'string' && VALID_CHALLENGE_IDS.has(item)) {
        earnedStickerSet.add(item as ChallengeId);
      }
    }
  }

  // Ensure any completed challenge also grants its sticker.
  for (const id of CHALLENGE_IDS) {
    if (completedCounts[id] > 0) {
      earnedStickerSet.add(id);
    }
  }

  const totalStars = sanitizeNonNegativeInt(raw.totalStars, 0);
  const hasCustomized =
    typeof raw.hasCustomized === 'boolean' ? raw.hasCustomized : false;

  return {
    completedCounts,
    earnedStickers: CHALLENGE_IDS.filter((id) => earnedStickerSet.has(id)),
    totalStars,
    hasCustomized,
  };
}

export function sanitizeAudioSettings(raw: unknown): AudioSettings {
  const source = isRecord(raw) ? raw : {};
  return {
    sfxEnabled:
      typeof source.sfxEnabled === 'boolean'
        ? source.sfxEnabled
        : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
    musicEnabled:
      typeof source.musicEnabled === 'boolean'
        ? source.musicEnabled
        : DEFAULT_AUDIO_SETTINGS.musicEnabled,
    voiceEnabled:
      typeof source.voiceEnabled === 'boolean'
        ? source.voiceEnabled
        : DEFAULT_AUDIO_SETTINGS.voiceEnabled,
  };
}

export function loadUnicornConfig(storage?: StorageLike | null): UnicornConfig {
  return sanitizeUnicornConfig(safeReadJson(STORAGE_KEYS.unicorn, storage));
}

export function saveUnicornConfig(
  config: UnicornConfig,
  storage?: StorageLike | null,
): UnicornConfig {
  const sanitized = sanitizeUnicornConfig(config);
  safeWriteJson(STORAGE_KEYS.unicorn, sanitized, storage);
  return sanitized;
}

export function loadGameProgress(storage?: StorageLike | null): GameProgress {
  return sanitizeGameProgress(safeReadJson(STORAGE_KEYS.progress, storage));
}

export function saveGameProgress(
  progress: GameProgress,
  storage?: StorageLike | null,
): GameProgress {
  const sanitized = sanitizeGameProgress(progress);
  safeWriteJson(STORAGE_KEYS.progress, sanitized, storage);
  return sanitized;
}

export function recordChallengeCompletion(
  progress: GameProgress,
  challengeId: ChallengeId,
  starsEarned = 3,
): GameProgress {
  const safeProgress = sanitizeGameProgress(progress);
  const safeStars = sanitizeNonNegativeInt(starsEarned, 0);
  const updatedCounts: Record<ChallengeId, number> = {
    ...safeProgress.completedCounts,
    [challengeId]: safeProgress.completedCounts[challengeId] + 1,
  };
  const stickerSet = new Set<ChallengeId>(safeProgress.earnedStickers);
  stickerSet.add(challengeId);

  return {
    completedCounts: updatedCounts,
    earnedStickers: CHALLENGE_IDS.filter((id) => stickerSet.has(id)),
    totalStars: safeProgress.totalStars + safeStars,
    hasCustomized: safeProgress.hasCustomized,
  };
}

export function loadAudioSettings(storage?: StorageLike | null): AudioSettings {
  return sanitizeAudioSettings(safeReadJson(STORAGE_KEYS.audio, storage));
}

export function saveAudioSettings(
  settings: AudioSettings,
  storage?: StorageLike | null,
): AudioSettings {
  const sanitized = sanitizeAudioSettings(settings);
  safeWriteJson(STORAGE_KEYS.audio, sanitized, storage);
  return sanitized;
}

export function sanitizeExploreProgress(raw: unknown): ExploreProgress {
  const defaults = createDefaultExploreProgress();
  if (!isRecord(raw)) {
    return defaults;
  }

  const carrotsEaten = sanitizeNonNegativeInt(raw.carrotsEaten, 0);
  const starsCollected = sanitizeNonNegativeInt(raw.starsCollected, 0);
  const surprisesFound = sanitizeNonNegativeInt(raw.surprisesFound, 0);

  const storedRank: RoyalRank =
    typeof raw.royalRank === 'string' && VALID_ROYAL_RANKS.has(raw.royalRank)
      ? (raw.royalRank as RoyalRank)
      : 'unicorn';

  const total = carrotsEaten + starsCollected + surprisesFound;
  const royalRank = computeRoyalRank(total, storedRank);

  return {
    carrotsEaten,
    starsCollected,
    surprisesFound,
    royalRank,
  };
}

export function loadExploreProgress(
  storage?: StorageLike | null,
): ExploreProgress {
  return sanitizeExploreProgress(safeReadJson(STORAGE_KEYS.explore, storage));
}

export function saveExploreProgress(
  progress: ExploreProgress,
  storage?: StorageLike | null,
): ExploreProgress {
  const sanitized = sanitizeExploreProgress(progress);
  safeWriteJson(STORAGE_KEYS.explore, sanitized, storage);
  return sanitized;
}

export function recordExploreCollection(
  progress: ExploreProgress,
  kind: ExploreItemKind,
  amount = 1,
): ExploreRecordResult {
  const safeProgress = sanitizeExploreProgress(progress);
  const prevRank = safeProgress.royalRank;
  const safeAmount = sanitizeNonNegativeInt(amount, 0);

  const updated: ExploreProgress = {
    carrotsEaten:
      kind === 'carrot'
        ? safeProgress.carrotsEaten + safeAmount
        : safeProgress.carrotsEaten,
    starsCollected:
      kind === 'star'
        ? safeProgress.starsCollected + safeAmount
        : safeProgress.starsCollected,
    surprisesFound:
      kind === 'surprise'
        ? safeProgress.surprisesFound + safeAmount
        : safeProgress.surprisesFound,
    royalRank: prevRank,
  };

  const totalCollected = getExploreTotal(updated);
  const nextRank = computeRoyalRank(totalCollected, prevRank);
  updated.royalRank = nextRank;

  const promotedTo: 'princess' | 'queen' | null =
    nextRank !== prevRank && (nextRank === 'princess' || nextRank === 'queen')
      ? nextRank
      : null;

  return {
    progress: updated,
    totalCollected,
    promotedTo,
  };
}

export function clearAllSavedData(storage?: StorageLike | null): void {
  safeRemove(STORAGE_KEYS.unicorn, storage);
  safeRemove(STORAGE_KEYS.progress, storage);
  safeRemove(STORAGE_KEYS.audio, storage);
  safeRemove(STORAGE_KEYS.explore, storage);
}
