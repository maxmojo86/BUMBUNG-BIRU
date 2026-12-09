import React from 'react';
import { Check, X } from 'lucide-react';
import { SimState } from '../sim/types';
import { evaluateRoomReadiness } from '../sim/mapBuilder';

interface OnboardingBriefProps {
  state: SimState;
  onDismiss: () => void;
}

export const OnboardingBrief: React.FC<OnboardingBriefProps> = ({ state, onDismiss }) => {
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
      text: 'Bina Bilik Rawatan / Pemerhatian di Sayap Kosong',
    },
    {
      done: hasOperationalExpansion,
      text: 'Pasang pintu & perabot wajib',
    },
    {
      done: hasHiredRelief,
      text: 'Lantik staf gantian di panel Staf',
    },
  ];

  return (
    <aside className="pointer-events-auto fixed left-3 sm:left-4 top-18 z-20 w-64 bg-[#F7F5EF]/95 backdrop-blur-sm border border-[#CFCAC0] rounded-xl p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#E2DDD0]">
        <h2 className="font-display font-bold text-xs text-[#143672]">Senarai Semak Syif</h2>
        <button
          onClick={onDismiss}
          aria-label="Tutup nota pagi"
          className="p-0.5 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <ul className="mt-2 space-y-1.5">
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
    </aside>
  );
};
