import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, ClipboardPlus, Lock, RotateCcw, Shield } from 'lucide-react';
import { formatDayClockFromMinuteOfDay, getDayNameBm } from '../bius/campaign';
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
            className={`mt-1 px-1 text-[10px] font-semibold leading-tight text-center ${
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
        className={`mt-1.5 text-xs font-semibold ${
          isPortrait
            ? 'text-[#F5F7FA] drop-shadow-[0_1px_4px_rgba(8,18,32,0.85)]'
            : isBiusTheme
              ? 'text-[#9EC6E8]'
              : 'text-[#2E4250]'
        }`}
      >
        Bandar Kangar, Perlis
      </div>
    </div>
  );

  const renderSelectedModeTray = () => (
    <div
      className={`w-full rounded-2xl border backdrop-blur-md p-3.5 sm:p-4 space-y-3 ui-theme-transition ${cardSurface}`}
    >
      {/* CLASSIC — TUTORIAL ISNIN */}
      {selectedMode === 'classic' && (
        <>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={`font-medium ${isBiusTheme ? 'text-[#D0E5F7]' : 'text-[#2D3C46]'}`}>
              Syif Isnin berpandu (08:00–12:00) · RM 5,200
            </span>
            {profile.classicCompleted && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1F6E61] shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Selesai
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <AtlasButton
              theme={theme}
              skin="primary"
              touchLarge
              icon="play"
              iconSize={18}
              onClick={onStartClassicTutorial}
              className="flex-1 min-w-[160px]"
            >
              <span>{profile.classicCompleted ? 'Ulang Classic' : 'Mula Classic'}</span>
            </AtlasButton>

            {savedClassicTutorial && !savedClassicTutorial.state.shiftEnded && (
              <AtlasButton
                theme={theme}
                skin="secondary"
                touchLarge
                icon="folder"
                iconSize={18}
                onClick={onContinueClassicTutorial}
                className="flex-1 min-w-[150px]"
              >
                <span>Sambung ({formatGameClock(savedClassicTutorial.state.tick)})</span>
              </AtlasButton>
            )}
          </div>
        </>
      )}

      {/* BIUS! — TUTORIAL TAKTIKAL */}
      {selectedMode === 'bius' && (
        <>
          {!biusTutorialUnlocked ? (
            <div
              role="status"
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                lockNoticeVisible
                  ? 'text-[#B45309] font-semibold'
                  : isBiusTheme
                    ? 'text-[#CBE2F5]'
                    : 'text-[#2D3C46]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <Lock className="w-4 h-4 shrink-0" />
                <span>{MODE_CARD_ART.bius.lockRequirement}</span>
              </div>
              <AtlasButton
                theme={theme}
                skin="primary"
                icon="play"
                iconSize={16}
                onClick={onStartClassicTutorial}
                className="shrink-0 min-h-[42px]"
              >
                <span>Mula Classic</span>
              </AtlasButton>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={`inline-flex items-center gap-1.5 font-medium ${isBiusTheme ? 'text-[#D0E5F7]' : 'text-[#2D3C46]'}`}>
                  <Shield className="w-3.5 h-3.5 text-[#0EA5E9] shrink-0" />
                  Latihan taktikal 3 pusingan · Bandar Kangar
                </span>
                {profile.biusTutorialCompleted && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1F6E61] shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Selesai
                  </span>
                )}
              </div>

              <AtlasButton
                theme="bius"
                skin="primary"
                touchLarge
                icon="play"
                iconSize={18}
                onClick={onStartBiusTutorial}
                className="w-full"
              >
                <span>{profile.biusTutorialCompleted ? 'Ulang BIUS!' : 'Mula BIUS!'}</span>
              </AtlasButton>
            </>
          )}
        </>
      )}

      {/* SURVIVE THE WEEK — FULL CAMPAIGN */}
      {selectedMode === 'survive' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
            <span className={`font-medium ${isBiusTheme ? 'text-[#D0E5F7]' : 'text-[#2D3C46]'}`}>
              Kempen Isnin–Jumaat · 5 gelombang BIUS
            </span>
            {savedGame && (
              <span className={`text-[11px] font-mono tabular-nums truncate ${subTextClass}`}>
                {savedCampaignLabel}
                {isBiusTheme ? ' · BIUS Aktif' : ''}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <AtlasButton
              theme={theme}
              skin="primary"
              touchLarge
              icon="play"
              iconSize={18}
              onClick={() => onStartNewCampaign(Math.floor(Date.now() % 899999) + 100000)}
              className="flex-1 min-w-[155px]"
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
                className="flex-1 min-w-[140px]"
              >
                <span className="truncate">Sambung</span>
              </AtlasButton>
            )}
          </div>

          {/* Compact Deterministic Seed Row */}
          <div className={`pt-2.5 border-t flex flex-wrap items-center gap-2 ${dividerBorder}`}>
            <label
              htmlFor="seed-input"
              className={`text-xs font-semibold whitespace-nowrap ${subTextClass}`}
            >
              Kod Permainan
            </label>
            <input
              id="seed-input"
              type="text"
              inputMode="numeric"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
              className={`w-24 min-h-[40px] sm:min-h-[36px] px-2.5 py-1 text-xs font-mono tabular-nums rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-1 ${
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
              className="min-h-[40px] sm:min-h-[36px] !px-2.5"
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
              iconSize={15}
              onClick={() => onReplayCampaignSeed(parsedSeed())}
              title="Main semula dengan kod ini"
              className="min-h-[40px] sm:min-h-[36px] !px-3"
            >
              <RotateCcw className="w-3.5 h-3.5 hidden" />
              <span>Main Kod</span>
            </AtlasButton>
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
                ? 'linear-gradient(90deg, rgba(6,16,30,0.86) 0%, rgba(6,16,30,0.68) 42%, rgba(6,16,30,0.18) 64%, rgba(6,16,30,0.02) 100%)'
                : 'linear-gradient(90deg, rgba(244,240,231,0.84) 0%, rgba(244,240,231,0.62) 41%, rgba(244,240,231,0.12) 63%, rgba(244,240,231,0.0) 100%)',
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
            {renderLogo('w-[84%] max-w-[300px]')}
          </div>

          {/* Open breathing space over the central blue-roofed clinic + staff/mechas illustration */}
          <div className="min-h-[140px] flex-1" aria-hidden="true" />

          <div className="w-full max-w-md mx-auto space-y-2.5">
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
          </div>
        </main>
      ) : (
        /* Wide 16:9 Desktop & 4:3 Tablet Composition: Cropped Logo + 3 Equal Mode Cards + Compact Action Tray beside the clinic artwork */
        <main
          className="relative z-10 flex-1 flex items-center"
          style={{
            paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(2rem, env(safe-area-inset-left))',
            paddingRight: 'max(2rem, env(safe-area-inset-right))',
          }}
        >
          <div className="w-full max-w-[1440px] mx-auto">
            <section
              className={`${
                composition === 'tablet4x3' ? 'w-full max-w-[580px]' : 'w-full max-w-[640px]'
              } flex flex-col gap-3`}
            >
              {renderLogo(composition === 'tablet4x3' ? 'w-full max-w-[340px]' : 'w-full max-w-[390px]')}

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
    </div>
  );
};
