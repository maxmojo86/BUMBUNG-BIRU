import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Compass } from 'lucide-react';
import { ClassicTutorialStepView } from '../sim/classicTutorial';

interface ClassicTutorialGuideProps {
  stepView: ClassicTutorialStepView;
}

export const ClassicTutorialGuide: React.FC<ClassicTutorialGuideProps> = ({ stepView }) => {
  const [collapsed, setCollapsed] = useState(false);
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
      className="pointer-events-auto fixed left-3 sm:left-4 top-18 z-20 w-64 max-w-[calc(100vw-1.5rem)] bg-[#F7F5EF]/95 backdrop-blur-sm border border-[#B8C4D4] rounded-xl shadow-sm overflow-hidden"
    >
      <div className="px-3 py-2 bg-[#1D4E9E] text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Compass className="w-3.5 h-3.5 shrink-0 text-[#BAE6FD]" />
          <span className="font-display font-bold text-xs truncate">
            Tutorial · {stepView.stepNumber}/{stepView.totalSteps}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Kembangkan panduan tutorial' : 'Kecilkan panduan tutorial'}
          className="p-0.5 rounded hover:bg-white/15 cursor-pointer shrink-0"
        >
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="p-3 space-y-2.5 text-xs">
          <div className="space-y-0.5">
            <div className="font-display font-bold text-[#143672] text-[13px] leading-snug">
              {stepView.title}
            </div>
            <p className="text-[11px] text-[#2B3B45] leading-snug">
              {stepView.objective}
            </p>
          </div>

          <ul className="pt-2 border-t border-[#DED8CA] space-y-1">
            {goalItems.map((g, i) => (
              <li key={i} className="flex items-center gap-2 text-[11px]">
                <span
                  className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${
                    g.met
                      ? 'bg-[#1F6E61] border-[#1F6E61] text-white'
                      : 'bg-white border-[#C8C2B4] text-transparent'
                  }`}
                >
                  <Check className="w-2.5 h-2.5" />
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
