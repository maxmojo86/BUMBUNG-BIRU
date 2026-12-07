import React from 'react';
import { X, Coffee, UserPlus, Droplets, Lock, Unlock, Trash2, PackagePlus, CheckCircle2 } from 'lucide-react';
import {
  FIXTURE_DEFS,
  formatGameClock,
  ROLE_LABELS,
  ROLE_SHORT_LABELS,
  ROOM_DEFS,
  SERVICE_LABELS,
  STREAM_LABELS,
  TICKS_PER_GAME_MINUTE,
} from '../sim/data';
import {
  computeProjectedPkdGrant,
  getRoomBottleneckInfo,
  getStaffAvailabilityText,
} from '../sim/engine';
import {
  evaluateRoomReadiness,
  getRoomFixtures,
  getRoomFixtureStatus,
} from '../sim/mapBuilder';
import { normalizeMalayDisplayText } from '../sim/locale';
import { getTile } from '../sim/pathfinding';
import { isPatientSuccessfullyRecovered, resolvePatientAppearance } from '../render/cosmetics';
import { MALADY_META } from '../render/spriteManifest';
import { SelectionState } from '../render/isoRenderer';
import { FixtureKind, LedgerCategory, SimCommand, SimState } from '../sim/types';
import { EFFECT_TYPE_LABELS, getUpgradeEntry, MALADY_SHORT_NAMES } from '../sim/upgrades';
import { DrawerMode } from './BuildToolbar';
import { BiusCommandDrawer } from './BiusCommandDrawer';
import { UpgradesAndProgramsDrawer } from './UpgradesAndProgramsDrawer';

interface InspectorPanelProps {
  state: SimState;
  drawer: DrawerMode;
  selection: SelectionState;
  onClose: () => void;
  onSelect: (sel: SelectionState) => void;
  onSelectFixtureToPlace: (kind: FixtureKind) => void;
  onOpenStaffDrawer: () => void;
  onCommand: (cmd: SimCommand) => void;
}

const CATEGORY_LABELS: Record<LedgerCategory, string> = {
  construction: 'Binaan & Pintu',
  furniture: 'Perabot & Naik Taraf',
  staffing: 'Staf Gantian',
  supplies: 'Bekalan Klinikal',
  stock: 'Stok Peralatan & Mesin',
  overhead: 'Utiliti & Peruntukan',
  income: 'Hasil & Geran Klinik',
  bius: 'Unit BIUS & PKD',
};

const PATIENT_STATE_LABELS: Record<string, string> = {
  arriving: 'Baru Tiba',
  walking: 'Berjalan',
  waiting: 'Menunggu',
  being_served: 'Sedang Dirawat',
  exiting: 'Menuju Keluar',
  finished: 'Selesai',
};

const STAFF_STATE_LABELS: Record<string, string> = {
  idle: 'Sedia',
  walking: 'Berjalan',
  serving: 'Merawat Pesakit',
  resting: 'Berehat',
  mopping: 'Mengemop Air',
  break_walking: 'Ke Bilik Rehat',
  deployed: 'Dikerah — Unit BIUS',
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  state,
  drawer,
  selection,
  onClose,
  onSelect,
  onSelectFixtureToPlace,
  onOpenStaffDrawer,
  onCommand,
}) => {
  const showDrawer = drawer !== 'none';
  const hasTileFlood =
    selection.kind === 'tile' &&
    selection.tile &&
    getTile(state, selection.tile.x, selection.tile.y)?.flooded;

  const showSelection =
    !showDrawer &&
    (selection.kind === 'room' ||
      selection.kind === 'patient' ||
      selection.kind === 'staff' ||
      Boolean(hasTileFlood));

  if (!showDrawer && !showSelection) return null;

  return (
    <aside className="pointer-events-auto fixed right-4 top-20 bottom-24 z-20 w-80 bg-[#F7F5EF]/96 backdrop-blur-sm border border-[#CFCAC0] rounded-xl shadow-sm flex flex-col overflow-hidden">
      {/* Upgrades Catalogue & Clinic Funding Programs Drawers */}
      {(drawer === 'upgrades' || drawer === 'programs') && (
        <UpgradesAndProgramsDrawer
          mode={drawer}
          state={state}
          onClose={onClose}
          onSelectFixtureToPlace={onSelectFixtureToPlace}
          onCommand={onCommand}
        />
      )}

      {/* Unit Tindak Balas BIUS Command Drawer */}
      {drawer === 'bius' && (
        <BiusCommandDrawer
          state={state}
          onClose={onClose}
          onOpenStaffDrawer={onOpenStaffDrawer}
          onCommand={onCommand}
        />
      )}

      {/* Staff & Relief Roster Drawer */}
      {drawer === 'staff' && (
        <>
          <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#143672]">Staf &amp; Gantian</h2>
            <button
              onClick={onClose}
              aria-label="Tutup panel staf"
              className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            <section className="space-y-2.5">
              <div className="text-xs font-semibold text-[#5A6A74]">
                Pasukan Bertugas ({state.staff.length})
              </div>
              {state.staff.map((st) => {
                const room = st.assignedRoomId
                  ? state.rooms.find((r) => r.id === st.assignedRoomId)
                  : null;
                const eligibleRooms = state.rooms.filter((r) =>
                  ROOM_DEFS[r.kind].eligibleRoles.includes(st.role)
                );
                return (
                  <div
                    key={st.id}
                    className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        onClick={() => onSelect({ kind: 'staff', id: st.id })}
                        className="text-left cursor-pointer hover:underline"
                      >
                        <div className="text-xs font-bold text-[#1A242B]">{st.name}</div>
                        <div className="text-[11px] text-[#5E6E78]">
                          {ROLE_SHORT_LABELS[st.role]} · {STAFF_STATE_LABELS[st.state]}
                        </div>
                      </button>
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums ${
                          st.fatigue >= 75 ? 'text-[#C0392B]' : 'text-[#4A5A64]'
                        }`}
                      >
                        Lesu {Math.round(st.fatigue)}%
                      </span>
                    </div>

                    <div className="text-[11px] text-[#4A5A64]">
                      {room ? `Stesen: ${room.name}` : st.role === 'general' ? 'Rondaan & kebersihan' : 'Belum ditugaskan'}
                      {' · '}
                      <span className="font-medium text-[#1D4E9E]">
                        {getStaffAvailabilityText(state, st)}
                      </span>
                    </div>

                    {st.pendingAssignedRoomId && (
                      <div className="text-[11px] text-[#1D4E9E] font-medium">
                        Pertukaran stesen dijadualkan selepas rawatan tamat.
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 pt-1">
                      {st.role !== 'general' && (
                        <select
                          aria-label={`Tugaskan ${st.name}`}
                          value={st.assignedRoomId ?? ''}
                          onChange={(e) =>
                            onCommand({
                              type: 'ASSIGN_STAFF',
                              staffId: st.id,
                              roomId: e.target.value === '' ? null : e.target.value,
                            })
                          }
                          className="flex-1 text-[11px] px-2 py-1 bg-[#F7F5EF] border border-[#CFCAC0] rounded text-[#1A242B]"
                        >
                          <option value="">Tiada Stesen</option>
                          {eligibleRooms.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      )}

                      {st.onBreak ? (
                        <button
                          onClick={() => onCommand({ type: 'END_STAFF_BREAK', staffId: st.id })}
                          className="px-2 py-1 text-[11px] font-semibold bg-[#1F6E61] text-white rounded hover:bg-[#17554B] whitespace-nowrap cursor-pointer"
                        >
                          Tamat Rehat
                        </button>
                      ) : (
                        <button
                          onClick={() => onCommand({ type: 'SEND_STAFF_BREAK', staffId: st.id })}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#ECE8DD] hover:bg-[#DFD9C9] text-[#2A3842] rounded whitespace-nowrap cursor-pointer"
                        >
                          <Coffee className="w-3 h-3" />
                          Rehat
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Relief Hire Roster */}
            <section className="space-y-2.5 pt-2 border-t border-[#DED9CC]">
              <div className="text-xs font-semibold text-[#5A6A74]">
                Senarai Staf Gantian (Bayaran bagi Satu Syif)
              </div>
              {state.reliefRoster.map((cand) => {
                const canAfford = state.cash >= cand.hireCost;
                return (
                  <div
                    key={cand.id}
                    className={`p-3 border rounded-lg space-y-1.5 ${
                      cand.hired ? 'bg-[#EFECE4] border-[#DCD7CA] opacity-70' : 'bg-white border-[#DED9CC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#1A242B]">{cand.name}</div>
                        <div className="text-[11px] text-[#5E6E78]">{ROLE_LABELS[cand.role]}</div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#1D4E9E] tabular-nums whitespace-nowrap">
                        RM {cand.hireCost}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4A5A64] leading-snug">{cand.trait}</p>
                    <div className="pt-1">
                      {cand.hired ? (
                        <span className="text-[11px] font-semibold text-[#1F6E61]">Sudah Dilantik</span>
                      ) : (
                        <button
                          disabled={!canAfford}
                          onClick={() => onCommand({ type: 'HIRE_RELIEF', candidateId: cand.id })}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                            canAfford
                              ? 'bg-[#1D4E9E] hover:bg-[#163D7D] text-white'
                              : 'bg-[#DFD9C9] text-[#7D8A94] cursor-not-allowed'
                          }`}
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Lantik Gantian
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        </>
      )}

      {/* Ledger Drawer */}
      {drawer === 'ledger' && (
        <>
          <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#143672]">Lejar Peruntukan (RM)</h2>
            <button
              onClick={onClose}
              aria-label="Tutup lejar"
              className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {(() => {
              const grant = computeProjectedPkdGrant(state);
              const pendingRm =
                (grant.paid ? 0 : grant.totalProjectedRm) +
                (state.economy.contract.status === 'active' ? state.economy.contract.payoutRm : 0);
              const totalIncomeReceived = state.ledger
                .filter((l) => l.category === 'income' && l.amount > 0)
                .reduce((a, b) => a + b.amount, 0);
              const totalSpent = state.ledger
                .filter((l) => l.amount < 0)
                .reduce((a, b) => a - b.amount, 0);
              return (
                <>
                  <div className="grid grid-cols-2 gap-3 pb-3 border-b border-[#DED9CC]">
                    <div>
                      <div className="text-[11px] text-[#5E6E78]">Tunai Semasa</div>
                      <div
                        className={`font-mono text-base font-bold tabular-nums ${
                          state.cash < 0 ? 'text-[#C0392B]' : 'text-[#143672]'
                        }`}
                      >
                        RM {state.cash.toLocaleString('en-MY')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#5E6E78]">Hasil Belum Diterima</div>
                      <div className="font-mono text-base font-bold tabular-nums text-[#1F6E61]">
                        +RM {pendingRm.toLocaleString('en-MY')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#5E6E78]">Jumlah Dibelanja</div>
                      <div className="font-mono text-xs font-semibold tabular-nums text-[#8E251B]">
                        -RM {totalSpent.toLocaleString('en-MY')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#5E6E78]">Hasil Diterima</div>
                      <div className="font-mono text-xs font-semibold tabular-nums text-[#1F6E61]">
                        +RM {totalIncomeReceived.toLocaleString('en-MY')}
                      </div>
                    </div>
                  </div>

                  {/* Category Totals */}
                  <div className="space-y-1.5 text-xs">
                    {(
                      ['construction', 'furniture', 'staffing', 'supplies', 'stock', 'overhead', 'bius'] as LedgerCategory[]
                    ).map((cat) => {
                      const spent = state.ledger
                        .filter((l) => l.category === cat && l.amount < 0)
                        .reduce((a, b) => a - b.amount, 0);
                      return (
                        <div key={cat} className="flex items-center justify-between">
                          <span className="text-[#4A5A64]">{CATEGORY_LABELS[cat]}</span>
                          <span className="font-mono font-semibold tabular-nums text-[#1A242B]">
                            RM {spent.toLocaleString('en-MY')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}

            <div className="border-t border-[#DED9CC] pt-3 space-y-2">
              <div className="text-xs font-semibold text-[#5A6A74]">Rekod Transaksi</div>
              <div className="space-y-1.5">
                {[...state.ledger].reverse().map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-2 text-[11px] py-1 border-b border-[#EAE5D8] last:border-0"
                  >
                    <div className="min-w-0">
                      <div className="text-[#1A242B] truncate">
                        {normalizeMalayDisplayText(entry.label)}
                      </div>
                      <div className="font-mono text-[10px] text-[#6E7E88] tabular-nums">
                        {formatGameClock(entry.tick)}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                        entry.amount >= 0 ? 'text-[#1F6E61]' : 'text-[#8E251B]'
                      }`}
                    >
                      {entry.amount >= 0 ? `+RM ${entry.amount}` : `-RM ${Math.abs(entry.amount)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Alerts & PA Log Drawer */}
      {drawer === 'alerts' && (
        <>
          <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#143672]">Amaran &amp; Pengumuman PA</h2>
            <button
              onClick={onClose}
              aria-label="Tutup amaran"
              className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5A6A74]">Amaran Operasi</div>
              {state.alerts.length === 0 ? (
                <p className="text-xs text-[#6B7A84]">Tiada amaran setakat ini.</p>
              ) : (
                state.alerts.map((al) => (
                  <div
                    key={al.id}
                    className="p-2.5 bg-white border border-[#DED9CC] rounded-lg text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1A242B]">
                        {normalizeMalayDisplayText(al.title)}
                      </span>
                      <span className="font-mono text-[10px] text-[#6E7E88] tabular-nums">
                        {formatGameClock(al.tick)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4A5A64] leading-snug">
                      {normalizeMalayDisplayText(al.detail)}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 border-t border-[#DED9CC] pt-3">
              <div className="text-xs font-semibold text-[#5A6A74]">Log Sistem PA</div>
              {[...state.paLog].reverse().map((pa) => (
                <div key={pa.id} className="text-[11px] py-1.5 border-b border-[#EAE5D8] last:border-0">
                  <span className="font-mono text-[10px] text-[#1D4E9E] mr-2 tabular-nums">
                    {formatGameClock(pa.tick)}
                  </span>
                  <span className="text-[#2A3842]">{normalizeMalayDisplayText(pa.text)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Room Inspector */}
      {!showDrawer && selection.kind === 'room' && (() => {
        const room = state.rooms.find((r) => r.id === selection.id);
        if (!room) return null;
        const rd = evaluateRoomReadiness(state, room);
        const def = ROOM_DEFS[room.kind];
        const assignedStaff = state.staff.filter((s) => s.assignedRoomId === room.id);
        const eligibleStaff = state.staff.filter((s) => def.eligibleRoles.includes(s.role));
        const activePatient = room.activePatientId
          ? state.patients.find((p) => p.id === room.activePatientId)
          : null;
        const queuedPatients = room.queue
          .map((id) => state.patients.find((p) => p.id === id))
          .filter(Boolean);
        const inboundPatients = room.reservations
          .map((id) => state.patients.find((p) => p.id === id))
          .filter(Boolean);

        const bottleneck = getRoomBottleneckInfo(state, room);
        const roomUpgrades = getRoomFixtures(state, room.id).filter(
          (f) => getUpgradeEntry(f.kind) !== undefined
        );
        const secondaryPatient = room.secondaryPatientId
          ? state.patients.find((p) => p.id === room.secondaryPatientId)
          : null;

        return (
          <>
            <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-sm text-[#143672]">{room.name}</h2>
                <div className="text-[11px] text-[#5E6E78]">
                  {def.fullLabel} · {room.w}×{room.h} petak
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Tutup pemeriksa bilik"
                className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* Status & Bottleneck Classification */}
              <div className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#5E6E78]">Status Bilik</span>
                  <span
                    className={`font-semibold ${
                      rd.operational ? 'text-[#1F6E61]' : 'text-[#C0392B]'
                    }`}
                  >
                    {rd.operational ? 'Beroperasi' : 'Belum Sedia'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#5E6E78]">Punca Kesesakan</span>
                  <span
                    className={`font-semibold ${
                      bottleneck.category === 'ok'
                        ? 'text-[#1F6E61]'
                        : bottleneck.category === 'staff'
                          ? 'text-[#C0392B]'
                          : bottleneck.category === 'equipment'
                            ? 'text-[#B86512]'
                            : 'text-[#1D4E9E]'
                    }`}
                  >
                    {bottleneck.label}
                  </span>
                </div>
                <div className="text-[11px] text-[#2A3842] leading-snug">
                  {bottleneck.detail}
                </div>
                {rd.missingFixtures.length > 0 && (
                  <div className="text-[11px] text-[#B84A24] pt-1">
                    Perabot wajib diperlukan:{' '}
                    {rd.missingFixtures.map((k) => FIXTURE_DEFS[k].label).join(', ')}
                  </div>
                )}
              </div>

              {/* Installed Room Upgrades & Specialist/Combo Equipment */}
              {roomUpgrades.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-[#4A5A64]">
                    Naik Taraf &amp; Peralatan ({roomUpgrades.length})
                  </div>
                  {roomUpgrades.map((fx) => {
                    const upg = getUpgradeEntry(fx.kind)!;
                    const fStatus = getRoomFixtureStatus(state, fx);
                    const hasStockTrack = upg.maxStock !== undefined && upg.restockCostRm !== undefined;
                    const curStock = fx.stock ?? 0;
                    const maxStock = fx.maxStock ?? upg.maxStock ?? 0;
                    const afterRestock = state.cash - (upg.restockCostRm ?? 0);
                    return (
                      <div
                        key={fx.id}
                        className="p-2.5 bg-white border border-[#DED9CC] rounded-lg space-y-1 text-[11px]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[#1A242B] leading-snug">
                            {upg.label}
                          </span>
                          <span
                            className={`font-semibold whitespace-nowrap shrink-0 ${
                              fStatus.code === 'in_use' || fStatus.code === 'active'
                                ? 'text-[#1F6E61]'
                                : fStatus.code === 'out_of_stock'
                                  ? 'text-[#B86512]'
                                  : 'text-[#C0392B]'
                            }`}
                          >
                            {fStatus.label}
                          </span>
                        </div>
                        <div className="text-[#4A5A64]">
                          {EFFECT_TYPE_LABELS[upg.effectType]} · {upg.effectSummary}
                        </div>
                        <div className="text-[#5E6E78]">{upg.eligibilityText}</div>
                        {hasStockTrack && (
                          <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#EAE5D8]">
                            <span className="font-mono tabular-nums text-[#2A3842]">
                              Stok: {curStock}/{maxStock}
                            </span>
                            {curStock < maxStock && (
                              <button
                                disabled={afterRestock < 0}
                                onClick={() => onCommand({ type: 'RESTOCK_FIXTURE', fixtureId: fx.id })}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                                  afterRestock >= 0
                                    ? 'bg-[#1F6E61] hover:bg-[#17554B] text-white'
                                    : 'bg-[#E5E0D3] text-[#8E9AA2] cursor-not-allowed'
                                }`}
                              >
                                <PackagePlus className="w-3 h-3" />
                                +{upg.restockBatch} (RM {upg.restockCostRm})
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Staff assignment */}
              {room.kind !== 'staff_rest' && (
                <div className="space-y-2">
                  <div className="font-semibold text-[#4A5A64]">Staf Ditugaskan</div>
                  {assignedStaff.length === 0 ? (
                    <div className="text-[11px] text-[#B84A24]">Tiada staf ditugaskan.</div>
                  ) : (
                    assignedStaff.map((st) => (
                      <div
                        key={st.id}
                        className="p-2.5 bg-white border border-[#DED9CC] rounded-lg flex items-center justify-between gap-2"
                      >
                        <button
                          onClick={() => onSelect({ kind: 'staff', id: st.id })}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <div className="font-semibold text-[#1A242B]">{st.name}</div>
                          <div className="text-[11px] text-[#5E6E78]">
                            Lesu {Math.round(st.fatigue)}% · {getStaffAvailabilityText(state, st)}
                          </div>
                        </button>
                      </div>
                    ))
                  )}

                  {eligibleStaff.length > 0 && (
                    <div className="pt-1">
                      <label className="block text-[11px] text-[#5E6E78] mb-1">
                        Tugaskan / Pindah Staf Berkelayakan
                      </label>
                      <select
                        value={assignedStaff[0]?.id ?? ''}
                        onChange={(e) => {
                          if (e.target.value) {
                            onCommand({
                              type: 'ASSIGN_STAFF',
                              staffId: e.target.value,
                              roomId: room.id,
                            });
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CFCAC0] rounded-md text-[#1A242B]"
                      >
                        <option value="">-- Pilih staf --</option>
                        {eligibleStaff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.state === 'serving' ? 'sibuk — pindah selepas tamat' : STAFF_STATE_LABELS[s.state]})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Active Patient(s) */}
              {room.kind !== 'staff_rest' && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-[#4A5A64]">
                    {room.kind === 'observation' && secondaryPatient
                      ? 'Pesakit Dipantau (2 Tempat)'
                      : 'Pesakit Semasa'}
                  </div>
                  {activePatient ? (
                    <button
                      onClick={() => onSelect({ kind: 'patient', id: activePatient.id })}
                      className="w-full text-left p-2.5 bg-white border border-[#DED9CC] hover:border-[#1D4E9E] rounded-lg space-y-1.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#1A242B]">
                          #{activePatient.queueNumber} {activePatient.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#1F6E61] tabular-nums">
                          {room.serviceDurationTicks > 0
                            ? Math.round((room.serviceProgressTicks / room.serviceDurationTicks) * 100)
                            : 0}
                          %
                        </span>
                      </div>
                      {activePatient.treatmentNotice && (
                        <div className="text-[10px] font-medium text-[#1D4E9E]">
                          {activePatient.treatmentNotice}
                        </div>
                      )}
                      <div className="h-1.5 w-full bg-[#E6E1D5] rounded-full overflow-hidden">
                        <div
                          className={room.activeUsedCombined ? 'h-full bg-[#7B4FA3]' : 'h-full bg-[#1F6E61]'}
                          style={{
                            width: `${
                              room.serviceDurationTicks > 0
                                ? Math.min(100, (room.serviceProgressTicks / room.serviceDurationTicks) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </button>
                  ) : !secondaryPatient ? (
                    <div className="text-[11px] text-[#6E7E88]">Kosong</div>
                  ) : null}

                  {secondaryPatient && (
                    <button
                      onClick={() => onSelect({ kind: 'patient', id: secondaryPatient.id })}
                      className="w-full text-left p-2.5 bg-white border border-[#C6D8EB] hover:border-[#1D4E9E] rounded-lg space-y-1.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#1A242B]">
                          #{secondaryPatient.queueNumber} {secondaryPatient.name} (Kerusi 2)
                        </span>
                        <span className="font-mono text-[11px] text-[#1D4E9E] tabular-nums">
                          {room.secondaryDurationTicks > 0
                            ? Math.round((room.secondaryProgressTicks / room.secondaryDurationTicks) * 100)
                            : 0}
                          %
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#E6E1D5] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#2B6CB0]"
                          style={{
                            width: `${
                              room.secondaryDurationTicks > 0
                                ? Math.min(100, (room.secondaryProgressTicks / room.secondaryDurationTicks) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </button>
                  )}
                </div>
              )}

              {/* Waiting & Inbound Queues */}
              {room.kind !== 'staff_rest' && (
                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#DED9CC]">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#4A5A64]">
                      Menunggu ({queuedPatients.length})
                    </div>
                    {queuedPatients.length === 0 ? (
                      <div className="text-[11px] text-[#7B8A94]">Tiada</div>
                    ) : (
                      queuedPatients.map((p) =>
                        p ? (
                          <button
                            key={p.id}
                            onClick={() => onSelect({ kind: 'patient', id: p.id })}
                            className="block w-full text-left text-[11px] text-[#1D4E9E] hover:underline truncate cursor-pointer"
                          >
                            #{p.queueNumber} {p.name}
                            {p.priority > 0 ? ' (SEGERA)' : ''}
                          </button>
                        ) : null
                      )
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#4A5A64]">
                      Dalam Perjalanan ({inboundPatients.length})
                    </div>
                    {inboundPatients.length === 0 ? (
                      <div className="text-[11px] text-[#7B8A94]">Tiada</div>
                    ) : (
                      inboundPatients.map((p) =>
                        p ? (
                          <button
                            key={p.id}
                            onClick={() => onSelect({ kind: 'patient', id: p.id })}
                            className="block w-full text-left text-[11px] text-[#4A5A64] hover:underline truncate cursor-pointer"
                          >
                            #{p.queueNumber} {p.name}
                          </button>
                        ) : null
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Deferred Furniture Edits */}
              {room.deferredEdits.length > 0 && (
                <div className="p-2.5 bg-[#FEF8EC] border border-[#E0BE7E] rounded-lg space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#7A4B0A]">
                    Suntingan Tertangguh ({room.deferredEdits.length})
                  </div>
                  {room.deferredEdits.map((ed) => (
                    <div key={ed.id} className="flex items-center justify-between text-[11px]">
                      <span>
                        {FIXTURE_DEFS[ed.kind].shortLabel} (RM {ed.cost})
                      </span>
                      <button
                        onClick={() =>
                          onCommand({ type: 'CANCEL_DEFERRED_EDIT', roomId: room.id, editId: ed.id })
                        }
                        className="text-[#8E251B] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Batal
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Room Close / Reopen Toggle */}
              {room.kind !== 'registration' && (
                <div className="pt-2 border-t border-[#DED9CC] flex items-center justify-between">
                  <span className="text-[11px] text-[#5E6E78] font-mono tabular-nums">
                    Diselesaikan: {room.totalServed}
                  </span>
                  <button
                    onClick={() => onCommand({ type: 'TOGGLE_ROOM_CLOSED', roomId: room.id })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-[#ECE8DD] border border-[#CFCAC0] rounded-md text-[#1A242B] cursor-pointer"
                  >
                    {room.closed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {room.closed ? 'Buka Semula' : 'Tutup Sementara'}
                  </button>
                </div>
              )}
            </div>
          </>
        );
      })()}

      {/* Patient Inspector */}
      {!showDrawer && selection.kind === 'patient' && (() => {
        const p = state.patients.find((pt) => pt.id === selection.id);
        if (!p) return null;
        const waitMins = Math.round((p.totalWaitTicks / TICKS_PER_GAME_MINUTE) * 10) / 10;
        const nextService = p.route[p.routeIndex];
        const appearance = resolvePatientAppearance(state.seed, p.id, p.maladies);
        const recovered = isPatientSuccessfullyRecovered(p);
        return (
          <>
            <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-sm text-[#143672]">
                  #{p.queueNumber} · {p.name}
                </h2>
                <div className="text-[11px] text-[#5E6E78] flex items-center gap-1.5">
                  <span>Aliran {STREAM_LABELS[p.stream]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{recovered ? 'Pulih & Discaj' : PATIENT_STATE_LABELS[p.state]}</span>
                  {p.stream === 'urgent' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-[#C0392B]">SEGERA</span>
                    </>
                  )}
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Tutup pemeriksa pesakit"
                className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* Fictional Malady / Kes Gabungan Treatment Requirements & Progress */}
              <div className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#5E6E78]">
                    {appearance.isCombined ? 'Kes Gabungan' : 'Simptom Fiksyen'}
                  </span>
                  {recovered ? (
                    <span className="text-[11px] font-semibold text-[#1F6E61]">
                      Pulih ({MALADY_META[appearance.recoveredId].name})
                    </span>
                  ) : appearance.isCombined ? (
                    <span className="text-[11px] font-semibold text-[#1D4E9E]">
                      {p.treatmentRouteMode === 'combined'
                        ? 'Rawatan Gabungan'
                        : 'Rawatan berperingkat'}
                    </span>
                  ) : null}
                </div>
                <div className="font-semibold text-[#1A242B]">
                  {appearance.maladyNames.join(' + ')}
                </div>
                <div className="space-y-1 pt-1 border-t border-[#EAE5D8] text-[11px]">
                  {p.treatmentReqs.map((req) => {
                    const isActiveNow = p.activeTreatmentMaladies.includes(req.malady);
                    return (
                      <div key={req.malady} className="flex items-center justify-between gap-2">
                        <span className="text-[#2A3842] truncate">
                          {MALADY_SHORT_NAMES[req.malady]}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                            req.completed
                              ? 'text-[#1F6E61]'
                              : isActiveNow
                                ? 'text-[#1D4E9E]'
                                : 'text-[#6E7E88]'
                          }`}
                        >
                          {req.completed && <CheckCircle2 className="w-3 h-3" />}
                          {req.completed ? 'Selesai' : isActiveNow ? 'Sedang dirawat' : 'Belum dirawat'}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {p.treatmentNotice && (
                  <div className="text-[11px] text-[#1D4E9E] font-medium pt-0.5">
                    Nota: {p.treatmentNotice}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-white border border-[#DED9CC] rounded-lg">
                <div>
                  <div className="text-[11px] text-[#5E6E78]">Hentian Seterusnya</div>
                  <div className="font-semibold text-[#1A242B] mt-0.5">
                    {nextService ? SERVICE_LABELS[nextService] : 'Pintu Keluar'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5E6E78]">Masa Menunggu</div>
                  <div className="font-mono font-semibold text-[#1A242B] tabular-nums mt-0.5">
                    {waitMins} minit
                  </div>
                </div>
              </div>

              {/* Patience Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#5E6E78]">Kesabaran</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {Math.round((p.patience / p.maxPatience) * 100)}%
                  </span>
                </div>
                <div className="h-2 w-full bg-[#E5E0D3] rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      p.patience / p.maxPatience < 0.3
                        ? 'bg-[#C0392B]'
                        : p.patience / p.maxPatience < 0.6
                        ? 'bg-[#D98218]'
                        : 'bg-[#1F6E61]'
                    }`}
                    style={{ width: `${Math.max(0, (p.patience / p.maxPatience) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Delay Reason */}
              {p.delayReason && (
                <div className="p-3 bg-[#FEF8EC] border border-[#E0BE7E] rounded-lg text-[11px] text-[#6E4409]">
                  <span className="font-semibold">Sebab Kelewatan: </span>
                  {p.delayReason}
                </div>
              )}

              {/* Route Checklist */}
              <div className="space-y-2">
                <div className="font-semibold text-[#4A5A64]">Laluan Perkhidmatan</div>
                <ol className="space-y-1.5">
                  {p.route.map((step, idx) => {
                    const done = idx < p.routeIndex;
                    const current = idx === p.routeIndex && p.state !== 'exiting' && p.state !== 'finished';
                    return (
                      <li
                        key={`${step}_${idx}`}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded border text-[11px] ${
                          done
                            ? 'bg-[#EAF3F0] border-[#BBDAD0] text-[#1F6E61]'
                            : current
                            ? 'bg-white border-[#1D4E9E] text-[#143672] font-semibold'
                            : 'bg-[#F5F2EA] border-[#E0DBD0] text-[#6E7E88]'
                        }`}
                      >
                        <span>
                          {idx + 1}. {SERVICE_LABELS[step]}
                        </span>
                        <span>{done ? 'Selesai' : current ? 'Semasa' : 'Menunggu'}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          </>
        );
      })()}

      {/* Staff Inspector */}
      {!showDrawer && selection.kind === 'staff' && (() => {
        const st = state.staff.find((s) => s.id === selection.id);
        if (!st) return null;
        const eligibleRooms = state.rooms.filter((r) =>
          ROOM_DEFS[r.kind].eligibleRoles.includes(st.role)
        );
        const hasFlood = state.tiles.some((t) => t.flooded);
        return (
          <>
            <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-sm text-[#143672]">{st.name}</h2>
                <div className="text-[11px] text-[#5E6E78]">
                  {ROLE_LABELS[st.role]} {st.isRelief ? '· Gantian' : '· Tetap'}
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Tutup pemeriksa staf"
                className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              <p className="text-[11px] text-[#4A5A64]">{st.trait}</p>

              <div className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#5E6E78]">Aktiviti</span>
                  <span className="font-semibold text-[#1A242B]">{STAFF_STATE_LABELS[st.state]}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5E6E78]">Ketersediaan</span>
                  <span className="font-semibold text-[#1D4E9E]">
                    {getStaffAvailabilityText(state, st)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5E6E78]">Kelesuan</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {Math.round(st.fatigue)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5E6E78]">Selesai Dilayan</span>
                  <span className="font-mono font-semibold tabular-nums">{st.servedCount}</span>
                </div>
              </div>

              {st.role !== 'general' && (
                <div className="space-y-1.5">
                  <label className="block font-semibold text-[#4A5A64]">Stesen Bertugas</label>
                  <select
                    value={st.assignedRoomId ?? ''}
                    onChange={(e) =>
                      onCommand({
                        type: 'ASSIGN_STAFF',
                        staffId: st.id,
                        roomId: e.target.value === '' ? null : e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#CFCAC0] rounded-md"
                  >
                    <option value="">Tiada Stesen</option>
                    {eligibleRooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  {st.state === 'serving' && (
                    <p className="text-[11px] text-[#5E6E78]">
                      Pertukaran stesen akan bermula selepas rawatan semasa selesai.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {st.onBreak ? (
                  <button
                    onClick={() => onCommand({ type: 'END_STAFF_BREAK', staffId: st.id })}
                    className="px-3 py-1.5 bg-[#1F6E61] text-white font-semibold rounded-md cursor-pointer"
                  >
                    Tamat Rehat
                  </button>
                ) : (
                  <button
                    onClick={() => onCommand({ type: 'SEND_STAFF_BREAK', staffId: st.id })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#ECE8DD] hover:bg-[#DFD9C9] text-[#1A242B] font-semibold rounded-md cursor-pointer"
                  >
                    <Coffee className="w-3.5 h-3.5" />
                    Hantar Rehat
                  </button>
                )}

                {st.role === 'general' && hasFlood && (
                  <button
                    onClick={() => onCommand({ type: 'DISPATCH_MOP', staffId: st.id })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1D4E9E] hover:bg-[#163D7D] text-white font-semibold rounded-md cursor-pointer"
                  >
                    <Droplets className="w-3.5 h-3.5" />
                    Mop Laluan Banjir
                  </button>
                )}
              </div>
            </div>
          </>
        );
      })()}

      {/* Flooded Tile Inspector */}
      {!showDrawer && hasTileFlood && selection.tile && (() => {
        const tile = getTile(state, selection.tile.x, selection.tile.y)!;
        return (
          <>
            <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
              <h2 className="font-display font-bold text-sm text-[#143672]">
                Laluan Bertakung ({tile.x}, {tile.y})
              </h2>
              <button
                onClick={onClose}
                aria-label="Tutup"
                className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <p className="text-[#3A4A54] leading-relaxed">
                Air hujan lebat menakung di laluan berbumbung. Pesakit terpaksa melencong melalui koridor timur sehingga dibersihkan.
              </p>
              <div className="font-mono text-[11px] tabular-nums text-[#1D4E9E]">
                Kemajuan mop: {Math.round(tile.mopProgress)}%
              </div>
              <button
                onClick={() => onCommand({ type: 'DISPATCH_MOP', tile: { x: tile.x, y: tile.y } })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1D4E9E] hover:bg-[#163D7D] text-white font-semibold rounded-md cursor-pointer"
              >
                <Droplets className="w-4 h-4" />
                Hantar Pekerja Am (Mop)
              </button>
            </div>
          </>
        );
      })()}
    </aside>
  );
};
