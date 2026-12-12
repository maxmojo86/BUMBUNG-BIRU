import type { Direction, GridPos, StaffRole } from '../sim/types';
import type { DialogueExpression, StaffDialogueHeadId } from '../render/dialogueHeadManifest';
import type { MaladyId } from '../render/spriteManifest';
import type { ActorSpriteOverride } from '../render/characterSprites';

export type DialogueMoodValue = -2 | -1 | 0 | 1 | 2;

export type AmbientEncounterType = 'staff_staff' | 'patient_patient' | 'staff_patient';
export type PlayerAddressEncounterType = 'player_staff' | 'player_patient';
export type ConversationEncounterType = AmbientEncounterType | PlayerAddressEncounterType;

export interface ActorMoodRecord {
  value: DialogueMoodValue;
  /** Simulation tick when this momentary mood expires back to 0 (neutral). */
  expiresAtTick: number;
  /** Exact face tone to display while non-zero (distinguishes worried vs annoyed on negative mood). */
  expression: 'amused' | 'worried' | 'annoyed';
  lastEventId?: string;
}

/**
 * Optional, backward-compatible persistent dialogue & mood bookkeeping stored on SimState.
 * Never touches SimState.rngState, simulation queues, cash, or clinical outcomes.
 */
export interface ClinicDialoguePersistentState {
  actorMoods: Record<string, ActorMoodRecord>;
  lastEvaluatedCheckpointTick: number;
  syifPlayerAddressCount: number;
  campaignPlayerAddressCount: number;
  lastPlayerAddressByActorTick: Record<string, number>;
  appliedEventIds: string[];
  usedAmbientPairs: string[];
  usedPlayerAddressScriptIds: string[];
  eventCounter: number;
}

export interface AmbientSpeakerRequirement {
  kind: 'staff' | 'patient';
  staffRole?: StaffRole;
  staffId?: string;
  staffNameIncludes?: string;
  malady?: MaladyId;
  recoveredOnly?: boolean;
  waitingOnly?: boolean;
  /** Optional mood bias: prefers or requires speaker mood tone */
  moodTone?: 'positive' | 'negative' | 'any';
}

export interface AmbientLineSpec {
  speaker: 'A' | 'B';
  text: string;
  speakerExpression: Exclude<DialogueExpression, 'rear' | 'look_at_player'>;
  listenerExpression: Exclude<DialogueExpression, 'rear' | 'look_at_player'>;
}

export interface AmbientExchangeScript {
  id: string;
  type: AmbientEncounterType;
  speakerA: AmbientSpeakerRequirement;
  speakerB: AmbientSpeakerRequirement;
  /** Optional condition tag: e.g., rain/flood active */
  preferWhenRain?: boolean;
  /** Two alternating short lines (4–12 words each) */
  lines: [AmbientLineSpec, AmbientLineSpec];
}

export interface PlayerAddressChoiceSpec {
  id: string;
  label: string;
  reactionLine: string;
  reactionExpression: 'amused' | 'worried' | 'annoyed';
  moodDelta: -1 | 1 | 2;
}

export interface PlayerAddressScript {
  id: string;
  type: PlayerAddressEncounterType;
  speaker: AmbientSpeakerRequirement;
  preferWhenRain?: boolean;
  /** Short cue shown above actor while waiting for Jawab/Nanti */
  inviteCue: string;
  /** Opening line spoken directly to the player when Jawab is pressed */
  promptLine: string;
  choices: PlayerAddressChoiceSpec[];
}

export interface ActiveAmbientSession {
  id: string;
  scriptId: string;
  type: AmbientEncounterType;
  actorAId: string;
  actorAKind: 'staff' | 'patient';
  actorBId: string;
  actorBKind: 'staff' | 'patient';
  lines: [AmbientLineSpec, AmbientLineSpec];
  lineIndex: 0 | 1;
  /** Wall-clock elapsed ms in the current line (independent of 1x/2x/4x speed) */
  lineElapsedMs: number;
  lineDurationMs: number;
}

export type PlayerAddressPhase =
  | 'approaching'
  | 'inviting'
  | 'open'
  | 'reacting'
  | 'returning';

export interface ActivePlayerAddressSession {
  eventId: string;
  scriptId: string;
  type: PlayerAddressEncounterType;
  actorId: string;
  actorKind: 'staff' | 'patient';
  actorName: string;
  actorSubtitle: string;
  atlasKind: 'staff' | 'patient' | 'recovered';
  headRowId: StaffDialogueHeadId | MaladyId;
  fallbackModularRowId: string;
  phase: PlayerAddressPhase;
  /** Presentation-only staging path (real actor position in SimState is untouched) */
  originPos: { x: number; y: number };
  stagingPath: GridPos[];
  stagingPos: { x: number; y: number };
  stagingSegmentIdx: number;
  stagingSegmentProgress: number;
  stagingFacing: Direction;
  /** Wall-clock timers (ms) */
  phaseElapsedMs: number;
  inviteTimeoutMs: number;
  /** Content */
  inviteCue: string;
  promptLine: string;
  choices: PlayerAddressChoiceSpec[];
  selectedChoiceId: string | null;
  reactionLine: string | null;
  reactionExpression: DialogueExpression | null;
  /** Snapshot of actor's logical position at start so if the sim moves them away we cancel safely */
  expectedSimTile: GridPos;
  expectedSimState: string;
}

export interface SpeechBubbleVisual {
  actorId: string;
  actorKind: 'staff' | 'patient';
  speakerName: string;
  text: string;
  accent: 'ambient' | 'player_invite' | 'player_react';
}

export interface DialogueCanvasVisuals {
  actorOverrides: Record<string, ActorSpriteOverride>;
  activeBubble: SpeechBubbleVisual | null;
}

export interface DialogueRuntimeState {
  activeAmbient: ActiveAmbientSession | null;
  activePlayerAddress: ActivePlayerAddressSession | null;
  /** Wall-clock active play ms since last ambient exchange finished */
  ambientCooldownRemainingMs: number;
  /** Per-actor wall-clock cooldown expiry (ms accumulator) */
  activePlayMs: number;
  actorCooldownUntilMs: Record<string, number>;
  /** Transient forced dev request queue */
  lastAmbientScriptId: string | null;
}
