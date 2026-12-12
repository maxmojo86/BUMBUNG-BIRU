import React, { useState } from 'react';
import { X, TrendingUp, PackagePlus, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { formatGameClock } from '../sim/data';
import { computeProjectedPkdGrant } from '../sim/engine';
import { computeArrivalForecast, getRoomFixtureStatus } from '../sim/mapBuilder';
import { FixtureKind, SimCommand, SimState } from '../sim/types';
import {
  MALADY_SHORT_NAMES,
  UPGRADE_CATALOGUE,
  UpgradeCategory,
  VENDING_SELL_PRICE_RM,
  VISIT_OPERATION_FEE_LABEL,
  VISIT_OPERATION_FEE_RM,
} from '../sim/upgrades';
import { FOLLOWUP_SCREENING_BATCHES, getRollingOperatingBreakdown } from '../bius/economy';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { AtlasButton, AtlasIcon, AtlasProgressBar } from './SkinnedUi';

interface UpgradesAndProgramsDrawerProps {
  theme: VisualTheme;
  mode: 'upgrades' | 'programs';
  state: SimState;
  onClose: () => void;
  onSelectFixtureToPlace: (kind: FixtureKind) => void;
  onCommand: (cmd: SimCommand) => void;
}

const UPGRADE_TABS: Array<{ id: UpgradeCategory; label: string }> = [
  { id: 'room_upgrade', label: 'Bilik' },
  { id: 'specialist', label: 'Pakar' },
  { id: 'combination', label: 'Gabungan' },
  { id: 'waiting', label: 'Menunggu' },
];

export const UpgradesAndProgramsDrawer: React.FC<UpgradesAndProgramsDrawerProps> = ({
  theme,
  mode,
  state,
  onClose,
  onSelectFixtureToPlace,
  onCommand,
}) => {
  const [tab, setTab] = useState<UpgradeCategory>('room_upgrade');
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;

  if (mode === 'upgrades') {
    const items = UPGRADE_CATALOGUE.filter((entry) => entry.category === tab);

    return (
      <>
        <div className={`px-4 py-3 border-b flex items-center justify-between ${pal.borderSubtle}`}>
          <div>
            <h2 className={`font-display font-bold text-sm flex items-center gap-1.5 ${pal.titleText}`}>
              <AtlasIcon theme={theme} name="wrench" size={16} />
              Naik Taraf &amp; Peralatan
            </h2>
            <div className={`text-[11px] font-mono tabular-nums ${pal.mutedText}`}>
              Baki semasa: RM {state.cash.toLocaleString('en-MY')}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup katalog naik taraf"
            className={`min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded cursor-pointer shrink-0 ${pal.mutedText} hover:opacity-100`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div
          className={`px-3 pt-2 pb-2 border-b grid grid-cols-4 gap-1 ${pal.borderSubtle} ${
            isBius ? 'bg-[#091523]' : 'bg-[#F2EFE7]'
          }`}
        >
          {UPGRADE_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[44px] py-2 px-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  active ? pal.tabActive : pal.tabInactive
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto game-scroll p-3.5 space-y-3 text-xs">
          {items.map((item) => {
            const owned = state.fixtures.filter((f) => f.kind === item.kind);
            const afterPurchaseCash = state.cash - item.priceRm;
            const canAfford = afterPurchaseCash >= 0;

            return (
              <div
                key={item.kind}
                className={`p-3 border rounded-lg space-y-1.5 ${pal.cardSurface}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold leading-snug">{item.label}</div>
                    <div className={`text-[11px] ${pal.mutedText}`}>
                      {item.targetLabel}
                      {owned.length > 0 ? ` · ${owned.length} dipasang` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-mono font-bold tabular-nums ${canAfford ? pal.titleText : pal.dangerText}`}>
                      RM {item.priceRm}
                    </div>
                  </div>
                </div>

                <div className={`text-[11px] font-medium leading-snug ${pal.positiveText}`}>
                  {item.effectSummary}
                </div>

                {item.maxStock && item.restockCostRm && (
                  <div className={`text-[11px] ${pal.mutedText}`}>
                    Stok: RM {item.restockCostRm} / {item.restockBatch} pek
                  </div>
                )}

                {/* Owned stock status & restock buttons */}
                {owned.length > 0 && item.maxStock && item.restockCostRm && (
                  <div className={`pt-1.5 border-t space-y-1.5 ${pal.borderSubtle}`}>
                    {owned.map((fx, idx) => {
                      const st = getRoomFixtureStatus(state, fx);
                      const curStock = fx.stock ?? 0;
                      const maxStock = fx.maxStock ?? item.maxStock ?? 0;
                      const needsRestock = curStock < maxStock;
                      const afterRestock = state.cash - item.restockCostRm!;
                      return (
                        <div
                          key={fx.id}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className={`truncate ${pal.bodyText}`}>
                            Unit #{idx + 1}: <span className="font-mono tabular-nums">{curStock}/{maxStock}</span>{' '}
                            · {st.label}
                          </span>
                          {needsRestock && (
                            <button
                              type="button"
                              disabled={afterRestock < 0}
                              onClick={() =>
                                onCommand({ type: 'RESTOCK_FIXTURE', fixtureId: fx.id })
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded whitespace-nowrap shrink-0 cursor-pointer ${
                                afterRestock >= 0
                                  ? 'bg-[#1F6E61] hover:bg-[#17554B] text-white'
                                  : 'bg-[#CBD5E1]/30 text-[#8E9AA2] cursor-not-allowed'
                              }`}
                            >
                              <PackagePlus className="w-3 h-3" />
                              +{item.restockBatch} (RM {item.restockCostRm})
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-1 flex items-center justify-between gap-2">
                  <AtlasButton
                    theme={theme}
                    skin="primary"
                    disabled={!canAfford}
                    onClick={() => onSelectFixtureToPlace(item.kind)}
                    className="!min-h-[44px] !py-1.5"
                  >
                    Pasang di Peta
                  </AtlasButton>
                  {owned.length > 0 && (
                    <span className={`text-[11px] font-mono tabular-nums ${pal.mutedText}`}>
                      Diguna {owned.reduce((acc, f) => acc + (f.totalUses ?? 0), 0)}×
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  }

  // mode === 'programs' -> Program & Hasil
  const grant = computeProjectedPkdGrant(state);
  const rolling = getRollingOperatingBreakdown(state);
  const contract = state.economy.contract;
  const forecast = computeArrivalForecast(state);
  const vendingMachines = state.fixtures.filter((f) => f.kind === 'vending_machine');
  const pendingGrantRm = grant.paid ? 0 : grant.totalProjectedRm;
  const pendingContractRm = contract.status === 'active' ? contract.payoutRm : 0;
  const visitFeeRm = state.economy.visitOperationFeeRm ?? VISIT_OPERATION_FEE_RM;

  const vendingEntry = UPGRADE_CATALOGUE.find((u) => u.kind === 'vending_machine')!;
  const afterVendingBuy = state.cash - vendingEntry.priceRm;

  return (
    <>
      <div className={`px-4 py-3 border-b flex items-center justify-between ${pal.borderSubtle}`}>
        <div>
          <h2 className={`font-display font-bold text-sm flex items-center gap-1.5 ${pal.titleText}`}>
            <TrendingUp className={`w-4 h-4 ${pal.positiveText}`} />
            Program &amp; Hasil Klinik
          </h2>
          <div className={`text-[11px] ${pal.mutedText}`}>
            Bayaran operasi lawatan, bonus tamat syif &amp; kontrak saringan
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel program dan hasil"
          className={`min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded cursor-pointer shrink-0 ${pal.mutedText} hover:opacity-100`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto game-scroll p-3.5 space-y-4 text-xs">
        {/* Baki Tunai vs Lebihan Operasi (60m) vs Anggaran Bonus Tutup */}
        <div className={`p-3 border rounded-lg space-y-2.5 ${pal.cardSurface}`}>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <div className={`text-[10px] ${pal.mutedText}`}>Baki Tunai</div>
              <div
                className={`font-mono text-sm font-bold tabular-nums ${
                  state.cash < 0 ? pal.dangerText : pal.titleText
                }`}
              >
                RM {state.cash.toLocaleString('en-MY')}
              </div>
              <div className={`text-[10px] ${pal.mutedText}`}>Tunai semasa</div>
            </div>
            <div className={`border-l pl-2 ${pal.borderSubtle}`}>
              <div className={`text-[10px] ${pal.mutedText}`}>Lebihan (60m)</div>
              <div
                className={`font-mono text-sm font-bold tabular-nums ${
                  state.bius.rollingSurplusPerMin > 0
                    ? pal.positiveText
                    : state.bius.rollingSurplusPerMin < 0
                      ? pal.dangerText
                      : pal.titleText
                }`}
              >
                {state.bius.rollingSurplusPerMin >= 0 ? '+' : ''}RM {state.bius.rollingSurplusPerMin.toFixed(1)}/m
              </div>
              <div className={`text-[10px] ${pal.mutedText}`}>
                +RM {rolling.windowIncomeRm.toFixed(0)} / -RM {rolling.windowExpenseRm.toFixed(0)}
              </div>
            </div>
            <div className={`border-l pl-2 ${pal.borderSubtle}`}>
              <div className={`text-[10px] ${pal.mutedText}`}>Bonus Tutup</div>
              <div className={`font-mono text-sm font-bold tabular-nums ${pal.positiveText}`}>
                +RM {pendingGrantRm.toLocaleString('en-MY')}
              </div>
              <div className={`text-[10px] ${pal.mutedText}`}>
                {pendingContractRm > 0 ? `+RM ${pendingContractRm} kontrak` : grant.paid ? 'Sudah dibayar' : 'Masa tunggu'}
              </div>
            </div>
          </div>
          <div className={`text-[10px] leading-snug pt-2 border-t ${pal.borderSubtle} ${pal.mutedText}`}>
            Bilik dan peralatan ialah perbelanjaan peluasan (dikecualikan daripada kadar Lebihan Operasi 60 minit).
          </div>
        </div>

        {/* Arrival Mix Forecast */}
        <section className={`p-3 border rounded-lg space-y-2 ${pal.cardSurface}`}>
          <div className="flex items-center justify-between">
            <div className="font-bold flex items-center gap-1.5">
              <Sparkles className={`w-3.5 h-3.5 ${pal.accentText}`} />
              Ramalan Ketibaan Syif
            </div>
            <span className={`font-mono text-[11px] tabular-nums ${pal.mutedText}`}>
              {forecast.totalRemaining} lagi
            </span>
          </div>

          {forecast.totalRemaining === 0 ? (
            <p className={`text-[11px] ${pal.mutedText}`}>
              Semua ketibaan berjadual telah tiba di klinik.
            </p>
          ) : (
            <div className="space-y-2 text-[11px]">
              <div className={pal.bodyText}>
                Baki ketibaan:{' '}
                <span className="font-mono font-semibold tabular-nums">{forecast.singleCount}</span>{' '}
                kes tunggal ·{' '}
                <span className={`font-mono font-semibold tabular-nums ${pal.accentText}`}>
                  {forecast.combinedCount}
                </span>{' '}
                Kes Gabungan
              </div>

              {forecast.combinedPairs.length > 0 && (
                <div className={`space-y-1 pt-1 border-t ${pal.borderSubtle}`}>
                  <div className={`text-[10px] font-semibold ${pal.mutedText}`}>
                    Pasangan Kes Gabungan Dijangka
                  </div>
                  {forecast.combinedPairs.map((pair) => (
                    <div key={pair.pairKey} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        {MALADY_SHORT_NAMES[pair.maladies[0]]} + {MALADY_SHORT_NAMES[pair.maladies[1]]}
                      </span>
                      <span className={`font-mono font-semibold tabular-nums shrink-0 ${pal.accentText}`}>
                        {pair.count}×
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {forecast.singleCounts.length > 0 && (
                <div className={`space-y-1 pt-1 border-t ${pal.borderSubtle}`}>
                  <div className={`text-[10px] font-semibold ${pal.mutedText}`}>
                    Gejala Tunggal Paling Kerap
                  </div>
                  {forecast.singleCounts.slice(0, 4).map((sc) => (
                    <div key={sc.malady} className={`flex items-center justify-between ${pal.bodyText}`}>
                      <span>{MALADY_SHORT_NAMES[sc.malady]}</span>
                      <span className="font-mono tabular-nums font-semibold">{sc.count}×</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Bayaran Operasi PKD & Bonus Prestasi Tamat Syif */}
        <section className={`p-3 border rounded-lg space-y-2 ${pal.cardSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold">{VISIT_OPERATION_FEE_LABEL}</div>
            <span className={`text-[10px] font-semibold ${pal.positiveText}`}>
              Dibayar Semasa Syif
            </span>
          </div>
          <p className={`text-[11px] leading-snug ${pal.bodyText}`}>
            RM {visitFeeRm} dikreditkan serta-merta ke Baki Tunai &amp; Lebihan Operasi setiap kali satu
            lawatan pesakit selesai. Bonus masa tunggu RM {state.economy.grantWaitBonusRm} dibayar pada
            tamat syif jika &ge; {state.economy.grantWaitMinVisits} lawatan selesai dan median menunggu &lt; 25 minit.
          </p>
          <div className={`space-y-1 pt-1 border-t text-[11px] ${pal.borderSubtle}`}>
            <div className="flex justify-between">
              <span className={pal.mutedText}>
                {VISIT_OPERATION_FEE_LABEL} ({grant.paidOperatingVisits} × RM {visitFeeRm})
              </span>
              <span className={`font-mono font-semibold tabular-nums ${pal.positiveText}`}>
                +RM {grant.operatingVisitEarnedRm.toLocaleString('en-MY')}
              </span>
            </div>
            {grant.legacyUnpaidVisits > 0 && (
              <div className="flex justify-between">
                <span className={pal.mutedText}>
                  Lawatan simpanan terdahulu ({grant.legacyUnpaidVisits} × RM {state.economy.grantPerVisitRm})
                </span>
                <span className="font-mono font-semibold tabular-nums">RM {grant.perVisitRm}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className={pal.mutedText}>
                Bonus masa tunggu tamat syif (median {grant.medianWaitMinutes} min)
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  grant.waitBonusEligible ? pal.positiveText : pal.mutedText
                }`}
              >
                {grant.waitBonusEligible ? `+RM ${grant.waitBonusRm}` : 'RM 0'}
              </span>
            </div>
            <div className={`flex justify-between pt-1 border-t font-semibold ${pal.borderSubtle} ${pal.titleText}`}>
              <span>{grant.paid ? 'Bonus Tutup Diterima' : 'Anggaran Bonus Tamat Syif'}</span>
              <span className="font-mono tabular-nums">RM {grant.totalProjectedRm}</span>
            </div>
          </div>
        </section>

        {/* Program Saringan Komuniti */}
        <section className={`p-3 border rounded-lg space-y-2 ${pal.cardSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold">{contract.label}</div>
            <span className={`font-mono font-bold tabular-nums ${pal.positiveText}`}>
              RM {contract.payoutRm}
            </span>
          </div>

          {contract.status === 'available' && (
            <>
              <div className={`text-[11px] leading-snug space-y-1 ${pal.bodyText}`}>
                <div>
                  <span className="font-semibold">Kedatangan: </span>
                  {contract.targetCount} peserta saringan berjadual (Daftar &rarr; Saringan).
                </div>
                <div>
                  <span className="font-semibold">Kapasiti diperlukan: </span>
                  Kaunter Daftar &amp; Bilik Saringan yang beroperasi.
                </div>
                <div>
                  <span className="font-semibold">Tempoh siap: </span>
                  {contract.deadlineMinutes} minit selepas program diterima.
                </div>
              </div>
              <AtlasButton
                theme={theme}
                skin="primary"
                disabled={state.intakeClosed || state.shiftEnded}
                onClick={() => onCommand({ type: 'ACCEPT_SCREENING_CONTRACT' })}
                className="w-full"
              >
                Terima Program (+RM {contract.payoutRm} apabila siap)
              </AtlasButton>
            </>
          )}

          {contract.status === 'active' && (
            <div className="space-y-2 text-[11px]">
              <div className={`flex items-center justify-between font-semibold ${pal.accentText}`}>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Sedang Berjalan
                </span>
                <span className="font-mono tabular-nums">
                  {contract.completedCount}/{contract.targetCount} selesai
                </span>
              </div>
              <AtlasProgressBar
                theme={theme}
                percent={(contract.completedCount / Math.max(1, contract.targetCount)) * 100}
                tone="positive"
                heightPx={13}
                ariaLabel="Kemajuan Program Saringan Komuniti"
              />
              {contract.deadlineTick !== null && (
                <div className={`font-mono tabular-nums ${pal.mutedText}`}>
                  Tarikh akhir: {formatGameClock(contract.deadlineTick)}
                </div>
              )}
            </div>
          )}

          {contract.status === 'completed' && (
            <div className="space-y-2">
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${pal.positiveText}`}>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Selesai ({contract.completedCount}/{contract.targetCount}) · +RM {contract.payoutRm} dibayar.
              </div>
              {state.bius.screeningBatchIndex < FOLLOWUP_SCREENING_BATCHES.length &&
                !state.intakeClosed &&
                !state.shiftEnded && (
                  <AtlasButton
                    theme={theme}
                    skin="primary"
                    onClick={() => onCommand({ type: 'ACCEPT_SCREENING_CONTRACT' })}
                    className="w-full"
                  >
                    Terima Kumpulan Seterusnya: {FOLLOWUP_SCREENING_BATCHES[state.bius.screeningBatchIndex].label} (+RM{' '}
                    {FOLLOWUP_SCREENING_BATCHES[state.bius.screeningBatchIndex].payoutRm})
                  </AtlasButton>
                )}
            </div>
          )}

          {contract.status === 'expired' && (
            <div className={`text-[11px] font-semibold ${pal.dangerText}`}>
              Tamat tempoh ({contract.completedCount}/{contract.targetCount}) · Tiada bayaran diterima.
            </div>
          )}
        </section>

        {/* Mesin Layan Diri */}
        <section className={`p-3 border rounded-lg space-y-2 ${pal.cardSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold">Mesin Layan Diri</div>
            <span className={`font-mono text-[11px] font-semibold tabular-nums ${pal.positiveText}`}>
              +RM {state.economy.vendingEarnedRm} ({state.economy.vendingSalesCount} jualan)
            </span>
          </div>
          <p className={`text-[11px] leading-snug ${pal.bodyText}`}>
            Jualan minuman &amp; snek sukarela di ruang menunggu (RM {VENDING_SELL_PRICE_RM}/unit, stok
            +10 berharga RM {vendingEntry.restockCostRm}). Tidak diperlukan untuk rawatan asas.
          </p>

          {vendingMachines.length > 0 && (
            <div className={`space-y-1.5 pt-1 border-t ${pal.borderSubtle}`}>
              {vendingMachines.map((vm, idx) => {
                const cur = vm.stock ?? 0;
                const max = vm.maxStock ?? 10;
                const restockCost = vendingEntry.restockCostRm ?? 60;
                const afterRestock = state.cash - restockCost;
                return (
                  <div
                    key={vm.id}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className={pal.bodyText}>
                      Mesin #{idx + 1} · Stok{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {cur}/{max}
                      </span>
                    </span>
                    {cur < max ? (
                      <button
                        type="button"
                        disabled={afterRestock < 0}
                        onClick={() => onCommand({ type: 'RESTOCK_FIXTURE', fixtureId: vm.id })}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded cursor-pointer whitespace-nowrap ${
                          afterRestock >= 0
                            ? 'bg-[#1F6E61] hover:bg-[#17554B] text-white'
                            : 'bg-[#CBD5E1]/30 text-[#8E9AA2] cursor-not-allowed'
                        }`}
                      >
                        <PackagePlus className="w-3 h-3" />
                        Stok +10 (RM {restockCost})
                      </button>
                    ) : (
                      <span className={`text-[10px] font-semibold ${pal.positiveText}`}>Penuh</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-1 flex items-center justify-between gap-2">
            <AtlasButton
              theme={theme}
              skin="primary"
              disabled={afterVendingBuy < 0}
              onClick={() => onSelectFixtureToPlace('vending_machine')}
              className="!min-h-[32px] !py-1"
            >
              Pasang Mesin (RM {vendingEntry.priceRm})
            </AtlasButton>
            <span className={`font-mono text-[10px] tabular-nums ${afterVendingBuy >= 0 ? pal.mutedText : pal.dangerText}`}>
              Baki: RM {afterVendingBuy.toLocaleString('en-MY')}
            </span>
          </div>
        </section>
      </div>
    </>
  );
};
