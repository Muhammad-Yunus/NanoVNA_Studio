import React, { useRef } from 'react';
import {
  Camera,
  Download,
  History,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { ComputedRfPoint, MarkerState } from '../../shared/types.ts';
import {
  calculateBandwidth3dB,
  findMinReturnLossIndex,
  findPeakReturnLossIndex,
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

interface AnalysisViewProps {
  points: ComputedRfPoint[];
  memoryPoints: ComputedRfPoint[] | null;
  showMemory: boolean;
  onToggleShowMemory: (show: boolean) => void;
  onSaveToMemory: () => void;
  onClearMemory: () => void;
  markers: MarkerState[];
  activeMarkerId: MarkerState['id'];
  onSelectMarker: (id: MarkerState['id']) => void;
  onSelectMarkerIndex: (id: MarkerState['id'], index: number) => void;
  onOpenHistory: () => void;
  showGroupDelay: boolean;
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
  markers,
  activeMarkerId,
  onSelectMarker,
  onSelectMarkerIndex,
  onOpenHistory,
  showGroupDelay,
  z0,
  sweepMs,
  currentLabel,
}) => {
  const smithRef = useRef<HTMLCanvasElement | null>(null);
  const logMagRef = useRef<HTMLCanvasElement | null>(null);
  const vswrRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<HTMLCanvasElement | null>(null);
  const [bwResult, setBwResult] = React.useState<ReturnType<typeof calculateBandwidth3dB>>(null);

  const activeMarker = markers.find((m) => m.id === activeMarkerId) ?? markers[0];
  const m1Pt = markers[0] ? points[markers[0].index] : undefined;
  const m2Pt = markers[1] ? points[markers[1].index] : undefined;
  const activePt = activeMarker ? points[activeMarker.index] : m1Pt;

  const deltaFreq = m1Pt && m2Pt ? Math.abs(m2Pt.freq - m1Pt.freq) : 0;
  const deltaRl = m1Pt && m2Pt ? m2Pt.logMagDb - m1Pt.logMagDb : 0;

  const handlePeakSearch = () => {
    if (points.length === 0) return;
    onSelectMarkerIndex(activeMarkerId, findPeakReturnLossIndex(points));
    setBwResult(null);
  };

  const handleMinSearch = () => {
    if (points.length === 0) return;
    onSelectMarkerIndex(activeMarkerId, findMinReturnLossIndex(points));
    setBwResult(null);
  };

  const handleBandwidth = () => {
    if (points.length < 3) return;
    setBwResult(calculateBandwidth3dB(points, activeMarker?.index));
  };

  const handleScreenshot = () => {
    exportChartsScreenshot(
      [
        { title: 'S11 Smith Chart', canvas: smithRef.current },
        { title: 'S11 LogMag (dB)', canvas: logMagRef.current },
        { title: 'S11 VSWR', canvas: vswrRef.current },
        { title: 'S11 Phase & Group Delay', canvas: phaseRef.current },
      ],
      'nanovna-analysis.png',
    );
  };

  const hasData = points.length > 0;

  return (
    <div className="mx-auto flex h-full max-w-[1600px] flex-col gap-2.5 p-3 lg:overflow-hidden">
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[296px_minmax(0,1fr)]">
        {/* Left Sidebar */}
        <aside className="neo-panel flex min-h-0 flex-col overflow-hidden">
          <div className="shrink-0 border-b-2 border-black bg-[#F7CB46] px-3.5 py-2 text-xs font-bold tracking-tight text-black">
            MARKERS &amp; SEARCH
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
            <div className="grid grid-cols-4 gap-1.5">
              {markers.map((m) => {
                const isActive = m.id === activeMarkerId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMarker(m.id)}
                    style={isActive ? { backgroundColor: m.color } : undefined}
                    className={`neo-btn py-1 font-mono text-xs ${isActive ? 'text-black' : 'bg-white text-black hover:bg-[#F1F5F9]'}`}
                  >
                    {m.id}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!hasData}
                onClick={handlePeakSearch}
                className="neo-btn flex items-center justify-center gap-1 bg-white px-1.5 py-1.5 text-[10px] whitespace-nowrap hover:bg-[#FFDC8B]"
              >
                <TrendingUp className="h-3 w-3 shrink-0" />
                <span>PEAK</span>
              </button>
              <button
                type="button"
                disabled={!hasData}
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
                <span>BW 3dB</span>
              </button>
            </div>

            {bwResult && (
              <div className="rounded-md border-2 border-black bg-[#C0F7FE] px-2.5 py-1.5 font-mono text-[10.5px] tabular-nums shadow-[2px_2px_0px_#000]">
                <span className="font-bold">BW {formatFreq(bwResult.bwHz, 2)}</span> · Q={bwResult.qFactor.toFixed(1)}
              </div>
            )}

            <div className="overflow-hidden rounded-md border-2 border-black bg-white">
              <table className="w-full border-collapse font-mono text-[10.5px] tabular-nums">
                <thead>
                  <tr className="border-b-2 border-black bg-[#F8FAFC] text-left">
                    <th className="px-2 py-1 font-bold">M</th>
                    <th className="px-1.5 py-1 font-bold">RL</th>
                    <th className="px-1.5 py-1 font-bold">SWR</th>
                    <th className="px-1.5 py-1 font-bold">Z</th>
                  </tr>
                </thead>
                <tbody>
                  {markers.map((m) => {
                    const pt = points[m.index];
                    return (
                      <tr
                        key={m.id}
                        onClick={() => onSelectMarker(m.id)}
                        className={`cursor-pointer border-b border-slate-200 hover:bg-[#FFFBEB] ${
                          m.id === activeMarkerId ? 'bg-[#F8FAFC] font-bold' : ''
                        }`}
                      >
                        <td className="px-2 py-1 whitespace-nowrap">
                          {m.id}: {pt ? formatFreq(pt.freq, 1) : '—'}
                        </td>
                        <td className="px-1.5 py-1 whitespace-nowrap">{pt ? pt.logMagDb.toFixed(1) : '—'}</td>
                        <td className="px-1.5 py-1 whitespace-nowrap">{pt ? (pt.vswr >= 99 ? '∞' : pt.vswr.toFixed(2)) : '—'}</td>
                        <td className="px-1.5 py-1 whitespace-nowrap">
                          {pt ? formatImpedance(pt.zRe, pt.zIm, pt.zInfinite).replace(' Ω', '') : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="flex items-center justify-between border-t-2 border-black bg-[#F8FAFC] px-2 py-1.5 font-mono text-[10.5px] font-bold tabular-nums">
                <span>ΔM2-M1: {m1Pt && m2Pt ? formatFreq(deltaFreq, 2) : '—'}</span>
                <span>ΔRL: {m1Pt && m2Pt ? `${deltaRl >= 0 ? '+' : ''}${deltaRl.toFixed(1)}dB` : '—'}</span>
              </div>
            </div>

            <div className="mt-auto rounded-md border-2 border-black bg-white p-2.5">
              <div className="mb-1.5 text-[11px] font-bold tracking-wide">MEMORY (MEM_0)</div>
              <label className="mb-2 flex cursor-pointer items-center gap-2 text-xs font-bold">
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
                  className="neo-btn bg-white px-2 py-1 text-[10.5px] hover:bg-[#99E885]"
                >
                  SAVE
                </button>
                <button
                  type="button"
                  onClick={onClearMemory}
                  disabled={!memoryPoints}
                  className="neo-btn bg-white px-2 py-1 text-[10.5px] hover:bg-[#FE90E8]"
                >
                  CLEAR
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* 2x2 Chart Grid — fills remaining height cleanly */}
        <div className="grid min-h-0 grid-cols-1 gap-3 xl:grid-cols-2 xl:grid-rows-2">
          <section className="neo-panel flex min-h-[220px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#F7CB46] px-3 py-1.5">
              <h2 className="text-[11px] font-bold tracking-tight text-black">S11 SMITH CHART</h2>
              {activePt && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums">
                  {activeMarkerId}: {formatImpedance(activePt.zRe, activePt.zIm, activePt.zInfinite)}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1">
              <SmithChartCanvas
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
              <h2 className="text-[11px] font-bold tracking-tight text-black">S11 LOGMAG (dB)</h2>
              {activePt && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums">
                  {activeMarkerId}: {activePt.logMagDb.toFixed(1)} dB
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1">
              <SingleSeriesCanvas
                mode="logmag"
                points={points}
                memoryPoints={memoryPoints}
                showMemory={showMemory}
                markers={markers}
                activeMarkerId={activeMarkerId}
                onSelectMarkerIndex={onSelectMarkerIndex}
                onCanvasReady={(c) => {
                  logMagRef.current = c;
                }}
              />
            </div>
          </section>

          <section className="neo-panel flex min-h-[220px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#99E885] px-3 py-1.5">
              <h2 className="text-[11px] font-bold tracking-tight text-black">S11 VSWR</h2>
              {activePt && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums">
                  {activeMarkerId}: {activePt.vswr >= 99 ? '∞' : activePt.vswr.toFixed(2)}
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1">
              <SingleSeriesCanvas
                mode="vswr"
                points={points}
                memoryPoints={memoryPoints}
                showMemory={showMemory}
                markers={markers}
                activeMarkerId={activeMarkerId}
                onSelectMarkerIndex={onSelectMarkerIndex}
                onCanvasReady={(c) => {
                  vswrRef.current = c;
                }}
              />
            </div>
          </section>

          <section className="neo-panel flex min-h-[220px] flex-col overflow-hidden lg:min-h-0">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-black bg-[#FE90E8] px-3 py-1.5">
              <h2 className="text-[11px] font-bold tracking-tight text-black">S11 PHASE &amp; GROUP DELAY</h2>
              {activePt && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums">
                  {activeMarkerId}: {activePt.phaseDeg >= 0 ? '+' : ''}{activePt.phaseDeg.toFixed(1)}°
                </span>
              )}
            </div>
            <div className="min-h-0 flex-1 bg-white p-1">
              <SingleSeriesCanvas
                mode="phase"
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasData}
            onClick={() => exportTouchstoneS1P(points, currentLabel, z0)}
            className="neo-btn flex items-center gap-1 bg-[#F7CB46] px-2.5 py-1.5 text-[11px] whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            <span>.S1P</span>
          </button>
          <button
            type="button"
            disabled={!hasData}
            onClick={() => exportTouchstoneS2P(points, currentLabel, z0)}
            className="neo-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-[11px] whitespace-nowrap hover:bg-[#FFDC8B]"
          >
            <Download className="h-3 w-3" />
            <span>.S2P</span>
          </button>
          <button
            type="button"
            disabled={!hasData}
            onClick={() => exportSweepCsv(points, currentLabel)}
            className="neo-btn flex items-center gap-1 bg-[#C0F7FE] px-2.5 py-1.5 text-[11px] whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            <span>.CSV</span>
          </button>
          <button
            type="button"
            disabled={!hasData}
            onClick={handleScreenshot}
            className="neo-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-[11px] whitespace-nowrap hover:bg-[#F1F5F9]"
          >
            <Camera className="h-3 w-3" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="neo-btn flex items-center gap-1 bg-white px-2.5 py-1.5 text-[11px] whitespace-nowrap hover:bg-[#99E885]"
          >
            <History className="h-3 w-3" />
            <span>HISTORY</span>
          </button>
        </div>

        <div className="neo-badge bg-white px-2.5 py-1.5 font-mono text-[11px] font-bold whitespace-nowrap tabular-nums">
          {points.length} pts{sweepMs !== null ? ` · ${sweepMs} ms` : ''}
        </div>
      </footer>
    </div>
  );
};
