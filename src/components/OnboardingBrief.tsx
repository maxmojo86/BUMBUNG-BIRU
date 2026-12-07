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
      text: 'Bina Bilik Rawatan ke-2 atau Bilik Pemerhatian di Sayap Kosong (boleh bina semasa Jeda).',
    },
    {
      done: hasOperationalExpansion,
      text: 'Pasang pintu dan semua perabot wajib supaya bilik boleh beroperasi.',
    },
    {
      done: hasHiredRelief,
      text: 'Lantik staf gantian (cth. Dr. Nadia) di panel Staf & Gantian.',
    },
  ];

  return (
    <aside className="pointer-events-auto fixed left-4 top-20 z-20 w-72 bg-[#F7F5EF]/95 backdrop-blur-sm border border-[#CFCAC0] rounded-lg p-3.5 shadow-sm">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2DDD0]">
        <h2 className="font-display font-bold text-sm text-[#143672]">Taklimat Syif Isnin Pagi</h2>
        <button
          onClick={onDismiss}
          aria-label="Tutup nota pagi"
          className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="text-xs text-[#4A5A64] mt-2 leading-relaxed">
        Klinik bermula dengan seorang MO sahaja. Tambah kapasiti awal untuk elak kesesakan dan jimatkan baki RM.
      </p>
      <ul className="mt-2.5 space-y-2">
        {steps.map((st, idx) => (
          <li key={idx} className="flex items-start gap-2 text-xs leading-snug">
            <span
              className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                st.done
                  ? 'bg-[#1F6E61] border-[#1F6E61] text-white'
                  : 'bg-white border-[#C8C2B4] text-transparent'
              }`}
            >
              <Check className="w-3 h-3" />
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
