import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Compass } from 'lucide-react';
import { ClassicTutorialStepView } from '../sim/classicTutorial';

interface ClassicTutorialGuideProps {
  stepView: ClassicTutorialStepView;
  offsetForUrgentBanner?: boolean;
}

export const ClassicTutorialGuide: React.FC<ClassicTutorialGuideProps> = ({
  stepView,
  offsetForUrgentBanner = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const { requirements } = stepView;

  const goalItems = [
    {
      label: `1 pesakit selesai (${requirements.completedVisitsCount}/1)`,
      met: requirements.servedOnePatient,
    },
    {
      label: 'Bilik Rawatan ke-2',
      met: requirements.secondConsultOperational,
    },
    {
      label: 'Tamat syif 12:00',
      met: requirements.clinicOperationalAtClose,
    },
  ];

  return (
    <aside
      data-tutorial-step={stepView.id}
      aria-label="Panduan Tutorial Classic"
      className={`pointer-events-auto fixed left-2 sm:left-4 z-20 w-[min(22rem,calc(100vw-1rem))] bg-[#F7F5EF]/96 backdrop-blur-sm border border-[#B8C4D4] rounded-xl shadow-sm overflow-hidden transition-[top] duration-150 ${
        offsetForUrgentBanner ? 'top-[126px] sm:top-[124px]' : 'top-[68px]'
      }`}
    >
      {/* Compact Single-Step Header Bar — always 1 short next step on map */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={expanded ? 'Tutup butiran tutorial' : 'Lihat butiran tutorial'}
        data-testid="tutorial-toggle"
        className="w-full min-h-[44px] px-2.5 py-2 bg-[#1D4E9E] text-white flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#18438A] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/15 font-mono text-[10px] font-bold shrink-0">
            <Compass className="w-3 h-3 text-[#BAE6FD]" aria-hidden="true" />
            {stepView.stepNumber}/{stepView.totalSteps}
          </span>
          <span className="font-display font-bold text-xs leading-snug truncate">
            {stepView.shortAction ?? stepView.title}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DBEAFE] shrink-0">
          <span className="hidden sm:inline">{expanded ? 'Tutup' : 'Butiran'}</span>
          {expanded ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {/* Expandable Detail & Goal Checklist Panel */}
      {expanded && (
        <div
          data-testid="tutorial-details"
          className="p-3 space-y-2.5 text-xs max-h-[55vh] overflow-y-auto"
        >
          <div className="space-y-1">
            <div className="font-display font-bold text-[#143672] text-[13px] leading-snug">
              {stepView.title}
            </div>
            <p className="text-[11px] text-[#2B3B45] leading-relaxed">
              {stepView.objective}
            </p>
            {stepView.hint && (
              <p className="text-[11px] text-[#4B5B66] leading-snug">
                {stepView.hint}
              </p>
            )}
            {stepView.queueBalanceNote && (
              <p className="text-[11px] text-[#1F6E61] font-medium leading-snug pt-0.5">
                {stepView.queueBalanceNote}
              </p>
            )}
          </div>

          <ul className="pt-2 border-t border-[#DED8CA] space-y-1.5">
            {goalItems.map((g, i) => (
              <li key={i} className="flex items-center gap-2 text-[11px]">
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                    g.met
                      ? 'bg-[#1F6E61] border-[#1F6E61] text-white'
                      : 'bg-white border-[#C8C2B4] text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3" />
                </span>
                <span className={g.met ? 'line-through text-[#6E7D87]' : 'text-[#1A242B] font-medium'}>
                  {g.label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
};
