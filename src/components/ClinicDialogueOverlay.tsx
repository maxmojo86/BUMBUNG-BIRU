import React, { useEffect } from 'react';
import { MessageCircle, X } from 'lucide-react';
import type { ActivePlayerAddressSession } from '../dialogue/types';
import type { ModularRowId } from '../render/spriteManifest';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { ActorHeadPortrait } from './ActorHeadPortrait';

interface ClinicDialogueOverlayProps {
  session: ActivePlayerAddressSession | null;
  theme: VisualTheme;
  reserveBottomBiusBar: boolean;
  onAcceptInvite: () => void;
  onDismiss: () => void;
  onSelectChoice: (choiceId: string) => void;
}

export const ClinicDialogueOverlay: React.FC<ClinicDialogueOverlayProps> = ({
  session,
  theme,
  reserveBottomBiusBar,
  onAcceptInvite,
  onDismiss,
  onSelectChoice,
}) => {
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;

  useEffect(() => {
    if (!session || (session.phase !== 'inviting' && session.phase !== 'open')) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [session, onDismiss]);

  if (!session || (session.phase !== 'inviting' && session.phase !== 'open')) {
    return null;
  }

  // Keep cleanly above bottom toolbar and any portrait Kerah BIUS bar without covering Menu Utama
  const bottomOffsetClass = reserveBottomBiusBar
    ? 'bottom-[142px] sm:bottom-[92px]'
    : 'bottom-[78px] sm:bottom-[86px]';

  if (session.phase === 'inviting') {
    return (
      <div
        className={`pointer-events-none fixed inset-x-0 ${bottomOffsetClass} z-40 px-2.5 sm:px-4 flex justify-center`}
        style={{
          paddingLeft: 'max(0.625rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.625rem, env(safe-area-inset-right))',
        }}
      >
        <div
          role="dialog"
          aria-label={`Perbualan bersama ${session.actorName}`}
          data-testid="dialogue-invite-bar"
          className={`pointer-events-auto w-full max-w-md rounded-2xl border shadow-xl px-3 py-2.5 flex items-center gap-2.5 backdrop-blur-md ${
            isBius
              ? 'bg-[#0C1E33]/96 border-[#38BDF8] text-[#E6F4FF]'
              : 'bg-[#FFFDF7]/96 border-[#1D4E9E] text-[#1A242B]'
          }`}
        >
          <div
            className={`rounded-xl border p-0.5 shrink-0 ${
              isBius ? 'bg-[#102944] border-[#255C8C]' : 'bg-[#EEF4FC] border-[#C5D8F2]'
            }`}
          >
            <ActorHeadPortrait
              atlasKind={session.atlasKind}
              rowId={session.headRowId}
              expression="look_at_player"
              fallbackModularRowId={session.fallbackModularRowId as ModularRowId}
              size={44}
              alt={session.actorName}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className={`text-xs font-bold truncate ${pal.titleText}`}>{session.actorName}</div>
            <div className={`text-[11px] leading-snug line-clamp-2 ${pal.mutedText}`}>
              {session.inviteCue}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onAcceptInvite}
              data-testid="dialogue-jawab-btn"
              className={`min-w-[44px] min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                isBius
                  ? 'bg-[#0EA5E9] text-[#061826] hover:bg-[#38BDF8] focus-visible:outline-[#38BDF8]'
                  : 'bg-[#1D4E9E] text-white hover:bg-[#163D7D] focus-visible:outline-[#1D4E9E]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Jawab</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              data-testid="dialogue-nanti-btn"
              className={`min-w-[44px] min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                isBius
                  ? 'bg-[#10253C] border-[#29557D] text-[#C8E0F4] hover:bg-[#173352] focus-visible:outline-[#38BDF8]'
                  : 'bg-[#F3EFE4] border-[#CFC8B7] text-[#35444E] hover:bg-[#E8E2D2] focus-visible:outline-[#1D4E9E]'
              }`}
            >
              Nanti
            </button>
          </div>
        </div>
      </div>
    );
  }

  // phase === 'open': Compact reply sheet
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 ${bottomOffsetClass} z-40 px-2.5 sm:px-4 flex justify-center`}
      style={{
        paddingLeft: 'max(0.625rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.625rem, env(safe-area-inset-right))',
      }}
    >
      <section
        role="dialog"
        aria-modal="false"
        aria-label={`Balas ${session.actorName}`}
        data-testid="dialogue-reply-sheet"
        className={`pointer-events-auto w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden backdrop-blur-md ${
          isBius
            ? 'bg-[#0A1A2B]/97 border-[#38BDF8] text-[#E6F4FF]'
            : 'bg-[#FFFDF8]/97 border-[#1D4E9E] text-[#1A242B]'
        }`}
      >
        {/* Header */}
        <div
          className={`px-3.5 py-2.5 border-b flex items-center gap-3 ${
            isBius ? 'bg-[#0F2740]/90 border-[#1E476C]' : 'bg-[#F1F6FD] border-[#D4E2F4]'
          }`}
        >
          <div
            className={`rounded-xl border p-0.5 shrink-0 ${
              isBius ? 'bg-[#102944] border-[#2A6496]' : 'bg-white border-[#C5D8F2]'
            }`}
          >
            <ActorHeadPortrait
              atlasKind={session.atlasKind}
              rowId={session.headRowId}
              expression="look_at_player"
              fallbackModularRowId={session.fallbackModularRowId as ModularRowId}
              size={50}
              alt={session.actorName}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className={`font-display font-bold text-sm truncate ${pal.titleText}`}>
                {session.actorName}
              </h2>
              <span className={`text-[11px] truncate ${pal.mutedText}`}>{session.actorSubtitle}</span>
            </div>
            <p className={`text-xs sm:text-[13px] font-medium leading-snug mt-0.5 ${pal.bodyText}`}>
              &ldquo;{session.promptLine}&rdquo;
            </p>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup perbualan (Nanti)"
            className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 ${
              isBius
                ? 'text-[#A8C6E0] hover:bg-[#173352] hover:text-white'
                : 'text-[#52626D] hover:bg-black/5 hover:text-[#1A242B]'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Reply Choices */}
        <div className="p-3 space-y-2 max-h-[42vh] overflow-y-auto game-scroll">
          {session.choices.map((choice, idx) => (
            <button
              key={choice.id}
              type="button"
              onClick={() => onSelectChoice(choice.id)}
              disabled={session.selectedChoiceId !== null}
              data-testid={`dialogue-choice-${choice.id}`}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-[13px] font-semibold leading-snug flex items-start gap-2.5 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 ${
                isBius
                  ? 'bg-[#10253C] border-[#26547C] text-[#E6F4FF] hover:bg-[#163656] hover:border-[#38BDF8] focus-visible:outline-[#38BDF8]'
                  : 'bg-white border-[#D6D0C2] text-[#1A242B] hover:bg-[#EEF5FC] hover:border-[#1D4E9E] focus-visible:outline-[#1D4E9E]'
              }`}
            >
              <span
                className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5 ${
                  isBius ? 'bg-[#183B5E] text-[#7DD3FC]' : 'bg-[#E8EFFA] text-[#1D4E9E]'
                }`}
              >
                {idx + 1}
              </span>
              <span className="flex-1">{choice.label}</span>
            </button>
          ))}

          <div className="flex items-center justify-between pt-0.5 px-1">
            <span className={`text-[11px] ${pal.mutedText}`}>
              Masa klinik dijeda seketika semasa berbual.
            </span>
            <button
              type="button"
              onClick={onDismiss}
              className={`min-h-[36px] px-2.5 text-[11px] font-semibold rounded-lg cursor-pointer hover:underline ${pal.mutedText}`}
            >
              Nanti
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
