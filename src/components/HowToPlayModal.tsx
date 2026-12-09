import React, { useEffect, useRef } from 'react';
import { CalendarDays, CircleHelp, Shield, Stethoscope, X } from 'lucide-react';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { AtlasButton } from './SkinnedUi';

interface HowToPlayModalProps {
  theme: VisualTheme;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ theme, onClose }) => {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;

  useEffect(() => {
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      data-testid="how-to-play-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      <div
        data-ui-theme={theme}
        className={`w-full max-w-md max-h-[86vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${pal.panelSurface}`}
      >
        {/* Header */}
        <div
          className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${pal.borderSubtle}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CircleHelp
              className={`w-5 h-5 shrink-0 ${isBius ? 'text-[#38BDF8]' : 'text-[#1D4E9E]'}`}
              aria-hidden="true"
            />
            <h2
              id="how-to-play-title"
              className={`font-display font-extrabold text-base tracking-tight truncate ${pal.titleText}`}
            >
              Cara Bermain
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup Cara Bermain"
            data-testid="how-to-play-close-x"
            className={`min-w-[44px] min-h-[44px] -mr-2 rounded-lg flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 ${
              isBius
                ? 'text-[#A8C6E0] hover:bg-[#142E49] focus-visible:outline-[#38BDF8]'
                : 'text-[#4B5B66] hover:bg-[#E7E2D4] focus-visible:outline-[#1D4E9E]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Vertically scrollable concise 3-section Bahasa Melayu guide */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs leading-relaxed">
          {/* 1. Classic */}
          <section className={`p-3 rounded-xl border space-y-1.5 ${pal.cardSurface}`}>
            <div className={`flex items-center gap-2 font-display font-bold text-sm ${pal.titleText}`}>
              <Stethoscope
                className={`w-4 h-4 shrink-0 ${isBius ? 'text-[#38BDF8]' : 'text-[#1F6E61]'}`}
                aria-hidden="true"
              />
              <h3>Classic</h3>
            </div>
            <p className={pal.bodyText}>
              Urus klinik dari 08:00 hingga 12:00. Gunakan bar atas untuk jeda atau lajukan masa, dan
              ketik <strong>Pilih</strong> untuk semak pesakit, staf atau bilik.
            </p>
            <p className={pal.bodyText}>
              Ketik <strong>Bina</strong> untuk membina <strong>Bilik</strong>, memasang{' '}
              <strong>Pintu</strong> dan meletakkan <strong>Perabot</strong> (ketik{' '}
              <strong>Putar</strong> atau tekan <kbd className="font-mono font-semibold">R</kbd> untuk
              putar, <strong>Batal</strong> untuk keluar). Buka <strong>Urus</strong> untuk{' '}
              <strong>Staf &amp; Gantian</strong>, <strong>Naik Taraf</strong>, serta{' '}
              <strong>Program &amp; Hasil</strong> bagi memantau <strong>Bayaran Operasi PKD</strong>{' '}
              setiap rawatan selesai.
            </p>
          </section>

          {/* 2. BIUS! */}
          <section className={`p-3 rounded-xl border space-y-1.5 ${pal.cardSurface}`}>
            <div className={`flex items-center gap-2 font-display font-bold text-sm ${pal.titleText}`}>
              <Shield
                className={`w-4 h-4 shrink-0 ${isBius ? 'text-[#38BDF8]' : 'text-[#1D4E9E]'}`}
                aria-hidden="true"
              />
              <h3>BIUS!</h3>
            </div>
            <p className={pal.bodyText}>
              Kawal skuad klinik dalam pertempuran taktikal bergilir menentang ancaman CD dan NCD.
              Pilih unit, ketik <strong>Gerak</strong> pada petak jangkauan, pilih tindakan dan semak{' '}
              <strong>Ramalan</strong> sebelum mengesahkan sasaran, kemudian tekan{' '}
              <strong>Tamat Giliran</strong>.
            </p>
            <p className={pal.bodyText}>
              Dalam operasi pemindahan, gunakan <strong>Baiki Laluan</strong> untuk membuka halangan
              supaya penduduk dapat bergerak menuju petak <strong>Laluan Selamat</strong>.
            </p>
          </section>

          {/* 3. Survive The Week */}
          <section className={`p-3 rounded-xl border space-y-1.5 ${pal.cardSurface}`}>
            <div className={`flex items-center gap-2 font-display font-bold text-sm ${pal.titleText}`}>
              <CalendarDays
                className={`w-4 h-4 shrink-0 ${isBius ? 'text-[#38BDF8]' : 'text-[#B86512]'}`}
                aria-hidden="true"
              />
              <h3>Survive The Week</h3>
            </div>
            <p className={pal.bodyText}>
              Harungi kempen lima hari (Isnin hingga Jumaat) dengan mengurus klinik harian sambil
              menghadapi lima gelombang BIUS.
            </p>
            <p className={pal.bodyText}>
              Kekalkan <strong>Lebihan Operasi</strong> positif melalui rawatan pesakit untuk membuka
              kemudahan <strong>Unit BIUS</strong>, kemudian kerah skuad sebelum tarikh akhir setiap
              gelombang tanpa membiarkan giliran klinik terhenti.
            </p>
          </section>
        </div>

        {/* Footer Close Action */}
        <div className={`px-4 py-2.5 border-t flex justify-end shrink-0 ${pal.borderSubtle}`}>
          <AtlasButton
            theme={theme}
            skin="primary"
            onClick={onClose}
            data-testid="how-to-play-close-btn"
            className="!min-h-[44px] !px-5"
          >
            Tutup
          </AtlasButton>
        </div>
      </div>
    </div>
  );
};
