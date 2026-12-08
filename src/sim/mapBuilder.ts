import { createInitialCampaignState } from '../bius/campaign';
import { createDefaultBiusState } from '../bius/economy';
import {
  DOOR_COST_RM,
  ENTRANCE_EXIT_TILE,
  ENTRANCE_SPAWN_TILE,
  FIXTURE_DEFS,
  INITIAL_RELIEF_ROSTER,
  MAP_HEIGHT,
  MAP_WIDTH,
  ROOM_DEFS,
  SHIFT_END_TICKS,
  STARTING_ALLOCATION_RM,
  TICKS_PER_GAME_MINUTE,
} from './data';
import {
  canStepBetween,
  DIRECTIONS,
  getNeighborPos,
  getReachableTileSet,
  getTile,
  hasDoorBetween,
  inBounds,
  isTileWalkable,
  oppositeDir,
  posKey,
  rotateOffset,
} from './pathfinding';
import { createRng } from './rng';
import {
  Direction,
  Door,
  Fixture,
  FixtureKind,
  GridPos,
  MaladyId,
  PatientStream,
  Room,
  RoomKind,
  Rotation,
  ScenarioId,
  ScheduledArrival,
  SimState,
  Tile,
  TileZone,
} from './types';
import {
  canonicalPairKey,
  createDefaultEconomyState,
  getUpgradeEntry,
  initFixtureStockFields,
  MALADY_SHORT_NAMES,
} from './upgrades';
import { getDefaultPatientMaladies } from '../render/cosmetics';

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  cost: number;
  useTile?: GridPos;
  deferredRoomId?: string;
}

export function getRoomDoors(state: Pick<SimState, 'doors'>, roomId: string): Door[] {
  return state.doors.filter((d) => d.roomId === roomId);
}

export function getRoomFixtures(state: Pick<SimState, 'fixtures'>, roomId: string): Fixture[] {
  return state.fixtures.filter((f) => f.roomId === roomId);
}

export function getMissingRoomFixtures(state: Pick<SimState, 'fixtures'>, room: Room): FixtureKind[] {
  const def = ROOM_DEFS[room.kind];
  const existing = getRoomFixtures(state, room.id);
  const missing: FixtureKind[] = [];
  for (const req of def.requiredFixtures) {
    if (!existing.some((f) => f.kind === req)) {
      missing.push(req);
    }
  }
  return missing;
}

export function getRoomPrimaryUseTile(state: Pick<SimState, 'fixtures'>, room: Room): GridPos | null {
  const fixtures = getRoomFixtures(state, room.id);
  for (const f of fixtures) {
    if (FIXTURE_DEFS[f.kind].isPrimaryUseFixture) {
      return f.useTile;
    }
  }
  if (fixtures.length > 0) return fixtures[0].useTile;
  return { x: room.x + Math.floor(room.w / 2), y: room.y + Math.floor(room.h / 2) };
}

export function getRoomStaffStandTile(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'fixtures' | 'doors'>,
  room: Room
): GridPos {
  const primary = getRoomFixtures(state, room.id).find((f) => FIXTURE_DEFS[f.kind].isPrimaryUseFixture);
  const doorTiles = getDoorClearanceSet(state);

  if (primary) {
    // Prefer an unobstructed walkable tile adjacent to the primary fixture that isn't its patient useTile
    const candidates: GridPos[] = [];
    for (const dir of DIRECTIONS) {
      const adj = getNeighborPos(primary.x, primary.y, dir);
      const t = getTile(state, adj.x, adj.y);
      if (t && t.roomId === room.id && t.fixtureId === null) {
        if (adj.x !== primary.useTile.x || adj.y !== primary.useTile.y) {
          candidates.push(adj);
        }
      }
    }
    const clean = candidates.find((c) => !doorTiles.has(posKey(c.x, c.y, state.width)));
    if (clean) return clean;
    if (candidates.length > 0) return candidates[0];
    return primary.useTile;
  }

  // Fallback: any walkable tile inside room
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const t = getTile(state, x, y);
      if (t && t.fixtureId === null && !doorTiles.has(posKey(x, y, state.width))) {
        return { x, y };
      }
    }
  }
  return { x: room.x, y: room.y };
}

export function getRoomWaitingTile(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>,
  room: Room
): GridPos | null {
  const doors = getRoomDoors(state, room.id);
  for (const d of doors) {
    const tA = getTile(state, d.x, d.y);
    const nb = getNeighborPos(d.x, d.y, d.dir);
    const tB = getTile(state, nb.x, nb.y);
    // Return the tile just outside the room door
    if (tA?.roomId === room.id && tB && tB.roomId !== room.id && isTileWalkable(state, nb.x, nb.y)) {
      return nb;
    }
    if (tB?.roomId === room.id && tA && tA.roomId !== room.id && isTileWalkable(state, d.x, d.y)) {
      return { x: d.x, y: d.y };
    }
  }
  return null;
}

export function getRoomInsideDoorTile(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>,
  room: Room
): GridPos | null {
  const doors = getRoomDoors(state, room.id);
  for (const d of doors) {
    const tA = getTile(state, d.x, d.y);
    const nb = getNeighborPos(d.x, d.y, d.dir);
    const tB = getTile(state, nb.x, nb.y);
    if (tA?.roomId === room.id && isTileWalkable(state, d.x, d.y)) return { x: d.x, y: d.y };
    if (tB?.roomId === room.id && isTileWalkable(state, nb.x, nb.y)) return nb;
  }
  return null;
}

export function getDoorClearanceSet(state: Pick<SimState, 'width' | 'doors'>): Set<number> {
  const set = new Set<number>();
  for (const d of state.doors) {
    set.add(posKey(d.x, d.y, state.width));
    const nb = getNeighborPos(d.x, d.y, d.dir);
    set.add(posKey(nb.x, nb.y, state.width));
  }
  return set;
}

export function isRoomReachableFromExit(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors' | 'fixtures'>,
  room: Room,
  ignoreFlood = false
): boolean {
  const useTile = getRoomPrimaryUseTile(state, room);
  if (!useTile) return false;
  const reachable = getReachableTileSet(state, ENTRANCE_EXIT_TILE, { ignoreFlood });
  return reachable.has(posKey(useTile.x, useTile.y, state.width));
}

export function isFixtureReachable(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>,
  fixture: Fixture,
  ignoreFlood = false
): boolean {
  const useTileObj = getTile(state, fixture.useTile.x, fixture.useTile.y);
  if (!useTileObj || useTileObj.fixtureId !== null) return false;
  const reachable = getReachableTileSet(state, ENTRANCE_EXIT_TILE, { ignoreFlood });
  return reachable.has(posKey(fixture.useTile.x, fixture.useTile.y, state.width));
}

export type FixtureStatusCode = 'active' | 'in_use' | 'unstaffed' | 'unreachable' | 'out_of_stock';

export interface FixtureStatusInfo {
  code: FixtureStatusCode;
  label: string;
  reachable: boolean;
  hasStock: boolean;
  staffed: boolean;
  inUse: boolean;
}

export function getRoomFixtureStatus(
  state: SimState,
  fixture: Fixture
): FixtureStatusInfo {
  const room = fixture.roomId ? state.rooms.find((r) => r.id === fixture.roomId) ?? null : null;
  const reachable = isFixtureReachable(state, fixture, false);
  const entry = getUpgradeEntry(fixture.kind);
  const needsStock = Boolean(entry && typeof entry.maxStock === 'number');
  const hasStock = !needsStock || (fixture.stock ?? 0) > 0;

  let staffed = true;
  let inUse = false;
  if (room) {
    if (room.kind !== 'staff_rest') {
      const def = ROOM_DEFS[room.kind];
      staffed = state.staff.some(
        (s) =>
          s.assignedRoomId === room.id &&
          def.eligibleRoles.includes(s.role) &&
          !s.onBreak &&
          s.state !== 'deployed'
      );
    }
    inUse =
      (room.activePatientId !== null && room.activeFixtureId === fixture.id) ||
      (room.secondaryPatientId !== null && room.secondaryFixtureId === fixture.id);
  }

  if (!reachable) {
    return { code: 'unreachable', label: 'Tidak boleh dicapai', reachable, hasStock, staffed, inUse };
  }
  if (needsStock && !hasStock) {
    return { code: 'out_of_stock', label: 'Kehabisan stok', reachable, hasStock, staffed, inUse };
  }
  if (room && room.kind !== 'staff_rest' && !staffed) {
    return { code: 'unstaffed', label: 'Tiada staf bertugas', reachable, hasStock, staffed, inUse };
  }
  if (inUse) {
    return { code: 'in_use', label: 'Sedang digunakan', reachable, hasStock, staffed, inUse };
  }
  return { code: 'active', label: 'Sedia & aktif', reachable, hasStock, staffed, inUse };
}

export interface ArrivalForecastSummary {
  totalScheduled: number;
  totalRemaining: number;
  singleCount: number;
  combinedCount: number;
  combinedPairs: Array<{
    pairKey: string;
    maladies: [MaladyId, MaladyId];
    label: string;
    count: number;
    total: number;
  }>;
  singleCounts: Array<{
    malady: MaladyId;
    label: string;
    count: number;
    total: number;
  }>;
}

export function computeArrivalForecast(state: SimState): ArrivalForecastSummary {
  const pairMap = new Map<string, { maladies: [MaladyId, MaladyId]; total: number; remaining: number }>();
  const singleMap = new Map<MaladyId, { total: number; remaining: number }>();
  let totalScheduled = 0;
  let totalRemaining = 0;
  let singleCount = 0;
  let combinedCount = 0;

  // Deterministic preview of all non-contract arrivals in the shift
  let seqIdx = 0;
  for (const arr of state.arrivals) {
    if (arr.contractBatchId) continue;
    seqIdx++;
    totalScheduled++;
    if (!arr.spawned) totalRemaining++;

    const predictedId = `pat_${seqIdx}`;
    const maladies =
      arr.forcedMaladies && arr.forcedMaladies.length > 0
        ? arr.forcedMaladies
        : getDefaultPatientMaladies(state.seed, predictedId);

    if (maladies.length >= 2 && maladies[0] !== maladies[1]) {
      if (!arr.spawned) combinedCount++;
      const a = maladies[0];
      const b = maladies[1];
      const key = canonicalPairKey(a, b);
      const cur = pairMap.get(key) ?? { maladies: a < b ? [a, b] : [b, a], total: 0, remaining: 0 };
      cur.total++;
      if (!arr.spawned) cur.remaining++;
      pairMap.set(key, cur);
    } else {
      if (!arr.spawned) singleCount++;
      const m = maladies[0];
      const cur = singleMap.get(m) ?? { total: 0, remaining: 0 };
      cur.total++;
      if (!arr.spawned) cur.remaining++;
      singleMap.set(m, cur);
    }
  }

  const combinedPairs = Array.from(pairMap.entries())
    .filter(([, v]) => v.remaining > 0)
    .map(([pairKey, v]) => ({
      pairKey,
      maladies: v.maladies,
      label: `${MALADY_SHORT_NAMES[v.maladies[0]]} + ${MALADY_SHORT_NAMES[v.maladies[1]]}`,
      count: v.remaining,
      total: v.total,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const singleCounts = Array.from(singleMap.entries())
    .filter(([, v]) => v.remaining > 0)
    .map(([malady, v]) => ({
      malady,
      label: MALADY_SHORT_NAMES[malady],
      count: v.remaining,
      total: v.total,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    totalScheduled,
    totalRemaining,
    singleCount,
    combinedCount,
    combinedPairs,
    singleCounts,
  };
}

export interface RoomReadiness {
  operational: boolean;
  furnished: boolean;
  hasDoor: boolean;
  reachable: boolean;
  staffed: boolean;
  missingFixtures: FixtureKind[];
  reason: string | null;
}

export function evaluateRoomReadiness(state: SimState, room: Room): RoomReadiness {
  const missingFixtures = getMissingRoomFixtures(state, room);
  const furnished = missingFixtures.length === 0;
  const hasDoor = getRoomDoors(state, room.id).length > 0;
  const reachable = hasDoor && isRoomReachableFromExit(state, room, false);
  const reachableIgnoreFlood = hasDoor && isRoomReachableFromExit(state, room, true);

  const def = ROOM_DEFS[room.kind];
  const assignedStaff = state.staff.filter(
    (s) =>
      s.assignedRoomId === room.id &&
      def.eligibleRoles.includes(s.role) &&
      !s.onBreak &&
      s.state !== 'deployed'
  );
  const staffed = room.kind === 'staff_rest' ? true : assignedStaff.length > 0;

  let reason: string | null = null;
  if (room.closed) {
    reason = 'Bilik ditutup sementara';
  } else if (!hasDoor) {
    reason = 'Perlu pintu masuk';
  } else if (!furnished) {
    const names = missingFixtures.map((k) => FIXTURE_DEFS[k].shortLabel).join(' & ');
    reason = `Perlu ${names}`;
  } else if (!reachable) {
    reason = reachableIgnoreFlood ? 'Laluan tersekat hujan lebat' : 'Tidak boleh dicapai dari pintu masuk';
  } else if (!staffed) {
    reason = 'Tiada staf berkelayakan ditugaskan';
  }

  const operational = !room.closed && furnished && hasDoor && reachable && staffed;
  return { operational, furnished, hasDoor, reachable, staffed, missingFixtures, reason };
}

// Verify that applying a hypothetical map edit will not cut off any occupied room,
// any existing patient/staff inside the clinic, or the clinic exit.
export function verifyConnectivityAfterHypotheticalEdit(
  state: SimState,
  mutateTiles: (tilesCopy: Tile[]) => void
): { ok: boolean; reason?: string } {
  const tilesCopy = state.tiles.map((t) => ({ ...t }));
  mutateTiles(tilesCopy);

  const mockState = {
    width: state.width,
    height: state.height,
    tiles: tilesCopy,
    doors: state.doors,
    fixtures: state.fixtures,
  };

  // Check connectivity ignoring temporary rain flood (rain is transient; permanent construction must not seal clinic)
  const reachable = getReachableTileSet(mockState, ENTRANCE_EXIT_TILE, { ignoreFlood: true });
  if (!reachable.has(posKey(ENTRANCE_SPAWN_TILE.x, ENTRANCE_SPAWN_TILE.y, state.width))) {
    return { ok: false, reason: 'Tidak boleh menyekat pintu keluar klinik' };
  }

  // Every existing room that was previously reachable must stay reachable
  for (const room of state.rooms) {
    const wasReachable = isRoomReachableFromExit(state, room, true);
    if (!wasReachable) continue;
    const useTile = getRoomPrimaryUseTile(mockState, room);
    if (!useTile || !reachable.has(posKey(useTile.x, useTile.y, state.width))) {
      return { ok: false, reason: `Suntingan akan memutuskan laluan ke ${room.name}` };
    }
    // Also verify all fixtures' useTiles in that room remain reachable
    for (const f of getRoomFixtures(state, room.id)) {
      if (!reachable.has(posKey(f.useTile.x, f.useTile.y, state.width))) {
        return { ok: false, reason: `Suntingan menghalang akses peralatan di ${room.name}` };
      }
    }
  }

  // Every active patient and staff member must still be able to reach the exit
  for (const p of state.patients) {
    if (p.state === 'finished') continue;
    if (!reachable.has(posKey(p.tileX, p.tileY, state.width))) {
      return { ok: false, reason: 'Suntingan akan memerangkap pesakit di dalam klinik' };
    }
  }
  for (const s of state.staff) {
    if (!reachable.has(posKey(s.tileX, s.tileY, state.width))) {
      return { ok: false, reason: 'Suntingan akan memerangkap staf di dalam klinik' };
    }
  }

  return { ok: true };
}

export function validateRoomPlacement(
  state: SimState,
  kind: RoomKind,
  x: number,
  y: number,
  w: number,
  h: number
): ValidationResult {
  const def = ROOM_DEFS[kind];
  const cost = w * h * def.costPerTile;

  if (!def.buildable) {
    return { valid: false, reason: 'Jenis bilik ini tidak boleh dibina baharu', cost };
  }
  if (w < def.minW || h < def.minH) {
    return { valid: false, reason: `Saiz minimum ialah ${def.minW}×${def.minH} petak`, cost };
  }
  if (x < 1 || y < 1 || x + w > state.width - 1 || y + h > state.height - 2) {
    return { valid: false, reason: 'Di luar kawasan dalaman klinik', cost };
  }
  if (state.cash < cost) {
    return { valid: false, reason: `Baki tidak mencukupi (perlu RM ${cost})`, cost };
  }

  const doorClearance = getDoorClearanceSet(state);

  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      const tile = getTile(state, tx, ty);
      if (!tile) return { valid: false, reason: 'Petak tidak sah', cost };
      if (
        tile.zone !== 'vacant_wing' &&
        tile.zone !== 'corridor' &&
        tile.zone !== 'hall'
      ) {
        return { valid: false, reason: 'Hanya boleh dibina di ruang kosong atau laluan dalaman', cost };
      }
      if (tile.roomId !== null) {
        return { valid: false, reason: 'Bertindih dengan bilik sedia ada', cost };
      }
      if (tile.fixtureId !== null) {
        return { valid: false, reason: 'Terdapat perabot di kawasan ini', cost };
      }
      if (tile.flooded) {
        return { valid: false, reason: 'Tidak boleh membina di atas petak banjir', cost };
      }
      if (doorClearance.has(posKey(tx, ty, state.width))) {
        return { valid: false, reason: 'Menghalang ruang pintu sedia ada', cost };
      }
    }
  }

  // Ensure no patient or staff is currently standing inside the proposed rectangle
  for (const p of state.patients) {
    if (p.state === 'finished') continue;
    if (p.tileX >= x && p.tileX < x + w && p.tileY >= y && p.tileY < y + h) {
      return { valid: false, reason: 'Terdapat pesakit di kawasan binaan', cost };
    }
  }
  for (const s of state.staff) {
    if (s.tileX >= x && s.tileX < x + w && s.tileY >= y && s.tileY < y + h) {
      return { valid: false, reason: 'Terdapat staf di kawasan binaan', cost };
    }
  }

  // Connectivity check: placing walls around this rectangle must not cut off any existing room or exit
  const conn = verifyConnectivityAfterHypotheticalEdit(state, (tilesCopy) => {
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        tilesCopy[ty * state.width + tx].roomId = '__proposed_room__';
        tilesCopy[ty * state.width + tx].zone = 'room';
      }
    }
  });
  if (!conn.ok) {
    return { valid: false, reason: conn.reason, cost };
  }

  return { valid: true, cost };
}

export function validateDoorPlacement(
  state: SimState,
  x: number,
  y: number,
  dir: Direction
): ValidationResult {
  const cost = DOOR_COST_RM;
  const tile = getTile(state, x, y);
  const nbPos = getNeighborPos(x, y, dir);
  const nb = getTile(state, nbPos.x, nbPos.y);

  if (!tile || !nb) {
    return { valid: false, reason: 'Di luar sempadan peta', cost };
  }
  if (state.cash < cost) {
    return { valid: false, reason: `Baki tidak mencukupi (perlu RM ${cost})`, cost };
  }
  if (hasDoorBetween(state, x, y, nbPos.x, nbPos.y)) {
    return { valid: false, reason: 'Pintu sudah wujud di sini', cost };
  }

  // Must bridge a room and a walkable non-room interior tile (corridor/hall/vacant_wing/breezeway)
  const isTileRoom = tile.roomId !== null;
  const isNbRoom = nb.roomId !== null;
  if (isTileRoom === isNbRoom) {
    return { valid: false, reason: 'Pintu mesti diletakkan di dinding antara bilik dan laluan', cost };
  }

  const corridorTile = isTileRoom ? nb : tile;
  const roomTile = isTileRoom ? tile : nb;
  if (
    corridorTile.zone === 'exterior' ||
    corridorTile.zone === 'courtyard' ||
    corridorTile.zone === 'porch'
  ) {
    return { valid: false, reason: 'Pintu bilik mesti menghala ke laluan dalaman', cost };
  }
  if (corridorTile.fixtureId !== null || roomTile.fixtureId !== null) {
    return { valid: false, reason: 'Ruang hadapan atau belakang pintu terhalang perabot', cost };
  }

  // Ensure placing door doesn't land on an existing fixture's useTile? Actually doors are walkable so it's fine,
  // but check room isn't blocked.
  return { valid: true, cost };
}

export function validateFixturePlacement(
  state: SimState,
  kind: FixtureKind,
  x: number,
  y: number,
  rotation: Rotation
): ValidationResult {
  const def = FIXTURE_DEFS[kind];
  const cost = def.cost;
  const tile = getTile(state, x, y);

  if (!tile) {
    return { valid: false, reason: 'Petak tidak sah', cost };
  }
  if (tile.zone === 'exterior' || tile.zone === 'courtyard' || tile.zone === 'porch') {
    return { valid: false, reason: 'Tidak boleh meletakkan perabot di luar bangunan', cost };
  }
  if (tile.fixtureId !== null) {
    return { valid: false, reason: 'Petak ini sudah mempunyai perabot', cost };
  }
  if (tile.flooded) {
    return { valid: false, reason: 'Petak ini sedang ditakungi air hujan', cost };
  }

  const rotated = rotateOffset(def.useOffset.dx, def.useOffset.dy, rotation);
  const useTile: GridPos = { x: x + rotated.dx, y: y + rotated.dy };
  const useTileObj = getTile(state, useTile.x, useTile.y);

  if (state.cash < cost) {
    return { valid: false, reason: `Baki tidak mencukupi (perlu RM ${cost})`, cost, useTile };
  }

  // Check room vs corridor eligibility
  let targetRoom: Room | undefined;
  if (tile.roomId !== null) {
    targetRoom = state.rooms.find((r) => r.id === tile.roomId);
    if (!targetRoom) return { valid: false, reason: 'Bilik tidak ditemui', cost, useTile };
    if (!def.allowedRooms.includes(targetRoom.kind)) {
      return {
        valid: false,
        reason: `${def.shortLabel} tidak sesuai untuk ${ROOM_DEFS[targetRoom.kind].shortLabel}`,
        cost,
        useTile,
      };
    }
  } else {
    if (!def.corridorAllowed) {
      return {
        valid: false,
        reason: `${def.shortLabel} mesti diletakkan di dalam bilik yang sesuai`,
        cost,
        useTile,
      };
    }
    if (tile.zone === 'breezeway') {
      return {
        valid: false,
        reason: 'Jangan halang laluan berbumbung sempit',
        cost,
        useTile,
      };
    }
  }

  // Check door clearance (cannot place fixture directly on either side of a door)
  const doorClearance = getDoorClearanceSet(state);
  if (doorClearance.has(posKey(x, y, state.width))) {
    return { valid: false, reason: 'Menghalang laluan pintu', cost, useTile };
  }

  // Check if this fixture would sit ON TOP OF any existing fixture's useTile!
  for (const existing of state.fixtures) {
    if (existing.useTile.x === x && existing.useTile.y === y) {
      return {
        valid: false,
        reason: `Menghalang petak kegunaan ${FIXTURE_DEFS[existing.kind].shortLabel}`,
        cost,
        useTile,
      };
    }
  }

  // Check that this fixture's OWN useTile is valid, walkable, unobstructed, and in the same room/zone
  if (!useTileObj) {
    return { valid: false, reason: 'Petak kegunaan peralatan di luar peta', cost, useTile };
  }
  if (useTileObj.roomId !== tile.roomId) {
    return { valid: false, reason: 'Petak kegunaan peralatan mesti berada di dalam bilik yang sama', cost, useTile };
  }
  if (
    useTileObj.zone === 'exterior' ||
    useTileObj.zone === 'courtyard' ||
    useTileObj.zone === 'porch'
  ) {
    return { valid: false, reason: 'Petak kegunaan peralatan tidak boleh dicapai', cost, useTile };
  }
  if (useTileObj.fixtureId !== null) {
    return { valid: false, reason: 'Petak kegunaan peralatan terhalang perabot lain', cost, useTile };
  }

  // Check no person is standing directly on (x, y) unless deferred inside an active room
  const isActiveRoom = Boolean(
    targetRoom && (targetRoom.activePatientId !== null || (targetRoom.secondaryPatientId ?? null) !== null)
  );
  if (!isActiveRoom) {
    for (const p of state.patients) {
      if (p.state !== 'finished' && p.tileX === x && p.tileY === y) {
        return { valid: false, reason: 'Pesakit sedang berdiri di petak ini', cost, useTile };
      }
    }
    for (const s of state.staff) {
      if (s.tileX === x && s.tileY === y) {
        return { valid: false, reason: 'Staf sedang berdiri di petak ini', cost, useTile };
      }
    }
  }

  // Check that placing this fixture does not cut off clinic connectivity or trap any useTile
  const conn = verifyConnectivityAfterHypotheticalEdit(state, (tilesCopy) => {
    tilesCopy[y * state.width + x].fixtureId = '__proposed_fixture__';
  });
  if (!conn.ok) {
    return { valid: false, reason: conn.reason, cost, useTile };
  }

  // Also ensure the new fixture's own useTile is reachable from the room's door (if the room has a door)
  if (targetRoom && getRoomDoors(state, targetRoom.id).length > 0) {
    const tilesCopy = state.tiles.map((t) => ({ ...t }));
    tilesCopy[y * state.width + x].fixtureId = '__proposed_fixture__';
    const mockState = {
      width: state.width,
      height: state.height,
      tiles: tilesCopy,
      doors: state.doors,
    };
    const reach = getReachableTileSet(mockState, ENTRANCE_EXIT_TILE, { ignoreFlood: true });
    if (!reach.has(posKey(useTile.x, useTile.y, state.width))) {
      return { valid: false, reason: 'Petak kegunaan peralatan tidak dapat dicapai dari pintu', cost, useTile };
    }
  }

  if (isActiveRoom && targetRoom) {
    return {
      valid: true,
      cost,
      useTile,
      deferredRoomId: targetRoom.id,
      reason: 'Bilik sedang digunakan — pemasangan ditangguh sehingga rawatan selesai',
    };
  }

  return { valid: true, cost, useTile };
}

export function generateArrivalSchedule(seed: number): ScheduledArrival[] {
  const rng = createRng((seed ^ 0x51a7c3) >>> 0);
  // 29 patients over 08:01 .. 11:36 (215 in-game minutes)
  // Carefully balanced for Isnin Pagi:
  // - Single MO struggles (~18-20 completed, median wait 30-42 min)
  // - Adding 2nd Bilik Rawatan + Relief MO clears >= 24 visits with median wait ~12-19 min!
  const streamPool: PatientStream[] = [
    'susulan',
    'walkin',
    'susulan',
    'walkin',
    'observation',
    'susulan',
    'walkin',
    'susulan',
    'urgent',
    'walkin',
    'susulan',
    'walkin',
    'observation',
    'susulan',
    'walkin',
    'susulan',
    'walkin',
    'susulan',
    'urgent',
    'walkin',
    'observation',
    'susulan',
    'walkin',
    'susulan',
    'walkin',
    'susulan',
    'observation',
    'susulan',
    'walkin',
  ];

  // Time slots (in minutes after 08:00): authentic Monday morning arrival waves
  const baseMinutes = [
    1, 3, 6, 11, 14, 20, 23, 28, 36, 39,
    46, 51, 56, 62, 68, 76, 82, 92, 98, 106,
    114, 122, 130, 140, 150, 162, 174, 188, 202,
  ];

  const arrivals: ScheduledArrival[] = [];
  for (let i = 0; i < streamPool.length; i++) {
    const jitter = i === 0 ? 0 : rng.nextInt(-2, 2);
    const minute = Math.max(1, Math.min(216, baseMinutes[i] + jitter));
    const tick = minute * TICKS_PER_GAME_MINUTE + rng.nextInt(0, 18);
    arrivals.push({
      tick: Math.min(tick, SHIFT_END_TICKS - 180),
      stream: streamPool[i],
      spawned: false,
    });
  }

  arrivals.sort((a, b) => a.tick - b.tick);
  return arrivals;
}

function generateKesGabunganSchedule(seed: number): ScheduledArrival[] {
  const rng = createRng((seed ^ 0x93d4b1) >>> 0);
  // 28 patients over 08:01 .. 11:36 featuring predictable Kes Gabungan pairs so equipment purchases are strategic:
  // - 4x Pipi Belon + Sendi Tanah Liat (Pod Tekanan dan Acuan)
  // - 3x Bayang Tertinggal + Hujan Peribadi (Kabin Bayang dan Awan)
  // - 2x Demam Piksel + Otot Onomatopia (Stesen Piksel dan Sendi)
  // - 1x Pipi Belon + Demam Piksel (basic sequential route — no combo fixture!)
  // - 18 single-malady visits (with higher volume of Pipi Belon & Bayang Tertinggal)
  const plan: Array<{ stream: PatientStream; maladies: MaladyId[] }> = [
    { stream: 'susulan', maladies: ['pipi_belon'] },
    { stream: 'walkin', maladies: ['pipi_belon', 'sendi_tanah_liat'] },
    { stream: 'susulan', maladies: ['bayang_tertinggal'] },
    { stream: 'walkin', maladies: ['bayang_tertinggal', 'hujan_peribadi'] },
    { stream: 'observation', maladies: ['sendi_tanah_liat'] },
    { stream: 'susulan', maladies: ['pipi_belon', 'sendi_tanah_liat'] },
    { stream: 'walkin', maladies: ['pipi_belon'] },
    { stream: 'susulan', maladies: ['demam_piksel', 'otot_onomatopia'] },
    { stream: 'urgent', maladies: ['otot_onomatopia'] },
    { stream: 'walkin', maladies: ['bayang_tertinggal'] },
    { stream: 'susulan', maladies: ['pipi_belon', 'sendi_tanah_liat'] },
    { stream: 'walkin', maladies: ['hujan_peribadi'] },
    { stream: 'observation', maladies: ['pipi_belon'] },
    { stream: 'susulan', maladies: ['bayang_tertinggal', 'hujan_peribadi'] },
    { stream: 'walkin', maladies: ['pipi_belon', 'demam_piksel'] },
    { stream: 'susulan', maladies: ['bayang_tertinggal'] },
    { stream: 'walkin', maladies: ['demam_piksel'] },
    { stream: 'susulan', maladies: ['pipi_belon', 'sendi_tanah_liat'] },
    { stream: 'urgent', maladies: ['hujan_peribadi'] },
    { stream: 'walkin', maladies: ['bayang_tertinggal', 'hujan_peribadi'] },
    { stream: 'observation', maladies: ['otot_onomatopia'] },
    { stream: 'susulan', maladies: ['pipi_belon'] },
    { stream: 'walkin', maladies: ['demam_piksel', 'otot_onomatopia'] },
    { stream: 'susulan', maladies: ['sendi_tanah_liat'] },
    { stream: 'walkin', maladies: ['bayang_tertinggal'] },
    { stream: 'susulan', maladies: ['pipi_belon'] },
    { stream: 'walkin', maladies: ['demam_piksel'] },
    { stream: 'susulan', maladies: ['hujan_peribadi'] },
  ];

  const baseMinutes = [
    1, 4, 8, 13, 18, 24, 29, 35, 42, 48,
    54, 61, 68, 75, 83, 91, 99, 108, 117, 126,
    136, 146, 156, 166, 176, 186, 196, 206,
  ];

  const arrivals: ScheduledArrival[] = [];
  for (let i = 0; i < plan.length; i++) {
    const jitter = i < 2 ? 0 : rng.nextInt(-2, 2);
    const minute = Math.max(1, Math.min(214, baseMinutes[i] + jitter));
    const tick = minute * TICKS_PER_GAME_MINUTE + rng.nextInt(0, 14);
    arrivals.push({
      tick: Math.min(tick, SHIFT_END_TICKS - 180),
      stream: plan[i].stream,
      forcedMaladies: [...plan[i].maladies],
      spawned: false,
    });
  }

  arrivals.sort((a, b) => a.tick - b.tick);
  return arrivals;
}

export const KES_GABUNGAN_STARTING_ALLOCATION_RM = 3600;

export function createInitialClinicState(
  seed = 202604,
  scenarioId: ScenarioId = 'isnin_pagi',
  options?: { tutorialMode?: boolean }
): SimState {
  const isTutorial = Boolean(options?.tutorialMode);
  const rng = createRng(seed);
  const tiles: Tile[] = [];

  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      let zone: TileZone = 'exterior';
      if (y >= 14 && y <= 15 && x >= 3 && x <= 6) {
        zone = 'porch';
      } else if (x >= 1 && x <= 20 && y >= 1 && y <= 13) {
        zone = 'corridor';
        if (x >= 4 && x <= 11 && y >= 8 && y <= 13) {
          zone = 'hall';
        } else if (x >= 6 && x <= 8 && y >= 5 && y <= 7) {
          zone = 'courtyard';
        } else if (x === 5 && y >= 5 && y <= 7) {
          zone = 'breezeway';
        } else if ((x >= 12 && x <= 20 && y >= 5 && y <= 13) || (x >= 14 && x <= 20 && y >= 1 && y <= 3)) {
          zone = 'vacant_wing';
        }
      }

      tiles.push({
        x,
        y,
        zone,
        roomId: null,
        fixtureId: null,
        flooded: false,
        mopProgress: 0,
      });
    }
  }

  const rooms: Room[] = [];
  const doors: Door[] = [];
  const fixtures: Fixture[] = [];

  let roomSeq = 0;
  let doorSeq = 0;
  let fixtureSeq = 0;

  const addRoom = (name: string, kind: RoomKind, x: number, y: number, w: number, h: number): Room => {
    const id = `room_${++roomSeq}`;
    const room: Room = {
      id,
      name,
      kind,
      x,
      y,
      w,
      h,
      activePatientId: null,
      activeStaffId: null,
      serviceProgressTicks: 0,
      serviceDurationTicks: 0,
      activeFixtureId: null,
      activeTreatmentLabel: null,
      activeUsedCombined: false,
      secondaryPatientId: null,
      secondaryProgressTicks: 0,
      secondaryDurationTicks: 0,
      secondaryFixtureId: null,
      queue: [],
      reservations: [],
      closed: false,
      deferredEdits: [],
      totalServed: 0,
    };
    rooms.push(room);
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        const t = tiles[ty * MAP_WIDTH + tx];
        t.roomId = id;
        t.zone = 'room';
      }
    }
    return room;
  };

  const addDoor = (x: number, y: number, dir: Direction, roomId: string | null) => {
    doors.push({ id: `door_${++doorSeq}`, x, y, dir, roomId });
  };

  const addFixture = (kind: FixtureKind, x: number, y: number, rotation: Rotation, roomId: string | null) => {
    const id = `fix_${++fixtureSeq}`;
    const def = FIXTURE_DEFS[kind];
    const off = rotateOffset(def.useOffset.dx, def.useOffset.dy, rotation);
    fixtures.push({
      id,
      kind,
      x,
      y,
      rotation,
      roomId,
      useTile: { x: x + off.dx, y: y + off.dy },
      ...initFixtureStockFields(kind),
    });
    tiles[y * MAP_WIDTH + x].fixtureId = id;
  };

  // Main clinic entrance doors
  addDoor(4, 13, 'S', null);
  addDoor(5, 13, 'S', null);

  // 1. Kaunter Daftar (Registration)
  const rDaftar = addRoom('Kaunter Daftar', 'registration', 1, 9, 3, 4);
  addDoor(3, 11, 'E', rDaftar.id);
  addFixture('registration_desk', 1, 10, 0, rDaftar.id);

  // 2. Bilik Saringan (Screening & Vitals)
  const rSaringan = addRoom('Bilik Saringan', 'screening', 1, 5, 4, 3);
  addDoor(3, 7, 'S', rSaringan.id);
  addFixture('screening_desk', 1, 5, 0, rSaringan.id);
  addFixture('vitals_monitor', 4, 5, 90, rSaringan.id);

  // 3. Bilik Rawatan 1 (Consultation)
  const rRawatan1 = addRoom('Bilik Rawatan 1', 'consultation', 1, 1, 4, 3);
  addDoor(3, 3, 'S', rRawatan1.id);
  addFixture('consultation_desk', 1, 1, 0, rRawatan1.id);
  addFixture('exam_bed', 4, 1, 90, rRawatan1.id);

  // 4. Farmasi (Pharmacy)
  const rFarmasi = addRoom('Farmasi', 'pharmacy', 6, 1, 4, 3);
  addDoor(7, 3, 'S', rFarmasi.id);
  addFixture('pharmacy_counter', 6, 1, 90, rFarmasi.id);
  addFixture('med_shelf', 9, 1, 180, rFarmasi.id);

  // 5. Bilik Rehat (Staff Rest)
  const rRehat = addRoom('Bilik Rehat', 'staff_rest', 11, 1, 3, 3);
  addDoor(12, 3, 'S', rRehat.id);
  addFixture('rest_table', 11, 1, 0, rRehat.id);
  addFixture('rest_chair', 13, 1, 90, rRehat.id);

  // Waiting hall plastic benches & wayfinding sign
  addFixture('bench', 7, 10, 0, null);
  addFixture('bench', 8, 10, 0, null);
  addFixture('bench', 7, 12, 180, null);
  addFixture('bench', 8, 12, 180, null);
  addFixture('sign', 6, 8, 0, null);

  // Starting 5 clinic staff
  const staff = [
    {
      id: 'staff_1',
      name: 'Puan Salmah',
      role: 'clerk' as const,
      isRelief: false,
      trait: 'Kenal hampir semua penduduk pekan · Stabil dan mesra',
      speedMultiplier: 1.0,
      staminaRate: 0.85,
      x: 1,
      y: 11,
      tileX: 1,
      tileY: 11,
      facing: 'E' as Direction,
      path: [],
      state: 'idle' as const,
      assignedRoomId: rDaftar.id,
      pendingAssignedRoomId: null,
      pendingBreak: false,
      onBreak: false,
      fatigue: 8,
      mopTargetTile: null,
      servedCount: 0,
      avatarVariant: 0,
    },
    {
      id: 'staff_2',
      name: 'Jururawat Aina',
      role: 'nurse' as const,
      isRelief: false,
      trait: 'Cekap ambil tekanan darah · Tenang hadapi kes segera',
      speedMultiplier: 1.05,
      staminaRate: 0.9,
      x: 1,
      y: 6,
      tileX: 1,
      tileY: 6,
      facing: 'E' as Direction,
      path: [],
      state: 'idle' as const,
      assignedRoomId: rSaringan.id,
      pendingAssignedRoomId: null,
      pendingBreak: false,
      onBreak: false,
      fatigue: 10,
      mopTargetTile: null,
      servedCount: 0,
      avatarVariant: 1,
    },
    {
      id: 'staff_3',
      name: 'Dr. Faizal',
      role: 'mo' as const,
      isRelief: false,
      trait: 'MO tunggal pagi ini · Teliti tetapi cepat letih bila sesak',
      speedMultiplier: 1.0,
      staminaRate: 1.0,
      x: 1,
      y: 2,
      tileX: 1,
      tileY: 2,
      facing: 'E' as Direction,
      path: [],
      state: 'idle' as const,
      assignedRoomId: rRawatan1.id,
      pendingAssignedRoomId: null,
      pendingBreak: false,
      onBreak: false,
      fatigue: 12,
      mopTargetTile: null,
      servedCount: 0,
      avatarVariant: 2,
    },
    {
      id: 'staff_4',
      name: 'Encik Hafiz',
      role: 'pharmacist' as const,
      isRelief: false,
      trait: 'Suara tenang di kaunter ubat · Jelas menerangkan dos',
      speedMultiplier: 1.0,
      staminaRate: 0.85,
      x: 7,
      y: 1,
      tileX: 7,
      tileY: 1,
      facing: 'S' as Direction,
      path: [],
      state: 'idle' as const,
      assignedRoomId: rFarmasi.id,
      pendingAssignedRoomId: null,
      pendingBreak: false,
      onBreak: false,
      fatigue: 6,
      mopTargetTile: null,
      servedCount: 0,
      avatarVariant: 3,
    },
    {
      id: 'staff_5',
      name: 'Encik Razak',
      role: 'general' as const,
      isRelief: false,
      trait: 'Pekerja Am serba boleh · Sedia dengan mop bila hujan lebat',
      speedMultiplier: 1.1,
      staminaRate: 0.8,
      x: 6,
      y: 12,
      tileX: 6,
      tileY: 12,
      facing: 'N' as Direction,
      path: [],
      state: 'idle' as const,
      assignedRoomId: null,
      pendingAssignedRoomId: null,
      pendingBreak: false,
      onBreak: false,
      fatigue: 5,
      mopTargetTile: null,
      servedCount: 0,
      avatarVariant: 9,
    },
  ];

  const isGabungan = scenarioId === 'isnin_pagi_gabungan';
  const isFiveDay = scenarioId === 'kempen_5_hari';
  const arrivals = isGabungan ? generateKesGabunganSchedule(seed) : generateArrivalSchedule(seed);
  const startCash = isTutorial
    ? 5200
    : isGabungan
      ? KES_GABUNGAN_STARTING_ALLOCATION_RM
      : STARTING_ALLOCATION_RM;

  return {
    version: 1,
    scenarioId,
    tutorialMode: isTutorial || undefined,
    seed,
    rngState: rng.getState(),
    tick: 0,
    speed: 1,
    sandboxMode: false,
    shiftEnded: false,
    intakeClosed: false,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    tiles,
    doors,
    rooms,
    fixtures,
    topologyVersion: 1,
    stationVersion: 1,
    staff,
    reliefRoster: INITIAL_RELIEF_ROSTER.map((c) => ({ ...c, hired: false })),
    patients: [],
    arrivals,
    cash: startCash,
    startingCash: startCash,
    ledger: [
      {
        id: 'led_1',
        tick: 0,
        category: 'overhead',
        label: isTutorial
          ? 'Peruntukan Latihan Classic (Tutorial Isnin)'
          : isFiveDay
            ? 'Peruntukan Operasi Kempen Lima Hari (Hari 1: Isnin)'
            : isGabungan
              ? 'Peruntukan Operasi Syif Isnin Pagi: Kes Gabungan'
              : 'Peruntukan Operasi Syif Isnin Pagi',
        amount: startCash,
      },
    ],
    lastOverheadHour: 8,
    economy: createDefaultEconomyState(scenarioId),
    bius: createDefaultBiusState(scenarioId),
    campaign: isFiveDay ? createInitialCampaignState(seed) : null,
    weather: {
      phase: 'clear',
      rainIntensity: 0,
      floodTriggered: false,
      floodCleared: false,
    },
    alerts: [],
    paLog: [
      {
        id: 'pa_1',
        tick: 0,
        text: isTutorial
          ? 'Selamat datang ke Classic — Tutorial Isnin di Klinik Kesihatan Bandar Kangar! Ikuti panduan langkah demi langkah di sebelah kiri untuk membuka tutorial BIUS!.'
          : isFiveDay
            ? 'Selamat pagi. Kempen Lima Hari di Klinik Kesihatan Bandar Kangar bermula hari Isnin! Bina lebihan operasi mampan untuk membuka Unit Tindak Balas BIUS sebelum gelombang pertama.'
            : isGabungan
              ? 'Selamat pagi. Klinik Kesihatan Bandar Kangar dibuka untuk syif Isnin Pagi: Kes Gabungan. Semak ramalan ketibaan dan pilih peralatan dengan bijak.'
              : 'Selamat pagi. Klinik Kesihatan Bandar Kangar dibuka untuk syif Isnin Pagi. Sila ambil nombor giliran di Kaunter Daftar.',
        tone: 'routine',
      },
    ],
    soundCues: [],
    transitionLog: [],
    nextPaTick: 24 * TICKS_PER_GAME_MINUTE,
    paScriptIndex: 0,
    counters: {
      patient: 0,
      queueNum: 1000,
      room: roomSeq,
      fixture: fixtureSeq,
      door: doorSeq,
      staff: 5,
      ledger: 1,
      alert: 0,
      pa: 1,
      log: 0,
      cue: 0,
      deferred: 0,
    },
  };
}

export function normalizeDoorPlacement(
  state: SimState,
  x: number,
  y: number,
  dir: Direction
): { x: number; y: number; dir: Direction; roomId: string | null } {
  const tile = getTile(state, x, y);
  const nbPos = getNeighborPos(x, y, dir);
  const nb = getTile(state, nbPos.x, nbPos.y);
  if (tile?.roomId) {
    return { x, y, dir, roomId: tile.roomId };
  }
  if (nb?.roomId) {
    return { x: nbPos.x, y: nbPos.y, dir: oppositeDir(dir), roomId: nb.roomId };
  }
  return { x, y, dir, roomId: null };
}

export function isRoomBorderEdge(
  state: SimState,
  x: number,
  y: number,
  dir: Direction
): boolean {
  const t = getTile(state, x, y);
  const nbPos = getNeighborPos(x, y, dir);
  const nb = getTile(state, nbPos.x, nbPos.y);
  if (!t || !nb) return false;
  return (t.roomId !== null) !== (nb.roomId !== null) && inBounds(nbPos.x, nbPos.y, state.width, state.height);
}

// Re-export helper for tests
export { canStepBetween };
