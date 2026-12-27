import React from 'react';
import { Check } from 'lucide-react';
import type { MarkerId, MarkerState } from '../../shared/types.ts';

interface MarkerSelectorProps {
  markers: MarkerState[];
  activeMarkerId: MarkerId;
  onSelectMarker: (id: MarkerId) => void;
  onToggleMarker: (id: MarkerId) => void;
  layout?: 'inline' | 'grid';
}

export const MarkerSelector: React.FC<MarkerSelectorProps> = ({
  markers,
  activeMarkerId,
  onSelectMarker,
  onToggleMarker,
  layout = 'inline',
}) => {
  const containerClass =
    layout === 'grid' ? 'grid grid-cols-4 gap-1.5' : 'flex flex-wrap items-center gap-1.5';

  return (
    <div className={containerClass} role="group" aria-label="Markers">
      {markers.map((m) => {
        const isActive = m.enabled && m.id === activeMarkerId;
        return (
          <div
            key={m.id}
            style={isActive ? { backgroundColor: m.color } : undefined}
            className={`flex items-stretch overflow-hidden rounded-md border-2 border-black transition-[transform,box-shadow,background-color] duration-100 ${
              isActive
                ? 'translate-x-[1px] translate-y-[1px] text-black shadow-[1px_1px_0px_#000]'
                : m.enabled
                  ? 'bg-white text-black shadow-[2px_2px_0px_#000] hover:bg-[#F8FAFC]'
                  : 'border-dashed bg-slate-100 text-slate-400 shadow-none hover:border-solid hover:bg-white hover:text-black'
            }`}
          >
            <label
              title={m.enabled ? `Hide ${m.id}` : `Show ${m.id}`}
              className="flex cursor-pointer items-center justify-center py-1 pl-1.5 pr-1"
            >
              <input
                type="checkbox"
                checked={m.enabled}
                onChange={() => onToggleMarker(m.id)}
                aria-label={m.enabled ? `Hide ${m.id}` : `Show ${m.id}`}
                className="peer sr-only"
              />
              <span
                style={m.enabled ? { backgroundColor: isActive ? '#FFFFFF' : m.color } : undefined}
                className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] border-black peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-black ${
                  m.enabled ? '' : 'bg-white'
                }`}
              >
                {m.enabled && <Check className="h-2.5 w-2.5 text-black" strokeWidth={3.5} />}
              </span>
            </label>

            <button
              type="button"
              onClick={() => onSelectMarker(m.id)}
              aria-pressed={isActive}
              title={
                m.enabled
                  ? isActive
                    ? `${m.id} selected`
                    : `Select ${m.id}`
                  : `Enable & select ${m.id}`
              }
              className={`flex flex-1 cursor-pointer items-center justify-center py-1 pl-0.5 pr-2 font-mono text-[11px] font-bold leading-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black ${
                layout === 'grid' ? 'pr-1.5' : ''
              }`}
            >
              {m.id}
            </button>
          </div>
        );
      })}
    </div>
  );
};
