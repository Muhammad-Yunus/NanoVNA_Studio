import React, { useEffect, useState } from 'react';
import { Pause, Play, Save, Square, Usb } from 'lucide-react';
import type {
  ComputedRfPoint,
  FrequencyPreset,
  MarkerState,
  TraceVisibility,
} from '../../shared/types.ts';
import { formatFreq, formatImpedance, parseFreqInput } from '../lib/rfMath.ts';
import { SmithChartCanvas } from '../components/charts/SmithChartCanvas.tsx';
import { DualAxisLogMagSwrCanvas } from '../components/charts/DualAxisLogMagSwrCanvas.tsx';

interface DashboardViewProps {
  startFreq: number;
  stopFreq: number;
  numPoints: number;
  avgCount: number;
  isRunning: boolean;
  connected: boolean;
  z0: number;
  points: ComputedRfPoint[];
  memoryPoints: ComputedRfPoint[] | null;
  showMemory: boolean;
  presets: FrequencyPreset[];
  traces: TraceVisibility;
  markers: MarkerState[];
  activeMarkerId: MarkerState['id'];
  onChangeSweepConfig: (cfg: { startFreq?: number; stopFreq?: number; numPoints?: number; avgCount?: number }) => void;
  onRunToggle: (running: boolean) => void;
  onSingleSweep: () => void;
  onConnectUsb: () => void;
  onApplyPreset: (preset: FrequencyPreset) => void;
  onChangeTraces: (next: TraceVisibility) => void;
  onSelectMarker: (id: MarkerState['id']) => void;
  onSelectMarkerIndex: (id: MarkerState['id'], idx: number) => void;
  onOpenSaveSnapshot: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  startFreq,
  stopFreq,
  numPoints,
  avgCount,
  isRunning,
  connected,
  z0,
  points,
  memoryPoints,
  showMemory,
  presets,
  traces,
  markers,
  activeMarkerId,
  onChangeSweepConfig,
  onRunToggle,
  onSingleSweep,
  onConnectUsb,
  onApplyPreset,
  onChangeTraces,
  onSelectMarker,
  onSelectMarkerIndex,
  onOpenSaveSnapshot,
}) => {
  const [startInput, setStartInput] = useState(formatFreq(startFreq, 2));
  const [stopInput, setStopInput] = useState(formatFreq(stopFreq, 2));
  const [spanInput, setSpanInput] = useState(formatFreq(Math.max(1000, stopFreq - startFreq), 2));

  useEffect(() => {
    setStartInput(formatFreq(startFreq, 2));
    setStopInput(formatFreq(stopFreq, 2));
    setSpanInput(formatFreq(Math.max(1000, stopFreq - startFreq), 2));
  }, [startFreq, stopFreq]);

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

  const m1 = markers[0];
  const m1Point = m1 && points[m1.index] ? points[m1.index] : undefined;
  const quickPresets = presets.slice(0, 4);

  const emptyNotice = (
    <div className="flex flex-col items-center gap-2.5 text-center">
      <p className="text-xs font-bold text-slate-700">No live sweep data</p>
      <button
        type="button"
        onClick={onConnectUsb}
        className="neo-btn flex items-center gap-1.5 bg-[#F7CB46] px-3 py-1.5 text-xs"
      >
        <Usb className="h-3.5 w-3.5" />
        <span>Connect NanoVNA-H</span>
      </button>
    </div>
  );

  return (
    <div className="mx-auto grid h-full max-w-[1600px] grid-cols-1 gap-3 p-3 lg:grid-cols-[248px_minmax(0,1fr)] lg:overflow-hidden">
      {/* Left Sidebar: Sweep Config */}
      <aside className="neo-panel flex min-h-0 flex-col overflow-hidden">
        <div className="shrink-0 border-b-2 border-black bg-[#F7CB46] px-3.5 py-2 text-xs font-bold tracking-tight text-black">
          SWEEP CONFIG
        </div>

        <div className="flex min-h-0 flex-1 flex-col justify-between gap-3 overflow-y-auto p-3">
          <div className="space-y-2">
            <label className="grid grid-cols-[52px_1fr] items-center gap-2 text-[11px] font-bold">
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
            <label className="grid grid-cols-[52px_1fr] items-center gap-2 text-[11px] font-bold">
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
            <label className="grid grid-cols-[52px_1fr] items-center gap-2 text-[11px] font-bold">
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
            <label className="grid grid-cols-[52px_1fr] items-center gap-2 text-[11px] font-bold">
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
            <label className="grid grid-cols-[52px_1fr] items-center gap-2 text-[11px] font-bold">
              <span>AVG</span>
              <select
                value={avgCount}
                onChange={(e) => onChangeSweepConfig({ avgCount: Number(e.target.value) })}
                className="neo-input w-full px-2 py-1 text-[11px] font-semibold"
              >
                <option value={1}>1x</option>
                <option value={2}>2x</option>
                <option value={4}>4x</option>
                <option value={8}>8x</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={!connected}
              onClick={() => onRunToggle(true)}
              className={`neo-btn flex items-center justify-center gap-1 px-1.5 py-1.5 text-[11px] whitespace-nowrap ${
                isRunning && connected ? 'bg-[#99E885] ring-2 ring-black' : 'bg-[#99E885]/80'
              }`}
            >
              <Play className="h-3 w-3 fill-black" />
              <span>RUN</span>
            </button>
            <button
              type="button"
              disabled={!connected}
              onClick={() => onRunToggle(false)}
              className={`neo-btn flex items-center justify-center gap-1 px-1.5 py-1.5 text-[11px] whitespace-nowrap ${
                !isRunning && connected ? 'bg-[#FE90E8] ring-2 ring-black' : 'bg-[#FE90E8]/85'
              }`}
            >
              <Pause className="h-3 w-3 fill-black" />
              <span>PAUSE</span>
            </button>
            <button
              type="button"
              disabled={!connected}
              onClick={onSingleSweep}
              className="neo-btn flex items-center justify-center gap-1 bg-white px-1.5 py-1.5 text-[11px] whitespace-nowrap hover:bg-[#F1F5F9]"
            >
              <Square className="h-2.5 w-2.5 fill-black" />
              <span>ONE</span>
            </button>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-bold tracking-wide text-black">PRESETS</div>
            <div className="grid grid-cols-2 gap-1.5">
              {quickPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPreset(p)}
                  className="neo-btn truncate bg-white px-2 py-1 text-[10.5px] font-bold hover:bg-[#FFDC8B]"
                  title={p.label}
                >
                  {p.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-bold tracking-wide text-black">TRACES</div>
            <div className="space-y-1.5 text-[11px] font-semibold">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={traces.smith}
                  onChange={(e) => onChangeTraces({ ...traces, smith: e.target.checked })}
                  className="neo-checkbox neo-checkbox-yellow"
                />
                <span>S11 Smith</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={traces.logMag}
                  onChange={(e) => onChangeTraces({ ...traces, logMag: e.target.checked })}
                  className="neo-checkbox neo-checkbox-cyan"
                />
                <span>S11 LogMag</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={traces.vswr}
                  onChange={(e) => onChangeTraces({ ...traces, vswr: e.target.checked })}
                  className="neo-checkbox neo-checkbox-orange"
                />
                <span>S11 SWR</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={traces.s21Gain}
                  onChange={(e) => onChangeTraces({ ...traces, s21Gain: e.target.checked })}
                  className="neo-checkbox neo-checkbox-lime"
                />
                <span>S21 Gain</span>
              </label>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 xl:grid-cols-2">
          {/* Smith Chart Panel */}
          <section className="neo-panel flex min-h-[280px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between border-b-2 border-black bg-[#F7CB46] px-3.5 py-2">
              <h2 className="text-xs font-bold tracking-tight text-black">S11 SMITH CHART</h2>
              {m1Point && (
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  {formatFreq(m1Point.freq)} · {formatImpedance(m1Point.zRe, m1Point.zIm, m1Point.zInfinite)}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1.5">
              {traces.smith ? (
                <SmithChartCanvas
                  points={points}
                  memoryPoints={memoryPoints}
                  showMemory={showMemory}
                  markers={markers.slice(0, 3)}
                  activeMarkerId={activeMarkerId}
                  z0={z0}
                  onSelectMarkerIndex={onSelectMarkerIndex}
                  variant="dashboard"
                  emptyState={emptyNotice}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs font-semibold text-slate-500">
                  S11 Smith trace hidden
                </div>
              )}
            </div>
          </section>

          {/* Dual-axis LogMag & SWR Panel */}
          <section className="neo-panel flex min-h-[280px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between border-b-2 border-black bg-[#C0F7FE] px-3.5 py-2">
              <h2 className="text-xs font-bold tracking-tight text-black">S11 LOGMAG &amp; SWR</h2>
              {m1Point && (
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  RL {m1Point.logMagDb.toFixed(1)} dB · SWR {m1Point.vswr >= 99 ? '∞' : m1Point.vswr.toFixed(2)}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1.5">
              <DualAxisLogMagSwrCanvas
                points={points}
                memoryPoints={memoryPoints}
                showMemory={showMemory}
                traces={traces}
                markers={markers.slice(0, 3)}
                activeMarkerId={activeMarkerId}
                onSelectMarkerIndex={onSelectMarkerIndex}
                emptyState={points.length === 0 ? emptyNotice : undefined}
              />
            </div>
          </section>
        </div>

        {/* Compact Bottom Strip: Active Markers */}
        <section className="neo-panel shrink-0 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold tracking-wide text-black">ACTIVE MARKERS</h3>
            <button
              type="button"
              disabled={points.length === 0}
              onClick={onOpenSaveSnapshot}
              className="neo-btn flex items-center gap-1.5 bg-[#99E885] px-2.5 py-1 text-[11px] whitespace-nowrap"
            >
              <Save className="h-3 w-3" />
              <span>Save Snapshot</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {markers.slice(0, 3).map((m) => {
              const pt = points[m.index];
              const isSelected = m.id === activeMarkerId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMarker(m.id)}
                  style={{ backgroundColor: m.color }}
                  className={`neo-btn flex flex-col gap-0.5 px-3 py-2 text-left ${
                    isSelected ? 'ring-2 ring-black ring-offset-1' : ''
                  }`}
                >
                  <div className="font-mono text-[11px] font-bold text-black tabular-nums">
                    {m.id}: {pt ? formatFreq(pt.freq, 3) : '—'}
                  </div>
                  <div className="flex flex-wrap gap-x-3 font-mono text-[10.5px] font-medium text-black tabular-nums">
                    <span>RL {pt ? `${pt.logMagDb.toFixed(1)} dB` : '—'}</span>
                    <span>SWR {pt ? (pt.vswr >= 99 ? '∞' : pt.vswr.toFixed(2)) : '—'}</span>
                    <span>Z {pt ? formatImpedance(pt.zRe, pt.zIm, pt.zInfinite) : '—'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
