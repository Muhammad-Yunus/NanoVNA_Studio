import React, { useEffect, useRef, useState } from 'react';
import type { ComputedRfPoint, MarkerId, MarkerState, TraceVisibility } from '../../../shared/types.ts';
import { formatFreq } from '../../lib/rfMath.ts';

interface DualAxisLogMagSwrCanvasProps {
  points: ComputedRfPoint[];
  memoryPoints?: ComputedRfPoint[] | null;
  showMemory?: boolean;
  traces: TraceVisibility;
  markers: MarkerState[];
  activeMarkerId: MarkerId;
  dbMin?: number;
  dbMax?: number;
  dbAutoScale?: boolean;
  onSelectMarkerIndex: (markerId: MarkerId, index: number) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  emptyState?: React.ReactNode;
}

function computeDbBounds(
  points: ComputedRfPoint[],
  traces: TraceVisibility,
  dbMin: number,
  dbMax: number,
  dbAutoScale: boolean,
): { minDb: number; maxDb: number } {
  if (!dbAutoScale) {
    return {
      minDb: Math.min(dbMin, dbMax - 5),
      maxDb: dbMax,
    };
  }
  const vals: number[] = [];
  for (const p of points) {
    if (traces.logMag) vals.push(p.logMagDb);
    if (traces.s21Gain) vals.push(p.s21LogMagDb);
  }
  if (vals.length === 0) return { minDb: dbMin, maxDb: dbMax };
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const minDb = Math.max(-120, Math.floor(rawMin / 10) * 10 - 5);
  const maxDb = Math.min(60, Math.ceil(rawMax / 10) * 10 + 5);
  return { minDb: Math.min(minDb, maxDb - 10), maxDb };
}

export const DualAxisLogMagSwrCanvas: React.FC<DualAxisLogMagSwrCanvasProps> = ({
  points,
  memoryPoints,
  showMemory = false,
  traces,
  markers,
  activeMarkerId,
  dbMin = -40,
  dbMax = 5,
  dbAutoScale = false,
  onSelectMarkerIndex,
  onCanvasReady,
  emptyState,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 520, height: 320 });
  const [hover, setHover] = useState<{ idx: number; x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const hasAnyDb = traces.logMag || traces.s21Gain;
  const showRightSwr = traces.vswr;

  useEffect(() => {
    onCanvasReady?.(canvasRef.current);
    return () => onCanvasReady?.(null);
  }, [onCanvasReady]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setSize({ width: Math.max(240, Math.floor(rect.width)), height: Math.max(180, Math.floor(rect.height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = { top: 18, right: showRightSwr ? 48 : 20, bottom: 40, left: hasAnyDb ? 48 : 24 };

  const clientToPoint = (clientX: number, clientY: number): { idx: number; x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas || points.length < 2) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const plotW = rect.width - pad.left - pad.right;
    if (plotW <= 1) return null;
    const frac = Math.max(0, Math.min(1, (x - pad.left) / plotW));
    return { idx: Math.round(frac * (points.length - 1)), x, y };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size.width, size.height);

    const plotW = Math.max(40, size.width - pad.left - pad.right);
    const plotH = Math.max(40, size.height - pad.top - pad.bottom);

    const { minDb, maxDb } = computeDbBounds(points, traces, dbMin, dbMax, dbAutoScale);
    const minSwr = 1.0;
    const maxSwr = 5.0;

    const xOfIdx = (i: number) => pad.left + (i / Math.max(1, points.length - 1)) * plotW;
    const yOfDb = (db: number) => pad.top + ((maxDb - Math.max(minDb, Math.min(maxDb, db))) / (maxDb - minDb)) * plotH;
    const yOfSwr = (swr: number) => pad.top + ((maxSwr - Math.max(minSwr, Math.min(maxSwr, swr))) / (maxSwr - minSwr)) * plotH;

    // Gridlines
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    const ySteps = 8;
    for (let i = 0; i <= ySteps; i++) {
      const y = pad.top + (plotH * i) / ySteps;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      if (hasAnyDb) {
        const dbVal = maxDb - ((maxDb - minDb) * i) / ySteps;
        ctx.fillStyle = '#475569';
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(dbVal.toFixed(0), pad.left - 7, y + 3.5);
      }

      if (showRightSwr) {
        const swrVal = maxSwr - ((maxSwr - minSwr) * i) / ySteps;
        ctx.fillStyle = '#64748B';
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(swrVal.toFixed(1), pad.left + plotW + 7, y + 3.5);
      }
    }

    // 0 dB reference line when S21 is displayed
    if (traces.s21Gain && minDb < 0 && maxDb > 0) {
      const y0 = yOfDb(0);
      ctx.save();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.left, y0);
      ctx.lineTo(pad.left + plotW, y0);
      ctx.stroke();
      ctx.restore();
    }

    // Vertical frequency ticks
    const xTicks = 5;
    const startFreq = points[0]?.freq ?? 50_000;
    const stopFreq = points[points.length - 1]?.freq ?? 900_000_000;
    ctx.textAlign = 'center';
    for (let i = 0; i <= xTicks; i++) {
      const x = pad.left + (plotW * i) / xTicks;
      ctx.strokeStyle = '#F1F5F9';
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();

      if (points.length >= 2) {
        const f = startFreq + ((stopFreq - startFreq) * i) / xTicks;
        ctx.fillStyle = '#475569';
        ctx.font = '500 10px "JetBrains Mono", monospace';
        const label = f >= 1e9 ? `${(f / 1e9).toFixed(2)}G` : f >= 1e6 ? `${(f / 1e6).toFixed(0)}M` : `${(f / 1e3).toFixed(0)}k`;
        ctx.fillText(label, x, pad.top + plotH + 16);
      }
    }

    // Plot border
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    // Axis titles
    if (hasAnyDb) {
      ctx.save();
      ctx.fillStyle = traces.logMag ? '#0891B2' : '#16A34A';
      ctx.font = 'bold 10px "Space Grotesk", sans-serif';
      ctx.translate(14, pad.top + plotH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.fillText(
        traces.logMag && traces.s21Gain ? 'S11 / S21 (dB)' : traces.s21Gain ? 'S21 Gain (dB)' : 'LogMag (dB)',
        0,
        0,
      );
      ctx.restore();
    }

    if (showRightSwr) {
      ctx.save();
      ctx.fillStyle = '#EA580C';
      ctx.font = 'bold 10px "Space Grotesk", sans-serif';
      ctx.translate(size.width - 12, pad.top + plotH / 2);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.fillText('VSWR (1:1)', 0, 0);
      ctx.restore();
    }

    ctx.fillStyle = '#000000';
    ctx.font = 'bold 10px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Frequency', pad.left + plotW / 2, size.height - 6);

    // Memory trace overlay
    if (showMemory && memoryPoints && memoryPoints.length > 1 && hasAnyDb) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad.left, pad.top, plotW, plotH);
      ctx.clip();
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      memoryPoints.forEach((p, i) => {
        const x = pad.left + (i / Math.max(1, memoryPoints.length - 1)) * plotW;
        const y = yOfDb(traces.logMag ? p.logMagDb : p.s21LogMagDb);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Active marker guide
    if (points.length > 0) {
      const activeM = markers.find((m) => m.id === activeMarkerId && m.enabled);
      if (activeM && points[activeM.index]) {
        const mx = xOfIdx(activeM.index);
        ctx.save();
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(mx, pad.top);
        ctx.lineTo(mx, pad.top + plotH);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Curves
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();

    if (traces.s21Gain && points.length > 1) {
      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      points.forEach((p, i) => {
        const x = xOfIdx(i);
        const y = yOfDb(p.s21LogMagDb);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    if (traces.logMag && points.length > 1) {
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      points.forEach((p, i) => {
        const x = xOfIdx(i);
        const y = yOfDb(p.logMagDb);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    if (traces.vswr && points.length > 1) {
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      points.forEach((p, i) => {
        const x = xOfIdx(i);
        const y = yOfSwr(p.vswr);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.restore();

    // Compact legend when multiple traces share the plot
    const legendItems: Array<{ label: string; color: string }> = [];
    if (traces.logMag) legendItems.push({ label: 'S11 RL', color: '#06B6D4' });
    if (traces.s21Gain) legendItems.push({ label: 'S21 Gain', color: '#16A34A' });
    if (traces.vswr) legendItems.push({ label: 'S11 SWR', color: '#F97316' });
    if (legendItems.length > 1) {
      let lx = pad.left + 8;
      const ly = pad.top + 10;
      ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
      legendItems.forEach((item) => {
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        const tw = ctx.measureText(item.label).width;
        ctx.fillRect(lx - 2, ly - 8, tw + 18, 12);
        ctx.fillStyle = item.color;
        ctx.fillRect(lx, ly - 4, 10, 4);
        ctx.fillStyle = '#0F172A';
        ctx.textAlign = 'left';
        ctx.fillText(item.label, lx + 13, ly + 1);
        lx += tw + 24;
      });
    }

    // Markers (only enabled ones)
    if (points.length > 0) {
      markers
        .filter((m) => m.enabled && points[m.index])
        .forEach((m) => {
          const pt = points[m.index];
          const mx = xOfIdx(m.index);
          const isActive = m.id === activeMarkerId;
          let badgeAnchorY: number | null = null;

          if (traces.s21Gain) {
            const sy = yOfDb(pt.s21LogMagDb);
            ctx.beginPath();
            ctx.arc(mx, sy, isActive ? 5.5 : 4, 0, Math.PI * 2);
            ctx.fillStyle = m.color;
            ctx.fill();
            ctx.lineWidth = isActive ? 2 : 1.5;
            ctx.strokeStyle = '#000000';
            ctx.stroke();
            if (!traces.logMag) badgeAnchorY = sy;
          }

          if (traces.logMag) {
            const my = yOfDb(pt.logMagDb);
            ctx.beginPath();
            ctx.arc(mx, my, isActive ? 5.5 : 4, 0, Math.PI * 2);
            ctx.fillStyle = m.color;
            ctx.fill();
            ctx.lineWidth = isActive ? 2 : 1.5;
            ctx.strokeStyle = '#000000';
            ctx.stroke();
            badgeAnchorY = my;
          }

          if (traces.vswr) {
            const wy = yOfSwr(pt.vswr);
            ctx.beginPath();
            ctx.arc(mx, wy, isActive && badgeAnchorY === null ? 5.5 : 3.8, 0, Math.PI * 2);
            ctx.fillStyle = isActive && badgeAnchorY === null ? m.color : '#FF944D';
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = '#000000';
            ctx.stroke();
            if (badgeAnchorY === null) badgeAnchorY = wy;
          }

          if (badgeAnchorY !== null) {
            ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
            const tw = ctx.measureText(m.id).width;
            const lx = Math.max(pad.left + 2, Math.min(pad.left + plotW - tw - 10, mx - tw / 2 - 4));
            const ly = badgeAnchorY < pad.top + 24 ? badgeAnchorY + 8 : badgeAnchorY - 21;
            ctx.fillStyle = isActive ? m.color : '#FFFFFF';
            ctx.fillRect(lx, ly, tw + 8, 13);
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = isActive ? 2 : 1.4;
            ctx.strokeRect(lx, ly, tw + 8, 13);
            ctx.fillStyle = '#000000';
            ctx.textAlign = 'left';
            ctx.fillText(m.id, lx + 4, ly + 10);
          }
        });
    }

    // Hover crosshair
    if (hover && points[hover.idx]) {
      const hx = xOfIdx(hover.idx);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, pad.top + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [
    size,
    points,
    memoryPoints,
    showMemory,
    traces,
    markers,
    activeMarkerId,
    dbMin,
    dbMax,
    dbAutoScale,
    hover,
    hasAnyDb,
    showRightSwr,
    pad.left,
    pad.right,
  ]);

  const hoverPoint = hover ? points[hover.idx] : null;
  const tooltipW = 200;
  const tooltipLines =
    1 +
    (traces.logMag || traces.vswr ? 1 : 0) +
    (traces.s21Gain ? 1 : 0) +
    (traces.s21Phase ? 1 : 0);
  const tooltipH = 18 + tooltipLines * 15;
  const tooltipLeft = hover
    ? hover.x + 14 + tooltipW > size.width
      ? Math.max(4, hover.x - tooltipW - 14)
      : hover.x + 14
    : 0;
  const tooltipTop = hover
    ? hover.y + 14 + tooltipH > size.height
      ? Math.max(4, hover.y - tooltipH - 14)
      : hover.y + 14
    : 0;

  return (
    <div ref={containerRef} className="relative h-full w-full select-none">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        onMouseMove={(e) => {
          const hit = clientToPoint(e.clientX, e.clientY);
          setHover(hit);
          if (isDragging && hit) {
            onSelectMarkerIndex(activeMarkerId, hit.idx);
          }
        }}
        onMouseDown={(e) => {
          const hit = clientToPoint(e.clientX, e.clientY);
          if (hit) {
            setIsDragging(true);
            onSelectMarkerIndex(activeMarkerId, hit.idx);
          }
        }}
        onMouseUp={() => setIsDragging(false)}
        onMouseLeave={() => {
          setHover(null);
          setIsDragging(false);
        }}
      />
      {points.length === 0 && emptyState && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-white/80 p-4">
          {emptyState}
        </div>
      )}
      {hoverPoint && hover && (
        <div
          style={{ left: tooltipLeft, top: tooltipTop, width: tooltipW }}
          className="pointer-events-none absolute z-10 rounded border-2 border-black bg-[#C0F7FE] px-2.5 py-1.5 font-mono text-[10.5px] leading-snug font-semibold text-black shadow-[2px_2px_0px_#000] tabular-nums"
        >
          <div className="font-bold">{formatFreq(hoverPoint.freq, 3)}</div>
          {(traces.logMag || traces.vswr) && (
            <div>
              {traces.logMag ? `RL: ${hoverPoint.logMagDb.toFixed(2)} dB` : ''}
              {traces.logMag && traces.vswr ? ' · ' : ''}
              {traces.vswr ? `SWR: ${hoverPoint.vswr >= 99 ? '∞' : hoverPoint.vswr.toFixed(2)}` : ''}
            </div>
          )}
          {traces.s21Gain && (
            <div>
              S21: {hoverPoint.s21LogMagDb.toFixed(2)} dB (IL {(-hoverPoint.s21LogMagDb).toFixed(2)})
            </div>
          )}
          {traces.s21Phase && (
            <div>
              ∠S21: {hoverPoint.s21PhaseDeg >= 0 ? '+' : ''}
              {hoverPoint.s21PhaseDeg.toFixed(1)}°
            </div>
          )}
        </div>
      )}
    </div>
  );
};
