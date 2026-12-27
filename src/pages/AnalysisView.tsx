import React, { useRef } from 'react';
import {
  Camera,
  Download,
  History,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AnalysisMode, ComputedRfPoint, MarkerId, MarkerState } from '../../shared/types.ts';
import {
  calculateBandwidth3dB,
  calculateS21Bandwidth3dB,
  findMinReturnLossIndex,
  findMinS21Index,
  findPeakReturnLossIndex,
  findPeakS21Index,
  formatFreq,
  formatImpedance,
} from '../lib/rfMath.ts';
import {
  exportChartsScreenshot,
  exportSweepCsv,
  exportTouchstoneS1P,
  exportTouchstoneS2P,
} from '../lib/exporters.ts';
import { SmithChartCanvas } from '../components/charts/SmithChartCanvas.tsx';
import { SingleSeriesCanvas } from '../components/charts/SingleSeriesCanvas.tsx';
import { MarkerSelector } from '../components/MarkerSelector.tsx';

interface AnalysisViewProps {
  points: ComputedRfPoint[];
  memoryPoints: ComputedRfPoint[] | null;
  showMemory: boolean;
  onToggleShowMemory: (show: boolean) => void;
  onSaveToMemory: () => void;
  onClearMemory: () => void;
  analysisMode: AnalysisMode;
  onChangeAnalysisMode: (mode: AnalysisMode) => void;
  markers: MarkerState[];
  activeMarkerId: MarkerId;
  onSelectMarker: (id: MarkerId) => void;
  onToggleMarker: (id: MarkerId) => void;
  onSelectMarkerIndex: (id: MarkerId, index: number) => void;
  onOpenHistory: () => void;
  showGroupDelay: boolean;
  dbMin: number;
  dbMax: number;
  dbAutoScale: boolean;
  z0: number;
  sweepMs: number | null;
  currentLabel: string;
}

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  points,
  memoryPoints,
  showMemory,
  onToggleShowMemory,
  onSaveToMemory,
  onClearMemory,
  analysisMode,
  onChangeAnalysisMode,
  markers,
  activeMarkerId,
  onSelectMarker,
  onToggleMarker,
  onSelectMarkerIndex,
  onOpenHistory,
  showGroupDelay,
  dbMin,
  dbMax,
  dbAutoScale,
  z0,
  sweepMs,
  currentLabel,
}) => {
  const smithRef = useRef<HTMLCanvasElement | null>(null);
  const logMagRef = useRef<HTMLCanvasElement | null>(null);
  const vswrRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<HTMLCanvasElement | null>(null);
  const [bwResult, setBwResult] = React.useState<ReturnType<typeof calculateBandwidth3dB>>(null);

  const isS21Mode = analysisMode === 's21';
  const isBothMode = analysisMode === 'both';

  const enabledMarkers = markers.filter((m) => m.enabled);
  const activeMarker = enabledMarkers.find((m) => m.id === activeMarkerId) ?? enabledMarkers[0];
  const m1 = markers.find((m) => m.id === 'M1' && m.enabled);
  const m2 = markers.find((m) => m.id === 'M2' && m.enabled);
  const m1Pt = m1 ? points[m1.index] : undefined;
  const m2Pt = m2 ? points[m2.index] : undefined;
  const activePt = activeMarker ? points[activeMarker.index] : undefined;

  const deltaFreq = m1Pt && m2Pt ? Math.abs(m2Pt.freq - m1Pt.freq) : 0;
  const deltaDb = m1Pt && m2Pt ? (isS21Mode ? m2Pt.s21LogMagDb - m1Pt.s21LogMagDb : m2Pt.logMagDb - m1Pt.logMagDb) : 0;

  const handlePeakSearch = () => {
    if (points.length === 0 || !activeMarker) return;
    const idx = isS21Mode ? findPeakS21Index(points) : findPeakReturnLossIndex(points);
    onSelectMarkerIndex(activeMarker.id, idx);
    setBwResult(null);
  };

  const handleMinSearch = () => {
    if (points.length === 0 || !activeMarker) return;
    const idx = isS21Mode ? findMinS21Index(points) : findMinReturnLossIndex(points);
    onSelectMarkerIndex(activeMarker.id, idx);
    setBwResult(null);
  };

  const handleBandwidth = () => {
    if (points.length < 3) return;
    setBwResult(
      isS21Mode
        ? calculateS21Bandwidth3dB(points, activeMarker?.index)
        : calculateBandwidth3dB(points, activeMarker?.index),
    );
  };

  const handleScreenshot = () => {
    const titles = isS21Mode
      ? ['S21 Polar', 'S21 Gain (dB)', 'S21 Attenuation (IL dB)', 'S21 Phase & Group Delay']
      : isBothMode
        ? ['S11 Smith Chart', 'S11 & S21 LogMag (dB)', 'S11 VSWR', 'S11 & S21 Phase']
        : ['S11 Smith Chart', 'S11 LogMag (dB)', 'S11 VSWR', 'S11 Phase & Group Delay'];

    exportChartsScreenshot(
      [
        { title: titles[0], canvas: smithRef.current },
        { title: titles[1], canvas: logMagRef.current },
        { title: titles[2], canvas: vswrRef.current },
        { title: titles[3], canvas: phaseRef.current },
      ],
      `nanovna-analysis-${analysisMode}.png`,
    );
  };

  const hasData = points.length > 0;

  return (
    <div className="mx-auto flex h-full max-w-[1600px] flex-col gap-2 p-2.5 lg:overflow-hidden">
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-[308px_minmax(0,1fr)]">
        {/* Left Sidebar */}
        <aside className="neo-panel flex min-h-0 flex-col overflow-hidden">
          <div className="shrink-0 border-b-2 border-black bg-[#F7CB46] px-3 py-1.5 text-[11px] font-bold tracking-tight text-black">
            TRACES &amp; MARKERS
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2.5">
            {/* Trace Mode Switcher */}
            <div>
              <div className="mb-1 text-[10px] font-bold tracking-wider text-slate-600">TRACE MODE</div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onChangeAnalysisMode('s11');
                    setBwResult(null);
                  }}
                  className={`neo-btn py-1 text-[11px] ${
                    analysisMode === 's11' ? 'bg-[#C0F7FE]' : 'bg-white hover:bg-[#F1F5F9]'
                  }`}
                >
                  S11
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeAnalysisMode('s21');
                    setBwResult(null);
                  }}
                  className={`neo-btn py-1 text-[11px] ${
                    analysisMode === 's21' ? 'bg-[#99E885]' : 'bg-white hover:bg-[#F1F5F9]'
                  }`}
                >
                  S21
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeAnalysisMode('both');
                    setBwResult(null);
                  }}
                  className={`neo-btn py-1 text-[11px] ${
                    analysisMode === 'both' ? 'bg-[#F7CB46]' : 'bg-white hover:bg-[#F1F5F9]'
                  }`}
                >
                  BOTH
                </button>
              </div>
            </div>

            {/* Flexible Marker Selector (Checkbox = Visible · Label = Select) */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider text-slate-600">
                <span>MARKERS</span>
                <span className="font-mono text-[9px] font-medium tracking-normal text-slate-400">
                  ✓ show · label select
                </span>
              </div>
              <MarkerSelector
                markers={markers}
                activeMarkerId={activeMarkerId}
                onSelectMarker={onSelectMarker}
                onToggleMarker={onToggleMarker}
                layout="grid"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!hasData || !activeMarker}
                onClick={handlePeakSearch}
                className="neo-btn flex items-center justify-center gap-1 bg-white px-1.5 py-1.5 text-[10px] whitespace-nowrap hover:bg-[#FFDC8B]"
              >
                <TrendingUp className="h-3 w-3 shrink-0" />
                <span>PEAK</span>
              </button>
              <button
                type="button"
                disabled={!hasData || !activeMarker}
                onClick={handleMinSearch}
                className="neo-btn flex items-center justify-center gap-1 bg-white px-1.5 py-1.5 text-[10px] whitespace-nowrap hover:bg-[#99E885]"
              >
                <TrendingDown className="h-3 w-3 shrink-0" />
                <span>MIN</span>
              </button>
              <button
                type="button"
                disabled={!hasData}
                onClick={handleBandwidth}
                className="neo-btn flex items-center justify-center gap-1 bg-white px-1.5 py-1.5 text-[10px] whitespace-nowrap hover:bg-[#C0F7FE]"
              >
                <Search className="h-3 w-3 shrink-0" />
                <span>{isS21Mode ? 'BW -3dB' : 'BW 3dB'}</span>
              </button>
            </div>

            {bwResult && (
              <div className="rounded-md border-2 border-black bg-[#C0F7FE] px-2.5 py-1.5 font-mono text-[10.5px] tabular-nums shadow-[2px_2px_0px_#000]">
                <span className="font-bold">
                  {bwResult.kind === 's21' ? 'S21 ' : ''}BW {formatFreq(bwResult.bwHz, 2)}
                </span>{' '}
                · Q={bwResult.qFactor.toFixed(1)}
              </div>
            )}

            <div className="overflow-hidden rounded-md border-2 border-black bg-white">
              <table className="w-full border-collapse font-mono text-[10.5px] tabular-nums">
                <thead>
                  <tr className="border-b-2 border-black bg-[#F8FAFC] text-left">
                    <th className="px-2 py-1 font-bold">M</th>
                    {isS21Mode ? (
                      <>
                        <th className="px-1.5 py-1 font-bold">S21</th>
                        <th className="px-1.5 py-1 font-bold">IL</th>
                        <th className="px-1.5 py-1 font-bold">∠</th>
                      </>
                    ) : isBothMode ? (
                      <>
                        <th className="px-1.5 py-1 font-bold">RL</th>
                        <th className="px-1.5 py-1 font-bold">S21</th>
                        <th className="px-1.5 py-1 font-bold">SWR</th>
                      </>
                    ) : (
                      <>
                        <th className="px-1.5 py-1 font-bold">RL</th>
                        <th className="px-1.5 py-1 font-bold">SWR</th>
                        <th className="px-1.5 py-1 font-bold">Z</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {enabledMarkers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-2 py-3 text-center text-[10px] font-semibold text-slate-400">
                        No markers enabled
                      </td>
                    </tr>
                  ) : (
                    enabledMarkers.map((m) => {
                      const pt = points[m.index];
                      const isActive = m.id === activeMarkerId;
                      return (
                        <tr
                          key={m.id}
                          onClick={() => onSelectMarker(m.id)}
                          style={isActive ? { backgroundColor: m.color } : undefined}
                          className={`cursor-pointer border-b border-slate-200 ${
                            isActive ? 'font-bold' : 'hover:bg-[#FFFBEB]'
                          }`}
                        >
                          <td className="px-2 py-1 whitespace-nowrap">
                            {m.id}: {pt ? formatFreq(pt.freq, 1) : '—'}
                          </td>
                          {isS21Mode ? (
                            <>
                              <td className="px-1.5 py-1 whitespace-nowrap">{pt ? pt.s21LogMagDb.toFixed(1) : '—'}</td>
                              <td className="px-1.5 py-1 whitespace-nowrap">{pt ? (-pt.s21LogMagDb).toFixed(1) : '—'}</td>
                              <td className="px-1.5 py-1 whitespace-nowrap">
                                {pt ? `${pt.s21PhaseDeg.toFixed(0)}°` : '—'}
                              </td>
                            </>
                          ) : isBothMode ? (
                            <>
                              <td className="px-1.5 py-1 whitespace-nowrap">{pt ? pt.logMagDb.toFixed(1) : '—'}</td>
                              <td className="px-1.5 py-1 whitespace-nowrap">{pt ? pt.s21LogMagDb.toFixed(1) : '—'}</td>
                              <td className="px-1.5 py-1 whitespace-nowrap">
                                {pt ? (pt.vswr >= 99 ? '∞' : pt.vswr.toFixed(2)) : '—'}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="px-1.5 py-1 whitespace-nowrap">{pt ? pt.logMagDb.toFixed(1) : '—'}</td>
                              <td className="px-1.5 py-1 whitespace-nowrap">
                                {pt ? (pt.vswr >= 99 ? '∞' : pt.vswr.toFixed(2)) : '—'}
                              </td>
                              <td className="px-1.5 py-1 whitespace-nowrap">
                                {pt ? formatImpedance(pt.zRe, pt.zIm, pt.zInfinite).replace(' Ω', '') : '—'}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              <div className="flex items-center justify-between border-t-2 border-black bg-[#F8FAFC] px-2 py-1.5 font-mono text-[10.5px] font-bold tabular-nums">
                <span>ΔM2-M1: {m1Pt && m2Pt ? formatFreq(deltaFreq, 2) : '—'}</span>
                <span>
                  {isS21Mode ? 'ΔS21' : 'ΔRL'}: {m1Pt && m2Pt ? `${deltaDb >= 0 ? '+' : ''}${deltaDb.toFixed(1)}dB` : '—'}
                </span>
              </div>
            </div>

            <div className="mt-auto rounded-md border-2 border-black bg-white p-2">
              <div className="mb-1 text-[10px] font-bold tracking-wide">MEMORY (MEM_0)</div>
              <label className="mb-1.5 flex cursor-pointer items-center gap-2 text-[11px] font-bold">
                <input
                  type="checkbox"
                  checked={showMemory}
                  onChange={(e) => onToggleShowMemory(e.target.checked)}
                  className="neo-checkbox neo-checkbox-cyan"
                  disabled={!memoryPoints}
                />
                <span>Overlay MEM_0</span>
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!hasData}
                  onClick={onSaveToMemory}
                  className="neo-btn bg-white px-2 py-1 text-[10px] hover:bg-[#99E885]"
                >
                  SAVE
                </button>
                <button
                  type="button"
                  onClick={onClearMemory}
                  disabled={!memoryPoints}
                  className="neo-btn bg-white px-2 py-1 text-[10px] hover:bg-[#FE90E8]"
                >
                  CLEAR
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* 2x2 Chart Grid — dynamically adapts to S11 / S21 / BOTH */}
        <div className="grid min-h-0 grid-cols-1 gap-2.5 xl:grid-cols-2 xl:grid-rows-2">
          <section className="neo-panel flex min-h-[220px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#F7CB46] px-3 py-1.5">
              <h2 className="text-[11px] font-bold tracking-tight text-black">
                {isS21Mode ? 'S21 POLAR (CH1)' : 'S11 SMITH CHART'}
              </h2>
              {activePt && activeMarker && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums">
                  {isS21Mode
                    ? `${activeMarker.id}: ${activePt.s21LogMagDb.toFixed(1)} dB ∠${activePt.s21PhaseDeg.toFixed(0)}°`
                    : `${activeMarker.id}: ${formatImpedance(activePt.zRe, activePt.zIm, activePt.zInfinite)}`}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1">
              <SmithChartCanvas
                mode={isS21Mode ? 's21-polar' : 'smith'}
                points={points}
                memoryPoints={memoryPoints}
                showMemory={showMemory}
                markers={markers}
                activeMarkerId={activeMarkerId}
                z0={z0}
                onSelectMarkerIndex={onSelectMarkerIndex}
                variant="analysis"
                onCanvasReady={(c) => {
                  smithRef.current = c;
                }}
              />
            </div>
          </section>

          <section className="neo-panel flex min-h-[220px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#C0F7FE] px-3 py-1.5">
              <h2 className="text-[11px] font-bold tracking-tight text-black">
                {isS21Mode ? 'S21 GAIN (dB)' : isBothMode ? 'S11 & S21 LOGMAG (dB)' : 'S11 LOGMAG (dB)'}
              </h2>
              {activePt && activeMarker && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums">
                  {isS21Mode
                    ? `${activeMarker.id}: ${activePt.s21LogMagDb.toFixed(1)} dB`
                    : isBothMode
                      ? `${activeMarker.id}: RL ${activePt.logMagDb.toFixed(1)} · S21 ${activePt.s21LogMagDb.toFixed(1)} dB`
                      : `${activeMarker.id}: ${activePt.logMagDb.toFixed(1)} dB`}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1">
              <SingleSeriesCanvas
                mode={isS21Mode ? 's21-logmag' : isBothMode ? 'logmag-both' : 'logmag'}
                points={points}
                memoryPoints={memoryPoints}
                showMemory={showMemory}
                markers={markers}
                activeMarkerId={activeMarkerId}
                dbMin={dbMin}
                dbMax={dbMax}
                dbAutoScale={dbAutoScale}
                onSelectMarkerIndex={onSelectMarkerIndex}
                onCanvasReady={(c) => {
                  logMagRef.current = c;
                }}
              />
            </div>
          </section>

          <section className="neo-panel flex min-h-[220px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#99E885] px-3 py-1.5">
              <h2 className="text-[11px] font-bold tracking-tight text-black">
                {isS21Mode ? 'S21 ATTENUATION / IL (dB)' : 'S11 VSWR'}
              </h2>
              {activePt && activeMarker && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums">
                  {isS21Mode
                    ? `${activeMarker.id}: ${(-activePt.s21LogMagDb).toFixed(2)} dB`
                    : `${activeMarker.id}: ${activePt.vswr >= 99 ? '∞' : activePt.vswr.toFixed(2)}`}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1">
              <SingleSeriesCanvas
                mode={isS21Mode ? 's21-atten' : 'vswr'}
                points={points}
                memoryPoints={memoryPoints}
                showMemory={showMemory}
                markers={markers}
                activeMarkerId={activeMarkerId}
                dbMin={dbMin}
                dbMax={dbMax}
                dbAutoScale={dbAutoScale}
                onSelectMarkerIndex={onSelectMarkerIndex}
                onCanvasReady={(c) => {
                  vswrRef.current = c;
                }}
              />
            </div>
          </section>

          <section className="neo-panel flex min-h-[220px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#FE90E8] px-3 py-1.5">
              <h2 className="text-[11px] font-bold tracking-tight text-black">
                {isS21Mode
                  ? 'S21 PHASE & GROUP DELAY'
                  : isBothMode
                    ? 'S11 & S21 PHASE'
                    : 'S11 PHASE & GROUP DELAY'}
              </h2>
              {activePt && activeMarker && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums">
                  {isS21Mode
                    ? `${activeMarker.id}: ${activePt.s21PhaseDeg >= 0 ? '+' : ''}${activePt.s21PhaseDeg.toFixed(1)}°`
                    : `${activeMarker.id}: ${activePt.phaseDeg >= 0 ? '+' : ''}${activePt.phaseDeg.toFixed(1)}°`}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1">
              <SingleSeriesCanvas
                mode={isS21Mode ? 's21-phase' : isBothMode ? 'phase-both' : 'phase'}
                points={points}
                memoryPoints={memoryPoints}
                showMemory={showMemory}
                showGroupDelay={showGroupDelay}
                markers={markers}
                activeMarkerId={activeMarkerId}
                onSelectMarkerIndex={onSelectMarkerIndex}
                onCanvasReady={(c) => {
                  phaseRef.current = c;
                }}
              />
            </div>
          </section>
        </div>
      </div>

      {/* Slim Bottom Export Toolbar */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!hasData}
            onClick={() => exportTouchstoneS1P(points, currentLabel, z0)}
            className="neo-btn flex items-center gap-1 bg-[#F7CB46] px-2.5 py-1 text-[10.5px] whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            <span>.S1P</span>
          </button>
          <button
            type="button"
            disabled={!hasData}
            onClick={() => exportTouchstoneS2P(points, currentLabel, z0)}
            className="neo-btn flex items-center gap-1 bg-white px-2.5 py-1 text-[10.5px] whitespace-nowrap hover:bg-[#FFDC8B]"
          >
            <Download className="h-3 w-3" />
            <span>.S2P</span>
          </button>
          <button
            type="button"
            disabled={!hasData}
            onClick={() => exportSweepCsv(points, currentLabel)}
            className="neo-btn flex items-center gap-1 bg-[#C0F7FE] px-2.5 py-1 text-[10.5px] whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            <span>.CSV</span>
          </button>
          <button
            type="button"
            disabled={!hasData}
            onClick={handleScreenshot}
            className="neo-btn flex items-center gap-1 bg-white px-2.5 py-1 text-[10.5px] whitespace-nowrap hover:bg-[#F1F5F9]"
          >
            <Camera className="h-3 w-3" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="neo-btn flex items-center gap-1 bg-white px-2.5 py-1 text-[10.5px] whitespace-nowrap hover:bg-[#99E885]"
          >
            <History className="h-3 w-3" />
            <span>HISTORY</span>
          </button>
        </div>

        <div className="neo-badge bg-white px-2.5 py-1 font-mono text-[10.5px] font-bold whitespace-nowrap tabular-nums">
          {analysisMode.toUpperCase()} · {points.length} pts{sweepMs !== null ? ` · ${sweepMs} ms` : ''}
        </div>
      </footer>
    </div>
  );
};
