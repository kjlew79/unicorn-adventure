import './styles/main.css';

import type {
  AppContext,
  AudioSettings,
  CelebrationOptions,
  ChallengeId,
  ExploreItemKind,
  ExploreProgress,
  ExploreRecordResult,
  GameProgress,
  ScreenController,
  ScreenId,
  UnicornConfig,
} from './types';
import {
  loadAudioSettings,
  loadExploreProgress,
  loadGameProgress,
  loadUnicornConfig,
  recordChallengeCompletion,
  recordExploreCollection,
  saveAudioSettings,
  saveExploreProgress,
  saveGameProgress,
  saveUnicornConfig,
} from './state/storage';
import { createSoundEngine } from './audio/sound';
import { createCustomizerScreen } from './screens/customizerScreen';
import { createWorldMapScreen } from './screens/worldMapScreen';
import { createCelebrationModal } from './screens/celebrationModal';
import { createCarrotMeadowGame } from './games/carrotMeadow';
import { createRainbowCourseGame } from './games/rainbowCourse';
import { createStarlightHopGame } from './games/starlightHop';
import { createSkyHoopsGame } from './games/skyHoops';
import { createRainbowBalletGame } from './games/rainbowBallet';
import { createOpenWorldScreen } from './games/openWorld';

function bootstrap(): void {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  appRoot.innerHTML = '';

  // Prevent accidental Safari pinch-zoom during excited touch play
  document.addEventListener(
    'gesturestart',
    (ev) => {
      ev.preventDefault();
    },
    { passive: false },
  );

  // Load persisted state
  let unicornConfig: UnicornConfig = loadUnicornConfig();
  let progress: GameProgress = loadGameProgress();
  let exploreProgress: ExploreProgress = loadExploreProgress();
  const initialAudio: AudioSettings = loadAudioSettings();

  // Mount layout shell: screen host + persistent top-right audio HUD
  const screenHost = document.createElement('main');
  screenHost.className = 'screen-host';

  const audioHud = document.createElement('div');
  audioHud.className = 'global-audio-hud';
  audioHud.setAttribute('role', 'toolbar');
  audioHud.setAttribute('aria-label', 'Sound and voice controls');

  const soundBtn = document.createElement('button');
  soundBtn.type = 'button';
  soundBtn.className = 'audio-toggle-btn';

  const voiceBtn = document.createElement('button');
  voiceBtn.type = 'button';
  voiceBtn.className = 'audio-toggle-btn';

  audioHud.append(soundBtn, voiceBtn);
  appRoot.append(screenHost, audioHud);

  function syncAudioButtons(settings: AudioSettings): void {
    const soundOn = settings.sfxEnabled || settings.musicEnabled;
    soundBtn.textContent = soundOn ? '🔊' : '🔇';
    soundBtn.classList.toggle('is-muted', !soundOn);
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    soundBtn.setAttribute('aria-label', soundOn ? 'Mute sound and music' : 'Turn on sound and music');

    const voiceOn = settings.voiceEnabled;
    voiceBtn.textContent = voiceOn ? '🗣️' : '🤫';
    voiceBtn.classList.toggle('is-muted', !voiceOn);
    voiceBtn.setAttribute('aria-pressed', String(voiceOn));
    voiceBtn.setAttribute('aria-label', voiceOn ? 'Turn off voice prompts' : 'Turn on voice prompts');
  }

  const sound = createSoundEngine(initialAudio, (updated) => {
    saveAudioSettings(updated);
    syncAudioButtons(updated);
  });

  syncAudioButtons(sound.getSettings());
  sound.startMusic();

  soundBtn.addEventListener('click', () => {
    sound.unlock();
    const current = sound.getSettings();
    const nextOn = !(current.sfxEnabled || current.musicEnabled);
    sound.updateSettings({
      sfxEnabled: nextOn,
      musicEnabled: nextOn,
    });
    if (nextOn) {
      sound.playTap();
    }
  });

  voiceBtn.addEventListener('click', () => {
    sound.unlock();
    const current = sound.getSettings();
    const nextVoice = !current.voiceEnabled;
    sound.updateSettings({ voiceEnabled: nextVoice });
    sound.playTap();
  });

  let activeScreenId: ScreenId | null = null;
  let activeScreen: ScreenController | null = null;

  function createScreen(screenId: ScreenId): ScreenController {
    switch (screenId) {
      case 'customizer':
        return createCustomizerScreen(appContext);
      case 'map':
        return createWorldMapScreen(appContext);
      case 'open-world':
        return createOpenWorldScreen(appContext);
      case 'carrot-meadow':
        return createCarrotMeadowGame(appContext);
      case 'rainbow-course':
        return createRainbowCourseGame(appContext);
      case 'starlight-hop':
        return createStarlightHopGame(appContext);
      case 'sky-hoops':
        return createSkyHoopsGame(appContext);
      case 'rainbow-ballet':
        return createRainbowBalletGame(appContext);
    }
  }

  const appContext: AppContext = {
    getUnicorn(): UnicornConfig {
      return { ...unicornConfig };
    },

    setUnicorn(cfg: UnicornConfig): void {
      unicornConfig = saveUnicornConfig(cfg);
    },

    getProgress(): GameProgress {
      return {
        completedCounts: { ...progress.completedCounts },
        earnedStickers: [...progress.earnedStickers],
        totalStars: progress.totalStars,
        hasCustomized: progress.hasCustomized,
      };
    },

    recordChallengeComplete(id: ChallengeId, stars = 3): void {
      progress = saveGameProgress(recordChallengeCompletion(progress, id, stars));
    },

    getExploreProgress(): ExploreProgress {
      return { ...exploreProgress };
    },

    recordExploreItem(kind: ExploreItemKind, amount = 1): ExploreRecordResult {
      const result = recordExploreCollection(exploreProgress, kind, amount);
      exploreProgress = saveExploreProgress(result.progress);
      return {
        progress: { ...exploreProgress },
        totalCollected: result.totalCollected,
        promotedTo: result.promotedTo,
      };
    },

    sound,

    navigate(screen: ScreenId): void {
      celebrationModal.hide();

      if (activeScreenId === 'customizer' && screen === 'map' && !progress.hasCustomized) {
        progress = saveGameProgress({
          ...progress,
          hasCustomized: true,
        });
      }

      if (activeScreen) {
        activeScreen.unmount();
        activeScreen = null;
      }

      screenHost.innerHTML = '';
      activeScreenId = screen;
      activeScreen = createScreen(screen);
      activeScreen.mount(screenHost);
    },

    showCelebration(opts: CelebrationOptions): void {
      celebrationModal.show(opts);
    },
  };

  const celebrationModal = createCelebrationModal(appContext);

  const initialScreen: ScreenId = progress.hasCustomized ? 'map' : 'customizer';
  appContext.navigate(initialScreen);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
