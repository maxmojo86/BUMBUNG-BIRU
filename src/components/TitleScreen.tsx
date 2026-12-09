import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, ClipboardPlus, Lock, RotateCcw, Shield } from 'lucide-react';
import { formatDayClockFromMinuteOfDay, getDayNameBm, WAVE_RULES_VERSION } from '../bius/campaign';
import { formatGameClock, TICKS_PER_GAME_MINUTE } from '../sim/data';
import { PlayerProfile } from '../sim/profile';
import { SavePayload } from '../sim/types';
import {
  deriveVisualTheme,
  MODE_CARD_ART,
  SPLASH_ARTWORK,
  TITLE_LOGOS,
} from '../ui/theme';
import { AtlasButton } from './SkinnedUi';
import { MusicVolumeControl } from './MusicVolumeControl';

export type TitleModeId = 'classic' | 'bius' | 'survive';

interface TitleScreenProps {
  savedGame: SavePayload | null;
  savedClassicTutorial: SavePayload | null;
  profile: PlayerProfile;
  defaultSeed: number;
  onStartClassicTutorial: () => void;
  onContinueClassicTutorial: () => void;
  onStartBiusTutorial: () => void;
  onStartNewCampaign: (seed: number) => void;
  onContinueCampaign: () => void;
  onReplayCampaignSeed: (seed: number) => void;
  muted: boolean;
  musicVolume: number;
  onToggleMute: () => void;
  onChangeMusicVolume: (volume: number) => void;
  onOpenPatientRecords: () => void;
  selectedMode?: TitleModeId;
  onSelectMode?: (mode: TitleModeId) => void;
}

type ViewportComposition = 'desktop16x9' | 'tablet4x3' | 'phone9x16';

function resolveComposition(w: number, h: number): ViewportComposition {
  const ratio = w / Math.max(1, h);
  if (ratio < 0.88 || w < 640) return 'phone9x16';
  if (ratio < 1.5) return 'tablet4x3';
  return 'desktop16x9';
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedGame,
  savedClassicTutorial,
  profile,
  defaultSeed,
  onStartClassicTutorial,
  onContinueClassicTutorial,
  onStartBiusTutorial,
  onStartNewCampaign,
  onContinueCampaign,
  onReplayCampaignSeed,
  muted,
  musicVolume,
  onToggleMute,
  onChangeMusicVolume,
  onOpenPatientRecords,
  selectedMode: controlledSelectedMode,
  onSelectMode,
}) => {
  const [composition, setComposition] = useState<ViewportComposition>(() =>
    typeof window !== 'undefined'
      ? resolveComposition(window.innerWidth, window.innerHeight)
      : 'desktop16x9'
  );
  const [logoError, setLogoError] = useState(false);
  const [bgError, setBgError] = useState(false);
  const [cardErrors, setCardErrors] = useState<Record<TitleModeId, boolean>>({
    classic: false,
    bius: false,
    survive: false,
  });
  const [hoveredMode, setHoveredMode] = useState<TitleModeId | null>(null);
  const [focusedMode, setFocusedMode] = useState<TitleModeId | null>(null);
  const [internalSelectedMode, setInternalSelectedMode] = useState<TitleModeId>(() =>
    savedGame ? 'survive' : 'classic'
  );
  const selectedMode = controlledSelectedMode ?? internalSelectedMode;
  const setSelectedMode = (mode: TitleModeId) => {
    setInternalSelectedMode(mode);
    onSelectMode?.(mode);
  };
  const [recordsTooltipVisible, setRecordsTooltipVisible] = useState(false);
  const [lockNoticeVisible, setLockNoticeVisible] = useState(false);
  const [seedInput, setSeedInput] = useState(String(defaultSeed));
  const [copiedCode, setCopiedCode] = useState(false);

  // Derive Title Screen splash/logo theme strictly from resumable campaign's BIUS facility ownership
  const theme = deriveVisualTheme(savedGame?.state.bius?.facilityUnlocked);
  const isBiusTheme = theme === 'bius';
  const isPortrait = composition === 'phone9x16';
  const splash = SPLASH_ARTWORK[theme];
  const splashSrc = splash[composition];
  const logo = TITLE_LOGOS[theme];

  const biusTutorialUnlocked = profile.classicCompleted;

  useEffect(() => {
    setLogoError(false);
    setBgError(false);
  }, [theme, composition]);

  useEffect(() => {
    const onResize = () => {
      setComposition(resolveComposition(window.innerWidth, window.innerHeight));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const parsedSeed = () => {
    const n = parseInt(seedInput, 10);
    return Number.isFinite(n) && n > 0 ? n : defaultSeed;
  };

  const handleCopyCode = () => {
    const codeText = String(parsedSeed());
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(codeText)
        .then(() => {
          setCopiedCode(true);
          window.setTimeout(() => setCopiedCode(false), 1800);
        })
        .catch(() => {});
    }
  };

  const savedCampaignLabel = (() => {
    if (!savedGame) return '';
    const st = savedGame.state;
    if (st.campaign?.active) {
      const minOfDay = Math.floor(st.tick / TICKS_PER_GAME_MINUTE);
      const clock = formatDayClockFromMinuteOfDay(minOfDay, st.campaign.hours);
      return `Hari ${st.campaign.currentDay}/${st.campaign.totalDays} · ${getDayNameBm(st.campaign.currentDay)} ${clock} · RM ${st.cash}`;
    }
    return `${formatGameClock(st.tick)} · RM ${st.cash}`;
  })();

  const cardSurface = isBiusTheme
    ? 'bg-[#0A1829]/90 border-[#26608F] text-[#EAF5FF] shadow-[0_18px_48px_rgba(3,10,20,0.65)]'
    : 'bg-[#F8F5EE]/93 border-[#C8C0AF] text-[#1A242B] shadow-[0_18px_44px_rgba(20,35,54,0.28)]';

  const subTextClass = isBiusTheme ? 'text-[#A7C7E3]' : 'text-[#4B5B66]';
  const dividerBorder = isBiusTheme ? 'border-[#1E4568]' : 'border-[#D8D1C2]';

  const isModeHighlighted = (mode: TitleModeId): boolean =>
    selectedMode === mode || hoveredMode === mode || focusedMode === mode;

  const handleModeCardClick = (mode: TitleModeId) => {
    if (mode === 'bius' && !biusTutorialUnlocked) {
      setSelectedMode('bius');
      setLockNoticeVisible(true);
      return;
    }
    setLockNoticeVisible(false);
    setSelectedMode(mode);
  };

  const renderModeCardButton = (mode: TitleModeId) => {
    const highlighted = isModeHighlighted(mode);
    const isSelected = selectedMode === mode;
    const isLockedBius = mode === 'bius' && !biusTutorialUnlocked;

    let imgSrc = '';
    let title = '';
    let subtitle = '';
    if (mode === 'classic') {
      imgSrc = highlighted ? MODE_CARD_ART.classic.activeSrc : MODE_CARD_ART.classic.defaultSrc;
      title = MODE_CARD_ART.classic.title;
      subtitle = MODE_CARD_ART.classic.subtitle;
    } else if (mode === 'bius') {
      imgSrc = biusTutorialUnlocked
        ? MODE_CARD_ART.bius.unlockedSrc
        : MODE_CARD_ART.bius.lockedSrc;
      title = MODE_CARD_ART.bius.title;
      subtitle = MODE_CARD_ART.bius.subtitle;
    } else {
      imgSrc = highlighted ? MODE_CARD_ART.survive.activeSrc : MODE_CARD_ART.survive.defaultSrc;
      title = MODE_CARD_ART.survive.title;
      subtitle = MODE_CARD_ART.survive.subtitle;
    }

    const ariaLabel = isLockedBius
      ? `${title} — ${subtitle}. ${MODE_CARD_ART.bius.lockRequirement}`
      : `${title} — ${subtitle}`;

    const hasError = cardErrors[mode];

    return (
      <div key={mode} className="flex flex-col">
        <button
          type="button"
          data-mode-card={mode}
          data-mode-locked={isLockedBius ? 'true' : 'false'}
          data-mode-selected={isSelected ? 'true' : 'false'}
          aria-pressed={isSelected}
          aria-disabled={isLockedBius ? 'true' : undefined}
          aria-describedby={isLockedBius ? 'bius-lock-requirement' : undefined}
          aria-label={ariaLabel}
          onClick={() => handleModeCardClick(mode)}
          onMouseEnter={() => setHoveredMode(mode)}
          onMouseLeave={() => setHoveredMode((cur) => (cur === mode ? null : cur))}
          onFocus={() => setFocusedMode(mode)}
          onBlur={() => setFocusedMode((cur) => (cur === mode ? null : cur))}
          className={`group relative w-full min-h-[76px] aspect-[732/304] rounded-xl p-0 border-0 bg-transparent transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${
            isLockedBius
              ? 'opacity-95 focus-visible:outline-[#94A3B8]'
              : mode === 'bius'
                ? 'focus-visible:outline-[#38BDF8] active:scale-[0.99]'
                : 'focus-visible:outline-[#1D4E9E] active:scale-[0.99]'
          } ${
            mode === 'bius' && biusTutorialUnlocked && highlighted
              ? 'drop-shadow-[0_0_12px_rgba(56,189,248,0.6)]'
              : ''
          }`}
        >
          {!hasError ? (
            <img
              src={imgSrc}
              alt=""
              draggable={false}
              onError={() =>
                setCardErrors((prev) => ({
                  ...prev,
                  [mode]: true,
                }))
              }
              className="w-full h-full object-contain select-none pointer-events-none block"
            />
          ) : (
            /* Readable accessible fallback if card artwork fails to load */
            <div
              className={`w-full h-full rounded-xl border-2 px-3.5 py-2.5 flex flex-col items-start justify-center text-left ${
                isLockedBius
                  ? 'bg-[#202B36] border-[#4A5B6B] text-[#CBD5E1]'
                  : mode === 'bius'
                    ? 'bg-[#0D2740] border-[#38BDF8] text-[#E0F5FF]'
                    : mode === 'classic'
                      ? 'bg-[#F7F2E4] border-[#1D4E9E] text-[#143672]'
                      : 'bg-[#102A44] border-[#38BDF8] text-[#F5F9FF]'
              }`}
            >
              <span className="font-display text-base sm:text-lg font-extrabold tracking-tight leading-none">
                {title}
              </span>
              <span className="text-xs font-semibold opacity-90 mt-1">{subtitle}</span>
              {isLockedBius && (
                <span className="text-[10px] mt-1 inline-flex items-center gap-1 opacity-85">
                  <Lock className="w-3 h-3" />
                  {MODE_CARD_ART.bius.lockRequirement}
                </span>
              )}
            </div>
          )}
        </button>

        {/* Visible requirement copy directly under locked BIUS! card */}
        {isLockedBius && (
          <div
            id="bius-lock-requirement"
            className={`mt-1 px-1.5 text-[11px] font-semibold leading-snug text-center ${
              isPortrait
                ? 'text-[#F1F5F9] drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]'
                : isBiusTheme
                  ? 'text-[#B8D2E8]'
                  : 'text-[#2B3D4A]'
            }`}
          >
            {MODE_CARD_ART.bius.lockRequirement}
          </div>
        )}
      </div>
    );
  };

  const renderLogo = (maxWClass: string) => (
    <div className="w-full flex flex-col items-start">
      {!logoError ? (
        <img
          src={logo.src}
          alt={logo.alt}
          onError={() => setLogoError(true)}
          className={`${maxWClass} h-auto object-contain select-none drop-shadow-[0_4px_14px_rgba(8,20,38,0.42)]`}
        />
      ) : (
        <h1
          className={`font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.04] ${
            isBiusTheme ? 'text-[#7DD3FC]' : 'text-[#143672]'
          }`}
        >
          BUMBUNG BIRU
        </h1>
      )}
      <div
        className={`mt-1 text-xs font-semibold flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
          isPortrait
            ? 'text-[#F5F7FA] drop-shadow-[0_1px_4px_rgba(8,18,32,0.85)]'
            : isBiusTheme
              ? 'text-[#9EC6E8]'
              : 'text-[#2E4250]'
        }`}
      >
        <span>Klinik Kesihatan Bandar Kangar, Perlis</span>
        <span aria-hidden="true">·</span>
        <span>
          {selectedMode === 'classic'
            ? 'Classic — Tutorial Isnin'
            : selectedMode === 'bius'
              ? 'BIUS! — Tutorial Taktikal'
              : `Survive The Week (${WAVE_RULES_VERSION})`}
        </span>
      </div>
    </div>
  );

  const renderSelectedModeTray = () => (
    <div
      className={`w-full rounded-2xl border backdrop-blur-md p-4 sm:p-5 space-y-3.5 ui-theme-transition ${cardSurface}`}
    >
      {/* CLASSIC — TUTORIAL ISNIN PANEL */}
      {selectedMode === 'classic' && (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className={`font-display text-base font-extrabold ${isBiusTheme ? 'text-[#7DD3FC]' : 'text-[#143672]'}`}>
                Classic — Tutorial Isnin
              </h2>
              <p className={`text-xs leading-relaxed mt-1 ${isBiusTheme ? 'text-[#D0E5F7]' : 'text-[#2D3C46]'}`}>
                Syif Isnin berpandu (08:00–12:00) dengan kod latihan tetap dan peruntukan permulaan RM 5,200. Belajar kawalan masa, aliran pesakit, bina Bilik Rawatan ke-2, dan urus Hujan Lebat.
              </p>
            </div>
            {profile.classicCompleted && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1F6E61] bg-[#E3F3EE] border border-[#B5DDD1] px-2 py-0.5 rounded-md shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Selesai
              </span>
            )}
          </div>

          <div
            className={`rounded-xl border p-3 space-y-1.5 text-xs ${
              isBiusTheme ? 'bg-[#0F2136] border-[#1E476A]' : 'bg-white/90 border-[#DED8CA]'
            }`}
          >
            <div className={`text-[11px] font-bold ${isBiusTheme ? 'text-[#9EC6E8]' : 'text-[#143672]'}`}>
              Syarat Tamat Classic (membuka tutorial BIUS!):
            </div>
            <ul className={`space-y-1 text-[11px] ${isBiusTheme ? 'text-[#CBE2F5]' : 'text-[#334450]'}`}>
              <li>1. Layan sekurang-kurangnya 1 pesakit hingga selesai.</li>
              <li>2. Bina, lengkapkan, dan tugaskan staf di Bilik Rawatan ke-2.</li>
              <li>3. Tamatkan syif Isnin dengan klinik kekal beroperasi.</li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <AtlasButton
              theme={theme}
              skin="primary"
              touchLarge
              icon="play"
              iconSize={18}
              onClick={onStartClassicTutorial}
              className="flex-1 min-w-[180px]"
            >
              <span>{profile.classicCompleted ? 'Ulang Classic — Tutorial Isnin' : 'Mula Classic — Tutorial Isnin'}</span>
            </AtlasButton>

            {savedClassicTutorial && !savedClassicTutorial.state.shiftEnded && (
              <AtlasButton
                theme={theme}
                skin="secondary"
                touchLarge
                icon="folder"
                iconSize={18}
                onClick={onContinueClassicTutorial}
                className="flex-1 min-w-[160px]"
              >
                <span>Sambung Tutorial ({formatGameClock(savedClassicTutorial.state.tick)})</span>
              </AtlasButton>
            )}
          </div>

          {savedGame && (
            <div className={`text-[11px] ${subTextClass}`}>
              Kempen Survive The Week anda yang disimpan kekal selamat dan tidak akan ditimpa.
            </div>
          )}
        </>
      )}

      {/* BIUS! — TUTORIAL TAKTIKAL PANEL */}
      {selectedMode === 'bius' && (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className={`font-display text-base font-extrabold flex items-center gap-1.5 ${isBiusTheme ? 'text-[#7DD3FC]' : 'text-[#143672]'}`}>
                <Shield className="w-4 h-4 text-[#0EA5E9]" />
                BIUS! — Tutorial Taktikal
              </h2>
              <p className={`text-xs leading-relaxed mt-1 ${isBiusTheme ? 'text-[#D0E5F7]' : 'text-[#2D3C46]'}`}>
                Pertempuran berpandu 3 pusingan di Bandar Kangar menentang Hipertensi (Gergasi Tekanan) bersama skuad sedia ada. Belajar lindungi klinik, bersihkan laluan, iringi penduduk, dan stabilkan kaiju.
              </p>
            </div>
            {profile.biusTutorialCompleted && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1F6E61] bg-[#E3F3EE] border border-[#B5DDD1] px-2 py-0.5 rounded-md shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Selesai
              </span>
            )}
          </div>

          {!biusTutorialUnlocked ? (
            <div
              role="status"
              className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                lockNoticeVisible
                  ? 'bg-[#FFF5E6] border-[#D97706] text-[#78350F]'
                  : isBiusTheme
                    ? 'bg-[#102338] border-[#26567F] text-[#CBE2F5]'
                    : 'bg-[#F3EFE4] border-[#CFC7B5] text-[#2D3C46]'
              }`}
            >
              <div className="flex items-start gap-2 text-xs font-semibold">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{MODE_CARD_ART.bius.lockRequirement}</span>
              </div>
              <AtlasButton
                theme={theme}
                skin="primary"
                icon="play"
                iconSize={16}
                onClick={onStartClassicTutorial}
                className="shrink-0 min-h-[44px]"
              >
                <span>Buka Classic</span>
              </AtlasButton>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <AtlasButton
                  theme="bius"
                  skin="primary"
                  touchLarge
                  icon="play"
                  iconSize={18}
                  onClick={onStartBiusTutorial}
                  className="flex-1 min-w-[190px]"
                >
                  <span>{profile.biusTutorialCompleted ? 'Ulang Tutorial BIUS!' : 'Mula Tutorial BIUS!'}</span>
                </AtlasButton>
              </div>
              {savedGame && (
                <div className={`text-[11px] ${subTextClass}`}>
                  Tutorial taktikal kendiri ini tidak mengubah baki tunai atau simpanan kempen anda.
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* SURVIVE THE WEEK — FULL CAMPAIGN PANEL */}
      {selectedMode === 'survive' && (
        <>
          <div>
            <h2 className={`font-display text-base font-extrabold ${isBiusTheme ? 'text-[#7DD3FC]' : 'text-[#143672]'}`}>
              Survive The Week — Kempen Isnin–Jumaat
            </h2>
            <p className={`text-xs leading-relaxed mt-1 ${isBiusTheme ? 'text-[#D0E5F7]' : 'text-[#2D3C46]'}`}>
              Kendalikan Klinik Kesihatan Bandar Kangar dari Isnin 08:00 hingga tamat syif Jumaat. Bina lebihan operasi mampan untuk membuka Unit BIUS, hadapi 5 gelombang berbenih daripada 12 raksasa CD &amp; NCD, dan raih Sijil Tamat Kempen.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <AtlasButton
              theme={theme}
              skin="primary"
              touchLarge
              icon="play"
              iconSize={18}
              onClick={() => onStartNewCampaign(Math.floor(Date.now() % 899999) + 100000)}
              className="flex-1 min-w-[165px]"
            >
              <span>Kempen Baharu</span>
            </AtlasButton>

            {savedGame && (
              <AtlasButton
                theme={theme}
                skin="secondary"
                touchLarge
                icon="folder"
                iconSize={18}
                onClick={onContinueCampaign}
                className="flex-1 min-w-[175px]"
              >
                <span className="truncate">Sambung</span>
              </AtlasButton>
            )}
          </div>

          {savedGame && (
            <div className={`text-[11px] font-mono tabular-nums truncate ${subTextClass}`}>
              Simpanan kempen: {savedCampaignLabel}
              {isBiusTheme ? ' · Unit BIUS Aktif' : ''}
            </div>
          )}

          {/* Deterministic Seed Replay Row (Kod Permainan + Salin + Main Semula dengan Kod Ini) */}
          <div className={`pt-2.5 border-t space-y-2 ${dividerBorder}`}>
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="seed-input"
                className={`text-xs font-semibold whitespace-nowrap ${subTextClass}`}
              >
                Kod Permainan:
              </label>
              <input
                id="seed-input"
                type="text"
                inputMode="numeric"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                className={`w-28 min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-1 ${
                  isBiusTheme
                    ? 'bg-[#071220] border-[#265D8A] text-[#EAF5FF] focus-visible:outline-[#38BDF8]'
                    : 'bg-white border-[#C8C0AF] text-[#1A242B] focus-visible:outline-[#1D4E9E]'
                }`}
              />
              <AtlasButton
                theme={theme}
                skin="secondary"
                icon={copiedCode ? undefined : 'copy'}
                iconSize={15}
                onClick={handleCopyCode}
                title="Salin Kod Permainan"
                className="min-h-[44px] sm:min-h-[38px] !px-3"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#1F6E61]" />
                    <span>Disalin</span>
                  </>
                ) : (
                  <span>Salin</span>
                )}
              </AtlasButton>
              <AtlasButton
                theme={theme}
                skin="secondary"
                icon="dice"
                iconSize={16}
                onClick={() => onReplayCampaignSeed(parsedSeed())}
                className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-none"
              >
                <RotateCcw className="w-3.5 h-3.5 hidden" />
                <span>Main Semula dengan Kod Ini</span>
              </AtlasButton>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div
      data-ui-theme={theme}
      data-splash-composition={composition}
      data-bius-tutorial-unlocked={biusTutorialUnlocked ? 'true' : 'false'}
      className={`relative min-h-screen w-full overflow-y-auto overflow-x-hidden flex flex-col justify-between ui-theme-transition ${
        isBiusTheme ? 'bg-[#081526] text-[#EAF5FF]' : 'bg-[#DCE5DF] text-[#1A242B]'
      }`}
    >
      {/* Responsive Full-Bleed Splash Artwork Layer (16:9 desktop, 4:3 tablet, 9:16 phone) */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        {!bgError ? (
          <img
            src={splashSrc}
            alt={splash.alt}
            onError={() => setBgError(true)}
            className={`w-full h-full object-cover ${
              isPortrait
                ? 'object-center'
                : composition === 'tablet4x3'
                  ? 'object-[64%_center]'
                  : 'object-[70%_center]'
            }`}
          />
        ) : (
          <div
            className={`w-full h-full ${
              isBiusTheme
                ? 'bg-gradient-to-br from-[#071324] via-[#0F2A4A] to-[#081A2E]'
                : 'bg-gradient-to-br from-[#D8E7EC] via-[#E8EFE4] to-[#C8D7BE]'
            }`}
          />
        )}

        {/* Measured readability scrim: left menu zone on wide/tablet, top+bottom on portrait so middle hero clinic stays crisp */}
        {isPortrait ? (
          <div
            className="absolute inset-0"
            style={{
              background: isBiusTheme
                ? 'linear-gradient(180deg, rgba(6,16,30,0.72) 0%, rgba(6,16,30,0.12) 24%, rgba(6,16,30,0.06) 46%, rgba(6,16,30,0.82) 72%, rgba(6,16,30,0.94) 100%)'
                : 'linear-gradient(180deg, rgba(16,34,62,0.58) 0%, rgba(16,34,62,0.08) 24%, rgba(16,34,62,0.04) 45%, rgba(20,34,48,0.68) 70%, rgba(20,34,48,0.86) 100%)',
            }}
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: isBiusTheme
                ? 'linear-gradient(90deg, rgba(6,16,30,0.88) 0%, rgba(6,16,30,0.72) 44%, rgba(6,16,30,0.22) 66%, rgba(6,16,30,0.04) 100%)'
                : 'linear-gradient(90deg, rgba(244,240,231,0.88) 0%, rgba(244,240,231,0.68) 43%, rgba(244,240,231,0.16) 65%, rgba(244,240,231,0.0) 100%)',
            }}
          />
        )}
      </div>

      {/* Top cobalt/cyan roof motif bar */}
      <div
        className={`relative z-10 h-2 w-full shrink-0 ${
          isBiusTheme
            ? 'bg-gradient-to-r from-[#0C3B66] via-[#38BDF8] to-[#0C3B66]'
            : 'bg-[#1D4E9E]'
        }`}
      />

      {/* Persistent Audio Controls + Rekod Pesakit Circular Icon Button respecting safe areas */}
      <div
        className="fixed z-20 right-3 top-3 sm:right-5 sm:top-4 flex items-center gap-2"
        style={{
          top: 'max(0.85rem, calc(env(safe-area-inset-top) + 0.5rem))',
          right: 'max(0.85rem, env(safe-area-inset-right))',
        }}
      >
        <MusicVolumeControl
          theme={theme}
          muted={muted}
          musicVolume={musicVolume}
          onToggleMute={onToggleMute}
          onChangeMusicVolume={onChangeMusicVolume}
          compact={isPortrait}
          className="shadow-md backdrop-blur-md"
        />

        <div className="relative inline-flex items-center">
          <AtlasButton
            theme={theme}
            skin="circle"
            aria-label="Rekod Pesakit"
            aria-describedby="tooltip-rekod-pesakit"
            data-action="open-rekod-pesakit"
            onClick={onOpenPatientRecords}
            onMouseEnter={() => setRecordsTooltipVisible(true)}
            onMouseLeave={() => setRecordsTooltipVisible(false)}
            onFocus={() => setRecordsTooltipVisible(true)}
            onBlur={() => setRecordsTooltipVisible(false)}
            className="w-11 h-11 shadow-md"
          >
            <ClipboardPlus
              className={`w-[19px] h-[19px] pointer-events-none ${
                isBiusTheme ? 'text-[#7DD3FC]' : 'text-[#143672]'
              }`}
              aria-hidden="true"
            />
          </AtlasButton>

          <span
            id="tooltip-rekod-pesakit"
            role="tooltip"
            aria-hidden={!recordsTooltipVisible}
            className={`pointer-events-none absolute right-0 top-full mt-2 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide whitespace-nowrap border shadow-lg transition-opacity duration-150 ${
              recordsTooltipVisible ? 'opacity-100' : 'opacity-0'
            } ${
              isBiusTheme
                ? 'bg-[#07182B] border-[#38BDF8] text-[#EAF5FF]'
                : 'bg-[#143672] border-[#1D4E9E] text-[#FCFBF7]'
            }`}
          >
            REKOD PESAKIT
          </span>
        </div>
      </div>

      {/* Main Responsive Foreground Layout with Safe-Area Insets */}
      {isPortrait ? (
        /* Portrait 9:16 Phone Composition: Logo over sky, open middle clinic artwork, single-column stacked mode cards + action tray */
        <main
          className="relative z-10 flex-1 flex flex-col justify-between gap-4 px-4 py-4"
          style={{
            paddingTop: 'max(1rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(1rem, env(safe-area-inset-left))',
            paddingRight: 'max(1rem, env(safe-area-inset-right))',
          }}
        >
          <div className="w-full max-w-md mx-auto pt-12">
            {renderLogo('w-[86%] max-w-[320px]')}
          </div>

          {/* Open breathing space over the central blue-roofed clinic + staff/mechas illustration */}
          <div className="min-h-[120px] flex-1" aria-hidden="true" />

          <div className="w-full max-w-md mx-auto space-y-3">
            <div
              role="group"
              aria-label="Pilih Mod Permainan"
              className="grid grid-cols-1 gap-2"
            >
              {renderModeCardButton('classic')}
              {renderModeCardButton('bius')}
              {renderModeCardButton('survive')}
            </div>

            {renderSelectedModeTray()}

            <div className="text-[11px] text-center text-white/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
              Simulasi luar talian sepenuhnya · Klinik Kesihatan Bandar Kangar
            </div>
          </div>
        </main>
      ) : (
        /* Wide 16:9 Desktop & 4:3 Tablet Composition: Cropped Logo + 3 Equal Mode Cards + Contextual Panel beside the clinic artwork */
        <main
          className="relative z-10 flex-1 flex items-center"
          style={{
            paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(1.75rem, env(safe-area-inset-left))',
            paddingRight: 'max(1.75rem, env(safe-area-inset-right))',
          }}
        >
          <div className="w-full max-w-[1440px] mx-auto">
            <section
              className={`${
                composition === 'tablet4x3' ? 'w-full max-w-[600px]' : 'w-full max-w-[680px]'
              } flex flex-col gap-3.5`}
            >
              {renderLogo(composition === 'tablet4x3' ? 'w-full max-w-[350px]' : 'w-full max-w-[410px]')}

              {/* Three Main Mode Buttons in Exact Order: Classic, BIUS!, Survive The Week */}
              <div
                role="group"
                aria-label="Pilih Mod Permainan"
                className="grid grid-cols-3 gap-2.5 items-start"
              >
                {renderModeCardButton('classic')}
                {renderModeCardButton('bius')}
                {renderModeCardButton('survive')}
              </div>

              {renderSelectedModeTray()}
            </section>
          </div>
        </main>
      )}

      {/* Subtle footer bar on wide/tablet */}
      {!isPortrait && (
        <footer
          className={`relative z-10 px-6 py-2.5 text-xs flex flex-wrap items-center justify-between gap-4 border-t backdrop-blur-xs ${
            isBiusTheme
              ? 'bg-[#071323]/78 border-[#1B4266] text-[#A4C4DF]'
              : 'bg-[#12202C]/72 border-white/15 text-[#EDF2F7]'
          }`}
          style={{
            paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
            paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
          }}
        >
          <div>
            Kawalan: Seret klik kanan / WASD untuk gerak peta · Roda tetikus untuk zum · R untuk putar perabot · Space untuk jeda
          </div>
          <div>Simulasi luar talian sepenuhnya</div>
        </footer>
      )}
    </div>
  );
};
