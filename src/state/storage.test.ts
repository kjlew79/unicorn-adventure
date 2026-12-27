import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_UNICORN_CONFIG,
  HAT_STYLES,
  createDefaultGameProgress,
  type AudioSettings,
  type GameProgress,
  type UnicornConfig,
} from '../types';
import {
  STORAGE_KEYS,
  clearAllSavedData,
  loadAudioSettings,
  loadGameProgress,
  loadUnicornConfig,
  recordChallengeCompletion,
  sanitizeAudioSettings,
  sanitizeGameProgress,
  sanitizeUnicornConfig,
  saveAudioSettings,
  saveGameProgress,
  saveUnicornConfig,
  type StorageLike,
} from './storage';

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) ?? null) : null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function createThrowingStorage(): StorageLike {
  return {
    getItem() {
      throw new Error('SecurityError: storage denied');
    },
    setItem() {
      throw new Error('QuotaExceededError: storage full');
    },
    removeItem() {
      throw new Error('SecurityError: storage denied');
    },
  };
}

describe('UnicornConfig persistence', () => {
  it('returns default unicorn config when storage is empty', () => {
    const storage = new MemoryStorage();
    expect(loadUnicornConfig(storage)).toEqual(DEFAULT_UNICORN_CONFIG);
  });

  it('saves and reloads a custom unicorn config including hat', () => {
    const storage = new MemoryStorage();
    const custom: UnicornConfig = {
      bodyColor: 'lavender-dream',
      maneColor: 'mermaid-aqua',
      maneStyle: 'starlight',
      hornStyle: 'crystal',
      wingStyle: 'butterfly',
      accessory: 'tiara',
      hat: 'wizard',
    };

    saveUnicornConfig(custom, storage);
    expect(loadUnicornConfig(storage)).toEqual(custom);
  });

  it('saves and reloads every valid hat style', () => {
    const storage = new MemoryStorage();
    for (const option of HAT_STYLES) {
      const cfg: UnicornConfig = {
        ...DEFAULT_UNICORN_CONFIG,
        hat: option.id,
      };
      saveUnicornConfig(cfg, storage);
      expect(loadUnicornConfig(storage)).toEqual(cfg);
    }
  });

  it('migrates legacy saved unicorn JSON without a hat key cleanly to hat: "none"', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEYS.unicorn,
      JSON.stringify({
        bodyColor: 'cotton-candy',
        maneColor: 'violet-sparkle',
        maneStyle: 'braided',
        hornStyle: 'rainbow',
        wingStyle: 'pegasus',
        accessory: 'bow',
      }),
    );

    expect(loadUnicornConfig(storage)).toEqual({
      bodyColor: 'cotton-candy',
      maneColor: 'violet-sparkle',
      maneStyle: 'braided',
      hornStyle: 'rainbow',
      wingStyle: 'pegasus',
      accessory: 'bow',
      hat: 'none',
    });
  });

  it('recovers gracefully from corrupt JSON and invalid enum values including invalid hat', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEYS.unicorn, '{not valid json!!!');
    expect(loadUnicornConfig(storage)).toEqual(DEFAULT_UNICORN_CONFIG);

    storage.setItem(
      STORAGE_KEYS.unicorn,
      JSON.stringify({
        bodyColor: 'mint-dew',
        maneColor: 'not-a-color',
        maneStyle: 'curly',
        hornStyle: 42,
        wingStyle: 'dragon',
        accessory: 'heart-cape',
        hat: 'sombrero-not-real',
      }),
    );

    expect(loadUnicornConfig(storage)).toEqual({
      bodyColor: 'mint-dew',
      maneColor: DEFAULT_UNICORN_CONFIG.maneColor,
      maneStyle: 'curly',
      hornStyle: DEFAULT_UNICORN_CONFIG.hornStyle,
      wingStyle: DEFAULT_UNICORN_CONFIG.wingStyle,
      accessory: 'heart-cape',
      hat: 'none',
    });

    expect(sanitizeUnicornConfig({ hat: 123 }).hat).toBe('none');
    expect(sanitizeUnicornConfig({ hat: null }).hat).toBe('none');
  });

  it('handles non-object values in sanitizeUnicornConfig', () => {
    expect(sanitizeUnicornConfig(null)).toEqual(DEFAULT_UNICORN_CONFIG);
    expect(sanitizeUnicornConfig(['array'])).toEqual(DEFAULT_UNICORN_CONFIG);
    expect(sanitizeUnicornConfig('string')).toEqual(DEFAULT_UNICORN_CONFIG);
  });
});

describe('GameProgress persistence', () => {
  it('returns default progress when storage is empty', () => {
    const storage = new MemoryStorage();
    expect(loadGameProgress(storage)).toEqual(createDefaultGameProgress());
  });

  it('saves and reloads game progress', () => {
    const storage = new MemoryStorage();
    const progress: GameProgress = {
      completedCounts: {
        'carrot-meadow': 2,
        'rainbow-course': 1,
        'starlight-hop': 0,
        'sky-hoops': 1,
        'rainbow-ballet': 1,
      },
      earnedStickers: [
        'carrot-meadow',
        'rainbow-course',
        'sky-hoops',
        'rainbow-ballet',
      ],
      totalStars: 15,
      hasCustomized: true,
    };

    saveGameProgress(progress, storage);
    expect(loadGameProgress(storage)).toEqual(progress);
  });

  it('sanitizes negative numbers, NaN, duplicate/unknown stickers, and missing fields', () => {
    const sanitized = sanitizeGameProgress({
      completedCounts: {
        'carrot-meadow': 2.9,
        'rainbow-course': -5,
        'starlight-hop': Number.NaN,
        'sky-hoops': -1,
        'rainbow-ballet': -3,
      },
      earnedStickers: ['starlight-hop', 'starlight-hop', 'bogus-id', 123],
      totalStars: -10,
      hasCustomized: 'yes',
    });

    expect(sanitized).toEqual({
      completedCounts: {
        'carrot-meadow': 2,
        'rainbow-course': 0,
        'starlight-hop': 0,
        'sky-hoops': 0,
        'rainbow-ballet': 0,
      },
      // carrot-meadow sticker is auto-restored because completedCounts > 0
      earnedStickers: ['carrot-meadow', 'starlight-hop'],
      totalStars: 0,
      hasCustomized: false,
    });
  });

  it('migrates legacy 3-challenge localStorage blobs with backward compatibility', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEYS.progress,
      JSON.stringify({
        completedCounts: {
          'carrot-meadow': 3,
          'rainbow-course': 1,
          'starlight-hop': 2,
        },
        earnedStickers: ['carrot-meadow', 'rainbow-course', 'starlight-hop'],
        totalStars: 18,
        hasCustomized: true,
      }),
    );

    const loaded = loadGameProgress(storage);
    expect(loaded).toEqual({
      completedCounts: {
        'carrot-meadow': 3,
        'rainbow-course': 1,
        'starlight-hop': 2,
        'sky-hoops': 0,
        'rainbow-ballet': 0,
      },
      earnedStickers: ['carrot-meadow', 'rainbow-course', 'starlight-hop'],
      totalStars: 18,
      hasCustomized: true,
    });

    // Completing sky-hoops after migration grants the 4th sticker cleanly
    const afterSkyHoops = recordChallengeCompletion(loaded, 'sky-hoops', 3);
    expect(afterSkyHoops.completedCounts['sky-hoops']).toBe(1);
    expect(afterSkyHoops.earnedStickers).toEqual([
      'carrot-meadow',
      'rainbow-course',
      'starlight-hop',
      'sky-hoops',
    ]);
    expect(afterSkyHoops.totalStars).toBe(21);
  });

  it('migrates legacy 4-challenge localStorage blobs cleanly to 5 challenges', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEYS.progress,
      JSON.stringify({
        completedCounts: {
          'carrot-meadow': 2,
          'rainbow-course': 1,
          'starlight-hop': 1,
          'sky-hoops': 3,
        },
        earnedStickers: [
          'carrot-meadow',
          'rainbow-course',
          'starlight-hop',
          'sky-hoops',
        ],
        totalStars: 21,
        hasCustomized: true,
      }),
    );

    const loaded = loadGameProgress(storage);
    expect(loaded).toEqual({
      completedCounts: {
        'carrot-meadow': 2,
        'rainbow-course': 1,
        'starlight-hop': 1,
        'sky-hoops': 3,
        'rainbow-ballet': 0,
      },
      earnedStickers: [
        'carrot-meadow',
        'rainbow-course',
        'starlight-hop',
        'sky-hoops',
      ],
      totalStars: 21,
      hasCustomized: true,
    });

    // Completing rainbow-ballet after migration grants the 5th sticker cleanly
    const afterBallet = recordChallengeCompletion(loaded, 'rainbow-ballet', 3);
    expect(afterBallet.completedCounts['rainbow-ballet']).toBe(1);
    expect(afterBallet.earnedStickers).toEqual([
      'carrot-meadow',
      'rainbow-course',
      'starlight-hop',
      'sky-hoops',
      'rainbow-ballet',
    ]);
    expect(afterBallet.totalStars).toBe(24);
  });

  it('records challenge completions immutably including sky-hoops and rainbow-ballet and deduplicates stickers', () => {
    const initial = createDefaultGameProgress();
    const first = recordChallengeCompletion(initial, 'carrot-meadow', 3);
    const second = recordChallengeCompletion(first, 'carrot-meadow', 2);
    const third = recordChallengeCompletion(second, 'starlight-hop', 4);
    const fourth = recordChallengeCompletion(third, 'sky-hoops', 3);
    const fifth = recordChallengeCompletion(fourth, 'sky-hoops', 3);
    const sixth = recordChallengeCompletion(fifth, 'rainbow-ballet', 3);
    const seventh = recordChallengeCompletion(sixth, 'rainbow-ballet', 3);

    expect(initial.totalStars).toBe(0);
    expect(initial.completedCounts['sky-hoops']).toBe(0);
    expect(initial.completedCounts['rainbow-ballet']).toBe(0);
    expect(first.completedCounts['carrot-meadow']).toBe(1);
    expect(first.earnedStickers).toEqual(['carrot-meadow']);
    expect(second.completedCounts['carrot-meadow']).toBe(2);
    expect(second.earnedStickers).toEqual(['carrot-meadow']);
    expect(second.totalStars).toBe(5);
    expect(third.earnedStickers).toEqual(['carrot-meadow', 'starlight-hop']);
    expect(third.totalStars).toBe(9);
    expect(fourth.completedCounts['sky-hoops']).toBe(1);
    expect(fourth.earnedStickers).toEqual([
      'carrot-meadow',
      'starlight-hop',
      'sky-hoops',
    ]);
    expect(fourth.totalStars).toBe(12);
    expect(fifth.completedCounts['sky-hoops']).toBe(2);
    expect(fifth.earnedStickers).toEqual([
      'carrot-meadow',
      'starlight-hop',
      'sky-hoops',
    ]);
    expect(fifth.totalStars).toBe(15);
    expect(sixth.completedCounts['rainbow-ballet']).toBe(1);
    expect(sixth.earnedStickers).toEqual([
      'carrot-meadow',
      'starlight-hop',
      'sky-hoops',
      'rainbow-ballet',
    ]);
    expect(sixth.totalStars).toBe(18);
    expect(seventh.completedCounts['rainbow-ballet']).toBe(2);
    expect(seventh.earnedStickers).toEqual([
      'carrot-meadow',
      'starlight-hop',
      'sky-hoops',
      'rainbow-ballet',
    ]);
    expect(seventh.totalStars).toBe(21);
  });

  it('auto-restores sky-hoops sticker when completedCounts has sky-hoops > 0', () => {
    const sanitized = sanitizeGameProgress({
      completedCounts: {
        'carrot-meadow': 0,
        'rainbow-course': 0,
        'starlight-hop': 0,
        'sky-hoops': 1,
      },
      earnedStickers: [],
      totalStars: 3,
      hasCustomized: true,
    });

    expect(sanitized.earnedStickers).toEqual(['sky-hoops']);
  });

  it('auto-restores rainbow-ballet sticker when completedCounts has rainbow-ballet > 0', () => {
    const sanitized = sanitizeGameProgress({
      completedCounts: {
        'carrot-meadow': 0,
        'rainbow-course': 0,
        'starlight-hop': 0,
        'sky-hoops': 0,
        'rainbow-ballet': 1,
      },
      earnedStickers: [],
      totalStars: 3,
      hasCustomized: true,
    });

    expect(sanitized.earnedStickers).toEqual(['rainbow-ballet']);
  });
});

describe('AudioSettings persistence', () => {
  it('returns default audio settings when storage is empty', () => {
    const storage = new MemoryStorage();
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('saves and reloads audio settings', () => {
    const storage = new MemoryStorage();
    const custom: AudioSettings = {
      sfxEnabled: true,
      musicEnabled: false,
      voiceEnabled: false,
    };

    saveAudioSettings(custom, storage);
    expect(loadAudioSettings(storage)).toEqual(custom);
  });

  it('sanitizes partial or invalid audio settings', () => {
    expect(
      sanitizeAudioSettings({ sfxEnabled: false, musicEnabled: 'nope' }),
    ).toEqual({
      sfxEnabled: false,
      musicEnabled: true,
      voiceEnabled: true,
    });
  });
});

describe('Resilience & cleanup', () => {
  it('never throws when storage throws SecurityError or QuotaExceededError', () => {
    const broken = createThrowingStorage();

    expect(() => loadUnicornConfig(broken)).not.toThrow();
    expect(() => saveUnicornConfig(DEFAULT_UNICORN_CONFIG, broken)).not.toThrow();
    expect(() => loadGameProgress(broken)).not.toThrow();
    expect(() =>
      saveGameProgress(createDefaultGameProgress(), broken),
    ).not.toThrow();
    expect(() => loadAudioSettings(broken)).not.toThrow();
    expect(() => saveAudioSettings(DEFAULT_AUDIO_SETTINGS, broken)).not.toThrow();
    expect(() => clearAllSavedData(broken)).not.toThrow();

    expect(loadUnicornConfig(broken)).toEqual(DEFAULT_UNICORN_CONFIG);
    expect(loadGameProgress(broken)).toEqual(createDefaultGameProgress());
    expect(loadAudioSettings(broken)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('clears all saved keys', () => {
    const storage = new MemoryStorage();
    saveUnicornConfig(
      { ...DEFAULT_UNICORN_CONFIG, bodyColor: 'sky-blue' },
      storage,
    );
    saveGameProgress(
      { ...createDefaultGameProgress(), totalStars: 15, hasCustomized: true },
      storage,
    );
    saveAudioSettings(
      { sfxEnabled: false, musicEnabled: false, voiceEnabled: false },
      storage,
    );

    clearAllSavedData(storage);

    expect(loadUnicornConfig(storage)).toEqual(DEFAULT_UNICORN_CONFIG);
    expect(loadGameProgress(storage)).toEqual(createDefaultGameProgress());
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });
});
