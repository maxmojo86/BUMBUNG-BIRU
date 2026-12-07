import React, { useState } from 'react';
import { X, Wrench, TrendingUp, PackagePlus, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { formatGameClock } from '../sim/data';
import { computeProjectedPkdGrant } from '../sim/engine';
import { computeArrivalForecast, getRoomFixtureStatus } from '../sim/mapBuilder';
import { FixtureKind, SimCommand, SimState } from '../sim/types';
import {
  EFFECT_TYPE_LABELS,
  MALADY_SHORT_NAMES,
  UPGRADE_CATALOGUE,
  UpgradeCategory,
  VENDING_SELL_PRICE_RM,
} from '../sim/upgrades';
import { FOLLOWUP_SCREENING_BATCHES } from '../bius/economy';

interface UpgradesAndProgramsDrawerProps {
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
  mode,
  state,
  onClose,
  onSelectFixtureToPlace,
  onCommand,
}) => {
  const [tab, setTab] = useState<UpgradeCategory>('room_upgrade');

  if (mode === 'upgrades') {
    const items = UPGRADE_CATALOGUE.filter((entry) => entry.category === tab);

    return (
      <>
        <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-sm text-[#143672] flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-[#1D4E9E]" />
              Naik Taraf &amp; Peralatan
            </h2>
            <div className="text-[11px] text-[#5E6E78] font-mono tabular-nums">
              Baki semasa: RM {state.cash.toLocaleString('en-MY')}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup katalog naik taraf"
            className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="px-3 pt-2.5 pb-2 border-b border-[#DED9CC] grid grid-cols-4 gap-1 bg-[#F2EFE7]">
          {UPGRADE_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`py-1.5 px-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1D4E9E] text-white'
                    : 'bg-white border border-[#D8D3C5] text-[#2F3E47] hover:bg-[#EAE5D8]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
          {items.map((item) => {
            const owned = state.fixtures.filter((f) => f.kind === item.kind);
            const afterPurchaseCash = state.cash - item.priceRm;
            const canAfford = afterPurchaseCash >= 0;

            return (
              <div
                key={item.kind}
                className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#1A242B] leading-snug">{item.label}</div>
                    <div className="text-[11px] text-[#5E6E78]">
                      {EFFECT_TYPE_LABELS[item.effectType]}
                      {owned.length > 0 ? ` · Dipasang (${owned.length})` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold text-[#143672] tabular-nums">
                      RM {item.priceRm}
                    </div>
                    <div
                      className={`font-mono text-[10px] tabular-nums ${
                        canAfford ? 'text-[#5E6E78]' : 'text-[#C0392B] font-semibold'
                      }`}
                    >
                      Baki: RM {afterPurchaseCash.toLocaleString('en-MY')}
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-[#1F6E61] font-medium leading-snug">
                  {item.effectSummary}
                </div>

                <div className="text-[11px] text-[#4A5A64] leading-snug space-y-0.5">
                  <div>
                    <span className="font-semibold text-[#2A3842]">Kelayakan: </span>
                    {item.eligibilityText}
                  </div>
                  <div>
                    <span className="font-semibold text-[#2A3842]">Kos operasi: </span>
                    {item.operatingCostText}
                  </div>
                </div>

                {/* Owned stock status & restock buttons */}
                {owned.length > 0 && item.maxStock && item.restockCostRm && (
                  <div className="pt-1.5 border-t border-[#EAE5D8] space-y-1.5">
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
                          <span className="text-[#3A4A54] truncate">
                            Unit #{idx + 1}: <span className="font-mono tabular-nums">{curStock}/{maxStock}</span>{' '}
                            · {st.label}
                          </span>
                          {needsRestock && (
                            <button
                              disabled={afterRestock < 0}
                              onClick={() =>
                                onCommand({ type: 'RESTOCK_FIXTURE', fixtureId: fx.id })
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded whitespace-nowrap shrink-0 cursor-pointer ${
                                afterRestock >= 0
                                  ? 'bg-[#1F6E61] hover:bg-[#17554B] text-white'
                                  : 'bg-[#E5E0D3] text-[#8E9AA2] cursor-not-allowed'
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
                  <button
                    disabled={!canAfford}
                    onClick={() => onSelectFixtureToPlace(item.kind)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      canAfford
                        ? 'bg-[#1D4E9E] hover:bg-[#163D7D] text-white'
                        : 'bg-[#E5E0D3] text-[#8E9AA2] cursor-not-allowed'
                    }`}
                  >
                    Pasang di Peta
                  </button>
                  {owned.length > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-[#5E6E78]">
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
  const contract = state.economy.contract;
  const forecast = computeArrivalForecast(state);
  const vendingMachines = state.fixtures.filter((f) => f.kind === 'vending_machine');
  const pendingGrantRm = grant.paid ? 0 : grant.totalProjectedRm;
  const pendingContractRm = contract.status === 'active' ? contract.payoutRm : 0;
  const totalPendingRm = pendingGrantRm + pendingContractRm;

  const vendingEntry = UPGRADE_CATALOGUE.find((u) => u.kind === 'vending_machine')!;
  const afterVendingBuy = state.cash - vendingEntry.priceRm;

  return (
    <>
      <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-sm text-[#143672] flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-[#1F6E61]" />
            Program &amp; Hasil Klinik
          </h2>
          <div className="text-[11px] text-[#5E6E78]">
            Geran PKD, kontrak saringan &amp; ramalan ketibaan
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Tutup panel program dan hasil"
          className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {/* Cash vs Pending Income Summary */}
        <div className="grid grid-cols-2 gap-2.5 p-3 bg-white border border-[#DED9CC] rounded-lg">
          <div>
            <div className="text-[11px] text-[#5E6E78]">Tunai Semasa</div>
            <div
              className={`font-mono text-base font-bold tabular-nums ${
                state.cash < 0 ? 'text-[#C0392B]' : 'text-[#143672]'
              }`}
            >
              RM {state.cash.toLocaleString('en-MY')}
            </div>
            <div className="text-[10px] text-[#6E7E88]">Boleh dibelanja sekarang</div>
          </div>
          <div className="border-l border-[#EAE5D8] pl-2.5">
            <div className="text-[11px] text-[#5E6E78]">Hasil Belum Diterima</div>
            <div className="font-mono text-base font-bold tabular-nums text-[#1F6E61]">
              +RM {totalPendingRm.toLocaleString('en-MY')}
            </div>
            <div className="text-[10px] text-[#6E7E88]">Anggaran geran &amp; kontrak</div>
          </div>
        </div>

        {/* Arrival Mix Forecast (so player can plan specialist & combo equipment before buying) */}
        <section className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2">
          <div className="flex items-center justify-between">
            <div className="font-bold text-[#1A242B] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#1D4E9E]" />
              Ramalan Ketibaan Syif
            </div>
            <span className="font-mono text-[11px] text-[#5E6E78] tabular-nums">
              {forecast.totalRemaining} lagi
            </span>
          </div>

          {forecast.totalRemaining === 0 ? (
            <p className="text-[11px] text-[#6E7E88]">
              Semua ketibaan berjadual telah tiba di klinik.
            </p>
          ) : (
            <div className="space-y-2 text-[11px]">
              <div className="text-[#3A4A54]">
                Baki ketibaan:{' '}
                <span className="font-mono font-semibold tabular-nums">{forecast.singleCount}</span>{' '}
                kes tunggal ·{' '}
                <span className="font-mono font-semibold tabular-nums text-[#1D4E9E]">
                  {forecast.combinedCount}
                </span>{' '}
                Kes Gabungan
              </div>

              {forecast.combinedPairs.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-[#EAE5D8]">
                  <div className="text-[10px] font-semibold text-[#5E6E78]">
                    Pasangan Kes Gabungan Dijangka
                  </div>
                  {forecast.combinedPairs.map((pair) => (
                    <div
                      key={pair.pairKey}
                      className="flex items-center justify-between gap-2 text-[#1A242B]"
                    >
                      <span className="truncate">
                        {MALADY_SHORT_NAMES[pair.maladies[0]]} + {MALADY_SHORT_NAMES[pair.maladies[1]]}
                      </span>
                      <span className="font-mono font-semibold text-[#1D4E9E] tabular-nums shrink-0">
                        {pair.count}×
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {forecast.singleCounts.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-[#EAE5D8]">
                  <div className="text-[10px] font-semibold text-[#5E6E78]">
                    Gejala Tunggal Paling Kerap
                  </div>
                  {forecast.singleCounts.slice(0, 4).map((sc) => (
                    <div
                      key={sc.malady}
                      className="flex items-center justify-between text-[#3A4A54]"
                    >
                      <span>{MALADY_SHORT_NAMES[sc.malady]}</span>
                      <span className="font-mono tabular-nums font-semibold">{sc.count}×</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Geran Prestasi PKD */}
        <section className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-[#1A242B]">Geran Prestasi PKD</div>
            <span
              className={`text-[10px] font-semibold ${
                grant.paid ? 'text-[#1F6E61]' : 'text-[#1D4E9E]'
              }`}
            >
              {grant.paid ? 'Telah Dibayar' : 'Dibayar Tamat Syif'}
            </span>
          </div>
          <p className="text-[11px] text-[#4A5A64] leading-snug">
            RM {state.economy.grantPerVisitRm} bagi setiap lawatan selesai, ditambah bonus RM{' '}
            {state.economy.grantWaitBonusRm} jika &ge; 10 lawatan selesai dan median menunggu &lt; 25 minit.
          </p>
          <div className="space-y-1 pt-1 border-t border-[#EAE5D8] text-[11px]">
            <div className="flex justify-between">
              <span className="text-[#5E6E78]">
                Lawatan selesai ({grant.completedVisits} × RM {state.economy.grantPerVisitRm})
              </span>
              <span className="font-mono font-semibold tabular-nums">RM {grant.perVisitRm}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5E6E78]">
                Bonus masa tunggu (median {grant.medianWaitMinutes} min)
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  grant.waitBonusEligible ? 'text-[#1F6E61]' : 'text-[#7B8A94]'
                }`}
              >
                {grant.waitBonusEligible ? `+RM ${grant.waitBonusRm}` : 'RM 0'}
              </span>
            </div>
            <div className="flex justify-between pt-1 border-t border-[#EAE5D8] font-semibold text-[#143672]">
              <span>{grant.paid ? 'Jumlah Diterima' : 'Anggaran Geran'}</span>
              <span className="font-mono tabular-nums">RM {grant.totalProjectedRm}</span>
            </div>
          </div>
        </section>

        {/* Program Saringan Komuniti */}
        <section className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-[#1A242B]">{contract.label}</div>
            <span className="font-mono font-bold text-[#1F6E61] tabular-nums">
              RM {contract.payoutRm}
            </span>
          </div>

          {contract.status === 'available' && (
            <>
              <div className="text-[11px] text-[#4A5A64] leading-snug space-y-1">
                <div>
                  <span className="font-semibold text-[#2A3842]">Kedatangan: </span>
                  {contract.targetCount} peserta saringan berjadual (Daftar &rarr; Saringan).
                </div>
                <div>
                  <span className="font-semibold text-[#2A3842]">Kapasiti diperlukan: </span>
                  Kaunter Daftar &amp; Bilik Saringan yang beroperasi.
                </div>
                <div>
                  <span className="font-semibold text-[#2A3842]">Tempoh siap: </span>
                  {contract.deadlineMinutes} minit selepas program diterima.
                </div>
              </div>
              <button
                disabled={state.intakeClosed || state.shiftEnded}
                onClick={() => onCommand({ type: 'ACCEPT_SCREENING_CONTRACT' })}
                className={`w-full py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  state.intakeClosed || state.shiftEnded
                    ? 'bg-[#E5E0D3] text-[#8E9AA2] cursor-not-allowed'
                    : 'bg-[#1F6E61] hover:bg-[#17554B] text-white'
                }`}
              >
                Terima Program (+RM {contract.payoutRm} apabila siap)
              </button>
            </>
          )}

          {contract.status === 'active' && (
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between text-[#1D4E9E] font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Sedang Berjalan
                </span>
                <span className="font-mono tabular-nums">
                  {contract.completedCount}/{contract.targetCount} selesai
                </span>
              </div>
              <div className="h-2 w-full bg-[#E5E0D3] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1F6E61]"
                  style={{
                    width: `${Math.min(
                      100,
                      (contract.completedCount / Math.max(1, contract.targetCount)) * 100
                    )}%`,
                  }}
                />
              </div>
              {contract.deadlineTick !== null && (
                <div className="text-[#5E6E78] font-mono tabular-nums">
                  Tarikh akhir: {formatGameClock(contract.deadlineTick)}
                </div>
              )}
            </div>
          )}

          {contract.status === 'completed' && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1F6E61]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Selesai ({contract.completedCount}/{contract.targetCount}) · +RM {contract.payoutRm} dibayar.
              </div>
              {state.bius.screeningBatchIndex < FOLLOWUP_SCREENING_BATCHES.length &&
                !state.intakeClosed &&
                !state.shiftEnded && (
                  <button
                    onClick={() => onCommand({ type: 'ACCEPT_SCREENING_CONTRACT' })}
                    className="w-full py-1.5 px-3 text-xs font-semibold rounded-md bg-[#1D4E9E] hover:bg-[#163D7D] text-white transition-colors cursor-pointer"
                  >
                    Terima Kumpulan Seterusnya: {FOLLOWUP_SCREENING_BATCHES[state.bius.screeningBatchIndex].label} (+RM{' '}
                    {FOLLOWUP_SCREENING_BATCHES[state.bius.screeningBatchIndex].payoutRm})
                  </button>
                )}
            </div>
          )}

          {contract.status === 'expired' && (
            <div className="text-[11px] font-semibold text-[#C0392B]">
              Tamat tempoh ({contract.completedCount}/{contract.targetCount}) · Tiada bayaran diterima.
            </div>
          )}
        </section>

        {/* Mesin Layan Diri */}
        <section className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-[#1A242B]">Mesin Layan Diri</div>
            <span className="font-mono text-[11px] font-semibold text-[#1F6E61] tabular-nums">
              +RM {state.economy.vendingEarnedRm} ({state.economy.vendingSalesCount} jualan)
            </span>
          </div>
          <p className="text-[11px] text-[#4A5A64] leading-snug">
            Jualan minuman &amp; snek sukarela di ruang menunggu (RM {VENDING_SELL_PRICE_RM}/unit, stok
            +10 berharga RM {vendingEntry.restockCostRm}). Tidak diperlukan untuk rawatan asas.
          </p>

          {vendingMachines.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-[#EAE5D8]">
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
                    <span className="text-[#2A3842]">
                      Mesin #{idx + 1} · Stok{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {cur}/{max}
                      </span>
                    </span>
                    {cur < max ? (
                      <button
                        disabled={afterRestock < 0}
                        onClick={() => onCommand({ type: 'RESTOCK_FIXTURE', fixtureId: vm.id })}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded cursor-pointer whitespace-nowrap ${
                          afterRestock >= 0
                            ? 'bg-[#1F6E61] hover:bg-[#17554B] text-white'
                            : 'bg-[#E5E0D3] text-[#8E9AA2] cursor-not-allowed'
                        }`}
                      >
                        <PackagePlus className="w-3 h-3" />
                        Stok +10 (RM {restockCost})
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold text-[#1F6E61]">Penuh</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-1 flex items-center justify-between gap-2">
            <button
              disabled={afterVendingBuy < 0}
              onClick={() => onSelectFixtureToPlace('vending_machine')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                afterVendingBuy >= 0
                  ? 'bg-[#1D4E9E] hover:bg-[#163D7D] text-white'
                  : 'bg-[#E5E0D3] text-[#8E9AA2] cursor-not-allowed'
              }`}
            >
              Pasang Mesin (RM {vendingEntry.priceRm})
            </button>
            <span
              className={`font-mono text-[10px] tabular-nums ${
                afterVendingBuy >= 0 ? 'text-[#5E6E78]' : 'text-[#C0392B]'
              }`}
            >
              Baki: RM {afterVendingBuy.toLocaleString('en-MY')}
            </span>
          </div>
        </section>
      </div>
    </>
  );
};
