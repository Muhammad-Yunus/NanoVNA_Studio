import React from 'react';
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
}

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
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Analyzer settings">
      <div className="neo-panel w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between border-b-2 border-black bg-[#C0F7FE] px-4 py-3">
          <div className="text-sm font-bold tracking-tight text-black">ANALYZER SETTINGS</div>
          <button type="button" onClick={onClose} className="neo-btn flex h-8 w-8 items-center justify-center bg-white" aria-label="Close settings">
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
