import React, { useEffect, useRef, useState } from 'react';
import type { ComputedRfPoint, MarkerState } from '../../../shared/types.ts';
import { formatFreq } from '../../lib/rfMath.ts';

interface SingleSeriesCanvasProps {
  mode: 'logmag' | 'vswr' | 'phase';
  points: ComputedRfPoint[];
  memoryPoints?: ComputedRfPoint[] | null;
  showMemory?: boolean;
  showGroupDelay?: boolean;
  markers: MarkerState[];
  activeMarkerId: MarkerState['id'];
  onSelectMarkerIndex: (markerId: MarkerState['id'], index: number) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  emptyState?: React.ReactNode;
}

export const SingleSeriesCanvas: React.FC<SingleSeriesCanvasProps> = ({
  mode,
  points,
  memoryPoints,
  showMemory = false,
  showGroupDelay = false,
  markers,
  activeMarkerId,
  onSelectMarkerIndex,
  onCanvasReady,
  emptyState,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 420, height: 220 });
  const [hover, setHover] = useState<{ idx: number; x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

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
      setSize({ width: Math.max(200, Math.floor(rect.width)), height: Math.max(150, Math.floor(rect.height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = { top: 14, right: showGroupDelay && mode === 'phase' ? 42 : 16, bottom: 26, left: 42 };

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

    const yMin = mode === 'logmag' ? -40 : mode === 'vswr' ? 1.0 : -180;
    const yMax = mode === 'logmag' ? 0 : mode === 'vswr' ? 5.0 : 180;
    const yTicks = mode === 'logmag' ? [0, -10, -20, -30, -40] : mode === 'vswr' ? [5, 4, 3, 2, 1] : [180, 90, 0, -90, -180];

    const valueOf = (p: ComputedRfPoint) => (mode === 'logmag' ? p.logMagDb : mode === 'vswr' ? p.vswr : p.phaseDeg);
    const xOfIdx = (i: number) => pad.left + (i / Math.max(1, points.length - 1)) * plotW;
    const yOfVal = (v: number) => pad.top + ((yMax - Math.max(yMin, Math.min(yMax, v))) / (yMax - yMin)) * plotH;

    // Grid
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    yTicks.forEach((tv) => {
      const y = yOfVal(tv);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      const label = mode === 'vswr' ? tv.toFixed(1) : mode === 'phase' ? `${tv}°` : `${tv}`;
      ctx.fillText(label, pad.left - 6, y + 3.5);
    });

    // Vertical freq ticks
    const startFreq = points[0]?.freq ?? 0;
    const stopFreq = points[points.length - 1]?.freq ?? 0;
    ctx.textAlign = 'center';
    for (let i = 0; i <= 5; i++) {
      const x = pad.left + (plotW * i) / 5;
      ctx.strokeStyle = '#F1F5F9';
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();
      if (points.length >= 2) {
        const f = startFreq + ((stopFreq - startFreq) * i) / 5;
        ctx.fillStyle = '#475569';
        ctx.font = '500 10px "JetBrains Mono", monospace';
        const lbl = f >= 1e9 ? `${(f / 1e9).toFixed(2)}G` : f >= 1e6 ? `${(f / 1e6).toFixed(0)}M` : `${(f / 1e3).toFixed(0)}k`;
        ctx.fillText(lbl, x, pad.top + plotH + 15);
      }
    }

    // VSWR 1.5 target reference line
    if (mode === 'vswr') {
      const ty = yOfVal(1.5);
      ctx.save();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.left, ty);
      ctx.lineTo(pad.left + plotW, ty);
      ctx.stroke();
      ctx.restore();
    }

    // Border
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    // Clip plotted lines
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();

    // Memory trace overlay
    if (showMemory && memoryPoints && memoryPoints.length > 1) {
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      memoryPoints.forEach((p, i) => {
        const x = pad.left + (i / Math.max(1, memoryPoints.length - 1)) * plotW;
        const val = valueOf(p);
        const y = yOfVal(val);
        if (i === 0 || (mode === 'phase' && Math.abs(val - valueOf(memoryPoints[i - 1])) > 180)) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Group delay overlay on phase chart
    if (mode === 'phase' && showGroupDelay && points.length > 1) {
      const maxD = Math.max(5, Math.min(200, Math.max(...points.map((p) => Math.abs(p.groupDelayNs)))));
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      points.forEach((p, i) => {
        const x = xOfIdx(i);
        const clamped = Math.max(-maxD, Math.min(maxD, p.groupDelayNs));
        const y = pad.top + ((maxD - clamped) / (2 * maxD)) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Main trace (break line cleanly on ±180° phase wrap)
    if (points.length > 1) {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      points.forEach((p, i) => {
        const x = xOfIdx(i);
        const val = valueOf(p);
        const y = yOfVal(val);
        if (i === 0 || (mode === 'phase' && Math.abs(val - valueOf(points[i - 1])) > 180)) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();
    }

    ctx.restore();

    // Right axis ticks for group delay
    if (mode === 'phase' && showGroupDelay && points.length > 1) {
      const maxD = Math.max(5, Math.min(200, Math.max(...points.map((p) => Math.abs(p.groupDelayNs)))));
      ctx.fillStyle = '#0891B2';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`+${maxD.toFixed(0)}ns`, pad.left + plotW + 4, pad.top + 8);
      ctx.fillText('0ns', pad.left + plotW + 4, pad.top + plotH / 2 + 3);
      ctx.fillText(`-${maxD.toFixed(0)}ns`, pad.left + plotW + 4, pad.top + plotH - 2);
    }

    // Markers
    if (points.length > 0) {
      markers
        .filter((m) => m.enabled && points[m.index])
        .forEach((m) => {
          const pt = points[m.index];
          const mx = xOfIdx(m.index);
          const my = yOfVal(valueOf(pt));

          ctx.beginPath();
          ctx.arc(mx, my, m.id === activeMarkerId ? 5.5 : 4.2, 0, Math.PI * 2);
          ctx.fillStyle = m.color;
          ctx.fill();
          ctx.lineWidth = 1.75;
          ctx.strokeStyle = '#000000';
          ctx.stroke();

          ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(m.id).width;
          const lx = Math.max(pad.left + 2, Math.min(pad.left + plotW - tw - 10, mx - tw / 2 - 4));
          const ly = my < pad.top + 24 ? my + 8 : my - 20;
          ctx.fillStyle = m.color;
          ctx.fillRect(lx, ly, tw + 8, 13);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#000000';
          ctx.strokeRect(lx, ly, tw + 8, 13);
          ctx.fillStyle = '#000000';
          ctx.textAlign = 'left';
          ctx.fillText(m.id, lx + 4, ly + 10);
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
  }, [mode, size, points, memoryPoints, showMemory, showGroupDelay, markers, activeMarkerId, hover]);

  const hoverPoint = hover ? points[hover.idx] : null;
  const tooltipW = mode === 'phase' ? 185 : 160;
  const tooltipH = 44;
  const tooltipLeft = hover
    ? hover.x + 12 + tooltipW > size.width
      ? Math.max(4, hover.x - tooltipW - 12)
      : hover.x + 12
    : 0;
  const tooltipTop = hover
    ? hover.y + 12 + tooltipH > size.height
      ? Math.max(4, hover.y - tooltipH - 12)
      : hover.y + 12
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
          className="pointer-events-none absolute z-10 rounded border-2 border-black bg-[#FFDC8B] px-2 py-1 font-mono text-[10px] leading-snug font-semibold text-black shadow-[2px_2px_0px_#000] tabular-nums"
        >
          <div className="font-bold">{formatFreq(hoverPoint.freq, 3)}</div>
          <div>
            {mode === 'logmag'
              ? `RL: ${hoverPoint.logMagDb.toFixed(2)} dB`
              : mode === 'vswr'
                ? `SWR: ${hoverPoint.vswr >= 99 ? '∞' : hoverPoint.vswr.toFixed(2)}`
                : `${hoverPoint.phaseDeg >= 0 ? '+' : ''}${hoverPoint.phaseDeg.toFixed(1)}° · ${hoverPoint.groupDelayNs.toFixed(1)} ns`}
          </div>
        </div>
      )}
    </div>
  );
};
