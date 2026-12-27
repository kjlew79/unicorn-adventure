import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_UNICORN_CONFIG,
  HAT_STYLES,
  ROYAL_THRESHOLDS,
  computeRoyalRank,
  createDefaultExploreProgress,
  createDefaultGameProgress,
  getExploreTotal,
  type AudioSettings,
  type ExploreProgress,
  type GameProgress,
  type UnicornConfig,
} from '../types';
import {
  STORAGE_KEYS,
  clearAllSavedData,
  loadAudioSettings,
  loadExploreProgress,
  loadGameProgress,
  loadUnicornConfig,
  recordChallengeCompletion,
  recordExploreCollection,
  sanitizeAudioSettings,
  sanitizeExploreProgress,
  sanitizeGameProgress,
  sanitizeUnicornConfig,
  saveAudioSettings,
  saveExploreProgress,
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

describe('ExploreProgress & Royal Progression persistence', () => {
  it('returns default explore progress when storage is empty', () => {
    const storage = new MemoryStorage();
    expect(loadExploreProgress(storage)).toEqual(createDefaultExploreProgress());
    expect(loadExploreProgress(storage)).toEqual({
      carrotsEaten: 0,
      starsCollected: 0,
      surprisesFound: 0,
      royalRank: 'unicorn',
    });
  });

  it('handles legacy storage containing unicorn/progress/audio with no explore key', () => {
    const storage = new MemoryStorage();
    saveUnicornConfig(
      { ...DEFAULT_UNICORN_CONFIG, bodyColor: 'cotton-candy' },
      storage,
    );
    saveGameProgress(
      { ...createDefaultGameProgress(), totalStars: 12, hasCustomized: true },
      storage,
    );
    saveAudioSettings(
      { sfxEnabled: true, musicEnabled: false, voiceEnabled: true },
      storage,
    );

    expect(storage.getItem(STORAGE_KEYS.explore)).toBeNull();
    expect(loadExploreProgress(storage)).toEqual(createDefaultExploreProgress());
  });

  it('saves and reloads explore progress cleanly', () => {
    const storage = new MemoryStorage();
    const progress: ExploreProgress = {
      carrotsEaten: 9,
      starsCollected: 5,
      surprisesFound: 3,
      royalRank: 'princess',
    };

    saveExploreProgress(progress, storage);
    expect(loadExploreProgress(storage)).toEqual(progress);
  });

  it('sanitizes corrupt JSON, non-objects, negative/NaN/float counts, and invalid ranks', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEYS.explore, '{not valid json!!!');
    expect(loadExploreProgress(storage)).toEqual(createDefaultExploreProgress());

    expect(sanitizeExploreProgress(null)).toEqual(createDefaultExploreProgress());
    expect(sanitizeExploreProgress(['array'])).toEqual(createDefaultExploreProgress());
    expect(sanitizeExploreProgress('bad')).toEqual(createDefaultExploreProgress());

    expect(
      sanitizeExploreProgress({
        carrotsEaten: 4.9,
        starsCollected: -3,
        surprisesFound: Number.NaN,
        royalRank: 'empress-invalid',
      }),
    ).toEqual({
      carrotsEaten: 4,
      starsCollected: 0,
      surprisesFound: 0,
      royalRank: 'unicorn',
    });
  });

  it('preserves royalRank monotonically during sanitization and upgrades stale ranks from counts', () => {
    // Never demotes if stored rank is higher than current total
    expect(
      sanitizeExploreProgress({
        carrotsEaten: 2,
        starsCollected: 1,
        surprisesFound: 0,
        royalRank: 'princess',
      }),
    ).toEqual({
      carrotsEaten: 2,
      starsCollected: 1,
      surprisesFound: 0,
      royalRank: 'princess',
    });

    expect(
      sanitizeExploreProgress({
        carrotsEaten: 5,
        starsCollected: 5,
        surprisesFound: 5,
        royalRank: 'queen',
      }),
    ).toEqual({
      carrotsEaten: 5,
      starsCollected: 5,
      surprisesFound: 5,
      royalRank: 'queen',
    });

    // Upgrades stale 'unicorn' rank when counts already meet Princess or Queen thresholds
    expect(
      sanitizeExploreProgress({
        carrotsEaten: 10,
        starsCollected: 5,
        surprisesFound: 0,
        royalRank: 'unicorn',
      }).royalRank,
    ).toBe('princess');

    expect(
      sanitizeExploreProgress({
        carrotsEaten: 20,
        starsCollected: 10,
        surprisesFound: 5,
        royalRank: 'princess',
      }).royalRank,
    ).toBe('queen');
  });

  it('computes totals and monotonic royal ranks accurately via helpers', () => {
    expect(ROYAL_THRESHOLDS).toEqual({ princess: 15, queen: 35 });
    expect(computeRoyalRank(0)).toBe('unicorn');
    expect(computeRoyalRank(14)).toBe('unicorn');
    expect(computeRoyalRank(15)).toBe('princess');
    expect(computeRoyalRank(34)).toBe('princess');
    expect(computeRoyalRank(35)).toBe('queen');
    expect(computeRoyalRank(0, 'princess')).toBe('princess');
    expect(computeRoyalRank(10, 'queen')).toBe('queen');
    expect(computeRoyalRank(20, 'queen')).toBe('queen');
    expect(
      getExploreTotal({
        carrotsEaten: 7,
        starsCollected: 5,
        surprisesFound: 3,
        royalRank: 'princess',
      }),
    ).toBe(15);
  });

  it('promotes to Princess at 15 and Queen at 35 with no duplicate promotions on subsequent items', () => {
    const initial = createDefaultExploreProgress();

    // Collect 14 mixed items -> still 'unicorn'
    let state = initial;
    for (let i = 0; i < 6; i += 1) {
      const res = recordExploreCollection(state, 'carrot');
      expect(res.promotedTo).toBeNull();
      expect(res.progress.royalRank).toBe('unicorn');
      state = res.progress;
    }
    for (let i = 0; i < 5; i += 1) {
      const res = recordExploreCollection(state, 'star');
      expect(res.promotedTo).toBeNull();
      expect(res.progress.royalRank).toBe('unicorn');
      state = res.progress;
    }
    for (let i = 0; i < 3; i += 1) {
      const res = recordExploreCollection(state, 'surprise');
      expect(res.promotedTo).toBeNull();
      expect(res.progress.royalRank).toBe('unicorn');
      state = res.progress;
    }
    expect(getExploreTotal(state)).toBe(14);
    expect(initial.carrotsEaten).toBe(0); // Immutability check

    // 15th item -> promotes to Princess!
    const princessRes = recordExploreCollection(state, 'carrot');
    expect(princessRes.totalCollected).toBe(15);
    expect(princessRes.promotedTo).toBe('princess');
    expect(princessRes.progress.royalRank).toBe('princess');
    expect(princessRes.progress.carrotsEaten).toBe(7);

    // 16th item -> stays Princess, no duplicate promotion
    const sixteenth = recordExploreCollection(princessRes.progress, 'star');
    expect(sixteenth.totalCollected).toBe(16);
    expect(sixteenth.promotedTo).toBeNull();
    expect(sixteenth.progress.royalRank).toBe('princess');

    // Advance to 34 total items -> still Princess, no promotion
    const at34 = recordExploreCollection(sixteenth.progress, 'surprise', 18);
    expect(at34.totalCollected).toBe(34);
    expect(at34.promotedTo).toBeNull();
    expect(at34.progress.royalRank).toBe('princess');

    // 35th item -> promotes to Queen!
    const queenRes = recordExploreCollection(at34.progress, 'star');
    expect(queenRes.totalCollected).toBe(35);
    expect(queenRes.promotedTo).toBe('queen');
    expect(queenRes.progress.royalRank).toBe('queen');

    // 36th and beyond -> stays Queen, no duplicate promotion
    const thirtySixth = recordExploreCollection(queenRes.progress, 'carrot', 5);
    expect(thirtySixth.totalCollected).toBe(40);
    expect(thirtySixth.promotedTo).toBeNull();
    expect(thirtySixth.progress.royalRank).toBe('queen');
  });

  it('never demotes or re-triggers an already-held royal rank', () => {
    const existingPrincess: ExploreProgress = {
      carrotsEaten: 10,
      starsCollected: 4,
      surprisesFound: 0,
      royalRank: 'princess',
    };

    // Crossing total 15 when already 'princess' must NOT re-trigger Princess promotion
    const res = recordExploreCollection(existingPrincess, 'surprise', 1);
    expect(res.totalCollected).toBe(15);
    expect(res.progress.royalRank).toBe('princess');
    expect(res.promotedTo).toBeNull();

    // Existing Queen with lower count stays Queen and never re-promotes
    const existingQueen: ExploreProgress = {
      carrotsEaten: 3,
      starsCollected: 0,
      surprisesFound: 0,
      royalRank: 'queen',
    };
    const queenStay = recordExploreCollection(existingQueen, 'carrot', 2);
    expect(queenStay.totalCollected).toBe(5);
    expect(queenStay.progress.royalRank).toBe('queen');
    expect(queenStay.promotedTo).toBeNull();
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
    expect(() => loadExploreProgress(broken)).not.toThrow();
    expect(() =>
      saveExploreProgress(createDefaultExploreProgress(), broken),
    ).not.toThrow();
    expect(() => clearAllSavedData(broken)).not.toThrow();

    expect(loadUnicornConfig(broken)).toEqual(DEFAULT_UNICORN_CONFIG);
    expect(loadGameProgress(broken)).toEqual(createDefaultGameProgress());
    expect(loadAudioSettings(broken)).toEqual(DEFAULT_AUDIO_SETTINGS);
    expect(loadExploreProgress(broken)).toEqual(createDefaultExploreProgress());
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
    saveExploreProgress(
      {
        carrotsEaten: 10,
        starsCollected: 6,
        surprisesFound: 2,
        royalRank: 'princess',
      },
      storage,
    );

    clearAllSavedData(storage);

    expect(loadUnicornConfig(storage)).toEqual(DEFAULT_UNICORN_CONFIG);
    expect(loadGameProgress(storage)).toEqual(createDefaultGameProgress());
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    expect(loadExploreProgress(storage)).toEqual(createDefaultExploreProgress());
  });
});
