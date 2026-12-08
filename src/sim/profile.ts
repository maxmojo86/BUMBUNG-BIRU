import { SavePayload, SimState } from './types';
import { deserializeSimState, serializeSimState } from './saveLoad';

export const PLAYER_PROFILE_STORAGE_KEY = 'bumbung_biru_player_profile_v1';
export const CLASSIC_TUTORIAL_STORAGE_KEY = 'bumbung_biru_classic_tutorial_v1';

export interface PlayerProfile {
  profileVersion: 1;
  classicCompleted: boolean;
  classicCompletedAtIso: string | null;
  biusTutorialCompleted: boolean;
  biusTutorialCompletedAtIso: string | null;
  classicLastStepId: string | null;
  biusLastRoundReached: number;
}

export function createDefaultPlayerProfile(): PlayerProfile {
  return {
    profileVersion: 1,
    classicCompleted: false,
    classicCompletedAtIso: null,
    biusTutorialCompleted: false,
    biusTutorialCompletedAtIso: null,
    classicLastStepId: null,
    biusLastRoundReached: 0,
  };
}

export function loadPlayerProfile(): PlayerProfile {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultPlayerProfile();
    }
    const raw = window.localStorage.getItem(PLAYER_PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultPlayerProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      profileVersion: 1,
      classicCompleted: Boolean(parsed.classicCompleted),
      classicCompletedAtIso:
        typeof parsed.classicCompletedAtIso === 'string' ? parsed.classicCompletedAtIso : null,
      biusTutorialCompleted: Boolean(parsed.biusTutorialCompleted),
      biusTutorialCompletedAtIso:
        typeof parsed.biusTutorialCompletedAtIso === 'string'
          ? parsed.biusTutorialCompletedAtIso
          : null,
      classicLastStepId:
        typeof parsed.classicLastStepId === 'string' ? parsed.classicLastStepId : null,
      biusLastRoundReached:
        typeof parsed.biusLastRoundReached === 'number' ? parsed.biusLastRoundReached : 0,
    };
  } catch {
    return createDefaultPlayerProfile();
  }
}

export function savePlayerProfile(profile: PlayerProfile): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(PLAYER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function markClassicTutorialCompleted(): { profile: PlayerProfile; newlyUnlocked: boolean } {
  const prev = loadPlayerProfile();
  const newlyUnlocked = !prev.classicCompleted;
  const next: PlayerProfile = {
    ...prev,
    classicCompleted: true,
    classicCompletedAtIso: prev.classicCompletedAtIso ?? new Date().toISOString(),
  };
  savePlayerProfile(next);
  return { profile: next, newlyUnlocked };
}

export function markBiusTutorialCompleted(): PlayerProfile {
  const prev = loadPlayerProfile();
  const next: PlayerProfile = {
    ...prev,
    biusTutorialCompleted: true,
    biusTutorialCompletedAtIso: prev.biusTutorialCompletedAtIso ?? new Date().toISOString(),
    biusLastRoundReached: Math.max(prev.biusLastRoundReached, 3),
  };
  savePlayerProfile(next);
  return next;
}

export function updateTutorialProgressNote(partial: {
  classicLastStepId?: string;
  biusLastRoundReached?: number;
}): PlayerProfile {
  const prev = loadPlayerProfile();
  const next: PlayerProfile = {
    ...prev,
    classicLastStepId:
      partial.classicLastStepId !== undefined ? partial.classicLastStepId : prev.classicLastStepId,
    biusLastRoundReached:
      partial.biusLastRoundReached !== undefined
        ? Math.max(prev.biusLastRoundReached, partial.biusLastRoundReached)
        : prev.biusLastRoundReached,
  };
  savePlayerProfile(next);
  return next;
}

// Separate save slot strictly for Classic Tutorial so starting or playing tutorials
// NEVER overwrites a player's active Survive The Week campaign autosave!
export function saveClassicTutorialState(state: SimState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(CLASSIC_TUTORIAL_STORAGE_KEY, serializeSimState(state));
    return true;
  } catch {
    return false;
  }
}

export function loadClassicTutorialState(): SavePayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(CLASSIC_TUTORIAL_STORAGE_KEY);
    if (!raw) return null;
    return deserializeSimState(raw);
  } catch {
    return null;
  }
}

export function clearClassicTutorialState(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(CLASSIC_TUTORIAL_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
