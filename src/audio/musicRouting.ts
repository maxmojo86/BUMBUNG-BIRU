import { BiusMusicSet } from '../bius/types';
import { SavePayload, SimState } from '../sim/types';

export type MusicLoopId = 'classic_main' | 'classic_alt' | 'bius_main' | 'bius_alt';
export type MusicCueId = 'deploy_main' | 'deploy_alt' | 'return_main' | 'return_alt';
export type MusicTrackId = MusicLoopId | MusicCueId;

export interface LoopTrackConfig {
  id: MusicLoopId;
  label: string;
  url: string;
  /** Trims MP3 silent encoder padding at initial start (seconds) */
  playStart: number;
  /** Re-entry timestamp on subsequent loop cycles (seconds) */
  loopStart: number;
  /** End point before dead outro silence/tail (seconds) */
  loopEnd: number;
  /** Equal-power overlap crossfade across loop boundary (seconds) */
  loopCrossfadeSec: number;
  /** Loudness trim so all loops sit evenly below PA & tactical SFX */
  gainTrim: number;
}

export interface CueTrackConfig {
  id: MusicCueId;
  label: string;
  url: string;
  /** Trims MP3 silent encoder padding at cue onset (seconds) */
  trimStart: number;
  /** Known decoded duration in seconds (used as fallback if buffer metadata lags) */
  nominalDuration: number;
  /** Short crossfade overlap near the quiet cue tail into destination loop (seconds) */
  handoffLeadSec: number;
  /** Loudness trim to match loop energy smoothly */
  gainTrim: number;
}

/**
 * Individually calibrated against 48kHz decoded PCM envelopes & onset timings
 * for all eight supplied BUMBUNG BIRU MP3 tracks.
 */
export const MUSIC_LOOP_CONFIGS: Record<MusicLoopId, LoopTrackConfig> = {
  classic_main: {
    id: 'classic_main',
    label: 'Classic loop',
    url: '/assets/aistudio/Classic_loop_610f2208.mp3',
    playStart: 0.16,
    loopStart: 0.16,
    loopEnd: 78.55,
    loopCrossfadeSec: 0.75,
    gainTrim: 0.95,
  },
  classic_alt: {
    id: 'classic_alt',
    label: 'Classic loop alt',
    url: '/assets/aistudio/Classic_loop_alt_3e1d764e.mp3',
    playStart: 0.18,
    loopStart: 0.18,
    loopEnd: 76.5,
    loopCrossfadeSec: 0.85,
    gainTrim: 0.95,
  },
  bius_main: {
    id: 'bius_main',
    label: 'BIUS! loop',
    url: '/assets/aistudio/BIUS__loop_f316c4c5.mp3',
    playStart: 0.11,
    loopStart: 0.11,
    loopEnd: 74.05,
    loopCrossfadeSec: 0.3,
    gainTrim: 0.92,
  },
  bius_alt: {
    id: 'bius_alt',
    label: 'BIUS! loop alt',
    url: '/assets/aistudio/BIUS__loop_alt_bc1eec9a.mp3',
    playStart: 0.12,
    loopStart: 4.74,
    loopEnd: 74.85,
    loopCrossfadeSec: 0.65,
    gainTrim: 1.0,
  },
};

export const MUSIC_CUE_CONFIGS: Record<MusicCueId, CueTrackConfig> = {
  deploy_main: {
    id: 'deploy_main',
    label: 'Classic → BIUS!',
    url: '/assets/aistudio/Classic___BIUS__08f7e3ad.mp3',
    trimStart: 0.11,
    nominalDuration: 4.8,
    handoffLeadSec: 0.35,
    gainTrim: 1.12,
  },
  deploy_alt: {
    id: 'deploy_alt',
    label: 'Classic → BIUS! alt',
    url: '/assets/aistudio/Classic___BIUS__alt_e148d2f7.mp3',
    trimStart: 0.11,
    nominalDuration: 4.8,
    handoffLeadSec: 0.45,
    gainTrim: 1.22,
  },
  return_main: {
    id: 'return_main',
    label: 'BIUS! → Classic',
    url: '/assets/aistudio/BIUS____Classic_35d8a26f.mp3',
    trimStart: 0.0,
    nominalDuration: 5.04,
    handoffLeadSec: 0.4,
    gainTrim: 1.04,
  },
  return_alt: {
    id: 'return_alt',
    label: 'BIUS! → Classic alt',
    url: '/assets/aistudio/BIUS____Classic_alt_616c6acb.mp3',
    trimStart: 0.0,
    nominalDuration: 4.48,
    handoffLeadSec: 0.45,
    gainTrim: 1.08,
  },
};

export interface BiusMusicSetTracks {
  set: BiusMusicSet;
  deployCue: MusicCueId;
  loop: MusicLoopId;
  returnCue: MusicCueId;
}

/**
 * Odd actual deployments (1st, 3rd, 5th...) use the main BIUS! set.
 * Even actual deployments (2nd, 4th...) use the alternate BIUS! set.
 */
export function getBiusMusicSetForDeploymentOrder(deploymentOrder1Based: number): BiusMusicSet {
  const safeOrder = Math.max(1, Math.floor(deploymentOrder1Based));
  return safeOrder % 2 === 1 ? 'main' : 'alt';
}

export function getBiusMusicSetTracks(set: BiusMusicSet): BiusMusicSetTracks {
  if (set === 'alt') {
    return {
      set: 'alt',
      deployCue: 'deploy_alt',
      loop: 'bius_alt',
      returnCue: 'return_alt',
    };
  }
  return {
    set: 'main',
    deployCue: 'deploy_main',
    loop: 'bius_main',
    returnCue: 'return_main',
  };
}

/**
 * Clinic music by campaign day (Survive The Week):
 * - Monday (1), Wednesday (3), Friday (5) -> Classic loop (main)
 * - Tuesday (2), Thursday (4) -> Classic loop alt
 */
export function getClinicLoopForCampaignDay(day: number): MusicLoopId {
  const safeDay = Math.max(1, Math.floor(day));
  return safeDay % 2 === 1 ? 'classic_main' : 'classic_alt';
}

/**
 * Resolves the clinic-side background loop for a SimState.
 * Classic tutorial & single-day scenarios always use the main Classic loop.
 * Survive The Week alternates by campaign day (Mon/Wed/Fri main, Tue/Thu alt).
 */
export function getClinicLoopForSimState(state: SimState): MusicLoopId {
  if (state.campaign?.active) {
    return getClinicLoopForCampaignDay(state.campaign.currentDay);
  }
  return 'classic_main';
}

/**
 * Resolves the title screen background loop:
 * - Regular (Classic) title screen -> Main Classic loop
 * - Cybernetic (BIUS!) title screen (continuable save owns BIUS facility) -> Main BIUS! loop
 */
export function getTitleLoop(savedGame: SavePayload | null): MusicLoopId {
  return savedGame?.state.bius?.facilityUnlocked ? 'bius_main' : 'classic_main';
}

export type AppScreenKind = 'TITLE' | 'PLAYING' | 'BIUS_TUTORIAL';

/**
 * Resolves the steady-state destination loop for any screen + simulation state.
 * Used on initial load, save/resume, unmute, and direct switches.
 */
export function getDestinationLoopForScreen(
  screen: AppScreenKind,
  state: SimState,
  savedGame: SavePayload | null
): MusicLoopId {
  if (screen === 'TITLE') {
    return getTitleLoop(savedGame);
  }
  if (screen === 'BIUS_TUTORIAL') {
    return 'bius_main';
  }
  if (state.bius.activeOperation) {
    const opSet: BiusMusicSet = state.bius.activeOperation.musicSet ?? 'main';
    return getBiusMusicSetTracks(opSet).loop;
  }
  return getClinicLoopForSimState(state);
}

export type MusicDirective =
  | {
      kind: 'loop';
      loop: MusicLoopId;
      fadeSec: number;
    }
  | {
      kind: 'cue_then_loop';
      cue: MusicCueId;
      loop: MusicLoopId;
      fadeOutPrevSec: number;
    };

export function createDeployMusicDirective(set: BiusMusicSet): MusicDirective {
  const tracks = getBiusMusicSetTracks(set);
  return {
    kind: 'cue_then_loop',
    cue: tracks.deployCue,
    loop: tracks.loop,
    fadeOutPrevSec: 0.22,
  };
}

export function createReturnMusicDirective(
  departingSet: BiusMusicSet,
  destinationLoop: MusicLoopId
): MusicDirective {
  const tracks = getBiusMusicSetTracks(departingSet);
  return {
    kind: 'cue_then_loop',
    cue: tracks.returnCue,
    loop: destinationLoop,
    fadeOutPrevSec: 0.22,
  };
}

export function createDirectLoopDirective(
  loop: MusicLoopId,
  fadeSec = 0.45
): MusicDirective {
  return {
    kind: 'loop',
    loop,
    fadeSec,
  };
}
