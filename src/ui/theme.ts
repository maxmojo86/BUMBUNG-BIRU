export type VisualTheme = 'classic' | 'bius';

export type AtlasIconName =
  | 'calendar'
  | 'folder'
  | 'dice'
  | 'copy'
  | 'printer'
  | 'play'
  | 'pause'
  | 'ff'
  | 'wrench'
  | 'emblem';

/**
 * Derive visual theme strictly from BIUS facility purchase state.
 * - Fresh runs and saves without facilityUnlocked -> 'classic'
 * - Qualification alone (qualified === true, facilityUnlocked === false) -> still 'classic'
 * - Purchased BIUS facility (facilityUnlocked === true) -> 'bius'
 */
export function deriveVisualTheme(facilityUnlocked?: boolean | null): VisualTheme {
  return facilityUnlocked ? 'bius' : 'classic';
}

export const SPLASH_ARTWORK: Record<
  VisualTheme,
  {
    desktop16x9: string;
    tablet4x3: string;
    phone9x16: string;
    alt: string;
  }
> = {
  classic: {
    desktop16x9: '/assets/aistudio/Dawn_at_the_Blue-Roof_Clinic-1_7b9b34ff.png',
    tablet4x3: '/assets/aistudio/Morning_at_the_Blue-Roof_Clinic-10_c0635856.png',
    phone9x16: '/assets/aistudio/Morning_at_the_Blue-Roof_Clinic-6_c2938cf9.png',
    alt: 'Pagi cerah di Klinik Kesihatan Bandar Kangar berbumbung biru di Perlis',
  },
  bius: {
    desktop16x9: '/assets/aistudio/Cobalt_Clinic_Mecha_Outpost-5_273db32b.png',
    tablet4x3: '/assets/aistudio/Cobalt_Clinic_Rescue_Mecha_HQ-2_c689abc5.png',
    phone9x16: '/assets/aistudio/Bumbung_Biru__Cobalt_Rescue_HQ-3_5bc0ff45.png',
    alt: 'Markas Unit Tindak Balas BIUS di Klinik Kesihatan Bandar Kangar bersedia menghadapi gelombang kaiju',
  },
};

export const TITLE_LOGOS: Record<VisualTheme, { src: string; alt: string }> = {
  classic: {
    src: '/assets/ui/logo_classic.png',
    alt: 'BUMBUNG BIRU — Klinik Kesihatan Bandar Kangar',
  },
  bius: {
    src: '/assets/ui/logo_bius.png',
    alt: 'BUMBUNG BIRU — Unit Tindak Balas BIUS',
  },
};

export const MODE_CARD_ART = {
  width: 732,
  height: 304,
  classic: {
    defaultSrc: '/assets/ui/mode_classic_default.png',
    activeSrc: '/assets/ui/mode_classic_active.png',
    title: 'Classic',
    subtitle: 'Tutorial Isnin',
  },
  bius: {
    lockedSrc: '/assets/ui/mode_bius_locked.png',
    unlockedSrc: '/assets/ui/mode_bius_unlocked.png',
    title: 'BIUS!',
    subtitle: 'Tutorial Taktikal',
    lockRequirement: 'Tamatkan Classic untuk membuka tutorial BIUS!',
  },
  survive: {
    defaultSrc: '/assets/ui/mode_survive_default.png',
    activeSrc: '/assets/ui/mode_survive_active.png',
    title: 'Survive The Week',
    subtitle: 'Kempen Isnin–Jumaat',
  },
} as const;

export function getAtlasIconSrc(theme: VisualTheme, name: AtlasIconName): string {
  return `/assets/ui/${theme}_icon_${name}.png`;
}

export function getAtlasChromeSrc(
  theme: VisualTheme,
  part: 'panel' | 'tab' | 'crest' | 'bar_track' | 'circle_btn'
): string {
  return `/assets/ui/${theme}_${part}.png`;
}

export interface ThemePaletteClasses {
  isBius: boolean;
  headerSurface: string;
  panelSurface: string;
  cardSurface: string;
  cardMutedSurface: string;
  subBarSurface: string;
  dockSurface: string;
  borderSubtle: string;
  dividerBg: string;
  titleText: string;
  bodyText: string;
  mutedText: string;
  accentText: string;
  positiveText: string;
  warnText: string;
  dangerText: string;
  inputBg: string;
  tabInactive: string;
  tabActive: string;
}

export const THEME_PALETTE: Record<VisualTheme, ThemePaletteClasses> = {
  classic: {
    isBius: false,
    headerSurface: 'bg-[#F7F5EF]/95 border-[#D5D0C3] text-[#1A242B]',
    panelSurface: 'bg-[#F7F5EF]/96 border-[#CFCAC0] text-[#1A242B]',
    cardSurface: 'bg-white border-[#DED9CC] text-[#1A242B]',
    cardMutedSurface: 'bg-[#EFECE4] border-[#DCD7CA] text-[#2A3842]',
    subBarSurface: 'bg-[#F7F5EF]/96 border-[#CFCAC0] text-[#1A242B]',
    dockSurface: 'bg-[#F7F5EF]/96 border-[#CFCAC0] text-[#1A242B]',
    borderSubtle: 'border-[#DED9CC]',
    dividerBg: 'bg-[#D5D0C3]',
    titleText: 'text-[#143672]',
    bodyText: 'text-[#2A3842]',
    mutedText: 'text-[#5A6A74]',
    accentText: 'text-[#1D4E9E]',
    positiveText: 'text-[#1F6E61]',
    warnText: 'text-[#B86512]',
    dangerText: 'text-[#C0392B]',
    inputBg: 'bg-white border-[#CFCAC0] text-[#1A242B]',
    tabInactive: 'bg-white border-[#D8D3C5] text-[#2F3E47] hover:bg-[#EAE5D8]',
    tabActive: 'bg-[#1D4E9E] border-[#143672] text-white',
  },
  bius: {
    isBius: true,
    headerSurface: 'bg-[#0C1929]/95 border-[#1F4B70] text-[#EAF5FF]',
    panelSurface: 'bg-[#0D1B2C]/96 border-[#1F5078] text-[#EAF5FF]',
    cardSurface: 'bg-[#13263D] border-[#24537A] text-[#EAF5FF]',
    cardMutedSurface: 'bg-[#0F2034] border-[#1E4263] text-[#BDD7EC]',
    subBarSurface: 'bg-[#0C1929]/96 border-[#1F5078] text-[#EAF5FF]',
    dockSurface: 'bg-[#0C1929]/96 border-[#235985] text-[#EAF5FF]',
    borderSubtle: 'border-[#1E4466]',
    dividerBg: 'bg-[#214B70]',
    titleText: 'text-[#7DD3FC]',
    bodyText: 'text-[#D6E8F8]',
    mutedText: 'text-[#8DB0CE]',
    accentText: 'text-[#38BDF8]',
    positiveText: 'text-[#34D399]',
    warnText: 'text-[#FBBF24]',
    dangerText: 'text-[#F87171]',
    inputBg: 'bg-[#091523] border-[#265A85] text-[#EAF5FF]',
    tabInactive: 'bg-[#12263C] border-[#224C70] text-[#C8E0F4] hover:bg-[#193452]',
    tabActive: 'bg-[#0E4B78] border-[#38BDF8] text-white',
  },
};
