import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import { SimState } from '../sim/types';
import { evaluateRoomReadiness } from '../sim/mapBuilder';

interface OnboardingBriefProps {
  state: SimState;
  onDismiss: () => void;
}

export const OnboardingBrief: React.FC<OnboardingBriefProps> = ({ state, onDismiss }) => {
  const [expanded, setExpanded] = useState(false);

  const hasSecondConsultOrObs = state.rooms.some(
    (r) =>
      (r.kind === 'consultation' && r.id !== 'room_3') ||
      r.kind === 'observation'
  );
  const hasOperationalExpansion = state.rooms.some(
    (r) =>
      ((r.kind === 'consultation' && r.id !== 'room_3') || r.kind === 'observation') &&
      evaluateRoomReadiness(state, r).operational
  );
  const hasHiredRelief = state.staff.some((s) => s.isRelief);

  const steps = [
    {
      done: hasSecondConsultOrObs,
      text: 'Bina → Bilik (Rawatan / Pemerhatian) di Sayap Kosong',
    },
    {
      done: hasOperationalExpansion,
      text: 'Bina → Pintu & Perabot wajib',
    },
    {
      done: hasHiredRelief,
      text: 'Urus → Staf & Gantian untuk lantik staf',
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <aside className="pointer-events-auto fixed left-2 sm:left-4 top-[68px] z-20 w-[min(19rem,calc(100vw-1rem))] bg-[#F7F5EF]/95 backdrop-blur-sm border border-[#CFCAC0] rounded-xl shadow-sm overflow-hidden">
      <div className="flex items-center justify-between gap-1 pl-3 pr-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="min-h-[44px] flex-1 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <span className="font-display font-bold text-xs text-[#143672] truncate">
            Senarai Semak Syif ({doneCount}/{steps.length})
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-[#5E6E78] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#5E6E78] shrink-0" />
          )}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup nota pagi"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {expanded && (
        <ul className="px-3 pb-3 pt-2 border-t border-[#E2DDD0] space-y-1.5">
          {steps.map((st, idx) => (
            <li key={idx} className="flex items-start gap-2 text-[11px] leading-snug">
              <span
                className={`mt-0.5 w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${
                  st.done
                    ? 'bg-[#1F6E61] border-[#1F6E61] text-white'
                    : 'bg-white border-[#C8C2B4] text-transparent'
                }`}
              >
                <Check className="w-2.5 h-2.5" />
              </span>
              <span className={st.done ? 'line-through text-[#7B8A94]' : 'text-[#1A242B]'}>
                {st.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
};
