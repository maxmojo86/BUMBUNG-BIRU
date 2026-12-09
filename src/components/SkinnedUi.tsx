import React from 'react';
import { AtlasIconName, getAtlasChromeSrc, getAtlasIconSrc, VisualTheme } from '../ui/theme';

interface AtlasIconProps {
  theme: VisualTheme;
  name: AtlasIconName;
  size?: number;
  className?: string;
}

export const AtlasIcon: React.FC<AtlasIconProps> = ({
  theme,
  name,
  size = 18,
  className = '',
}) => (
  <img
    src={getAtlasIconSrc(theme, name)}
    alt=""
    aria-hidden="true"
    width={size}
    height={size}
    className={`object-contain shrink-0 pointer-events-none select-none ${className}`}
    style={{ width: size, height: size }}
  />
);

interface AtlasButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  theme: VisualTheme;
  /** 'primary' uses the active/pressed emphasis tone; 'secondary' uses standard skinned button; 'circle' uses circular icon button */
  skin?: 'primary' | 'secondary' | 'circle';
  active?: boolean;
  icon?: AtlasIconName;
  iconSize?: number;
  touchLarge?: boolean;
}

export const AtlasButton = React.forwardRef<HTMLButtonElement, AtlasButtonProps>(
  (
    {
      theme,
      skin = 'secondary',
      active = false,
      icon,
      iconSize = 18,
      touchLarge = false,
      className = '',
      children,
      disabled,
      type = 'button',
      ...rest
    },
    ref
  ) => {
    const isBius = theme === 'bius';

    if (skin === 'circle') {
      return (
        <button
          ref={ref}
          type={type}
          disabled={disabled}
          className={`atlas-circle-btn ${isBius ? 'atlas-circle-bius' : 'atlas-circle-classic'} ${
            active ? 'atlas-btn-active' : ''
          } inline-flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-not-allowed transition-transform duration-150 ${className}`}
          {...rest}
        >
          {icon && <AtlasIcon theme={theme} name={icon} size={iconSize} />}
          {children}
        </button>
      );
    }

    const themeClass = isBius ? 'atlas-btn-bius' : 'atlas-btn-classic';
    const variantClass =
      skin === 'primary' || active ? 'atlas-btn-emphasis' : 'atlas-btn-standard';
    const sizeClass = touchLarge
      ? 'min-h-[46px] px-4 py-2.5 text-sm font-bold'
      : 'min-h-[34px] px-3 py-1.5 text-xs font-semibold';

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        className={`atlas-btn ${themeClass} ${variantClass} ${sizeClass} inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${className}`}
        {...rest}
      >
        {icon && <AtlasIcon theme={theme} name={icon} size={iconSize} />}
        {children}
      </button>
    );
  }
);
AtlasButton.displayName = 'AtlasButton';

interface AtlasProgressBarProps {
  theme: VisualTheme;
  /** 0..100 live percentage — never a baked static fill */
  percent: number;
  tone?: 'accent' | 'positive' | 'warning' | 'danger' | 'purple';
  heightPx?: number;
  ariaLabel?: string;
}

export const AtlasProgressBar: React.FC<AtlasProgressBarProps> = ({
  theme,
  percent,
  tone = 'accent',
  heightPx = 14,
  ariaLabel,
}) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const isBius = theme === 'bius';
  const fillGradient = (() => {
    if (tone === 'danger') {
      return isBius
        ? 'linear-gradient(90deg, #DC2626 0%, #F87171 100%)'
        : 'linear-gradient(90deg, #B91C1C 0%, #DC2626 100%)';
    }
    if (tone === 'warning') {
      return isBius
        ? 'linear-gradient(90deg, #D97706 0%, #FBBF24 100%)'
        : 'linear-gradient(90deg, #B45309 0%, #D98218 100%)';
    }
    if (tone === 'purple') {
      return isBius
        ? 'linear-gradient(90deg, #7C3AED 0%, #C084FC 100%)'
        : 'linear-gradient(90deg, #6D28D9 0%, #8B5CF6 100%)';
    }
    if (tone === 'positive') {
      return isBius
        ? 'linear-gradient(90deg, #059669 0%, #34D399 100%)'
        : 'linear-gradient(90deg, #165B50 0%, #248F7E 100%)';
    }
    return isBius
      ? 'linear-gradient(90deg, #0284C7 0%, #38BDF8 100%)'
      : 'linear-gradient(90deg, #1D4E9E 0%, #2C7A7B 100%)';
  })();

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative w-full overflow-hidden select-none rounded-full"
      style={{ height: heightPx }}
    >
      {/* Cleaned empty atlas track frame */}
      <img
        src={getAtlasChromeSrc(theme, 'bar_track')}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-fill pointer-events-none"
      />
      {/* Live dynamic fill bounded cleanly inside the track trough */}
      <div
        className="absolute inset-y-[22%] left-[2.5%] right-[2.5%] rounded-full overflow-hidden"
      >
        <div
          className="h-full rounded-full transition-[width] duration-200"
          style={{
            width: `${clamped}%`,
            background: fillGradient,
          }}
        />
      </div>
    </div>
  );
};
