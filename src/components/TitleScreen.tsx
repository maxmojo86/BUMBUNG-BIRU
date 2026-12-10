import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CircleHelp,
  ClipboardPlus,
  Lock,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
import { HowToPlayModal } from './HowToPlayModal';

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

interface ViewportMetrics {
  composition: ViewportComposition;
  isMobileLandscape: boolean;
}

function resolveViewportMetrics(w: number, h: number): ViewportMetrics {
  const ratio = w / Math.max(1, h);
  const isPortrait = ratio < 0.9 || (w < 560 && h > w);
  const composition: ViewportComposition = isPortrait
    ? 'phone9x16'
    : ratio < 1.5
      ? 'tablet4x3'
      : 'desktop16x9';
  const isMobileLandscape = !isPortrait && h <= 540;
  return { composition, isMobileLandscape };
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
  musicVolume: _musicVolume,
  onToggleMute,
  onChangeMusicVolume: _onChangeMusicVolume,
  onOpenPatientRecords,
  selectedMode: controlledSelectedMode,
  onSelectMode,
}) => {
  const [viewport, setViewport] = useState<ViewportMetrics>(() =>
    typeof window !== 'undefined'
      ? resolveViewportMetrics(window.innerWidth, window.innerHeight)
      : { composition: 'desktop16x9', isMobileLandscape: false }
  );
  const { composition, isMobileLandscape } = viewport;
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
  const [soundTooltipVisible, setSoundTooltipVisible] = useState(false);
  const [recordsTooltipVisible, setRecordsTooltipVisible] = useState(false);
  const [howToPlayTooltipVisible, setHowToPlayTooltipVisible] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const howToPlayBtnRef = useRef<HTMLButtonElement | null>(null);
  const [lockNoticeVisible, setLockNoticeVisible] = useState(false);
  const [seedInput, setSeedInput] = useState(String(defaultSeed));
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCloseHowToPlay = useCallback(() => {
    setHowToPlayOpen(false);
    setHowToPlayTooltipVisible(false);
    window.requestAnimationFrame(() => {
      howToPlayBtnRef.current?.focus();
    });
  }, []);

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
      setViewport(resolveViewportMetrics(window.innerWidth, window.innerHeight));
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
      <div key={mode} className={`flex flex-col ${isPortrait ? 'items-center' : ''}`}>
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
          className={`group relative ${
            isPortrait ? 'w-full max-w-[164px]' : 'w-full'
          } ${isMobileLandscape ? 'min-h-[44px]' : 'min-h-[54px]'} aspect-[732/304] rounded-xl p-0 border-0 bg-transparent transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${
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
              className={`w-full h-full rounded-xl border-2 px-3 py-2 flex flex-col items-start justify-center text-left ${
                isLockedBius
                  ? 'bg-[#202B36] border-[#4A5B6B] text-[#CBD5E1]'
                  : mode === 'bius'
                    ? 'bg-[#0D2740] border-[#38BDF8] text-[#E0F5FF]'
                    : mode === 'classic'
                      ? 'bg-[#F7F2E4] border-[#1D4E9E] text-[#143672]'
                      : 'bg-[#102A44] border-[#38BDF8] text-[#F5F9FF]'
              }`}
            >
              <span className="font-display text-sm sm:text-base font-extrabold tracking-tight leading-none">
                {title}
              </span>
              <span className="text-[11px] font-semibold opacity-90 mt-1">{subtitle}</span>
              {isLockedBius && (
                <span className="text-[10px] mt-0.5 inline-flex items-center gap-1 opacity-85">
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
            className={`${isMobileLandscape ? 'mt-0.5 text-[9.5px] leading-[1.15]' : 'mt-1 text-[10px] leading-tight'} px-1 font-semibold text-center ${
              isPortrait
                ? 'max-w-[220px] text-[#F1F5F9] drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]'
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

  const renderLogo = (maxWClass: string, centered = false) => (
    <div className={`w-full flex flex-col ${centered ? 'items-center text-center' : 'items-start'}`}>
      {!logoError ? (
        <img
          src={logo.src}
          alt={logo.alt}
          onError={() => setLogoError(true)}
          className={`${maxWClass} h-auto object-contain select-none drop-shadow-[0_6px_18px_rgba(8,20,38,0.45)]`}
        />
      ) : (
        <h1
          className={`font-display ${
            isMobileLandscape ? 'text-2xl' : 'text-5xl sm:text-6xl'
          } font-extrabold tracking-tight leading-[1.02] ${
            isBiusTheme ? 'text-[#7DD3FC]' : 'text-[#143672]'
          }`}
        >
          BUMBUNG BIRU
        </h1>
      )}
      <div
        className={`${
          isMobileLandscape ? 'mt-0.5 text-[11px]' : 'mt-1.5 text-xs sm:text-sm'
        } font-semibold tracking-tight ${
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

  const isCompactViewport = isPortrait || composition === 'tablet4x3' || isMobileLandscape;
  const primaryBtnClass = isMobileLandscape
    ? '!min-h-[34px] !py-1 !px-3 !text-xs font-bold'
    : isCompactViewport
      ? '!min-h-[38px] !py-1.5 !px-3.5 !text-xs font-bold'
      : '!min-h-[42px] !py-2 !px-4 !text-sm font-bold';
  const seedControlHeightClass = isMobileLandscape ? 'min-h-[30px]' : 'min-h-[34px]';
  const seedBtnClass = isMobileLandscape
    ? '!min-h-[30px] !py-0.5 !px-2 !gap-1 !text-[11px]'
    : '!min-h-[34px] !py-1 !px-2 !gap-1 !text-[11px]';

  const renderSelectedModeTray = () => (
    <div
      className={`w-full rounded-2xl border backdrop-blur-md flex flex-col justify-start ui-theme-transition ${
        isMobileLandscape
          ? `p-2.5 gap-1.5 ${savedGame ? 'min-h-[138px]' : 'min-h-[126px]'}`
          : `p-3 sm:p-3.5 gap-2.5 ${isPortrait ? 'min-h-[152px]' : 'min-h-[160px]'}`
      } ${cardSurface}`}
    >
      {/* CLASSIC — TUTORIAL ISNIN */}
      {selectedMode === 'classic' && (
        <>
          <div className={`flex items-center justify-between gap-2 ${isMobileLandscape ? 'text-[11px]' : 'text-xs'}`}>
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

          <div className="flex flex-wrap items-center gap-2">
            <AtlasButton
              theme={theme}
              skin="primary"
              icon="play"
              iconSize={16}
              onClick={onStartClassicTutorial}
              className={`flex-1 min-w-[140px] ${primaryBtnClass}`}
            >
              <span>{profile.classicCompleted ? 'Ulang Classic' : 'Mula Classic'}</span>
            </AtlasButton>

            {savedClassicTutorial && !savedClassicTutorial.state.shiftEnded && (
              <AtlasButton
                theme={theme}
                skin="secondary"
                icon="folder"
                iconSize={15}
                onClick={onContinueClassicTutorial}
                className={`flex-1 min-w-[130px] ${primaryBtnClass}`}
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
            <>
              <div
                role="status"
                className={`flex items-center gap-2 ${isMobileLandscape ? 'text-[11px]' : 'text-xs'} font-semibold ${
                  lockNoticeVisible
                    ? 'text-[#B45309]'
                    : isBiusTheme
                      ? 'text-[#CBE2F5]'
                      : 'text-[#2D3C46]'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{MODE_CARD_ART.bius.lockRequirement}</span>
              </div>

              <div className="flex items-center gap-2">
                <AtlasButton
                  theme={theme}
                  skin="primary"
                  icon="play"
                  iconSize={16}
                  onClick={onStartClassicTutorial}
                  className={`flex-1 ${primaryBtnClass}`}
                >
                  <span>Mula Classic</span>
                </AtlasButton>
              </div>
            </>
          ) : (
            <>
              <div className={`flex items-center justify-between gap-2 ${isMobileLandscape ? 'text-[11px]' : 'text-xs'}`}>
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
                icon="play"
                iconSize={16}
                onClick={onStartBiusTutorial}
                className={`w-full ${primaryBtnClass}`}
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
          <div className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 ${isMobileLandscape ? 'text-[11px]' : 'text-xs'}`}>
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

          <div className="flex flex-wrap items-center gap-2">
            <AtlasButton
              theme={theme}
              skin="primary"
              icon="play"
              iconSize={16}
              onClick={() => onStartNewCampaign(Math.floor(Date.now() % 899999) + 100000)}
              className={`flex-1 min-w-[135px] ${primaryBtnClass}`}
            >
              <span>Kempen Baharu</span>
            </AtlasButton>

            {savedGame && (
              <AtlasButton
                theme={theme}
                skin="secondary"
                icon="folder"
                iconSize={15}
                onClick={onContinueCampaign}
                className={`flex-1 min-w-[120px] ${primaryBtnClass}`}
              >
                <span className="truncate">Sambung</span>
              </AtlasButton>
            )}
          </div>

          {/* Compact Single-Line Deterministic Seed Row */}
          <div className={`${isMobileLandscape ? 'pt-1.5' : 'pt-2'} border-t flex items-center gap-1.5 ${dividerBorder}`}>
            <label
              htmlFor="seed-input"
              className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${subTextClass}`}
            >
              Kod Permainan
            </label>
            <input
              id="seed-input"
              type="text"
              inputMode="numeric"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
              className={`w-20 sm:w-22 min-w-0 ${seedControlHeightClass} px-2 py-0.5 text-xs font-mono tabular-nums rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-1 ${
                isBiusTheme
                  ? 'bg-[#071220] border-[#265D8A] text-[#EAF5FF] focus-visible:outline-[#38BDF8]'
                  : 'bg-white border-[#C8C0AF] text-[#1A242B] focus-visible:outline-[#1D4E9E]'
              }`}
            />
            <AtlasButton
              theme={theme}
              skin="secondary"
              icon={copiedCode ? undefined : 'copy'}
              iconSize={13}
              onClick={handleCopyCode}
              title="Salin Kod Permainan"
              className={seedBtnClass}
            >
              {copiedCode ? (
                <>
                  <Check className="w-3 h-3 text-[#1F6E61]" />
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
              iconSize={13}
              onClick={() => onReplayCampaignSeed(parsedSeed())}
              title="Main semula dengan kod ini"
              className={seedBtnClass}
            >
              <RotateCcw className="w-3 h-3 hidden" />
              <span>Main</span>
            </AtlasButton>
          </div>
        </>
      )}
    </div>
  );

  const renderCreatorCredit = (centered = false) => (
    <div className={`w-full flex ${centered ? 'justify-center' : 'justify-start'}`}>
      <a
        href="https://www.facebook.com/maxmojo86/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="a game by drmujahid — buka profil Facebook"
        data-testid="creator-credit-link"
        className={`group inline-flex items-center gap-2 ${
          isMobileLandscape ? 'px-2 py-1 min-h-[34px]' : 'px-2.5 py-1.5 min-h-[40px]'
        } rounded-xl border backdrop-blur-md transition-all duration-150 hover:scale-[1.02] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 ${
          isBiusTheme
            ? 'bg-[#0A1829]/82 border-[#26608F]/80 text-[#D0E7FA] hover:border-[#38BDF8] hover:text-white focus-visible:outline-[#38BDF8]'
            : isPortrait
              ? 'bg-[#102236]/75 border-white/25 text-[#F4F7FA] hover:bg-[#102236]/90 focus-visible:outline-[#38BDF8]'
              : 'bg-[#F8F5EE]/88 border-[#C8C0AF] text-[#243440] hover:border-[#1D4E9E] hover:text-[#143672] focus-visible:outline-[#1D4E9E]'
        } shadow-sm`}
      >
        <span
          className={`${
            isMobileLandscape ? 'w-6 h-6' : 'w-7 h-7'
          } rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 border border-black/10 shadow-xs`}
        >
          <img
            src="/assets/aistudio/favicon__1__3cd13136.png"
            alt="drmujahid"
            draggable={false}
            className="w-full h-full object-contain select-none"
          />
        </span>
        <span
          className={`${
            isMobileLandscape ? 'text-[11px]' : 'text-xs'
          } font-semibold tracking-tight whitespace-nowrap group-hover:underline underline-offset-2`}
        >
          a game by drmujahid
        </span>
      </a>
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
        className={`relative z-10 ${isMobileLandscape ? 'h-1.5' : 'h-2'} w-full shrink-0 ${
          isBiusTheme
            ? 'bg-gradient-to-r from-[#0C3B66] via-[#38BDF8] to-[#0C3B66]'
            : 'bg-[#1D4E9E]'
        }`}
      />

      {/* Simplified Sound Button at Upper-Left so Splash Artwork Stays Unobstructed */}
      <div
        data-audio-control="muzik"
        className="fixed z-20 left-2 top-3 sm:left-5 sm:top-4 inline-flex items-center"
        style={{
          top: isMobileLandscape
            ? 'max(0.5rem, calc(env(safe-area-inset-top) + 0.35rem))'
            : 'max(0.75rem, calc(env(safe-area-inset-top) + 0.4rem))',
          left: 'max(0.5rem, env(safe-area-inset-left))',
        }}
      >
        <div className="relative inline-flex items-center">
          <AtlasButton
            theme={theme}
            skin="circle"
            aria-label={muted ? 'Aktifkan Bunyi' : 'Senyapkan Bunyi'}
            aria-pressed={muted}
            aria-describedby="tooltip-bunyi-title"
            data-testid="title-sound-button"
            onClick={onToggleMute}
            onMouseEnter={() => setSoundTooltipVisible(true)}
            onMouseLeave={() => setSoundTooltipVisible(false)}
            onFocus={() => setSoundTooltipVisible(true)}
            onBlur={() => setSoundTooltipVisible(false)}
            className="w-11 h-11 shadow-md"
          >
            {muted ? (
              <VolumeX
                className={`w-[19px] h-[19px] pointer-events-none ${
                  isBiusTheme ? 'text-[#F87171]' : 'text-[#A62B1E]'
                }`}
                aria-hidden="true"
              />
            ) : (
              <Volume2
                className={`w-[19px] h-[19px] pointer-events-none ${
                  isBiusTheme ? 'text-[#7DD3FC]' : 'text-[#143672]'
                }`}
                aria-hidden="true"
              />
            )}
          </AtlasButton>

          <span
            id="tooltip-bunyi-title"
            role="tooltip"
            aria-hidden={!soundTooltipVisible}
            className={`pointer-events-none absolute left-0 top-full mt-2 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide whitespace-nowrap border shadow-lg transition-opacity duration-150 ${
              soundTooltipVisible ? 'opacity-100' : 'opacity-0'
            } ${
              isBiusTheme
                ? 'bg-[#07182B] border-[#38BDF8] text-[#EAF5FF]'
                : 'bg-[#143672] border-[#1D4E9E] text-[#FCFBF7]'
            }`}
          >
            {muted ? 'BUNYI SENYAP' : 'BUNYI AKTIF'}
          </span>
        </div>
      </div>

      {/* Persistent Rekod Pesakit & Cara Bermain Circular Icon Buttons respecting safe areas */}
      <div
        className="fixed z-20 right-2 top-3 sm:right-5 sm:top-4 flex items-center gap-1.5 sm:gap-2"
        style={{
          top: isMobileLandscape
            ? 'max(0.5rem, calc(env(safe-area-inset-top) + 0.35rem))'
            : 'max(0.75rem, calc(env(safe-area-inset-top) + 0.4rem))',
          right: 'max(0.5rem, env(safe-area-inset-right))',
        }}
      >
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

        <div className="relative inline-flex items-center">
          <AtlasButton
            ref={howToPlayBtnRef}
            theme={theme}
            skin="circle"
            aria-label="Cara Bermain"
            aria-describedby="tooltip-cara-bermain"
            aria-haspopup="dialog"
            aria-expanded={howToPlayOpen}
            data-action="open-cara-bermain"
            onClick={() => {
              setHowToPlayTooltipVisible(false);
              setHowToPlayOpen(true);
            }}
            onMouseEnter={() => setHowToPlayTooltipVisible(true)}
            onMouseLeave={() => setHowToPlayTooltipVisible(false)}
            onFocus={() => setHowToPlayTooltipVisible(true)}
            onBlur={() => setHowToPlayTooltipVisible(false)}
            className="w-11 h-11 shadow-md"
          >
            <CircleHelp
              className={`w-[19px] h-[19px] pointer-events-none ${
                isBiusTheme ? 'text-[#7DD3FC]' : 'text-[#143672]'
              }`}
              aria-hidden="true"
            />
          </AtlasButton>

          <span
            id="tooltip-cara-bermain"
            role="tooltip"
            aria-hidden={!howToPlayTooltipVisible}
            className={`pointer-events-none absolute right-0 top-full mt-2 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide whitespace-nowrap border shadow-lg transition-opacity duration-150 ${
              howToPlayTooltipVisible ? 'opacity-100' : 'opacity-0'
            } ${
              isBiusTheme
                ? 'bg-[#07182B] border-[#38BDF8] text-[#EAF5FF]'
                : 'bg-[#143672] border-[#1D4E9E] text-[#FCFBF7]'
            }`}
          >
            CARA BERMAIN
          </span>
        </div>
      </div>

      {/* Main Responsive Foreground Layout with Fixed Vertical Anchors & Safe-Area Insets */}
      {isPortrait ? (
        /* Portrait 9:16 Phone Composition: Bold logo over sky, open middle clinic artwork, compact single-column mode cards + fixed-height action tray */
        <main
          className="relative z-10 flex-1 flex flex-col justify-between gap-3 px-4 py-3"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(1rem, env(safe-area-inset-left))',
            paddingRight: 'max(1rem, env(safe-area-inset-right))',
          }}
        >
          <div className="w-full max-w-[360px] mx-auto pt-12">
            {renderLogo('w-[94%] max-w-[350px]', true)}
          </div>

          {/* Open breathing space over the central blue-roofed clinic + staff/mechas illustration */}
          <div className="min-h-[84px] flex-1" aria-hidden="true" />

          <div className="w-full max-w-[350px] mx-auto space-y-2.5">
            <div
              role="group"
              aria-label="Pilih Mod Permainan"
              className="grid grid-cols-1 gap-1.5"
            >
              {renderModeCardButton('classic')}
              {renderModeCardButton('bius')}
              {renderModeCardButton('survive')}
            </div>

            {renderSelectedModeTray()}
            {renderCreatorCredit(true)}
          </div>
        </main>
      ) : (
        /* Landscape Composition: Compact Mobile-Horizontal layout (h <= 540) or spacious Tablet 4:3 / Desktop 16:9 layout (zero vertical shift) */
        <main
          className="relative z-10 flex-1 flex items-start"
          style={{
            paddingTop: isMobileLandscape
              ? 'max(0.6rem, min(4vh, 1.4rem))'
              : composition === 'tablet4x3'
                ? 'max(4.5rem, min(14vh, 7.5rem))'
                : 'max(4.5rem, min(15vh, 9rem))',
            paddingBottom: isMobileLandscape
              ? 'max(0.6rem, env(safe-area-inset-bottom))'
              : 'max(1.5rem, env(safe-area-inset-bottom))',
            paddingLeft: isMobileLandscape
              ? 'max(3.75rem, calc(env(safe-area-inset-left) + 3.25rem))'
              : 'max(2rem, env(safe-area-inset-left))',
            paddingRight: isMobileLandscape
              ? 'max(1rem, env(safe-area-inset-right))'
              : 'max(2rem, env(safe-area-inset-right))',
          }}
        >
          <div className="w-full max-w-[1440px] mx-auto">
            <section
              className={`${
                isMobileLandscape
                  ? 'w-full max-w-[404px] gap-2'
                  : composition === 'tablet4x3'
                    ? 'w-full max-w-[460px] gap-3.5'
                    : 'w-full max-w-[540px] gap-3.5'
              } flex flex-col`}
            >
              {renderLogo(
                isMobileLandscape
                  ? 'w-full max-w-[220px]'
                  : composition === 'tablet4x3'
                    ? 'w-full max-w-[420px]'
                    : 'w-full max-w-[500px]'
              )}

              {/* Three Main Mode Buttons in Exact Order: Classic, BIUS!, Survive The Week */}
              <div
                role="group"
                aria-label="Pilih Mod Permainan"
                className={`grid grid-cols-3 ${isMobileLandscape ? 'gap-1.5' : 'gap-2'} items-start`}
              >
                {renderModeCardButton('classic')}
                {renderModeCardButton('bius')}
                {renderModeCardButton('survive')}
              </div>

              {renderSelectedModeTray()}
              {renderCreatorCredit(false)}
            </section>
          </div>
        </main>
      )}
      {howToPlayOpen && <HowToPlayModal theme={theme} onClose={handleCloseHowToPlay} />}
    </div>
  );
};
