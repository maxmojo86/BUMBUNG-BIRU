import React from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import { VisualTheme } from '../ui/theme';

interface MusicVolumeControlProps {
  theme: VisualTheme;
  muted: boolean;
  musicVolume: number; // 0..1
  onToggleMute: () => void;
  onChangeMusicVolume: (volume: number) => void;
  compact?: boolean;
  showMuteButton?: boolean;
  className?: string;
}

export const MusicVolumeControl: React.FC<MusicVolumeControlProps> = ({
  theme,
  muted,
  musicVolume,
  onToggleMute,
  onChangeMusicVolume,
  compact = false,
  showMuteButton = true,
  className = '',
}) => {
  const isBius = theme === 'bius';
  const pct = Math.round(Math.max(0, Math.min(1, musicVolume)) * 100);

  return (
    <div
      data-audio-control="muzik"
      className={`inline-flex items-center gap-1.5 rounded-lg border ui-theme-transition ${
        compact ? 'px-2 py-1' : 'px-2.5 py-1.5'
      } ${
        isBius
          ? 'bg-[#091829]/92 border-[#255A85] text-[#D8EEFF]'
          : 'bg-[#F8F5EE]/94 border-[#CFC8B8] text-[#1A242B]'
      } ${className}`}
    >
      {showMuteButton && (
        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Aktifkan Bunyi' : 'Senyapkan Bunyi'}
          aria-label={muted ? 'Aktifkan Bunyi' : 'Senyapkan Bunyi'}
          aria-pressed={muted}
          className={`inline-flex items-center justify-center rounded-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 ${
            compact ? 'w-7 h-7' : 'w-8 h-8'
          } ${
            isBius
              ? 'hover:bg-[#14304D] focus-visible:outline-[#38BDF8]'
              : 'hover:bg-[#E7E2D4] focus-visible:outline-[#1D4E9E]'
          }`}
        >
          {muted ? (
            <VolumeX className={`w-4 h-4 ${isBius ? 'text-[#F87171]' : 'text-[#A62B1E]'}`} />
          ) : (
            <Volume2 className={`w-4 h-4 ${isBius ? 'text-[#38BDF8]' : 'text-[#1F6E61]'}`} />
          )}
        </button>
      )}

      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
        <Music
          className={`w-3.5 h-3.5 shrink-0 ${
            muted
              ? 'opacity-45'
              : isBius
                ? 'text-[#7DD3FC]'
                : 'text-[#1D4E9E]'
          }`}
          aria-hidden="true"
        />
        <span
          className={`text-[11px] font-semibold whitespace-nowrap ${
            compact ? 'hidden sm:inline' : ''
          } ${isBius ? 'text-[#B5D6F0]' : 'text-[#334450]'}`}
        >
          Muzik
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={pct}
          aria-label="Muzik"
          aria-valuetext={`${pct}%`}
          onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
          className={`h-1.5 rounded-lg cursor-pointer accent-current ${
            compact ? 'w-12 sm:w-16' : 'w-20'
          } ${
            muted
              ? 'opacity-45'
              : isBius
                ? 'text-[#38BDF8]'
                : 'text-[#1D4E9E]'
          }`}
        />
        <span
          className={`font-mono text-[10px] tabular-nums w-7 text-right ${
            muted ? 'opacity-50' : isBius ? 'text-[#9EC6E8]' : 'text-[#4B5B66]'
          }`}
        >
          {pct}%
        </span>
      </label>
    </div>
  );
};
