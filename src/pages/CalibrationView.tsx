import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Download, Eraser, FolderUp, RotateCcw } from 'lucide-react';
import type { CalibrationProfile, DeviceCalStatus } from '../../shared/types.ts';
import { exportCalKitFile } from '../lib/exporters.ts';
import { formatFreq, parseFreqInput } from '../lib/rfMath.ts';
import { SoltMiniIcon, SoltWiringDiagram, type SoltStepKey } from '../components/SoltVisualGuide.tsx';

interface CalibrationViewProps {
  connected: boolean;
  startFreq: number;
  stopFreq: number;
  numPoints: number;
  calibrations: CalibrationProfile[];
  activeSlot: number;
  deviceCalStatus: DeviceCalStatus | null;
  recallingSlot: boolean;
  onChangeSweepConfig: (cfg: { startFreq?: number; stopFreq?: number; numPoints?: number }) => void;
  onSelectSlot: (slot: number) => void;
  onMeasureStandard: (step: SoltStepKey) => Promise<void>;
  onApplyCalibration: () => Promise<void>;
  onClearLocalSlot: () => Promise<void>;
  onResetDeviceCalibration: () => Promise<void>;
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
  startFreq,
  stopFreq,
  numPoints,
  calibrations,
  activeSlot,
  deviceCalStatus,
  recallingSlot,
  onChangeSweepConfig,
  onSelectSlot,
  onMeasureStandard,
  onApplyCalibration,
  onClearLocalSlot,
  onResetDeviceCalibration,
  onUpdateSlotMeta,
  onImportCalFile,
}) => {
  const activeProfile = calibrations.find((c) => c.slot === activeSlot) ?? calibrations[0];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'apply' | 'clear' | 'reset' | null>(null);
  const [focusedStep, setFocusedStep] = useState<SoltStepKey>('open');
  const [metaZ0, setMetaZ0] = useState(String(activeProfile?.z0 ?? 50));
  const [metaDelay, setMetaDelay] = useState(String(activeProfile?.delayPs ?? 0));
  const [metaStd, setMetaStd] = useState(activeProfile?.standard ?? 'SMA Female');

  const [startInput, setStartInput] = useState(formatFreq(startFreq, 2));
  const [stopInput, setStopInput] = useState(formatFreq(stopFreq, 2));
  const [spanInput, setSpanInput] = useState(formatFreq(Math.max(1000, stopFreq - startFreq), 2));

  useEffect(() => {
    setStartInput(formatFreq(startFreq, 2));
    setStopInput(formatFreq(stopFreq, 2));
    setSpanInput(formatFreq(Math.max(1000, stopFreq - startFreq), 2));
  }, [startFreq, stopFreq]);

  useEffect(() => {
    if (activeProfile) {
      setMetaZ0(String(activeProfile.z0));
      setMetaDelay(String(activeProfile.delayPs));
      setMetaStd(activeProfile.standard);
    }
  }, [activeProfile]);

  const commitStart = () => {
    const parsed = parseFreqInput(startInput);
    if (parsed !== null && parsed < stopFreq) {
      onChangeSweepConfig({ startFreq: parsed });
    } else {
      setStartInput(formatFreq(startFreq, 2));
    }
  };

  const commitStop = () => {
    const parsed = parseFreqInput(stopInput);
    if (parsed !== null && parsed > startFreq) {
      onChangeSweepConfig({ stopFreq: parsed });
    } else {
      setStopInput(formatFreq(stopFreq, 2));
    }
  };

  const commitSpan = () => {
    const parsed = parseFreqInput(spanInput);
    if (parsed !== null && parsed >= 1000) {
      const center = (startFreq + stopFreq) / 2;
      const nextStart = Math.max(50_000, center - parsed / 2);
      const nextStop = Math.min(2_700_000_000, Math.max(nextStart + 1000, center + parsed / 2));
      onChangeSweepConfig({ startFreq: nextStart, stopFreq: nextStop });
    } else {
      setSpanInput(formatFreq(Math.max(1000, stopFreq - startFreq), 2));
    }
  };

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

  const hasDeviceFlag = (step: SoltStepKey): boolean => {
    if (!connected || !deviceCalStatus || deviceCalStatus.slot !== activeSlot) return false;
    const map = {
      open: deviceCalStatus.flags.open,
      short: deviceCalStatus.flags.short,
      load: deviceCalStatus.flags.load,
      thru: deviceCalStatus.flags.thru,
      isolation: deviceCalStatus.flags.isoln,
    };
    return map[step];
  };

  const commitMeta = () => {
    if (!activeProfile) return;
    const z0 = Number(metaZ0);
    const delayPs = Number(metaDelay);
    if (!Number.isFinite(z0) || z0 <= 0 || !Number.isFinite(delayPs)) return;
    void onUpdateSlotMeta(activeProfile.slot, { z0, delayPs, standard: metaStd.trim() || 'SMA Female' });
  };

  const displayZ0 = Number(metaZ0) > 0 ? Number(metaZ0) : 50;
  const isSlotCalOnDevice = Boolean(connected && deviceCalStatus && deviceCalStatus.slot === activeSlot && deviceCalStatus.flags.caled);
  const slotMatchesCurrent = Boolean(connected && deviceCalStatus && deviceCalStatus.slot === activeSlot);
  const isBusy = busyStep !== null || busyAction !== null || recallingSlot;

  return (
    <div className="mx-auto flex h-full max-w-[1380px] items-stretch p-2.5 lg:overflow-hidden">
      <div className="grid min-h-0 w-full grid-cols-1 gap-2.5 lg:grid-cols-[1.12fr_1fr]">
        {/* Left: Range Config + Real Device Slot Status + SOLT Wizard + Reset/Clear */}
        <section className="neo-panel flex min-h-0 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between border-b-2 border-black bg-[#F7CB46] px-3.5 py-1.5">
            <span className="text-[11px] font-bold tracking-tight text-black">SOLT CALIBRATION</span>
            <span className="font-mono text-[10px] font-bold text-black">SLOT {activeSlot}</span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2.5">
            {/* Calibration Frequency Span Controls */}
            <div className="grid shrink-0 grid-cols-2 gap-1.5 rounded-md border-2 border-black bg-[#F8FAFC] p-2 sm:grid-cols-4">
              <label className="space-y-0.5 text-[10px] font-bold">
                <span>START</span>
                <input
                  type="text"
                  value={startInput}
                  onChange={(e) => setStartInput(e.target.value)}
                  onBlur={commitStart}
                  onKeyDown={(e) => e.key === 'Enter' && commitStart()}
                  className="neo-input w-full px-2 py-1 text-[11px] font-semibold"
                />
              </label>
              <label className="space-y-0.5 text-[10px] font-bold">
                <span>STOP</span>
                <input
                  type="text"
                  value={stopInput}
                  onChange={(e) => setStopInput(e.target.value)}
                  onBlur={commitStop}
                  onKeyDown={(e) => e.key === 'Enter' && commitStop()}
                  className="neo-input w-full px-2 py-1 text-[11px] font-semibold"
                />
              </label>
              <label className="space-y-0.5 text-[10px] font-bold">
                <span>SPAN</span>
                <input
                  type="text"
                  value={spanInput}
                  onChange={(e) => setSpanInput(e.target.value)}
                  onBlur={commitSpan}
                  onKeyDown={(e) => e.key === 'Enter' && commitSpan()}
                  className="neo-input w-full px-2 py-1 text-[11px] font-semibold"
                />
              </label>
              <label className="space-y-0.5 text-[10px] font-bold">
                <span>POINTS</span>
                <select
                  value={numPoints}
                  onChange={(e) => onChangeSweepConfig({ numPoints: Number(e.target.value) })}
                  className="neo-input w-full px-2 py-1 text-[11px] font-semibold"
                >
                  <option value={101}>101</option>
                  <option value={201}>201</option>
                  <option value={401}>401</option>
                </select>
              </label>
            </div>

            {/* Real NanoVNA-H hardware slot status readout */}
            {connected && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-md border-2 border-black px-3 py-1.5 font-mono text-[10.5px] font-bold ${
                  recallingSlot
                    ? 'bg-[#FFDC8B]'
                    : isSlotCalOnDevice
                      ? 'bg-[#99E885]'
                      : 'bg-white'
                }`}
              >
                <span>
                  {recallingSlot
                    ? `Reading SLOT ${activeSlot} from NanoVNA-H...`
                    : slotMatchesCurrent
                      ? isSlotCalOnDevice
                        ? `DEVICE SLOT ${activeSlot}: CAL'ED`
                        : `DEVICE SLOT ${activeSlot}: NOT CAL'ED`
                      : `DEVICE SLOT ${activeSlot}: —`}
                </span>
                {slotMatchesCurrent && deviceCalStatus?.startFreq && deviceCalStatus?.stopFreq && (
                  <span className="tabular-nums">
                    {formatFreq(deviceCalStatus.startFreq, 2)} – {formatFreq(deviceCalStatus.stopFreq, 2)}
                    {deviceCalStatus.points ? ` · ${deviceCalStatus.points} pts` : ''}
                  </span>
                )}
              </div>
            )}

            {/* SOLT Capture Steps */}
            <div className="space-y-1.5">
              {SOLT_STEPS.map((step) => {
                const pts = countPoints(step.key);
                const localDone = pts > 0;
                const deviceDone = hasDeviceFlag(step.key);
                const done = localDone || deviceDone;
                const isFocused = focusedStep === step.key;
                const statusBg = done ? 'bg-[#99E885]' : step.optional ? 'bg-white' : 'bg-[#C0F7FE]';
                return (
                  <div
                    key={step.key}
                    onMouseEnter={() => setFocusedStep(step.key)}
                    className="grid grid-cols-[1.15fr_20px_1fr] items-center gap-1.5"
                  >
                    <button
                      type="button"
                      disabled={!connected || isBusy}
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
                      className={`neo-btn flex items-center justify-center gap-2 bg-white px-2.5 py-1 text-[11px] font-bold tracking-wide hover:bg-[#FFDC8B] ${
                        isFocused ? 'ring-2 ring-black ring-offset-1' : ''
                      }`}
                    >
                      <SoltMiniIcon step={step.key} />
                      <span>{busyStep === step.key ? 'CAPTURING...' : step.label}</span>
                    </button>
                    <ArrowRight className="mx-auto h-3.5 w-3.5 text-black" />
                    <button
                      type="button"
                      onClick={() => setFocusedStep(step.key)}
                      className={`cursor-pointer rounded-md border-2 border-black px-2.5 py-1 text-left font-mono text-[10px] font-bold transition-transform hover:-translate-y-[1px] ${statusBg}`}
                      title={`Preview ${step.label} wiring setup`}
                    >
                      {localDone
                        ? `DONE (${pts} pts)`
                        : deviceDone
                          ? `DEVICE OK`
                          : step.optional
                            ? 'OPTIONAL'
                            : connected
                              ? 'READY'
                              : 'CONNECT USB'}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Apply + Clear/Reset Controls */}
            <div className="mt-auto shrink-0 space-y-1.5 pt-0.5">
              <button
                type="button"
                onClick={async () => {
                  setBusyAction('apply');
                  try {
                    await onApplyCalibration();
                  } finally {
                    setBusyAction(null);
                  }
                }}
                disabled={!connected || isBusy}
                className="neo-btn flex w-full items-center justify-center gap-2 bg-[#F7CB46] px-4 py-1.5 text-[11.5px] font-bold tracking-wide"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{busyAction === 'apply' ? 'SAVING...' : `APPLY & SAVE TO SLOT ${activeSlot}`}</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={async () => {
                    setBusyAction('clear');
                    try {
                      await onClearLocalSlot();
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  className="neo-btn flex items-center justify-center gap-1.5 bg-white px-3 py-1 text-[10.5px] font-bold whitespace-nowrap hover:bg-[#FFDC8B]"
                  title="Clear captured data shown for this slot in SQLite without changing NanoVNA Flash"
                >
                  <Eraser className="h-3 w-3" />
                  <span>{busyAction === 'clear' ? 'CLEARING...' : 'CLEAR VIEW'}</span>
                </button>
                <button
                  type="button"
                  disabled={!connected || isBusy}
                  onClick={async () => {
                    setBusyAction('reset');
                    try {
                      await onResetDeviceCalibration();
                    } finally {
                      setBusyAction(null);
                    }
                  }}
                  className="neo-btn flex items-center justify-center gap-1.5 bg-[#FE90E8] px-3 py-1 text-[10.5px] font-bold whitespace-nowrap"
                  title="Run cal reset on NanoVNA-H hardware and clear active slot"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{busyAction === 'reset' ? 'RESETTING...' : 'RESET DEVICE'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Device Slot + Interactive SOLT Wiring Visual Guide + Cal Kit */}
        <section className="neo-panel flex min-h-0 flex-col overflow-hidden">
          <div className="shrink-0 border-b-2 border-black bg-[#C0F7FE] px-3.5 py-1.5 text-[11px] font-bold tracking-tight text-black">
            SLOTS &amp; CAL KIT
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2.5">
            <div className="flex shrink-0 flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4].map((slot) => {
                const isActive = slot === activeSlot;
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={recallingSlot}
                    onClick={() => onSelectSlot(slot)}
                    className={`neo-btn px-2 py-1 font-mono text-[11px] whitespace-nowrap ${
                      isActive ? 'bg-[#99E885]' : 'bg-white hover:bg-[#F1F5F9]'
                    }`}
                  >
                    SLOT {slot}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-2 font-mono text-xs sm:grid-cols-3">
              <label className="space-y-0.5">
                <span className="font-sans text-[10.5px] font-bold">Z0 (Ω)</span>
                <input
                  type="number"
                  step="0.5"
                  value={metaZ0}
                  onChange={(e) => setMetaZ0(e.target.value)}
                  onBlur={commitMeta}
                  className="neo-input w-full px-2 py-1 text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="font-sans text-[10.5px] font-bold">Delay (ps)</span>
                <input
                  type="number"
                  step="0.5"
                  value={metaDelay}
                  onChange={(e) => setMetaDelay(e.target.value)}
                  onBlur={commitMeta}
                  className="neo-input w-full px-2 py-1 text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="font-sans text-[10.5px] font-bold">Standard</span>
                <input
                  type="text"
                  value={metaStd}
                  onChange={(e) => setMetaStd(e.target.value)}
                  onBlur={commitMeta}
                  className="neo-input w-full px-2 py-1 text-xs font-sans"
                />
              </label>
            </div>

            {/* Interactive SOLT hardware guide */}
            <SoltWiringDiagram step={focusedStep} z0={displayZ0} onSelectStep={setFocusedStep} />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!activeProfile}
                onClick={() => activeProfile && exportCalKitFile(activeProfile)}
                className="neo-btn flex items-center justify-center gap-1.5 bg-white px-3 py-1.5 text-xs whitespace-nowrap hover:bg-[#FFDC8B]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .cal</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="neo-btn flex items-center justify-center gap-1.5 bg-white px-3 py-1.5 text-xs whitespace-nowrap hover:bg-[#C0F7FE]"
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
