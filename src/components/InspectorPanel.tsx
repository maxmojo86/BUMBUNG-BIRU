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
import { getPatientWaitingReasonBm } from '../sim/classicTutorial';
import { getTile } from '../sim/pathfinding';
import {
  isPatientSuccessfullyRecovered,
  resolvePatientAppearance,
  resolveStaffAppearance,
} from '../render/cosmetics';
import { MALADY_META } from '../render/spriteManifest';
import { SelectionState } from '../render/isoRenderer';
import { FixtureKind, LedgerCategory, SimCommand, SimState } from '../sim/types';
import { EFFECT_TYPE_LABELS, getUpgradeEntry, MALADY_SHORT_NAMES } from '../sim/upgrades';
import {
  getActorMoodExpression,
  getActorMoodLabelBm,
  getActorMoodValue,
} from '../dialogue/dialogueEngine';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { ActorHeadPortrait } from './ActorHeadPortrait';
import { DrawerMode } from './BuildToolbar';
import { BiusCommandDrawer } from './BiusCommandDrawer';
import { AtlasButton, AtlasProgressBar } from './SkinnedUi';
import { UpgradesAndProgramsDrawer } from './UpgradesAndProgramsDrawer';

interface InspectorPanelProps {
  theme: VisualTheme;
  state: SimState;
  drawer: DrawerMode;
  selection: SelectionState;
  selectedBiusSquadIds: string[];
  isDeployingBius: boolean;
  reserveBottomBiusBar?: boolean;
  onChangeSelectedBiusSquadIds: (nextIds: string[]) => void;
  onDeployBiusOperation: (cmd: Extract<SimCommand, { type: 'DEPLOY_BIUS_OPERATION' }>) => void;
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
  theme,
  state,
  drawer,
  selection,
  selectedBiusSquadIds,
  isDeployingBius,
  reserveBottomBiusBar = false,
  onChangeSelectedBiusSquadIds,
  onDeployBiusOperation,
  onClose,
  onSelect,
  onSelectFixtureToPlace,
  onOpenStaffDrawer,
  onCommand,
}) => {
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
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
    <aside
      data-ui-theme={theme}
      data-testid="inspector-panel"
      className={`pointer-events-auto fixed right-2 sm:right-4 top-[66px] z-30 w-80 sm:w-96 max-w-[calc(100vw-1rem)] backdrop-blur-sm border rounded-xl shadow-md flex flex-col overflow-hidden ui-theme-transition ${pal.panelSurface}`}
      style={{
        bottom: reserveBottomBiusBar
          ? 'calc(8.75rem + env(safe-area-inset-bottom))'
          : 'calc(4.75rem + env(safe-area-inset-bottom))',
      }}
    >
      {/* Upgrades Catalogue & Clinic Funding Programs Drawers */}
      {(drawer === 'upgrades' || drawer === 'programs') && (
        <UpgradesAndProgramsDrawer
          theme={theme}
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
          theme={theme}
          state={state}
          selectedStaffIds={selectedBiusSquadIds}
          isDeploying={isDeployingBius}
          onChangeSelectedStaffIds={onChangeSelectedBiusSquadIds}
          onDeployOperation={onDeployBiusOperation}
          onClose={onClose}
          onOpenStaffDrawer={onOpenStaffDrawer}
          onCommand={onCommand}
        />
      )}

      {/* Staff & Relief Roster Drawer */}
      {drawer === 'staff' && (
        <>
          <div className={`px-4 py-2 border-b flex items-center justify-between ${pal.borderSubtle}`}>
            <h2 className={`font-display font-bold text-sm ${pal.titleText}`}>Staf &amp; Gantian</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel staf"
              className={`min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded cursor-pointer ${pal.mutedText} hover:opacity-100`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto game-scroll p-4 space-y-5">
            <section className="space-y-2.5">
              <div className={`text-xs font-semibold ${pal.mutedText}`}>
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
                    className={`p-3 border rounded-lg space-y-2 ${pal.cardSurface}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelect({ kind: 'staff', id: st.id })}
                        className="text-left cursor-pointer hover:underline"
                      >
                        <div className="text-xs font-bold">{st.name}</div>
                        <div className={`text-[11px] ${pal.mutedText}`}>
                          {ROLE_SHORT_LABELS[st.role]} · {STAFF_STATE_LABELS[st.state]}
                        </div>
                      </button>
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums ${
                          st.fatigue >= 75 ? pal.dangerText : pal.mutedText
                        }`}
                      >
                        Lesu {Math.round(st.fatigue)}%
                      </span>
                    </div>

                    <div className={`text-[11px] ${pal.bodyText}`}>
                      {room ? `Stesen: ${room.name}` : st.role === 'general' ? 'Rondaan & kebersihan' : 'Belum ditugaskan'}
                      {' · '}
                      <span className={`font-medium ${pal.accentText}`}>
                        {getStaffAvailabilityText(state, st)}
                      </span>
                    </div>

                    {st.pendingAssignedRoomId && (
                      <div className={`text-[11px] font-medium ${pal.accentText}`}>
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
                          className={`flex-1 text-[11px] px-2 py-1 border rounded ${pal.inputBg}`}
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
                          type="button"
                          onClick={() => onCommand({ type: 'END_STAFF_BREAK', staffId: st.id })}
                          className="px-2 py-1 text-[11px] font-semibold bg-[#1F6E61] text-white rounded hover:bg-[#17554B] whitespace-nowrap cursor-pointer"
                        >
                          Tamat Rehat
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onCommand({ type: 'SEND_STAFF_BREAK', staffId: st.id })}
                          className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer ${pal.tabInactive}`}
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
            <section className={`space-y-2.5 pt-2 border-t ${pal.borderSubtle}`}>
              <div className={`text-xs font-semibold ${pal.mutedText}`}>
                Senarai Staf Gantian (Bayaran bagi Satu Syif)
              </div>
              {state.reliefRoster.map((cand) => {
                const canAfford = state.cash >= cand.hireCost;
                return (
                  <div
                    key={cand.id}
                    className={`p-3 border rounded-lg space-y-1.5 ${
                      cand.hired ? `${pal.cardMutedSurface} opacity-75` : pal.cardSurface
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold">{cand.name}</div>
                        <div className={`text-[11px] ${pal.mutedText}`}>{ROLE_LABELS[cand.role]}</div>
                      </div>
                      <span className={`font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${pal.accentText}`}>
                        RM {cand.hireCost}
                      </span>
                    </div>
                    <p className={`text-[11px] leading-snug ${pal.bodyText}`}>{cand.trait}</p>
                    <div className="pt-1">
                      {cand.hired ? (
                        <span className={`text-[11px] font-semibold ${pal.positiveText}`}>Sudah Dilantik</span>
                      ) : (
                        <AtlasButton
                          theme={theme}
                          skin="primary"
                          disabled={!canAfford}
                          onClick={() => onCommand({ type: 'HIRE_RELIEF', candidateId: cand.id })}
                          className="!min-h-[32px] !py-1"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Lantik Gantian
                        </AtlasButton>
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
          <div className={`px-4 py-3 border-b flex items-center justify-between ${pal.borderSubtle}`}>
            <h2 className={`font-display font-bold text-sm ${pal.titleText}`}>Lejar Peruntukan (RM)</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup lejar"
              className={`p-1 rounded cursor-pointer ${pal.mutedText} hover:opacity-100`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto game-scroll p-4 space-y-4">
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
                  <div className={`grid grid-cols-2 gap-3 pb-3 border-b ${pal.borderSubtle}`}>
                    <div>
                      <div className={`text-[11px] ${pal.mutedText}`}>Baki Tunai</div>
                      <div
                        className={`font-mono text-base font-bold tabular-nums ${
                          state.cash < 0 ? pal.dangerText : pal.titleText
                        }`}
                      >
                        RM {state.cash.toLocaleString('en-MY')}
                      </div>
                    </div>
                    <div>
                      <div className={`text-[11px] ${pal.mutedText}`}>Lebihan Operasi (60m)</div>
                      <div
                        className={`font-mono text-base font-bold tabular-nums ${
                          state.bius.rollingSurplusPerMin > 0
                            ? pal.positiveText
                            : state.bius.rollingSurplusPerMin < 0
                              ? pal.dangerText
                              : pal.titleText
                        }`}
                      >
                        {state.bius.rollingSurplusPerMin >= 0 ? '+' : ''}RM{' '}
                        {state.bius.rollingSurplusPerMin.toFixed(2)}/m
                      </div>
                    </div>
                    <div>
                      <div className={`text-[11px] ${pal.mutedText}`}>Anggaran Bonus Tutup</div>
                      <div className={`font-mono text-xs font-semibold tabular-nums ${pal.positiveText}`}>
                        +RM {pendingRm.toLocaleString('en-MY')}
                      </div>
                    </div>
                    <div>
                      <div className={`text-[11px] ${pal.mutedText}`}>Hasil Diterima / Dibelanja</div>
                      <div className="font-mono text-xs font-semibold tabular-nums">
                        <span className={pal.positiveText}>+RM {totalIncomeReceived.toLocaleString('en-MY')}</span>
                        {' / '}
                        <span className={pal.dangerText}>-RM {totalSpent.toLocaleString('en-MY')}</span>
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
                          <span className={pal.bodyText}>{CATEGORY_LABELS[cat]}</span>
                          <span className="font-mono font-semibold tabular-nums">
                            RM {spent.toLocaleString('en-MY')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}

            <div className={`border-t pt-3 space-y-2 ${pal.borderSubtle}`}>
              <div className={`text-xs font-semibold ${pal.mutedText}`}>Rekod Transaksi</div>
              <div className="space-y-1.5">
                {[...state.ledger].reverse().map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex items-start justify-between gap-2 text-[11px] py-1 border-b last:border-0 ${pal.borderSubtle}`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{normalizeMalayDisplayText(entry.label)}</div>
                      <div className={`font-mono text-[10px] tabular-nums ${pal.mutedText}`}>
                        {formatGameClock(entry.tick)}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                        entry.amount >= 0 ? pal.positiveText : pal.dangerText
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
          <div className={`px-4 py-3 border-b flex items-center justify-between ${pal.borderSubtle}`}>
            <h2 className={`font-display font-bold text-sm ${pal.titleText}`}>Amaran &amp; Pengumuman PA</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup amaran"
              className={`p-1 rounded cursor-pointer ${pal.mutedText} hover:opacity-100`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto game-scroll p-4 space-y-4">
            <div className="space-y-2">
              <div className={`text-xs font-semibold ${pal.mutedText}`}>Amaran Operasi</div>
              {state.alerts.length === 0 ? (
                <p className={`text-xs ${pal.mutedText}`}>Tiada amaran setakat ini.</p>
              ) : (
                state.alerts.map((al) => (
                  <div
                    key={al.id}
                    className={`p-2.5 border rounded-lg text-xs space-y-1 ${pal.cardSurface}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{normalizeMalayDisplayText(al.title)}</span>
                      <span className={`font-mono text-[10px] tabular-nums ${pal.mutedText}`}>
                        {formatGameClock(al.tick)}
                      </span>
                    </div>
                    <p className={`text-[11px] leading-snug ${pal.bodyText}`}>
                      {normalizeMalayDisplayText(al.detail)}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className={`space-y-2 border-t pt-3 ${pal.borderSubtle}`}>
              <div className={`text-xs font-semibold ${pal.mutedText}`}>Log Sistem PA</div>
              {[...state.paLog].reverse().map((pa) => (
                <div key={pa.id} className={`text-[11px] py-1.5 border-b last:border-0 ${pal.borderSubtle}`}>
                  <span className={`font-mono text-[10px] mr-2 tabular-nums ${pal.accentText}`}>
                    {formatGameClock(pa.tick)}
                  </span>
                  <span className={pal.bodyText}>{normalizeMalayDisplayText(pa.text)}</span>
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
          (f) => getUpgradeEntry(f.kind) !== null
        );
        const secondaryPatient = room.secondaryPatientId
          ? state.patients.find((p) => p.id === room.secondaryPatientId)
          : null;

        const primaryPct =
          room.serviceDurationTicks > 0
            ? Math.min(100, (room.serviceProgressTicks / room.serviceDurationTicks) * 100)
            : 0;
        const secondaryPct =
          room.secondaryDurationTicks > 0
            ? Math.min(100, (room.secondaryProgressTicks / room.secondaryDurationTicks) * 100)
            : 0;

        return (
          <>
            <div className={`px-4 py-3 border-b flex items-center justify-between ${pal.borderSubtle}`}>
              <div>
                <h2 className={`font-display font-bold text-sm ${pal.titleText}`}>{room.name}</h2>
                <div className={`text-[11px] ${pal.mutedText}`}>
                  {def.fullLabel} · {room.w}×{room.h} petak
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pemeriksa bilik"
                className={`p-1 rounded cursor-pointer ${pal.mutedText} hover:opacity-100`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto game-scroll p-4 space-y-4 text-xs">
              {/* Status & Bottleneck Classification */}
              <div className={`p-3 border rounded-lg space-y-1.5 ${pal.cardSurface}`}>
                <div className="flex items-center justify-between">
                  <span className={pal.mutedText}>Status Bilik</span>
                  <span className={`font-semibold ${rd.operational ? pal.positiveText : pal.dangerText}`}>
                    {rd.operational ? 'Beroperasi' : 'Belum Sedia'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className={pal.mutedText}>Punca Kesesakan</span>
                  <span
                    className={`font-semibold ${
                      bottleneck.category === 'ok'
                        ? pal.positiveText
                        : bottleneck.category === 'staff'
                          ? pal.dangerText
                          : bottleneck.category === 'equipment'
                            ? pal.warnText
                            : pal.accentText
                    }`}
                  >
                    {bottleneck.label}
                  </span>
                </div>
                <div className={`text-[11px] leading-snug ${pal.bodyText}`}>
                  {bottleneck.detail}
                </div>
                {rd.missingFixtures.length > 0 && (
                  <div className={`text-[11px] pt-1 ${pal.warnText}`}>
                    Perabot wajib diperlukan:{' '}
                    {rd.missingFixtures.map((k) => FIXTURE_DEFS[k].label).join(', ')}
                  </div>
                )}
              </div>

              {/* Installed Room Upgrades & Specialist/Combo Equipment */}
              {roomUpgrades.length > 0 && (
                <div className="space-y-2">
                  <div className={`font-semibold ${pal.mutedText}`}>
                    Naik Taraf &amp; Peralatan ({roomUpgrades.length})
                  </div>
                  {roomUpgrades.map((fx) => {
                    const upg = getUpgradeEntry(fx.kind);
                    if (!upg) return null;
                    const fStatus = getRoomFixtureStatus(state, fx);
                    const hasStockTrack = upg.maxStock !== undefined && upg.restockCostRm !== undefined;
                    const curStock = fx.stock ?? 0;
                    const maxStock = fx.maxStock ?? upg.maxStock ?? 0;
                    const afterRestock = state.cash - (upg.restockCostRm ?? 0);
                    return (
                      <div
                        key={fx.id}
                        className={`p-2.5 border rounded-lg space-y-1 text-[11px] ${pal.cardSurface}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold leading-snug">{upg.label}</span>
                          <span
                            className={`font-semibold whitespace-nowrap shrink-0 ${
                              fStatus.code === 'in_use' || fStatus.code === 'active'
                                ? pal.positiveText
                                : fStatus.code === 'out_of_stock'
                                  ? pal.warnText
                                  : pal.dangerText
                            }`}
                          >
                            {fStatus.label}
                          </span>
                        </div>
                        <div className={pal.bodyText}>
                          {EFFECT_TYPE_LABELS[upg.effectType]} · {upg.effectSummary}
                        </div>
                        <div className={pal.mutedText}>{upg.eligibilityText}</div>
                        {hasStockTrack && (
                          <div className={`pt-1 flex items-center justify-between gap-2 border-t ${pal.borderSubtle}`}>
                            <span className="font-mono tabular-nums">
                              Stok: {curStock}/{maxStock}
                            </span>
                            {curStock < maxStock && (
                              <button
                                type="button"
                                disabled={afterRestock < 0}
                                onClick={() => onCommand({ type: 'RESTOCK_FIXTURE', fixtureId: fx.id })}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                                  afterRestock >= 0
                                    ? 'bg-[#1F6E61] hover:bg-[#17554B] text-white'
                                    : 'bg-[#CBD5E1]/30 text-[#8E9AA2] cursor-not-allowed'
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
                  <div className={`font-semibold ${pal.mutedText}`}>Staf Ditugaskan</div>
                  {assignedStaff.length === 0 ? (
                    <div className={`text-[11px] ${pal.warnText}`}>Tiada staf ditugaskan.</div>
                  ) : (
                    assignedStaff.map((st) => (
                      <div
                        key={st.id}
                        className={`p-2.5 border rounded-lg flex items-center justify-between gap-2 ${pal.cardSurface}`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelect({ kind: 'staff', id: st.id })}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <div className="font-semibold">{st.name}</div>
                          <div className={`text-[11px] ${pal.mutedText}`}>
                            Lesu {Math.round(st.fatigue)}% · {getStaffAvailabilityText(state, st)}
                          </div>
                        </button>
                      </div>
                    ))
                  )}

                  {eligibleStaff.length > 0 && (
                    <div className="pt-1">
                      <label className={`block text-[11px] mb-1 ${pal.mutedText}`}>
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
                        className={`w-full px-2.5 py-1.5 text-xs border rounded-md ${pal.inputBg}`}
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
                  <div className={`font-semibold ${pal.mutedText}`}>
                    {room.kind === 'observation' && secondaryPatient
                      ? 'Pesakit Dipantau (2 Tempat)'
                      : 'Pesakit Semasa'}
                  </div>
                  {activePatient ? (
                    <button
                      type="button"
                      onClick={() => onSelect({ kind: 'patient', id: activePatient.id })}
                      className={`w-full text-left p-2.5 border rounded-lg space-y-1.5 cursor-pointer hover:border-[#38BDF8] ${pal.cardSurface}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          #{activePatient.queueNumber} {activePatient.name}
                        </span>
                        <span className={`font-mono text-[11px] tabular-nums ${pal.positiveText}`}>
                          {Math.round(primaryPct)}%
                        </span>
                      </div>
                      {activePatient.treatmentNotice && (
                        <div className={`text-[10px] font-medium ${pal.accentText}`}>
                          {activePatient.treatmentNotice}
                        </div>
                      )}
                      <AtlasProgressBar
                        theme={theme}
                        percent={primaryPct}
                        tone={room.activeUsedCombined ? 'purple' : 'positive'}
                        heightPx={12}
                        ariaLabel="Kemajuan rawatan pesakit semasa"
                      />
                    </button>
                  ) : !secondaryPatient ? (
                    <div className={`text-[11px] ${pal.mutedText}`}>Kosong</div>
                  ) : null}

                  {secondaryPatient && (
                    <button
                      type="button"
                      onClick={() => onSelect({ kind: 'patient', id: secondaryPatient.id })}
                      className={`w-full text-left p-2.5 border rounded-lg space-y-1.5 cursor-pointer ${pal.cardSurface}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          #{secondaryPatient.queueNumber} {secondaryPatient.name} (Kerusi 2)
                        </span>
                        <span className={`font-mono text-[11px] tabular-nums ${pal.accentText}`}>
                          {Math.round(secondaryPct)}%
                        </span>
                      </div>
                      <AtlasProgressBar
                        theme={theme}
                        percent={secondaryPct}
                        tone="accent"
                        heightPx={12}
                        ariaLabel="Kemajuan pemerhatian kerusi kedua"
                      />
                    </button>
                  )}
                </div>
              )}

              {/* Waiting & Inbound Queues */}
              {room.kind !== 'staff_rest' && (
                <div className={`grid grid-cols-2 gap-3 pt-1 border-t ${pal.borderSubtle}`}>
                  <div className="space-y-1.5">
                    <div className={`text-[11px] font-semibold ${pal.mutedText}`}>
                      Menunggu ({queuedPatients.length})
                    </div>
                    {queuedPatients.length === 0 ? (
                      <div className={`text-[11px] ${pal.mutedText}`}>Tiada</div>
                    ) : (
                      queuedPatients.map((p) =>
                        p ? (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onSelect({ kind: 'patient', id: p.id })}
                            className={`block w-full text-left text-[11px] hover:underline truncate cursor-pointer ${pal.accentText}`}
                          >
                            #{p.queueNumber} {p.name}
                            {p.priority > 0 ? ' (SEGERA)' : ''}
                          </button>
                        ) : null
                      )
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className={`text-[11px] font-semibold ${pal.mutedText}`}>
                      Dalam Perjalanan ({inboundPatients.length})
                    </div>
                    {inboundPatients.length === 0 ? (
                      <div className={`text-[11px] ${pal.mutedText}`}>Tiada</div>
                    ) : (
                      inboundPatients.map((p) =>
                        p ? (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onSelect({ kind: 'patient', id: p.id })}
                            className={`block w-full text-left text-[11px] hover:underline truncate cursor-pointer ${pal.bodyText}`}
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
                <div
                  className={`p-2.5 border rounded-lg space-y-1.5 ${
                    isBius
                      ? 'bg-[#2B200C] border-[#B45309] text-[#FDE68A]'
                      : 'bg-[#FEF8EC] border-[#E0BE7E] text-[#7A4B0A]'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    Suntingan Tertangguh ({room.deferredEdits.length})
                  </div>
                  {room.deferredEdits.map((ed) => (
                    <div key={ed.id} className="flex items-center justify-between text-[11px]">
                      <span>
                        {FIXTURE_DEFS[ed.kind].shortLabel} (RM {ed.cost})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onCommand({ type: 'CANCEL_DEFERRED_EDIT', roomId: room.id, editId: ed.id })
                        }
                        className={`hover:underline inline-flex items-center gap-0.5 cursor-pointer ${pal.dangerText}`}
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
                <div className={`pt-2 border-t flex items-center justify-between ${pal.borderSubtle}`}>
                  <span className={`text-[11px] font-mono tabular-nums ${pal.mutedText}`}>
                    Diselesaikan: {room.totalServed}
                  </span>
                  <AtlasButton
                    theme={theme}
                    skin="secondary"
                    onClick={() => onCommand({ type: 'TOGGLE_ROOM_CLOSED', roomId: room.id })}
                    className="!min-h-[32px] !py-1"
                  >
                    {room.closed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {room.closed ? 'Buka Semula' : 'Tutup Sementara'}
                  </AtlasButton>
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
        const patienceRatio = p.patience / Math.max(1, p.maxPatience);
        const moodScore = getActorMoodValue(state, p.id);
        const moodExpr = getActorMoodExpression(state, p.id);
        const moodInfo = getActorMoodLabelBm(state, p.id);
        return (
          <>
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2.5 ${pal.borderSubtle}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <ActorHeadPortrait
                  atlasKind={recovered ? 'recovered' : 'patient'}
                  rowId={recovered ? appearance.recoveredId : appearance.headId}
                  expression={moodExpr}
                  fallbackModularRowId={appearance.headId}
                  size={44}
                  alt={`Potret ${p.name}`}
                  className={`rounded-lg border ${
                    isBius
                      ? 'bg-[#10273F] border-[#296394]'
                      : 'bg-[#F5F2EA] border-[#D8D3C6]'
                  }`}
                />
                <div className="min-w-0">
                  <h2 className={`font-display font-bold text-sm truncate ${pal.titleText}`}>
                    #{p.queueNumber} · {p.name}
                  </h2>
                  <div className={`text-[11px] flex flex-wrap items-center gap-1.5 ${pal.mutedText}`}>
                    <span>Aliran {STREAM_LABELS[p.stream]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{recovered ? 'Pulih & Discaj' : PATIENT_STATE_LABELS[p.state]}</span>
                    {moodScore !== 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            moodScore > 0 ? pal.positiveText : pal.dangerText
                          }`}
                        >
                          Mood: {moodInfo.label} ({moodInfo.minutesRemaining}m)
                        </span>
                      </>
                    )}
                    {p.stream === 'urgent' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className={`font-bold ${pal.dangerText}`}>SEGERA</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pemeriksa pesakit"
                className={`p-1 rounded cursor-pointer shrink-0 ${pal.mutedText} hover:opacity-100`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto game-scroll p-4 space-y-4 text-xs">
              {/* Clear Patient Waiting & Current Station Readout */}
              {(() => {
                const waitInfo = getPatientWaitingReasonBm(state, p.id);
                return (
                  <div
                    className={`p-3 border rounded-lg space-y-1 ${
                      isBius
                        ? 'bg-[#10273F] border-[#296394] text-[#E6F4FF]'
                        : 'bg-[#EEF5FC] border-[#BCD2EB] text-[#143672]'
                    }`}
                  >
                    <div className="text-[11px] font-bold">{waitInfo.headline}</div>
                    {waitInfo.detail && (
                      <div className={`text-[11px] leading-snug ${isBius ? 'text-[#B8D6EE]' : 'text-[#314A63]'}`}>
                        {waitInfo.detail}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Fictional Malady / Kes Gabungan Treatment Requirements & Progress */}
              <div className={`p-3 border rounded-lg space-y-2 ${pal.cardSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] ${pal.mutedText}`}>
                    {appearance.isCombined ? 'Kes Gabungan' : 'Simptom Fiksyen'}
                  </span>
                  {recovered ? (
                    <span className={`text-[11px] font-semibold ${pal.positiveText}`}>
                      Pulih ({MALADY_META[appearance.recoveredId].name})
                    </span>
                  ) : appearance.isCombined ? (
                    <span className={`text-[11px] font-semibold ${pal.accentText}`}>
                      {p.treatmentRouteMode === 'combined'
                        ? 'Rawatan Gabungan'
                        : 'Rawatan berperingkat'}
                    </span>
                  ) : null}
                </div>
                <div className="font-semibold">{appearance.maladyNames.join(' + ')}</div>
                <div className={`space-y-1 pt-1 border-t text-[11px] ${pal.borderSubtle}`}>
                  {p.treatmentReqs.map((req) => {
                    const isActiveNow = p.activeTreatmentMaladies.includes(req.malady);
                    return (
                      <div key={req.malady} className="flex items-center justify-between gap-2">
                        <span className={`truncate ${pal.bodyText}`}>
                          {MALADY_SHORT_NAMES[req.malady]}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                            req.completed
                              ? pal.positiveText
                              : isActiveNow
                                ? pal.accentText
                                : pal.mutedText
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
                  <div className={`text-[11px] font-medium pt-0.5 ${pal.accentText}`}>
                    Nota: {p.treatmentNotice}
                  </div>
                )}
              </div>

              <div className={`grid grid-cols-2 gap-3 p-3 border rounded-lg ${pal.cardSurface}`}>
                <div>
                  <div className={`text-[11px] ${pal.mutedText}`}>Hentian Seterusnya</div>
                  <div className="font-semibold mt-0.5">
                    {nextService ? SERVICE_LABELS[nextService] : 'Pintu Keluar'}
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${pal.mutedText}`}>Masa Menunggu</div>
                  <div className="font-mono font-semibold tabular-nums mt-0.5">
                    {waitMins} minit
                  </div>
                </div>
              </div>

              {/* Patience Bar — Live AtlasProgressBar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className={pal.mutedText}>Kesabaran</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {Math.round(patienceRatio * 100)}%
                  </span>
                </div>
                <AtlasProgressBar
                  theme={theme}
                  percent={patienceRatio * 100}
                  tone={patienceRatio < 0.3 ? 'danger' : patienceRatio < 0.6 ? 'warning' : 'positive'}
                  heightPx={13}
                  ariaLabel="Tahap kesabaran pesakit"
                />
              </div>

              {/* Delay Reason */}
              {p.delayReason && (
                <div
                  className={`p-3 border rounded-lg text-[11px] ${
                    isBius
                      ? 'bg-[#2B200C] border-[#B45309] text-[#FDE68A]'
                      : 'bg-[#FEF8EC] border-[#E0BE7E] text-[#6E4409]'
                  }`}
                >
                  <span className="font-semibold">Sebab Kelewatan: </span>
                  {p.delayReason}
                </div>
              )}

              {/* Route Checklist */}
              <div className="space-y-2">
                <div className={`font-semibold ${pal.mutedText}`}>Laluan Perkhidmatan</div>
                <ol className="space-y-1.5">
                  {p.route.map((step, idx) => {
                    const done = idx < p.routeIndex;
                    const current = idx === p.routeIndex && p.state !== 'exiting' && p.state !== 'finished';
                    return (
                      <li
                        key={`${step}_${idx}`}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded border text-[11px] ${
                          done
                            ? isBius
                              ? 'bg-[#0E2D28] border-[#1F7566] text-[#34D399]'
                              : 'bg-[#EAF3F0] border-[#BBDAD0] text-[#1F6E61]'
                            : current
                              ? isBius
                                ? 'bg-[#123354] border-[#38BDF8] text-white font-semibold'
                                : 'bg-white border-[#1D4E9E] text-[#143672] font-semibold'
                              : `${pal.cardMutedSurface} ${pal.mutedText}`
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
        const staffAppearance = resolveStaffAppearance(state.seed, st);
        const staffMoodScore = getActorMoodValue(state, st.id);
        const staffMoodExpr = getActorMoodExpression(state, st.id);
        const staffMoodInfo = getActorMoodLabelBm(state, st.id);
        return (
          <>
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2.5 ${pal.borderSubtle}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <ActorHeadPortrait
                  atlasKind="staff"
                  rowId={staffAppearance.dialogueHeadId}
                  expression={staffMoodExpr}
                  fallbackModularRowId={staffAppearance.headId}
                  size={44}
                  alt={`Potret ${st.name}`}
                  className={`rounded-lg border ${
                    isBius
                      ? 'bg-[#10273F] border-[#296394]'
                      : 'bg-[#F5F2EA] border-[#D8D3C6]'
                  }`}
                />
                <div className="min-w-0">
                  <h2 className={`font-display font-bold text-sm truncate ${pal.titleText}`}>{st.name}</h2>
                  <div className={`text-[11px] ${pal.mutedText}`}>
                    {ROLE_LABELS[st.role]} {st.isRelief ? '· Gantian' : '· Tetap'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pemeriksa staf"
                className={`p-1 rounded cursor-pointer shrink-0 ${pal.mutedText} hover:opacity-100`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto game-scroll p-4 space-y-4 text-xs">
              <p className={`text-[11px] ${pal.bodyText}`}>{st.trait}</p>

              <div className={`p-3 border rounded-lg space-y-2 ${pal.cardSurface}`}>
                <div className="flex justify-between">
                  <span className={pal.mutedText}>Aktiviti</span>
                  <span className="font-semibold">{STAFF_STATE_LABELS[st.state]}</span>
                </div>
                <div className="flex justify-between">
                  <span className={pal.mutedText}>Mood Semasa</span>
                  <span
                    className={`font-semibold ${
                      staffMoodScore > 0
                        ? pal.positiveText
                        : staffMoodScore < 0
                          ? pal.dangerText
                          : pal.bodyText
                    }`}
                  >
                    {staffMoodInfo.label}
                    {staffMoodInfo.minutesRemaining > 0 ? ` (${staffMoodInfo.minutesRemaining}m)` : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className={pal.mutedText}>Ketersediaan</span>
                  <span className={`font-semibold ${pal.accentText}`}>
                    {getStaffAvailabilityText(state, st)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className={pal.mutedText}>Kelesuan</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {Math.round(st.fatigue)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className={pal.mutedText}>Selesai Dilayan</span>
                  <span className="font-mono font-semibold tabular-nums">{st.servedCount}</span>
                </div>
              </div>

              {st.role !== 'general' && (
                <div className="space-y-1.5">
                  <label className={`block font-semibold ${pal.mutedText}`}>Stesen Bertugas</label>
                  <select
                    value={st.assignedRoomId ?? ''}
                    onChange={(e) =>
                      onCommand({
                        type: 'ASSIGN_STAFF',
                        staffId: st.id,
                        roomId: e.target.value === '' ? null : e.target.value,
                      })
                    }
                    className={`w-full px-2.5 py-1.5 text-xs border rounded-md ${pal.inputBg}`}
                  >
                    <option value="">Tiada Stesen</option>
                    {eligibleRooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  {st.state === 'serving' && (
                    <p className={`text-[11px] ${pal.mutedText}`}>
                      Pertukaran stesen akan bermula selepas rawatan semasa selesai.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {st.onBreak ? (
                  <AtlasButton
                    theme={theme}
                    skin="primary"
                    onClick={() => onCommand({ type: 'END_STAFF_BREAK', staffId: st.id })}
                  >
                    Tamat Rehat
                  </AtlasButton>
                ) : (
                  <AtlasButton
                    theme={theme}
                    skin="secondary"
                    onClick={() => onCommand({ type: 'SEND_STAFF_BREAK', staffId: st.id })}
                  >
                    <Coffee className="w-3.5 h-3.5" />
                    Hantar Rehat
                  </AtlasButton>
                )}

                {st.role === 'general' && hasFlood && (
                  <AtlasButton
                    theme={theme}
                    skin="primary"
                    onClick={() => onCommand({ type: 'DISPATCH_MOP', staffId: st.id })}
                  >
                    <Droplets className="w-3.5 h-3.5" />
                    Mop Laluan Banjir
                  </AtlasButton>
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
            <div className={`px-4 py-3 border-b flex items-center justify-between ${pal.borderSubtle}`}>
              <h2 className={`font-display font-bold text-sm ${pal.titleText}`}>
                Laluan Bertakung ({tile.x}, {tile.y})
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className={`p-1 rounded cursor-pointer ${pal.mutedText} hover:opacity-100`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <p className={`leading-relaxed ${pal.bodyText}`}>
                Air hujan lebat menakung di laluan berbumbung. Pesakit terpaksa melencong melalui koridor timur sehingga dibersihkan.
              </p>
              <div className="space-y-1">
                <div className={`font-mono text-[11px] tabular-nums ${pal.accentText}`}>
                  Kemajuan mop: {Math.round(tile.mopProgress)}%
                </div>
                <AtlasProgressBar
                  theme={theme}
                  percent={tile.mopProgress}
                  tone="accent"
                  heightPx={12}
                  ariaLabel="Kemajuan membersihkan laluan banjir"
                />
              </div>
              <AtlasButton
                theme={theme}
                skin="primary"
                onClick={() => onCommand({ type: 'DISPATCH_MOP', tile: { x: tile.x, y: tile.y } })}
              >
                <Droplets className="w-4 h-4" />
                Hantar Pekerja Am (Mop)
              </AtlasButton>
            </div>
          </>
        );
      })()}
    </aside>
  );
};
