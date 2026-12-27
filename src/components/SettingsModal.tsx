import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  z0: number;
  onChangeZ0: (z0: number) => void;
  sweepIntervalMs: number;
  onChangeSweepIntervalMs: (ms: number) => void;
  showGroupDelay: boolean;
  onChangeShowGroupDelay: (v: boolean) => void;
  soltEnabled: boolean;
  onChangeSoltEnabled: (v: boolean) => void;
  dbMin: number;
  dbMax: number;
  dbAutoScale: boolean;
  onChangeDbScale: (next: { dbMin?: number; dbMax?: number; dbAutoScale?: boolean }) => void;
}

const DB_PRESETS = [
  { label: '-40 / +5', min: -40, max: 5 },
  { label: '-60 / +10', min: -60, max: 10 },
  { label: '-80 / +10', min: -80, max: 10 },
  { label: '-100 / +20', min: -100, max: 20 },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  z0,
  onChangeZ0,
  sweepIntervalMs,
  onChangeSweepIntervalMs,
  showGroupDelay,
  onChangeShowGroupDelay,
  soltEnabled,
  onChangeSoltEnabled,
  dbMin,
  dbMax,
  dbAutoScale,
  onChangeDbScale,
}) => {
  const [minInput, setMinInput] = useState(String(dbMin));
  const [maxInput, setMaxInput] = useState(String(dbMax));

  useEffect(() => {
    setMinInput(String(dbMin));
    setMaxInput(String(dbMax));
  }, [dbMin, dbMax, open]);

  if (!open) return null;

  const commitMin = () => {
    const val = Number(minInput);
    if (Number.isFinite(val) && val >= -120 && val <= 40 && val < dbMax) {
      onChangeDbScale({ dbMin: val, dbAutoScale: false });
    } else {
      setMinInput(String(dbMin));
    }
  };

  const commitMax = () => {
    const val = Number(maxInput);
    if (Number.isFinite(val) && val >= -100 && val <= 60 && val > dbMin) {
      onChangeDbScale({ dbMax: val, dbAutoScale: false });
    } else {
      setMaxInput(String(dbMax));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Analyzer settings"
    >
      <div className="neo-panel w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between border-b-2 border-black bg-[#C0F7FE] px-4 py-3">
          <div className="text-sm font-bold tracking-tight text-black">ANALYZER SETTINGS</div>
          <button
            type="button"
            onClick={onClose}
            className="neo-btn flex h-8 w-8 items-center justify-center bg-white"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="z0-select" className="mb-1.5 block text-xs font-bold">
                Reference Z0
              </label>
              <select
                id="z0-select"
                value={z0}
                onChange={(e) => onChangeZ0(Number(e.target.value))}
                className="neo-input w-full px-3 py-2 text-sm font-bold"
              >
                <option value={50}>50.0 Ω</option>
                <option value={75}>75.0 Ω</option>
                <option value={100}>100.0 Ω</option>
              </select>
            </div>
            <div>
              <label htmlFor="rate-select" className="mb-1.5 block text-xs font-bold">
                Poll Interval
              </label>
              <select
                id="rate-select"
                value={sweepIntervalMs}
                onChange={(e) => onChangeSweepIntervalMs(Number(e.target.value))}
                className="neo-input w-full px-3 py-2 text-sm font-bold"
              >
                <option value={500}>500 ms</option>
                <option value={1000}>1000 ms</option>
                <option value={2000}>2000 ms</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 rounded-md border-2 border-black bg-[#F8FAFC] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold tracking-wide text-black">LOGMAG dB SCALE (DASHBOARD &amp; ANALYSIS)</span>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={dbAutoScale}
                  onChange={(e) => onChangeDbScale({ dbAutoScale: e.target.checked })}
                  className="neo-checkbox neo-checkbox-yellow"
                />
                <span>Auto</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-[11px] font-bold">
                <span className="mb-1 block text-slate-600">Min dB (Bottom)</span>
                <input
                  type="number"
                  step={5}
                  min={-120}
                  max={40}
                  disabled={dbAutoScale}
                  value={minInput}
                  onChange={(e) => setMinInput(e.target.value)}
                  onBlur={commitMin}
                  onKeyDown={(e) => e.key === 'Enter' && commitMin()}
                  className="neo-input w-full px-2.5 py-1.5 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-400"
                />
              </label>
              <label className="block text-[11px] font-bold">
                <span className="mb-1 block text-slate-600">Max dB (Top)</span>
                <input
                  type="number"
                  step={5}
                  min={-100}
                  max={60}
                  disabled={dbAutoScale}
                  value={maxInput}
                  onChange={(e) => setMaxInput(e.target.value)}
                  onBlur={commitMax}
                  onKeyDown={(e) => e.key === 'Enter' && commitMax()}
                  className="neo-input w-full px-2.5 py-1.5 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-400"
                />
              </label>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {DB_PRESETS.map((p) => {
                const isActive = !dbAutoScale && dbMin === p.min && dbMax === p.max;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => onChangeDbScale({ dbMin: p.min, dbMax: p.max, dbAutoScale: false })}
                    className={`neo-btn px-1.5 py-1 font-mono text-[10px] ${
                      isActive ? 'bg-[#F7CB46]' : 'bg-white hover:bg-[#FFDC8B]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 rounded-md border-2 border-black bg-[#F8FAFC] p-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={soltEnabled}
                onChange={(e) => onChangeSoltEnabled(e.target.checked)}
                className="neo-checkbox neo-checkbox-lime"
              />
              <span>Host-side SOLT override (bypass device cal)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={showGroupDelay}
                onChange={(e) => onChangeShowGroupDelay(e.target.checked)}
                className="neo-checkbox neo-checkbox-cyan"
              />
              <span>Show Group Delay on Phase chart</span>
            </label>
          </div>

          <div className="flex justify-end">
            <button type="button" onClick={onClose} className="neo-btn bg-[#F7CB46] px-5 py-2 text-xs">
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
