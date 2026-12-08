import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  AUDIO_SETTINGS_STORAGE_KEY,
  loadAudioSettings,
  MUSIC_BUS_MAX_GAIN,
  MusicController,
  MusicControllerEvent,
  MusicPlaybackBackend,
  saveAudioSettings,
} from '../src/audio/musicController';
import {
  createDeployMusicDirective,
  createDirectLoopDirective,
  createReturnMusicDirective,
  getBiusMusicSetForDeploymentOrder,
  getClinicLoopForCampaignDay,
  getClinicLoopForSimState,
  getDestinationLoopForScreen,
  getTitleLoop,
  MUSIC_CUE_CONFIGS,
  MUSIC_LOOP_CONFIGS,
} from '../src/audio/musicRouting';
import { applyCommand } from '../src/sim/engine';
import { createInitialClinicState } from '../src/sim/mapBuilder';
import { deserializeSimState, serializeSimState } from '../src/sim/saveLoad';
import { SavePayload } from '../src/sim/types';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

// Lightweight deterministic Web Audio mock for controller lifecycle & timing verification
class MockAudioParam {
  public value = 1;
  setValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  setTargetAtTime(v: number) {
    this.value = v;
    return this;
  }
  setValueCurveAtTime(values: Float32Array) {
    this.value = values[values.length - 1] ?? 0;
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}

class MockGainNode {
  public gain = new MockAudioParam();
  connect() {}
  disconnect() {}
}

class MockBufferSourceNode {
  public buffer: AudioBuffer | null = null;
  public loop = false;
  public onended: (() => void) | null = null;
  public started = false;
  public stopped = false;
  connect() {}
  disconnect() {}
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
}

class MockAudioContext {
  public state: AudioContextState = 'suspended';
  public currentTime = 0;
  public destination = {};
  createGain(): GainNode {
    return new MockGainNode() as unknown as GainNode;
  }
  createBufferSource(): AudioBufferSourceNode {
    return new MockBufferSourceNode() as unknown as AudioBufferSourceNode;
  }
  async resume(): Promise<void> {
    this.state = 'running';
  }
}

function createMockBackend(
  ctx: MockAudioContext,
  options?: { failUrls?: Set<string>; cueDurationSec?: number }
): MusicPlaybackBackend {
  const failUrls = options?.failUrls ?? new Set<string>();
  const cueDur = options?.cueDurationSec ?? 0.25; // fast deterministic test duration
  return {
    getContext: () => ctx as unknown as AudioContext,
    loadBuffer: async (url: string) => {
      if (failUrls.has(url)) {
        throw new Error(`Simulated load error for ${url}`);
      }
      const isCue = Object.values(MUSIC_CUE_CONFIGS).some((c) => c.url === url);
      return {
        duration: isCue ? cueDur : 78.0,
        length: Math.round((isCue ? cueDur : 78.0) * 48000),
        numberOfChannels: 2,
        sampleRate: 48000,
      } as AudioBuffer;
    },
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log('=== 1. Verifying all 8 MP3 files & calibrated loop/cue bounds ===');
  const publicDir = path.resolve(process.cwd(), 'public');
  for (const cfg of Object.values(MUSIC_LOOP_CONFIGS)) {
    const absPath = path.join(publicDir, cfg.url.replace(/^\//, ''));
    assert(fs.existsSync(absPath), `Missing loop MP3: ${absPath}`);
    const stat = fs.statSync(absPath);
    assert(stat.size > 100_000, `Loop MP3 unexpectedly small: ${absPath}`);
    const probeRaw = execFileSync('ffprobe', [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      absPath,
    ]).toString();
    const dur = parseFloat(JSON.parse(probeRaw).format.duration);
    assert(
      cfg.playStart >= 0 && cfg.playStart < cfg.loopEnd && cfg.loopEnd <= dur,
      `Invalid loop bounds for ${cfg.id}: playStart=${cfg.playStart}, loopEnd=${cfg.loopEnd}, dur=${dur}`
    );
    assert(
      cfg.loopStart >= 0 && cfg.loopStart < cfg.loopEnd - cfg.loopCrossfadeSec,
      `Invalid loopStart/crossfade for ${cfg.id}`
    );
    console.log(
      `  [OK] Loop ${cfg.id}: dur=${dur.toFixed(2)}s, playStart=${cfg.playStart}s, loopStart=${cfg.loopStart}s, loopEnd=${cfg.loopEnd}s, xfade=${cfg.loopCrossfadeSec}s`
    );
  }
  for (const cfg of Object.values(MUSIC_CUE_CONFIGS)) {
    const absPath = path.join(publicDir, cfg.url.replace(/^\//, ''));
    assert(fs.existsSync(absPath), `Missing cue MP3: ${absPath}`);
    const stat = fs.statSync(absPath);
    assert(stat.size > 50_000, `Cue MP3 unexpectedly small: ${absPath}`);
    const probeRaw = execFileSync('ffprobe', [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      absPath,
    ]).toString();
    const dur = parseFloat(JSON.parse(probeRaw).format.duration);
    assert(
      cfg.trimStart >= 0 && cfg.trimStart < dur - 1.0,
      `Invalid cue trimStart for ${cfg.id}`
    );
    console.log(
      `  [OK] Cue  ${cfg.id}: dur=${dur.toFixed(2)}s, trimStart=${cfg.trimStart}s, handoffLead=${cfg.handoffLeadSec}s`
    );
  }

  console.log('\n=== 2. Verifying Title, Tutorial, Campaign Days & Deployment Order Routing ===');
  const freshState = createInitialClinicState(202604, 'kempen_5_hari');
  const classicSave: SavePayload = {
    saveVersion: 1,
    savedAtIso: new Date().toISOString(),
    state: freshState,
  };
  assert(getTitleLoop(null) === 'classic_main', 'Default title should use classic_main');
  assert(getTitleLoop(classicSave) === 'classic_main', 'Save without BIUS facility uses classic_main');

  const biusUnlockedState = createInitialClinicState(202604, 'kempen_5_hari');
  biusUnlockedState.bius.facilityUnlocked = true;
  const biusSave: SavePayload = {
    saveVersion: 1,
    savedAtIso: new Date().toISOString(),
    state: biusUnlockedState,
  };
  assert(getTitleLoop(biusSave) === 'bius_main', 'Cybernetic title (BIUS unlocked) uses bius_main');

  const classicTut = createInitialClinicState(202604, 'isnin_pagi', { tutorialMode: true });
  assert(
    getDestinationLoopForScreen('PLAYING', classicTut, null) === 'classic_main',
    'Classic tutorial uses classic_main'
  );
  assert(
    getDestinationLoopForScreen('BIUS_TUTORIAL', freshState, null) === 'bius_main',
    'BIUS! tutorial uses bius_main'
  );

  // Campaign day mapping Mon..Fri
  assert(getClinicLoopForCampaignDay(1) === 'classic_main', 'Day 1 (Isnin) -> classic_main');
  assert(getClinicLoopForCampaignDay(2) === 'classic_alt', 'Day 2 (Selasa) -> classic_alt');
  assert(getClinicLoopForCampaignDay(3) === 'classic_main', 'Day 3 (Rabu) -> classic_main');
  assert(getClinicLoopForCampaignDay(4) === 'classic_alt', 'Day 4 (Khamis) -> classic_alt');
  assert(getClinicLoopForCampaignDay(5) === 'classic_main', 'Day 5 (Jumaat) -> classic_main');

  // Deployment order mapping 1..5
  assert(getBiusMusicSetForDeploymentOrder(1) === 'main', '1st deployment -> main');
  assert(getBiusMusicSetForDeploymentOrder(2) === 'alt', '2nd deployment -> alt');
  assert(getBiusMusicSetForDeploymentOrder(3) === 'main', '3rd deployment -> main');
  assert(getBiusMusicSetForDeploymentOrder(4) === 'alt', '4th deployment -> alt');
  assert(getBiusMusicSetForDeploymentOrder(5) === 'main', '5th deployment -> main');
  console.log('  [OK] Title, Tutorial, Day 1..5 clinic loops, and 1st..5th deployment sets verified.');

  console.log('\n=== 3. Verifying Campaign Deployments #1 & #2, Day Change, and Mid-Op #2 Save/Reload ===');
  const sim = createInitialClinicState(202604, 'kempen_5_hari');
  assert(sim.campaign?.active, 'Campaign should be active');
  assert(getClinicLoopForSimState(sim) === 'classic_main', 'Monday starts on classic_main');

  // Unlock BIUS facility cleanly
  sim.bius.qualified = true;
  sim.bius.facilityUnlocked = true;
  const squadIds = sim.staff.slice(0, 3).map((s) => s.id);

  // Wave 1 deployment (1st actual deployment -> main set)
  const inc1 = sim.campaign.incidents[0];
  inc1.status = 'alerted';
  const dep1 = applyCommand(sim, {
    type: 'DEPLOY_BIUS_OPERATION',
    operationId: 'op_campaign_wave',
    incidentId: inc1.incidentId,
    staffIds: squadIds,
  });
  assert(dep1.ok, `Deploy 1 failed: ${dep1.message}`);
  assert(sim.bius.deploymentCount === 1, 'deploymentCount should be 1');
  assert(sim.bius.activeOperation?.musicSet === 'main', '1st op must use main BIUS set');
  assert(
    getDestinationLoopForScreen('PLAYING', sim, null) === 'bius_main',
    '1st op steady loop must be bius_main'
  );

  // Finish & return from 1st op
  sim.bius.activeOperation!.status = 'victory';
  sim.bius.activeOperation!.resultSummary = {
    outcome: 'victory',
    headline: 'Terkawal',
    detail: 'Operasi selesai.',
    pkdPayoutRm: 400,
    reimbursementRm: 150,
    repairExpenseRm: 0,
    netBiusRm: 550,
    fatigueAddedPerStaff: 12,
    objectivesSummary: [],
    districtBenefitId: null,
    districtBenefitLabel: null,
  };
  const ret1 = applyCommand(sim, { type: 'APPLY_BIUS_RESULT' });
  assert(ret1.ok, `Return 1 failed: ${ret1.message}`);
  assert(sim.bius.activeOperation === null, 'Active op cleared on return');

  // Advance to Tuesday (Day 2 -> classic_alt)
  sim.campaign.dayClosed = true;
  sim.shiftEnded = true;
  const nextDayRes = applyCommand(sim, { type: 'START_NEXT_DAY' });
  assert(nextDayRes.ok, `START_NEXT_DAY failed: ${nextDayRes.message}`);
  assert(sim.campaign.currentDay === 2, 'Should now be Day 2 (Selasa)');
  assert(getClinicLoopForSimState(sim) === 'classic_alt', 'Tuesday clinic loop must be classic_alt');

  // Wave 2 deployment (2nd actual deployment -> alt set)
  const inc2 = sim.campaign.incidents[1];
  inc2.status = 'alerted';
  const dep2 = applyCommand(sim, {
    type: 'DEPLOY_BIUS_OPERATION',
    operationId: 'op_campaign_wave',
    incidentId: inc2.incidentId,
    staffIds: squadIds,
  });
  assert(dep2.ok, `Deploy 2 failed: ${dep2.message}`);
  const biusAfterDep2 = (() => sim.bius)();
  assert(biusAfterDep2.deploymentCount === 2, 'deploymentCount should be 2');
  assert(biusAfterDep2.activeOperation?.musicSet === 'alt', '2nd op must use alt BIUS set');

  // SAVE AND RELOAD DURING THE 2ND OPERATION
  const savedJson = serializeSimState(sim);
  const reloaded = deserializeSimState(savedJson);
  assert(reloaded !== null, 'Reloaded save should deserialize cleanly');
  assert(
    reloaded.state.bius.activeOperation?.musicSet === 'alt',
    '2nd op musicSet === alt must persist across save/reload'
  );
  assert(
    reloaded.state.bius.deploymentCount === 2,
    'deploymentCount === 2 must persist across save/reload'
  );
  assert(
    getDestinationLoopForScreen('PLAYING', reloaded.state, reloaded) === 'bius_alt',
    'Reloading mid-2nd-op must route directly to bius_alt loop'
  );
  console.log('  [OK] Campaign Day 1/2 + 1st/2nd deployment sets + mid-op #2 save/reload verified.');

  console.log('\n=== 4. Verifying MusicController: first-tap unlock, cues, crossfade, reload, cancel, fallback, mute ===');
  const events: MusicControllerEvent[] = [];
  const mockCtx = new MockAudioContext();
  const controller = new MusicController({
    initialSettings: { muted: false, musicVolume: 0.7 },
    backend: createMockBackend(mockCtx, { cueDurationSec: 0.28 }),
    onEvent: (ev) => events.push(ev),
  });

  // Initial load before interaction: AudioContext suspended -> queues loop, does NOT play yet
  controller.applyDirective(createDirectLoopDirective('classic_main', 0.35));
  await sleep(20);
  assert(controller.getActiveLoopId() === null, 'Music should wait for first interaction before playing');

  // First tap unlocks AudioContext -> starts classic_main directly (no cue)
  controller.unlock(mockCtx as unknown as AudioContext);
  await sleep(30);
  assert(controller.getActiveLoopId() === 'classic_main', 'First tap must start Title/Monday classic_main');
  assert(events.filter((e) => e.type === 'cue_started').length === 0, 'Initial load must not fire a cue');

  // Ordinary pause / speed change keeps track running seamlessly
  controller.applyDirective(createDirectLoopDirective('classic_main', 0.45));
  await sleep(10);
  assert(
    events.some((e) => e.type === 'loop_kept' && e.loopId === 'classic_main'),
    'Same loop should stay running without restarting'
  );

  // Day 1 -> Day 2 crossfade
  controller.applyDirective(createDirectLoopDirective('classic_alt', 0.65));
  await sleep(30);
  assert(controller.getActiveLoopId() === 'classic_alt', 'Tuesday should crossfade to classic_alt');

  // 2nd Deployment: plays deploy_alt ONCE -> hands off to bius_alt
  controller.applyDirective(createDeployMusicDirective('alt'));
  await sleep(30);
  assert(controller.getActiveCueId() === 'deploy_alt', '2nd deploy should play deploy_alt cue');
  await sleep(320);
  assert(controller.getActiveLoopId() === 'bius_alt', 'deploy_alt must hand off cleanly to bius_alt');
  assert(
    events.filter((e) => e.type === 'cue_started' && e.trackId === 'deploy_alt').length === 1,
    'deploy_alt must fire strictly once'
  );

  // Save/reload during 2nd op on a fresh controller -> starts bius_alt directly with NO cue
  const reloadEvents: MusicControllerEvent[] = [];
  const reloadCtx = new MockAudioContext();
  const reloadController = new MusicController({
    initialSettings: { muted: false, musicVolume: 0.7 },
    backend: createMockBackend(reloadCtx, { cueDurationSec: 0.28 }),
    onEvent: (ev) => reloadEvents.push(ev),
  });
  reloadController.unlock(reloadCtx as unknown as AudioContext);
  reloadController.applyDirective(
    createDirectLoopDirective(getDestinationLoopForScreen('PLAYING', reloaded.state, reloaded), 0.45)
  );
  await sleep(30);
  assert(reloadController.getActiveLoopId() === 'bius_alt', 'Reload mid-2nd op starts bius_alt directly');
  assert(
    reloadEvents.filter((e) => e.type === 'cue_started').length === 0,
    'Reload mid-2nd op must NOT play deployment cue'
  );

  // Return from reloaded 2nd op -> plays return_alt ONCE -> resumes Tuesday's classic_alt
  const departingSet = reloaded.state.bius.activeOperation!.musicSet ?? 'main';
  reloaded.state.bius.activeOperation!.status = 'victory';
  reloaded.state.bius.activeOperation!.resultSummary = {
    outcome: 'victory',
    headline: 'Terkawal',
    detail: 'Gelombang ke-2 berjaya dikawal.',
    pkdPayoutRm: 450,
    reimbursementRm: 150,
    repairExpenseRm: 0,
    netBiusRm: 600,
    fatigueAddedPerStaff: 12,
    objectivesSummary: [],
    districtBenefitId: null,
    districtBenefitLabel: null,
  };
  const ret2 = applyCommand(reloaded.state, { type: 'APPLY_BIUS_RESULT' });
  assert(ret2.ok, `Return 2 after reload failed: ${ret2.message}`);
  const day2LoopAfterReturn = getClinicLoopForSimState(reloaded.state);
  assert(day2LoopAfterReturn === 'classic_alt', 'Day 2 loop after return should be classic_alt');
  reloadController.applyDirective(createReturnMusicDirective(departingSet, day2LoopAfterReturn));
  await sleep(30);
  assert(reloadController.getActiveCueId() === 'return_alt', 'Return from 2nd op plays return_alt');
  await sleep(320);
  assert(
    reloadController.getActiveLoopId() === 'classic_alt',
    'return_alt must hand off cleanly to Day 2 classic_alt'
  );
  assert(
    reloadEvents.filter((e) => e.type === 'cue_started' && e.trackId === 'return_alt').length === 1,
    'return_alt must fire strictly once'
  );

  // Rapid mid-cue cancellation: start deploy_main, immediately switch back to classic_main
  const cancelEvents: MusicControllerEvent[] = [];
  const cancelCtx = new MockAudioContext();
  const cancelController = new MusicController({
    initialSettings: { muted: false, musicVolume: 0.7 },
    backend: createMockBackend(cancelCtx, { cueDurationSec: 0.4 }),
    onEvent: (ev) => cancelEvents.push(ev),
  });
  cancelController.unlock(cancelCtx as unknown as AudioContext);
  cancelController.applyDirective(createDeployMusicDirective('main'));
  await sleep(30);
  assert(cancelController.getActiveCueId() === 'deploy_main', 'deploy_main started');
  cancelController.applyDirective(createDirectLoopDirective('classic_main', 0.25));
  await sleep(450); // wait past original cue duration to confirm cancelled handoff NEVER fires!
  assert(
    cancelEvents.some((e) => e.type === 'cue_cancelled' && e.trackId === 'deploy_main'),
    'Mid-cue screen switch must cancel active cue'
  );
  assert(
    cancelEvents.filter((e) => e.type === 'cue_handoff_to_loop').length === 0,
    'Cancelled cue must never fire pending handoff'
  );
  assert(
    cancelController.getActiveLoopId() === 'classic_main',
    'Latest screen destination loop must stay active after cancellation'
  );

  // Cue load failure fallback -> directly fades into destination loop
  const failEvents: MusicControllerEvent[] = [];
  const failCtx = new MockAudioContext();
  const failController = new MusicController({
    initialSettings: { muted: false, musicVolume: 0.7 },
    backend: createMockBackend(failCtx, {
      failUrls: new Set([MUSIC_CUE_CONFIGS.deploy_alt.url]),
    }),
    onEvent: (ev) => failEvents.push(ev),
  });
  failController.unlock(failCtx as unknown as AudioContext);
  failController.applyDirective(createDeployMusicDirective('alt'));
  await sleep(40);
  assert(
    failEvents.some(
      (e) => e.type === 'cue_fallback_to_loop' && e.trackId === 'deploy_alt' && e.loopId === 'bius_alt'
    ),
    'Cue load failure must trigger fallback event'
  );
  assert(
    failController.getActiveLoopId() === 'bius_alt',
    'Cue load failure must fade directly into destination loop'
  );

  // Master mute -> stops; Unmute -> starts current screen's loop cleanly
  failController.setMuted(true);
  await sleep(20);
  assert(failController.getActiveLoopId() === null, 'Muted controller must stop active loop');
  failController.setMuted(false);
  await sleep(40);
  assert(
    failController.getActiveLoopId() === 'bius_alt',
    'Unmuting must restart current screen loop cleanly'
  );

  // Persistent audio settings (mock window.localStorage)
  const store = new Map<string, string>();
  (globalThis as unknown as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };
  saveAudioSettings({ muted: false, musicVolume: 0.45 });
  assert(store.has(AUDIO_SETTINGS_STORAGE_KEY), 'Audio settings saved under storage key');
  const restored = loadAudioSettings();
  assert(restored.muted === false && restored.musicVolume === 0.45, 'Persisted Muzik volume restored');
  assert(MUSIC_BUS_MAX_GAIN <= 0.3, 'Music bus ceiling remains well below PA/SFX headroom');

  controller.dispose();
  reloadController.dispose();
  cancelController.dispose();
  failController.dispose();

  console.log('  [OK] First-tap unlock, single-fire cues, reload mid-op, mid-cue cancel, cue failure fallback, mute/unmute, and persistent Muzik volume ALL PASSED!');
  console.log('\nALL AUDIO INTEGRATION CHECKS PASSED.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
