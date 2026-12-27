import React, { useRef, useState } from 'react';
import { ArrowRight, Check, Download, FolderUp } from 'lucide-react';
import type { CalibrationProfile } from '../../shared/types.ts';
import { exportCalKitFile } from '../lib/exporters.ts';
import { SoltMiniIcon, SoltWiringDiagram, type SoltStepKey } from '../components/SoltVisualGuide.tsx';

interface CalibrationViewProps {
  connected: boolean;
  calibrations: CalibrationProfile[];
  activeSlot: number;
  onSelectSlot: (slot: number) => void;
  onMeasureStandard: (step: SoltStepKey) => Promise<void>;
  onApplyCalibration: () => Promise<void>;
  onUpdateSlotMeta: (slot: number, meta: { z0: number; delayPs: number; standard: string }) => Promise<void>;
  onImportCalFile: (file: File) => Promise<void>;
}

const SOLT_STEPS: Array<{
  key: SoltStepKey;
  label: string;
  optional?: boolean;
}> = [
  { key: 'open', label: 'OPEN' },
  { key: 'short', label: 'SHORT' },
  { key: 'load', label: 'LOAD' },
  { key: 'thru', label: 'THRU', optional: true },
  { key: 'isolation', label: 'ISOLATION', optional: true },
];

export const CalibrationView: React.FC<CalibrationViewProps> = ({
  connected,
  calibrations,
  activeSlot,
  onSelectSlot,
  onMeasureStandard,
  onApplyCalibration,
  onUpdateSlotMeta,
  onImportCalFile,
}) => {
  const activeProfile = calibrations.find((c) => c.slot === activeSlot) ?? calibrations[0];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [focusedStep, setFocusedStep] = useState<SoltStepKey>('open');
  const [metaZ0, setMetaZ0] = useState(String(activeProfile?.z0 ?? 50));
  const [metaDelay, setMetaDelay] = useState(String(activeProfile?.delayPs ?? 0));
  const [metaStd, setMetaStd] = useState(activeProfile?.standard ?? 'SMA Female');

  React.useEffect(() => {
    if (activeProfile) {
      setMetaZ0(String(activeProfile.z0));
      setMetaDelay(String(activeProfile.delayPs));
      setMetaStd(activeProfile.standard);
    }
  }, [activeProfile]);

  const countPoints = (step: SoltStepKey) => {
    if (!activeProfile) return 0;
    const map = {
      open: activeProfile.openData,
      short: activeProfile.shortData,
      load: activeProfile.loadData,
      thru: activeProfile.thruData,
      isolation: activeProfile.isolationData,
    };
    return map[step]?.length ?? 0;
  };

  const commitMeta = () => {
    if (!activeProfile) return;
    const z0 = Number(metaZ0);
    const delayPs = Number(metaDelay);
    if (!Number.isFinite(z0) || z0 <= 0 || !Number.isFinite(delayPs)) return;
    void onUpdateSlotMeta(activeProfile.slot, { z0, delayPs, standard: metaStd.trim() || 'SMA Female' });
  };

  const displayZ0 = Number(metaZ0) > 0 ? Number(metaZ0) : 50;

  return (
    <div className="mx-auto flex h-full max-w-[1320px] items-center p-3 lg:overflow-hidden">
      <div className="grid max-h-full w-full grid-cols-1 gap-3 lg:grid-cols-[1.1fr_1fr]">
        {/* Left: SOLT wizard with Neo-Brutalist circuit symbol icons */}
        <section className="neo-panel flex flex-col overflow-hidden">
          <div className="shrink-0 border-b-2 border-black bg-[#F7CB46] px-4 py-2 text-xs font-bold tracking-tight text-black">
            SOLT CALIBRATION
          </div>

          <div className="flex flex-1 flex-col gap-3 p-4">
            <div className="space-y-2.5">
              {SOLT_STEPS.map((step) => {
                const pts = countPoints(step.key);
                const done = pts > 0;
                const isFocused = focusedStep === step.key;
                const statusBg = done ? 'bg-[#99E885]' : step.optional ? 'bg-white' : 'bg-[#C0F7FE]';
                return (
                  <div
                    key={step.key}
                    onMouseEnter={() => setFocusedStep(step.key)}
                    className="grid grid-cols-[1.15fr_22px_1fr] items-center gap-2"
                  >
                    <button
                      type="button"
                      disabled={!connected || busyStep !== null}
                      onFocus={() => setFocusedStep(step.key)}
                      onClick={async () => {
                        setFocusedStep(step.key);
                        setBusyStep(step.key);
                        try {
                          await onMeasureStandard(step.key);
                        } finally {
                          setBusyStep(null);
                        }
                      }}
                      className={`neo-btn flex items-center justify-center gap-2.5 bg-white px-3 py-2 text-xs font-bold tracking-wide hover:bg-[#FFDC8B] ${
                        isFocused ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <SoltMiniIcon step={step.key} />
                      <span>{busyStep === step.key ? 'CAPTURING...' : step.label}</span>
                    </button>
                    <ArrowRight className="mx-auto h-4 w-4 text-black" />
                    <button
                      type="button"
                      onClick={() => setFocusedStep(step.key)}
                      className={`cursor-pointer rounded-md border-2 border-black px-3 py-2 text-left font-mono text-[11px] font-bold transition-transform hover:-translate-y-[1px] ${statusBg}`}
                      title={`Preview ${step.label} wiring setup`}
                    >
                      {done ? `DONE (${pts} pts)` : step.optional ? 'OPTIONAL' : connected ? 'READY' : 'CONNECT USB'}
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void onApplyCalibration()}
              disabled={!connected}
              className="neo-btn mt-auto flex w-full items-center justify-center gap-2 bg-[#F7CB46] px-4 py-2.5 text-xs font-bold tracking-wide"
            >
              <Check className="h-4 w-4" />
              <span>APPLY &amp; SAVE TO SLOT {activeSlot}</span>
            </button>
          </div>
        </section>

        {/* Right: Device Slot + Interactive SOLT Wiring Visual Guide + Cal Kit */}
        <section className="neo-panel flex flex-col overflow-hidden">
          <div className="shrink-0 border-b-2 border-black bg-[#C0F7FE] px-4 py-2 text-xs font-bold tracking-tight text-black">
            SLOTS &amp; CAL KIT
          </div>

          <div className="flex flex-1 flex-col gap-3 p-4">
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4].map((slot) => {
                const isActive = slot === activeSlot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onSelectSlot(slot)}
                    className={`neo-btn px-2.5 py-1.5 font-mono text-xs whitespace-nowrap ${
                      isActive ? 'bg-[#99E885]' : 'bg-white hover:bg-[#F1F5F9]'
                    }`}
                  >
                    SLOT {slot}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-2 font-mono text-xs sm:grid-cols-3">
              <label className="space-y-1">
                <span className="font-sans font-bold">Z0 (Ω)</span>
                <input
                  type="number"
                  step="0.5"
                  value={metaZ0}
                  onChange={(e) => setMetaZ0(e.target.value)}
                  onBlur={commitMeta}
                  className="neo-input w-full px-2 py-1 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="font-sans font-bold">Delay (ps)</span>
                <input
                  type="number"
                  step="0.5"
                  value={metaDelay}
                  onChange={(e) => setMetaDelay(e.target.value)}
                  onBlur={commitMeta}
                  className="neo-input w-full px-2 py-1 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="font-sans font-bold">Standard</span>
                <input
                  type="text"
                  value={metaStd}
                  onChange={(e) => setMetaStd(e.target.value)}
                  onBlur={commitMeta}
                  className="neo-input w-full px-2 py-1 text-xs font-sans"
                />
              </label>
            </div>

            {/* Interactive SOLT hardware guide filling the center space cleanly */}
            <SoltWiringDiagram step={focusedStep} z0={displayZ0} onSelectStep={setFocusedStep} />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!activeProfile}
                onClick={() => activeProfile && exportCalKitFile(activeProfile)}
                className="neo-btn flex items-center justify-center gap-1.5 bg-white px-3 py-2 text-xs whitespace-nowrap hover:bg-[#FFDC8B]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .cal</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="neo-btn flex items-center justify-center gap-1.5 bg-white px-3 py-2 text-xs whitespace-nowrap hover:bg-[#C0F7FE]"
              >
                <FolderUp className="h-3.5 w-3.5" />
                <span>Import .cal</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".cal,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onImportCalFile(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
