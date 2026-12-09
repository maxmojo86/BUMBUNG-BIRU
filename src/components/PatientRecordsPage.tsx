import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ClipboardPlus } from 'lucide-react';
import { BIUS_MONSTER_DOSSIER, BiusMonsterDossierEntry } from '../bius/dossier';
import {
  getMonsterSpriteSheetImage,
  onMonsterSpritesLoaded,
  preloadMonsterSpriteSheets,
} from '../bius/monsterSpriteCache';
import { MONSTER_SPRITE_MANIFEST, type MonsterFrameIndex } from '../bius/monsterSpriteManifest';
import { drawModularPreviewCharacter } from '../render/characterSprites';
import { spriteAtlasCache } from '../render/spriteCache';
import {
  ALL_MALADIES,
  MALADY_META,
  MaladyEffectSpec,
  MaladyId,
  MODULAR_ROWS,
} from '../render/spriteManifest';
import { AtlasButton } from './SkinnedUi';

export type PatientRecordsTab = 'classic' | 'bius';
type BiusCategoryFilter = 'all' | 'CD' | 'NCD';

interface PatientRecordsPageProps {
  initialTab?: PatientRecordsTab;
  onBack: () => void;
}

const SINGLE_MALADY_EFFECT_LABELS: Record<MaladyId, string> = {
  bayang_tertinggal: 'Bayang dakwat mengekori',
  otot_onomatopia: 'Letupan sendi komik',
  pipi_belon: 'Hembusan pipi belon',
  sendi_tanah_liat: 'Siku tanah liat lentur',
  demam_piksel: 'Bersin piksel',
  hujan_peribadi: 'Awan hujan merintik',
};

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

interface ClassicMaladyStageProps {
  maladyId: MaladyId;
  index: number;
  atlasVersion: number;
  animTime: number;
  reducedMotion: boolean;
}

const CLASSIC_STAGE_W = 240;
const CLASSIC_STAGE_H = 220;

const ClassicMaladyStage: React.FC<ClassicMaladyStageProps> = ({
  maladyId,
  index,
  atlasVersion,
  animTime,
  reducedMotion,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const targetW = Math.round(CLASSIC_STAGE_W * dpr);
    const targetH = Math.round(CLASSIC_STAGE_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, CLASSIC_STAGE_W, CLASSIC_STAGE_H);

    // Soft isometric tile hint under the character's feet
    const cx = CLASSIC_STAGE_W * 0.5;
    const groundY = 192;
    ctx.save();
    ctx.fillStyle = 'rgba(29, 78, 158, 0.06)';
    ctx.strokeStyle = 'rgba(31, 110, 97, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, groundY - 22);
    ctx.lineTo(cx + 60, groundY + 2);
    ctx.lineTo(cx, groundY + 26);
    ctx.lineTo(cx - 60, groundY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const row = MODULAR_ROWS[maladyId];
    const effectSpec: MaladyEffectSpec = {
      malady: maladyId,
      anchor: row.effect.anchor,
      label: SINGLE_MALADY_EFFECT_LABELS[maladyId],
    };

    // Alternate cleanly between standing and walking stride (frozen on still frame when reducedMotion is active)
    let stride = false;
    let effectiveTime = 0.72; // Peak effect visibility on still frame
    let walkBob = 0;

    if (!reducedMotion) {
      const staggered = animTime + index * 0.45;
      const cycle = staggered % 3.4;
      // 0.0..1.15s: standing pose, 1.15..3.4s: walking stride cycle
      if (cycle >= 1.15) {
        const walkElapsed = cycle - 1.15;
        stride = Math.floor(walkElapsed * 3.8) % 2 === 0;
        walkBob = stride ? -2.4 : 0;
      }
      effectiveTime = staggered;
    }

    const drawn = drawModularPreviewCharacter(ctx, cx, groundY + walkBob, 2.05, {
      headId: maladyId,
      bodyId: maladyId,
      facing: 'E',
      stride,
      benchStage: 'stand',
      effects: [effectSpec],
      showEffects: true,
      showAccessory: true,
      animTime: effectiveTime,
    });

    if (!drawn) {
      ctx.fillStyle = '#52626D';
      ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Memuatkan sprite...', cx, CLASSIC_STAGE_H * 0.5);
    }

    ctx.restore();
  }, [maladyId, index, atlasVersion, animTime, reducedMotion]);

  return (
    <div className="w-full h-[220px] rounded-lg border border-[#DCD4C3] bg-gradient-to-b from-[#F4F0E5] via-[#ECE6D7] to-[#E4DEC9] flex items-center justify-center overflow-hidden">
      <canvas
        ref={canvasRef}
        width={CLASSIC_STAGE_W}
        height={CLASSIC_STAGE_H}
        style={{ width: CLASSIC_STAGE_W, height: CLASSIC_STAGE_H }}
        aria-label={`Pratonton animasi ${MALADY_META[maladyId].name}`}
        className="block max-w-full"
      />
    </div>
  );
};

interface BiusMonsterStageProps {
  entry: BiusMonsterDossierEntry;
  index: number;
  monsterAtlasVersion: number;
  animTime: number;
  reducedMotion: boolean;
}

const BIUS_STAGE_W = 240;
const BIUS_STAGE_H = 196;

const BiusMonsterStage: React.FC<BiusMonsterStageProps> = ({
  entry,
  index,
  monsterAtlasVersion,
  animTime,
  reducedMotion,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const targetW = Math.round(BIUS_STAGE_W * dpr);
    const targetH = Math.round(BIUS_STAGE_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, BIUS_STAGE_W, BIUS_STAGE_H);

    // Subtle tactical ground diamond
    const cx = BIUS_STAGE_W * 0.5;
    const groundY = BIUS_STAGE_H - 22;
    ctx.save();
    ctx.fillStyle =
      entry.category === 'CD' ? 'rgba(245, 158, 11, 0.09)' : 'rgba(56, 189, 248, 0.09)';
    ctx.strokeStyle =
      entry.category === 'CD' ? 'rgba(251, 191, 36, 0.28)' : 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, groundY - 18);
    ctx.lineTo(cx + 62, groundY + 2);
    ctx.lineTo(cx, groundY + 18);
    ctx.lineTo(cx - 62, groundY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const img = getMonsterSpriteSheetImage(entry.id);
    const manifest = MONSTER_SPRITE_MANIFEST[entry.id];

    if (!img || !manifest) {
      ctx.fillStyle = '#8FB4D3';
      ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Memuatkan sprite raksasa...', cx, BIUS_STAGE_H * 0.5);
      ctx.restore();
      return;
    }

    // Loop strictly between idle frames 0 and 1 (static frame 0 when reducedMotion is active)
    const frameIndex: MonsterFrameIndex = reducedMotion
      ? 0
      : Math.floor((animTime + index * 0.22) * 1.65) % 2 === 0
        ? 0
        : 1;

    const f0 = manifest.frames[0];
    const f1 = manifest.frames[1];
    const fr = manifest.frames[frameIndex];

    // Measure max extents across BOTH idle frames so scale never jumps between frame 0 & 1
    const maxAbove = Math.max(f0.anchorY, f1.anchorY);
    const maxBelow = Math.max(f0.h - f0.anchorY, f1.h - f1.anchorY);
    const maxLeft = Math.max(f0.anchorX, f1.anchorX);
    const maxRight = Math.max(f0.w - f0.anchorX, f1.w - f1.anchorX);

    const availAbove = groundY - 14;
    const availBelow = BIUS_STAGE_H - groundY - 6;
    const availHalfW = BIUS_STAGE_W * 0.5 - 14;

    const scale = Math.min(
      availAbove / Math.max(1, maxAbove),
      maxBelow > 0 ? availBelow / maxBelow : 4,
      availHalfW / Math.max(1, maxLeft),
      availHalfW / Math.max(1, maxRight),
      1.15
    );

    const dw = Math.round(fr.w * scale);
    const dh = Math.round(fr.h * scale);
    const dx = Math.round(cx - fr.anchorX * scale);
    const dy = Math.round(groundY - fr.anchorY * scale);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, fr.x, fr.y, fr.w, fr.h, dx, dy, dw, dh);
    ctx.restore();
  }, [entry, index, monsterAtlasVersion, animTime, reducedMotion]);

  return (
    <div className="w-full h-[196px] rounded-lg border border-[#1B3F62] bg-gradient-to-b from-[#071424] via-[#0B2038] to-[#08182B] flex items-center justify-center overflow-hidden">
      <canvas
        ref={canvasRef}
        width={BIUS_STAGE_W}
        height={BIUS_STAGE_H}
        style={{ width: BIUS_STAGE_W, height: BIUS_STAGE_H }}
        aria-label={`Pratonton animasi ${entry.nameBm}`}
        className="block max-w-full"
      />
    </div>
  );
};

export const PatientRecordsPage: React.FC<PatientRecordsPageProps> = ({
  initialTab = 'classic',
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<PatientRecordsTab>(initialTab);
  const [biusFilter, setBiusFilter] = useState<BiusCategoryFilter>('all');
  const [atlasVersion, setAtlasVersion] = useState(0);
  const [monsterAtlasVersion, setMonsterAtlasVersion] = useState(0);
  const [animTime, setAnimTime] = useState(0);
  const reducedMotion = usePrefersReducedMotion();

  const isBiusTab = activeTab === 'bius';
  const pageTheme = isBiusTab ? 'bius' : 'classic';

  // Ensure patient PNGs (SPRITE_SHEET_URLS) & monster PNGs (MONSTER_DERIVED_SHEETS) are loaded
  useEffect(() => {
    spriteAtlasCache.loadAll(() => setAtlasVersion((v) => v + 1));
    preloadMonsterSpriteSheets();
    const unsubMonsters = onMonsterSpritesLoaded(() => setMonsterAtlasVersion((v) => v + 1));
    return () => {
      unsubMonsters();
    };
  }, []);

  // Escape key returns player cleanly to original title screen mode selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  // Shared animation clock for sprite cards; completely paused when prefers-reduced-motion is active
  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;
    const start = performance.now();
    let lastTick = 0;
    const step = (now: number) => {
      // Throttle React canvas re-renders to ~12 fps — smooth for walk/effect/idle cycles while super lightweight
      if (now - lastTick >= 80) {
        lastTick = now;
        setAnimTime((now - start) / 1000);
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  const cdCount = useMemo(
    () => BIUS_MONSTER_DOSSIER.filter((m) => m.category === 'CD').length,
    []
  );
  const ncdCount = useMemo(
    () => BIUS_MONSTER_DOSSIER.filter((m) => m.category === 'NCD').length,
    []
  );

  const filteredMonsters = useMemo(() => {
    if (biusFilter === 'all') return BIUS_MONSTER_DOSSIER;
    return BIUS_MONSTER_DOSSIER.filter((m) => m.category === biusFilter);
  }, [biusFilter]);

  return (
    <div
      data-page="rekod-pesakit"
      data-records-tab={activeTab}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className={`fixed inset-0 z-30 overflow-y-auto overflow-x-hidden ui-theme-transition ${
        isBiusTab
          ? 'bg-[#06111F] text-[#EAF5FF]'
          : 'bg-[#F4EFE3] text-[#1A242B]'
      }`}
    >
      {/* Top Cobalt / Cyan roof motif bar */}
      <div
        className={`h-2 w-full shrink-0 ui-theme-transition ${
          isBiusTab
            ? 'bg-gradient-to-r from-[#0C3B66] via-[#38BDF8] to-[#0C3B66]'
            : 'bg-[#1D4E9E]'
        }`}
      />

      {/* Sticky Header Bar (compact for mobile <= 15% cap) */}
      <header
        className={`sticky top-0 z-20 border-b backdrop-blur-md ui-theme-transition ${
          isBiusTab
            ? 'bg-[#08172A]/92 border-[#1B4268]'
            : 'bg-[#F8F5EE]/94 border-[#D6CEBC]'
        }`}
        style={{
          paddingTop: 'max(0.65rem, env(safe-area-inset-top))',
          paddingLeft: 'max(1rem, env(safe-area-inset-left))',
          paddingRight: 'max(1rem, env(safe-area-inset-right))',
        }}
      >
        <div className="max-w-6xl mx-auto pb-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Kembali + Page Title */}
          <div className="flex items-center gap-3 min-w-0">
            <AtlasButton
              theme={pageTheme}
              skin="secondary"
              onClick={onBack}
              aria-label="Kembali ke skrin tajuk"
              className="min-h-[42px] !px-3.5"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Kembali</span>
            </AtlasButton>

            <div className="min-w-0">
              <h1
                className={`font-display text-lg sm:text-xl font-extrabold tracking-tight leading-tight flex items-center gap-2 whitespace-nowrap ${
                  isBiusTab ? 'text-[#7DD3FC]' : 'text-[#143672]'
                }`}
              >
                <ClipboardPlus
                  className={`w-5 h-5 shrink-0 ${isBiusTab ? 'text-[#38BDF8]' : 'text-[#1F6E61]'}`}
                  aria-hidden="true"
                />
                <span>REKOD PESAKIT</span>
              </h1>
            </div>
          </div>

          {/* Right: Two Catalog Tabs (Classic & BIUS!) — always unlocked */}
          <div
            role="tablist"
            aria-label="Katalog Rekod Pesakit"
            className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
              isBiusTab
                ? 'bg-[#050E1A] border-[#1D466E]'
                : 'bg-[#EAE3D3] border-[#CFC6B2]'
            }`}
          >
            <button
              type="button"
              role="tab"
              id="tab-rekod-classic"
              aria-selected={activeTab === 'classic'}
              aria-controls="panel-rekod-classic"
              onClick={() => setActiveTab('classic')}
              className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                activeTab === 'classic'
                  ? 'bg-[#1D4E9E] text-white shadow-xs focus-visible:outline-[#143672]'
                  : isBiusTab
                    ? 'text-[#A6C7E3] hover:text-white hover:bg-[#0D233B] focus-visible:outline-[#38BDF8]'
                    : 'text-[#3A4A56] hover:text-[#143672] hover:bg-[#F7F3E9] focus-visible:outline-[#1D4E9E]'
              }`}
            >
              Classic
            </button>
            <button
              type="button"
              role="tab"
              id="tab-rekod-bius"
              aria-selected={activeTab === 'bius'}
              aria-controls="panel-rekod-bius"
              onClick={() => setActiveTab('bius')}
              className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                activeTab === 'bius'
                  ? 'bg-[#0284C7] text-white shadow-xs focus-visible:outline-[#38BDF8]'
                  : 'text-[#3A4A56] hover:text-[#143672] hover:bg-[#F7F3E9] focus-visible:outline-[#1D4E9E]'
              }`}
            >
              BIUS!
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main
        className="max-w-6xl mx-auto py-6 sm:py-8"
        style={{
          paddingLeft: 'max(1rem, env(safe-area-inset-left))',
          paddingRight: 'max(1rem, env(safe-area-inset-right))',
          paddingBottom: 'max(2.5rem, env(safe-area-inset-bottom))',
        }}
      >
        {/* CLASSIC CATALOG TAB (Exactly 6 Malady Cards — No Kes Gabungan) */}
        {activeTab === 'classic' && (
          <section
            id="panel-rekod-classic"
            role="tabpanel"
            aria-labelledby="tab-rekod-classic"
            className="space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#D8D0BE]">
              <div className="space-y-1">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#143672]">
                  Katalog Kes Klinik Classic
                </h2>
                <p className="text-sm text-[#435460] max-w-2xl leading-relaxed">
                  Enam kes pesakit unik di Klinik Kesihatan Bandar Kangar dengan gaya visual serta kesan khas masing-masing.
                </p>
              </div>
              <div className="text-xs font-semibold text-[#1F6E61] tabular-nums whitespace-nowrap">
                {ALL_MALADIES.length} kes berdaftar · Klinik Kesihatan Bandar Kangar
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {ALL_MALADIES.map((maladyId, idx) => {
                const meta = MALADY_META[maladyId];
                const effectLabel = SINGLE_MALADY_EFFECT_LABELS[maladyId];
                const numberStr = String(idx + 1).padStart(2, '0');

                return (
                  <article
                    key={maladyId}
                    data-classic-card={maladyId}
                    className="rounded-xl bg-[#FCFBF7] border border-[#D4CCB8] p-4 flex flex-col gap-3.5 shadow-[0_2px_10px_rgba(20,54,114,0.05)]"
                  >
                    <ClassicMaladyStage
                      maladyId={maladyId}
                      index={idx}
                      atlasVersion={atlasVersion}
                      animTime={animTime}
                      reducedMotion={reducedMotion}
                    />

                    <div className="space-y-1.5 flex-1 flex flex-col">
                      <div className="text-xs font-medium text-[#1F6E61] flex items-center gap-1.5 tabular-nums">
                        <span className="font-mono font-semibold">{numberStr}</span>
                        <span aria-hidden="true">·</span>
                        <span>{meta.styleLabel}</span>
                      </div>
                      <h3 className="font-display text-lg font-extrabold text-[#143672] leading-snug">
                        {meta.name}
                      </h3>
                      <p className="text-sm text-[#344652] leading-relaxed flex-1">
                        {meta.shortDesc}
                      </p>
                      <div className="pt-2 border-t border-[#E6DFCE] text-xs text-[#4F616E]">
                        Kesan khas: <span className="font-semibold text-[#1F6E61]">{effectLabel}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* BIUS! CATALOG TAB (All 12 Monsters — 3 CD & 9 NCD with Semua / CD / NCD Filter) */}
        {activeTab === 'bius' && (
          <section
            id="panel-rekod-bius"
            role="tabpanel"
            aria-labelledby="tab-rekod-bius"
            className="space-y-6"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#193B5E]">
              <div className="space-y-1">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#7DD3FC] tracking-wide">
                  Dosier Raksasa BIUS!
                </h2>
                <p className="text-sm text-[#B7D5ED] max-w-2xl leading-relaxed">
                  Dua belas gergasi penyakit berjangkit (CD) dan tidak berjangkit (NCD) yang direkodkan oleh Unit Tindak Balas BIUS Bandar Kangar.
                </p>
              </div>

              {/* Interactive Category Filter Buttons: Semua, CD, NCD */}
              <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
                <div
                  role="group"
                  aria-label="Penapis kategori raksasa BIUS!"
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#040C17] border border-[#1B4268]"
                >
                  {(
                    [
                      { id: 'all', label: `Semua (${BIUS_MONSTER_DOSSIER.length})` },
                      { id: 'CD', label: `CD (${cdCount})` },
                      { id: 'NCD', label: `NCD (${ncdCount})` },
                    ] as const
                  ).map((opt) => {
                    const active = biusFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-bius-filter={opt.id}
                        aria-pressed={active}
                        onClick={() => setBiusFilter(opt.id)}
                        className={`min-h-[40px] px-3.5 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] ${
                          active
                            ? 'bg-[#0284C7] text-white'
                            : 'text-[#9EC5E5] hover:text-white hover:bg-[#0D233B]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs text-[#8BB3D4] tabular-nums">
                  Memaparkan {filteredMonsters.length} daripada {BIUS_MONSTER_DOSSIER.length} raksasa ({cdCount} CD · {ncdCount} NCD)
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredMonsters.map((entry, idx) => {
                const numberStr = String(entry.number).padStart(2, '0');
                const categoryDesc =
                  entry.category === 'CD'
                    ? 'CD · Penyakit Berjangkit'
                    : 'NCD · Penyakit Tidak Berjangkit';

                return (
                  <article
                    key={entry.id}
                    data-bius-card={entry.id}
                    data-bius-category={entry.category}
                    className="rounded-xl bg-[#0B1C30] border border-[#1B3E60] p-4 flex flex-col gap-3.5 shadow-[0_6px_22px_rgba(2,9,18,0.45)]"
                  >
                    <BiusMonsterStage
                      entry={entry}
                      index={idx}
                      monsterAtlasVersion={monsterAtlasVersion}
                      animTime={animTime}
                      reducedMotion={reducedMotion}
                    />

                    <div className="space-y-1.5 flex-1 flex flex-col">
                      <div className="text-xs font-medium flex items-center gap-1.5 tabular-nums">
                        <span className="font-mono font-semibold text-[#7DD3FC]">#{numberStr}</span>
                        <span aria-hidden="true" className="text-[#4B759A]">·</span>
                        <span
                          className={
                            entry.category === 'CD'
                              ? 'font-semibold text-[#FBBF24]'
                              : 'font-semibold text-[#38BDF8]'
                          }
                        >
                          {categoryDesc}
                        </span>
                      </div>
                      <h3 className="font-display text-base sm:text-lg font-extrabold text-[#F0F8FF] leading-snug tracking-wide">
                        {entry.nameBm}
                      </h3>
                      <p className="text-sm text-[#BDD8EE] leading-relaxed flex-1">
                        {entry.summaryBm}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
