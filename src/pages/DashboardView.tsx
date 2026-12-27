import React, { useEffect, useState } from 'react';
import { Loader2, Pause, Play, Save, Square, Usb } from 'lucide-react';
import type {
  ComputedRfPoint,
  FrequencyPreset,
  MarkerId,
  MarkerState,
  TraceVisibility,
} from '../../shared/types.ts';
import { formatFreq, formatImpedance, parseFreqInput } from '../lib/rfMath.ts';
import { SmithChartCanvas } from '../components/charts/SmithChartCanvas.tsx';
import { DualAxisLogMagSwrCanvas } from '../components/charts/DualAxisLogMagSwrCanvas.tsx';
import { SingleSeriesCanvas } from '../components/charts/SingleSeriesCanvas.tsx';
import { MarkerSelector } from '../components/MarkerSelector.tsx';

interface DashboardViewProps {
  startFreq: number;
  stopFreq: number;
  numPoints: number;
  avgCount: number;
  isRunning: boolean;
  isSingleSweeping?: boolean;
  connected: boolean;
  z0: number;
  showGroupDelay: boolean;
  dbMin: number;
  dbMax: number;
  dbAutoScale: boolean;
  points: ComputedRfPoint[];
  memoryPoints: ComputedRfPoint[] | null;
  showMemory: boolean;
  presets: FrequencyPreset[];
  traces: TraceVisibility;
  markers: MarkerState[];
  activeMarkerId: MarkerId;
  onChangeSweepConfig: (cfg: { startFreq?: number; stopFreq?: number; numPoints?: number; avgCount?: number }) => void;
  onChangeDbScale: (next: { dbMin?: number; dbMax?: number; dbAutoScale?: boolean }) => void;
  onRunToggle: (running: boolean) => void;
  onSingleSweep: () => void;
  onConnectUsb: () => void;
  onApplyPreset: (preset: FrequencyPreset) => void;
  onChangeTraces: (next: TraceVisibility) => void;
  onSelectMarker: (id: MarkerId) => void;
  onToggleMarker: (id: MarkerId) => void;
  onSelectMarkerIndex: (id: MarkerId, idx: number) => void;
  onOpenSaveSnapshot: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  startFreq,
  stopFreq,
  numPoints,
  avgCount,
  isRunning,
  isSingleSweeping = false,
  connected,
  z0,
  showGroupDelay,
  dbMin,
  dbMax,
  dbAutoScale,
  points,
  memoryPoints,
  showMemory,
  presets,
  traces,
  markers,
  activeMarkerId,
  onChangeSweepConfig,
  onChangeDbScale,
  onRunToggle,
  onSingleSweep,
  onConnectUsb,
  onApplyPreset,
  onChangeTraces,
  onSelectMarker,
  onToggleMarker,
  onSelectMarkerIndex,
  onOpenSaveSnapshot,
}) => {
  const [startInput, setStartInput] = useState(formatFreq(startFreq, 2));
  const [stopInput, setStopInput] = useState(formatFreq(stopFreq, 2));
  const [spanInput, setSpanInput] = useState(formatFreq(Math.max(1000, stopFreq - startFreq), 2));
  const [dbMinInput, setDbMinInput] = useState(String(dbMin));
  const [dbMaxInput, setDbMaxInput] = useState(String(dbMax));

  useEffect(() => {
    setStartInput(formatFreq(startFreq, 2));
    setStopInput(formatFreq(stopFreq, 2));
    setSpanInput(formatFreq(Math.max(1000, stopFreq - startFreq), 2));
  }, [startFreq, stopFreq]);

  useEffect(() => {
    setDbMinInput(String(dbMin));
    setDbMaxInput(String(dbMax));
  }, [dbMin, dbMax]);

  const commitDbMin = () => {
    const val = Number(dbMinInput);
    if (Number.isFinite(val) && val >= -120 && val <= 40 && val < dbMax) {
      onChangeDbScale({ dbMin: val, dbAutoScale: false });
    } else {
      setDbMinInput(String(dbMin));
    }
  };

  const commitDbMax = () => {
    const val = Number(dbMaxInput);
    if (Number.isFinite(val) && val >= -100 && val <= 60 && val > dbMin) {
      onChangeDbScale({ dbMax: val, dbAutoScale: false });
    } else {
      setDbMaxInput(String(dbMax));
    }
  };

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

  const enabledMarkers = markers.filter((m) => m.enabled);
  const activeMarker = enabledMarkers.find((m) => m.id === activeMarkerId) ?? enabledMarkers[0];
  const activePoint = activeMarker && points[activeMarker.index] ? points[activeMarker.index] : undefined;
  const quickPresets = presets.slice(0, 4);

  const hasS11Scalar = traces.logMag || traces.vswr;
  const hasS21Scalar = traces.s21Gain;
  const showMagPanel = hasS11Scalar || hasS21Scalar;
  const showLeftSmith = traces.smith;
  const showLeftS21Phase = !traces.smith && traces.s21Phase;
  const showLeftPanel = showLeftSmith || showLeftS21Phase;
  const visiblePanelCount = (showLeftPanel ? 1 : 0) + (showMagPanel ? 1 : 0);

  const isOnlyS11 = traces.smith && traces.logMag && traces.vswr && !traces.s21Gain && !traces.s21Phase;
  const isOnlyS21 = !traces.smith && !traces.logMag && !traces.vswr && traces.s21Gain;
  const isAllTraces = traces.smith && traces.logMag && traces.vswr && traces.s21Gain;

  const magPanelTitle = (() => {
    const parts: string[] = [];
    if (traces.logMag && traces.s21Gain) parts.push('S11 & S21 LOGMAG');
    else if (traces.logMag) parts.push('S11 LOGMAG');
    else if (traces.s21Gain) parts.push('S21 GAIN (dB)');
    if (traces.vswr) parts.push('SWR');
    return parts.join(' & ') || 'TRACES';
  })();

  const magHeaderReadout = (() => {
    if (!activePoint || !activeMarker) return null;
    const chunks: string[] = [];
    if (traces.logMag) chunks.push(`RL ${activePoint.logMagDb.toFixed(1)} dB`);
    if (traces.vswr) chunks.push(`SWR ${activePoint.vswr >= 99 ? '∞' : activePoint.vswr.toFixed(2)}`);
    if (traces.s21Gain) chunks.push(`S21 ${activePoint.s21LogMagDb.toFixed(1)} dB`);
    return `${activeMarker.id} · ${chunks.join(' · ')}`;
  })();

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

  const markerGridCols =
    enabledMarkers.length <= 1
      ? 'sm:grid-cols-1'
      : enabledMarkers.length === 2
        ? 'sm:grid-cols-2'
        : enabledMarkers.length === 3
          ? 'sm:grid-cols-3'
          : 'sm:grid-cols-4';

  const showS11InCard = traces.smith || traces.logMag || traces.vswr;
  const showS21InCard = traces.s21Gain || traces.s21Phase;

  return (
    <div className="mx-auto grid h-full max-w-[1600px] grid-cols-1 gap-2.5 p-2.5 lg:grid-cols-[252px_minmax(0,1fr)] lg:overflow-hidden">
      {/* Left Sidebar: Sweep Config */}
      <aside className="neo-panel flex min-h-0 flex-col overflow-hidden">
        <div className="shrink-0 border-b-2 border-black bg-[#F7CB46] px-3 py-1.5 text-[11px] font-bold tracking-tight text-black">
          SWEEP CONFIG
        </div>

        <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden p-2.5">
          <div className="space-y-1.5">
            <label className="grid grid-cols-[44px_1fr] items-center gap-1.5 text-[10.5px] font-bold">
              <span>START</span>
              <input
                type="text"
                value={startInput}
                onChange={(e) => setStartInput(e.target.value)}
                onBlur={commitStart}
                onKeyDown={(e) => e.key === 'Enter' && commitStart()}
                className="neo-input w-full px-2 py-0.5 text-[10.5px] font-semibold"
              />
            </label>
            <label className="grid grid-cols-[44px_1fr] items-center gap-1.5 text-[10.5px] font-bold">
              <span>STOP</span>
              <input
                type="text"
                value={stopInput}
                onChange={(e) => setStopInput(e.target.value)}
                onBlur={commitStop}
                onKeyDown={(e) => e.key === 'Enter' && commitStop()}
                className="neo-input w-full px-2 py-0.5 text-[10.5px] font-semibold"
              />
            </label>
            <label className="grid grid-cols-[44px_1fr] items-center gap-1.5 text-[10.5px] font-bold">
              <span>SPAN</span>
              <input
                type="text"
                value={spanInput}
                onChange={(e) => setSpanInput(e.target.value)}
                onBlur={commitSpan}
                onKeyDown={(e) => e.key === 'Enter' && commitSpan()}
                className="neo-input w-full px-2 py-0.5 text-[10.5px] font-semibold"
              />
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-0.5 text-[9.5px] font-bold">
                <span className="text-slate-600">POINTS</span>
                <select
                  value={numPoints}
                  onChange={(e) => onChangeSweepConfig({ numPoints: Number(e.target.value) })}
                  className="neo-input w-full px-1.5 py-0.5 text-[10.5px] font-semibold"
                >
                  <option value={101}>101</option>
                  <option value={201}>201</option>
                  <option value={401}>401</option>
                </select>
              </label>
              <label className="space-y-0.5 text-[9.5px] font-bold">
                <span className="text-slate-600">AVG</span>
                <select
                  value={avgCount}
                  onChange={(e) => onChangeSweepConfig({ avgCount: Number(e.target.value) })}
                  className="neo-input w-full px-1.5 py-0.5 text-[10.5px] font-semibold"
                >
                  <option value={1}>1x</option>
                  <option value={2}>2x</option>
                  <option value={4}>4x</option>
                  <option value={8}>8x</option>
                </select>
              </label>
            </div>
            <div className="space-y-0.5 text-[9.5px] font-bold">
              <span className="text-slate-600">dB MIN / MAX</span>
              <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-1">
                <input
                  type="number"
                  step={5}
                  min={-120}
                  max={40}
                  disabled={dbAutoScale}
                  value={dbMinInput}
                  onChange={(e) => setDbMinInput(e.target.value)}
                  onBlur={commitDbMin}
                  onKeyDown={(e) => e.key === 'Enter' && commitDbMin()}
                  title="Min dB (bottom)"
                  aria-label="Minimum dB"
                  className="neo-input w-full px-1.5 py-0.5 text-[10.5px] font-semibold disabled:bg-slate-100 disabled:text-slate-400"
                />
                <input
                  type="number"
                  step={5}
                  min={-100}
                  max={60}
                  disabled={dbAutoScale}
                  value={dbMaxInput}
                  onChange={(e) => setDbMaxInput(e.target.value)}
                  onBlur={commitDbMax}
                  onKeyDown={(e) => e.key === 'Enter' && commitDbMax()}
                  title="Max dB (top)"
                  aria-label="Maximum dB"
                  className="neo-input w-full px-1.5 py-0.5 text-[10.5px] font-semibold disabled:bg-slate-100 disabled:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => onChangeDbScale({ dbAutoScale: !dbAutoScale })}
                  title="Toggle auto dB scale"
                  className={`neo-btn px-1.5 py-0.5 font-mono text-[9px] ${
                    dbAutoScale ? 'bg-[#F7CB46]' : 'bg-white hover:bg-[#FFDC8B]'
                  }`}
                >
                  AUTO
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-bold tracking-wider text-slate-600">CONTROL</span>
              <span
                className={`inline-flex items-center gap-1 rounded border border-black px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                  !connected
                    ? 'bg-slate-100 text-slate-500'
                    : isSingleSweeping
                      ? 'bg-[#F7CB46] text-black'
                      : isRunning
                        ? 'bg-[#99E885] text-black'
                        : 'bg-[#FE90E8] text-black'
                }`}
              >
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full bg-black ${
                    connected && (isRunning || isSingleSweeping) ? 'animate-pulse' : 'opacity-50'
                  }`}
                />
                {!connected ? 'OFFLINE' : isSingleSweeping ? 'SINGLE...' : isRunning ? 'RUNNING' : 'PAUSED'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                disabled={!connected || isRunning || isSingleSweeping}
                aria-pressed={connected && isRunning && !isSingleSweeping}
                onClick={() => onRunToggle(true)}
                className={`neo-btn flex items-center justify-center gap-1 px-1 py-1 text-[10.5px] whitespace-nowrap ${
                  !connected
                    ? 'bg-slate-100 text-slate-500'
                    : isRunning && !isSingleSweeping
                      ? 'neo-btn-active bg-[#99E885] text-black'
                      : 'bg-white text-black hover:bg-[#99E885]/50'
                }`}
              >
                <Play className="h-2.5 w-2.5 fill-current" />
                <span>RUN</span>
              </button>
              <button
                type="button"
                disabled={!connected || (!isRunning && !isSingleSweeping) || isSingleSweeping}
                aria-pressed={connected && !isRunning && !isSingleSweeping}
                onClick={() => onRunToggle(false)}
                className={`neo-btn flex items-center justify-center gap-1 px-1 py-1 text-[10.5px] whitespace-nowrap ${
                  !connected
                    ? 'bg-slate-100 text-slate-500'
                    : !isRunning && !isSingleSweeping
                      ? 'neo-btn-active bg-[#FE90E8] text-black'
                      : 'bg-white text-black hover:bg-[#FE90E8]/50'
                }`}
              >
                <Pause className="h-2.5 w-2.5 fill-current" />
                <span>PAUSE</span>
              </button>
              <button
                type="button"
                disabled={!connected || isSingleSweeping}
                onClick={onSingleSweep}
                className={`neo-btn flex items-center justify-center gap-1 px-1 py-1 text-[10.5px] whitespace-nowrap ${
                  !connected
                    ? 'bg-slate-100 text-slate-500'
                    : isSingleSweeping
                      ? 'neo-btn-active bg-[#F7CB46] text-black'
                      : 'bg-white text-black hover:bg-[#F7CB46]/50'
                }`}
              >
                {isSingleSweeping ? (
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                ) : (
                  <Square className="h-2.5 w-2.5 fill-current" />
                )}
                <span>ONE</span>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1 text-[9.5px] font-bold tracking-wider text-slate-600">PRESETS</div>
            <div className="grid grid-cols-2 gap-1">
              {quickPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPreset(p)}
                  className="neo-btn truncate bg-white px-1.5 py-0.5 text-[10px] font-bold hover:bg-[#FFDC8B]"
                  title={p.label}
                >
                  {p.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-bold tracking-wider text-slate-600">TRACES</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeTraces({ smith: true, logMag: true, vswr: true, s21Gain: false, s21Phase: false })
                  }
                  className={`neo-btn px-1.5 py-0.5 text-[9px] ${
                    isOnlyS11 ? 'bg-[#C0F7FE]' : 'bg-white hover:bg-[#F1F5F9]'
                  }`}
                >
                  S11
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTraces({ smith: false, logMag: false, vswr: false, s21Gain: true, s21Phase: true })
                  }
                  className={`neo-btn px-1.5 py-0.5 text-[9px] ${
                    isOnlyS21 ? 'bg-[#99E885]' : 'bg-white hover:bg-[#F1F5F9]'
                  }`}
                >
                  S21
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTraces({ smith: true, logMag: true, vswr: true, s21Gain: true, s21Phase: false })
                  }
                  className={`neo-btn px-1.5 py-0.5 text-[9px] ${
                    isAllTraces ? 'bg-[#F7CB46]' : 'bg-white hover:bg-[#F1F5F9]'
                  }`}
                >
                  ALL
                </button>
              </div>
            </div>

            <div className="space-y-1 rounded-md border-2 border-black bg-[#F8FAFC] p-1.5 text-[10.5px] font-semibold">
              <div className="text-[8.5px] font-bold tracking-wider text-slate-500">CH0 · S11</div>
              <div className="grid grid-cols-2 gap-x-1 gap-y-1">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={traces.smith}
                    onChange={(e) => onChangeTraces({ ...traces, smith: e.target.checked })}
                    className="neo-checkbox neo-checkbox-yellow"
                  />
                  <span>Smith</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={traces.logMag}
                    onChange={(e) => onChangeTraces({ ...traces, logMag: e.target.checked })}
                    className="neo-checkbox neo-checkbox-cyan"
                  />
                  <span>LogMag</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={traces.vswr}
                    onChange={(e) => onChangeTraces({ ...traces, vswr: e.target.checked })}
                    className="neo-checkbox neo-checkbox-orange"
                  />
                  <span>SWR</span>
                </label>
              </div>

              <div className="border-t border-slate-300 pt-1 text-[8.5px] font-bold tracking-wider text-slate-500">
                CH1 · S21
              </div>
              <div className="grid grid-cols-2 gap-x-1 gap-y-1">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={traces.s21Gain}
                    onChange={(e) => onChangeTraces({ ...traces, s21Gain: e.target.checked })}
                    className="neo-checkbox neo-checkbox-lime"
                  />
                  <span>Gain</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={traces.s21Phase}
                    onChange={(e) => onChangeTraces({ ...traces, s21Phase: e.target.checked })}
                    className="neo-checkbox neo-checkbox-pink"
                  />
                  <span>Phase</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-0 min-w-0 flex-col gap-2.5">
        <div
          className={`grid min-h-0 flex-1 grid-cols-1 gap-3 ${
            visiblePanelCount >= 2 ? 'xl:grid-cols-2' : 'xl:grid-cols-1'
          }`}
        >
          {visiblePanelCount === 0 && (
            <section className="neo-panel flex min-h-[280px] flex-col items-center justify-center gap-3 bg-white p-6 text-center">
              <p className="text-xs font-bold text-slate-700">All traces are hidden.</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeTraces({ smith: true, logMag: true, vswr: true, s21Gain: false, s21Phase: false })
                  }
                  className="neo-btn bg-[#C0F7FE] px-3 py-1.5 text-xs"
                >
                  Show S11
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeTraces({ smith: false, logMag: false, vswr: false, s21Gain: true, s21Phase: true })
                  }
                  className="neo-btn bg-[#99E885] px-3 py-1.5 text-xs"
                >
                  Show S21
                </button>
              </div>
            </section>
          )}

          {/* Left Panel: S11 Smith OR S21 Phase (when Smith hidden) */}
          {showLeftSmith && (
            <section className="neo-panel flex min-h-[280px] flex-col overflow-hidden lg:min-h-0">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#F7CB46] px-3.5 py-2">
                <h2 className="text-xs font-bold tracking-tight text-black">S11 SMITH CHART</h2>
                {activePoint && activeMarker && (
                  <span className="font-mono text-[11px] font-bold tabular-nums">
                    {activeMarker.id} · {formatFreq(activePoint.freq)} ·{' '}
                    {formatImpedance(activePoint.zRe, activePoint.zIm, activePoint.zInfinite)}
                  </span>
                )}
              </div>
              <div className="min-h-0 flex-1 bg-white p-1.5">
                <SmithChartCanvas
                  points={points}
                  memoryPoints={memoryPoints}
                  showMemory={showMemory}
                  markers={markers}
                  activeMarkerId={activeMarkerId}
                  z0={z0}
                  onSelectMarkerIndex={onSelectMarkerIndex}
                  variant="dashboard"
                  emptyState={emptyNotice}
                />
              </div>
            </section>
          )}

          {showLeftS21Phase && (
            <section className="neo-panel flex min-h-[280px] flex-col overflow-hidden lg:min-h-0">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#FE90E8] px-3.5 py-2">
                <h2 className="text-xs font-bold tracking-tight text-black">S21 PHASE &amp; GROUP DELAY</h2>
                {activePoint && activeMarker && (
                  <span className="font-mono text-[11px] font-bold tabular-nums">
                    {activeMarker.id} · {activePoint.s21PhaseDeg >= 0 ? '+' : ''}
                    {activePoint.s21PhaseDeg.toFixed(1)}° · {activePoint.s21GroupDelayNs.toFixed(1)} ns
                  </span>
                )}
              </div>
              <div className="min-h-0 flex-1 bg-white p-1.5">
                <SingleSeriesCanvas
                  mode="s21-phase"
                  points={points}
                  memoryPoints={memoryPoints}
                  showMemory={showMemory}
                  showGroupDelay={showGroupDelay}
                  markers={markers}
                  activeMarkerId={activeMarkerId}
                  onSelectMarkerIndex={onSelectMarkerIndex}
                  emptyState={points.length === 0 ? emptyNotice : undefined}
                />
              </div>
            </section>
          )}

          {/* Right Panel: Dynamic LogMag / SWR / S21 Gain */}
          {showMagPanel && (
            <section className="neo-panel flex min-h-[280px] flex-col overflow-hidden lg:min-h-0">
              <div
                className={`flex shrink-0 items-center justify-between gap-2 border-b-2 border-black px-3.5 py-2 ${
                  traces.s21Gain && !traces.logMag && !traces.vswr ? 'bg-[#99E885]' : 'bg-[#C0F7FE]'
                }`}
              >
                <h2 className="text-xs font-bold tracking-tight text-black">{magPanelTitle}</h2>
                {magHeaderReadout && (
                  <span className="font-mono text-[11px] font-bold tabular-nums">{magHeaderReadout}</span>
                )}
              </div>
              <div className="min-h-0 flex-1 bg-white p-1.5">
                <DualAxisLogMagSwrCanvas
                  points={points}
                  memoryPoints={memoryPoints}
                  showMemory={showMemory}
                  traces={traces}
                  markers={markers}
                  activeMarkerId={activeMarkerId}
                  dbMin={dbMin}
                  dbMax={dbMax}
                  dbAutoScale={dbAutoScale}
                  onSelectMarkerIndex={onSelectMarkerIndex}
                  emptyState={points.length === 0 ? emptyNotice : undefined}
                />
              </div>
            </section>
          )}
        </div>

        {/* Compact Bottom Strip: Flexible Active Markers */}
        <section className="neo-panel shrink-0 p-2.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[11px] font-bold tracking-wide text-black">MARKERS</h3>
              <MarkerSelector
                markers={markers}
                activeMarkerId={activeMarkerId}
                onSelectMarker={onSelectMarker}
                onToggleMarker={onToggleMarker}
                layout="inline"
              />
            </div>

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

          {enabledMarkers.length === 0 ? (
            <div className="rounded-md border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-center text-[11px] font-semibold text-slate-500">
              No markers enabled — click M1–M4 above to turn markers on.
            </div>
          ) : (
            <div className={`grid grid-cols-1 gap-2.5 ${markerGridCols}`}>
              {enabledMarkers.map((m) => {
                const pt = points[m.index];
                const isSelected = m.id === activeMarkerId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMarker(m.id)}
                    style={isSelected ? { backgroundColor: m.color } : undefined}
                    className={`neo-btn flex flex-col gap-0.5 px-2.5 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'border-2 border-black shadow-[3px_3px_0px_#000]'
                        : 'bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2 font-mono text-[11px] font-bold text-black tabular-nums">
                      <span className="flex items-center gap-1.5">
                        {!isSelected && (
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full border border-black"
                            style={{ backgroundColor: m.color }}
                          />
                        )}
                        <span>
                          {m.id}: {pt ? formatFreq(pt.freq, 3) : '—'}
                        </span>
                      </span>
                      {isSelected && (
                        <span className="rounded border border-black bg-white px-1 py-0 text-[8.5px] font-bold tracking-wider">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-2.5 font-mono text-[10.5px] font-medium text-black tabular-nums">
                      {showS11InCard && (
                        <>
                          <span>RL {pt ? `${pt.logMagDb.toFixed(1)}dB` : '—'}</span>
                          <span>SWR {pt ? (pt.vswr >= 99 ? '∞' : pt.vswr.toFixed(2)) : '—'}</span>
                          {!showS21InCard && (
                            <span>Z {pt ? formatImpedance(pt.zRe, pt.zIm, pt.zInfinite) : '—'}</span>
                          )}
                        </>
                      )}
                      {showS21InCard && (
                        <>
                          <span>S21 {pt ? `${pt.s21LogMagDb.toFixed(1)}dB` : '—'}</span>
                          <span>IL {pt ? `${(-pt.s21LogMagDb).toFixed(1)}dB` : '—'}</span>
                          {traces.s21Phase && (
                            <span>
                              ∠{pt ? `${pt.s21PhaseDeg >= 0 ? '+' : ''}${pt.s21PhaseDeg.toFixed(0)}°` : '—'}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
