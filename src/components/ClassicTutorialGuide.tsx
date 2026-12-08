import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, ClipboardList, Compass } from 'lucide-react';
import { ClassicTutorialStepView } from '../sim/classicTutorial';

interface ClassicTutorialGuideProps {
  stepView: ClassicTutorialStepView;
}

export const ClassicTutorialGuide: React.FC<ClassicTutorialGuideProps> = ({ stepView }) => {
  const [collapsed, setCollapsed] = useState(false);
  const { requirements } = stepView;

  const goalItems = [
    {
      label: `Layan sekurang-kurangnya 1 pesakit selesai (${requirements.completedVisitsCount}/1)`,
      met: requirements.servedOnePatient,
    },
    {
      label: 'Buka Bilik Rawatan ke-2 yang beroperasi penuh',
      met: requirements.secondConsultOperational,
    },
    {
      label: 'Tamatkan syif Isnin dengan klinik beroperasi',
      met: requirements.clinicOperationalAtClose,
    },
  ];

  return (
    <aside
      data-tutorial-step={stepView.id}
      className="pointer-events-auto fixed left-3 sm:left-4 top-20 z-20 w-80 max-w-[calc(100vw-1.5rem)] bg-[#F7F5EF]/96 backdrop-blur-sm border-2 border-[#1D4E9E] rounded-xl shadow-md overflow-hidden"
    >
      <div className="px-3.5 py-2.5 bg-[#1D4E9E] text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Compass className="w-4 h-4 shrink-0 text-[#BAE6FD]" />
          <span className="font-display font-bold text-xs sm:text-sm truncate">
            Classic · Tutorial Isnin
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-[10px] bg-white/15 px-1.5 py-0.5 rounded">
            {stepView.stepNumber}/{stepView.totalSteps}
          </span>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Kembangkan panduan tutorial' : 'Kecilkan panduan tutorial'}
            className="p-0.5 rounded hover:bg-white/15 cursor-pointer"
          >
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-3.5 space-y-3 text-xs">
          {/* Active Single-Action Guidance */}
          <div className="space-y-1">
            <div className="font-display font-bold text-[#143672] text-[13px]">
              {stepView.title}
            </div>
            <div className="font-semibold text-[#1A242B] leading-snug">
              Objektif: {stepView.objective}
            </div>
            <p className="text-[11px] text-[#3F4F5A] leading-relaxed">
              {stepView.hint}
            </p>
          </div>

          {stepView.queueBalanceNote && (
            <div className="p-2 rounded-lg bg-[#E6F4F0] border border-[#B3DCD0] text-[11px] text-[#144B41] font-medium leading-snug">
              {stepView.queueBalanceNote}
            </div>
          )}

          {/* Always-Visible Completion Requirements Checklist */}
          <div className="pt-2.5 border-t border-[#DED8CA] space-y-1.5">
            <div className="text-[11px] font-bold text-[#143672] flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" />
              Syarat Tamat Classic (Buka BIUS!)
            </div>
            <ul className="space-y-1.5">
              {goalItems.map((g, i) => (
                <li key={i} className="flex items-start gap-2 text-[11px] leading-snug">
                  <span
                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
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
        </div>
      )}
    </aside>
  );
};
