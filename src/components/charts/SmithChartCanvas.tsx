import React, { useEffect, useRef, useState } from 'react';
import type { ComputedRfPoint, MarkerId, MarkerState } from '../../../shared/types.ts';
import { formatFreq, formatImpedance } from '../../lib/rfMath.ts';

interface SmithChartCanvasProps {
  mode?: 'smith' | 's21-polar';
  points: ComputedRfPoint[];
  memoryPoints?: ComputedRfPoint[] | null;
  showMemory?: boolean;
  markers: MarkerState[];
  activeMarkerId: MarkerId;
  z0?: number;
  onSelectMarkerIndex: (markerId: MarkerId, index: number) => void;
  variant?: 'dashboard' | 'analysis';
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  emptyState?: React.ReactNode;
}

const R_CIRCLES = [0.2, 0.5, 1, 2, 5];
const X_ARCS = [0.2, 0.5, 1, 2, 5];
const POLAR_RINGS = [0.25, 0.5, 0.75];

export const SmithChartCanvas: React.FC<SmithChartCanvasProps> = ({
  mode = 'smith',
  points,
  memoryPoints,
  showMemory = false,
  markers,
  activeMarkerId,
  z0 = 50,
  onSelectMarkerIndex,
  variant = 'dashboard',
  onCanvasReady,
  emptyState,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 420, height: 320 });
  const [hover, setHover] = useState<{ idx: number; x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isPolar = mode === 's21-polar';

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
      setSize({ width: Math.max(200, Math.floor(rect.width)), height: Math.max(180, Math.floor(rect.height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const findNearestIndex = (clientX: number, clientY: number): { idx: number; x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas || points.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const radius = Math.min(rect.width, rect.height) * 0.43;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const re = isPolar ? points[i].s21Re : points[i].s11Re;
      const im = isPolar ? points[i].s21Im : points[i].s11Im;
      const x = cx + re * radius;
      const y = cy - im * radius;
      const d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (bestDist > 3600) return null;
    return { idx: best, x: px, y: py };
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

    const cx = size.width / 2;
    const cy = size.height / 2;
    const radius = Math.min(size.width, size.height) * 0.43;

    const toXY = (re: number, im: number): [number, number] => [cx + re * radius, cy - im * radius];

    // Clip grid & curves to unit circle (|Γ| <= 1 or |S21| <= 1)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();

    if (isPolar) {
      // Concentric polar magnitude rings
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#94A3B8';
      for (const r of POLAR_RINGS) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 45° phase spokes
      ctx.strokeStyle = '#CBD5E1';
      for (let deg = 0; deg < 180; deg += 45) {
        const rad = (deg * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(rad) * radius, cy - Math.sin(rad) * radius);
        ctx.lineTo(cx + Math.cos(rad) * radius, cy + Math.sin(rad) * radius);
        ctx.stroke();
      }
      // Principal real & imag axes
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(cx - radius, cy);
      ctx.lineTo(cx + radius, cy);
      ctx.moveTo(cx, cy - radius);
      ctx.lineTo(cx, cy + radius);
      ctx.stroke();
    } else {
      // Constant resistance circles: center = (r / (1 + r), 0), radius = 1 / (1 + r)
      ctx.lineWidth = 1;
      ctx.strokeStyle = variant === 'dashboard' ? '#334155' : '#94A3B8';
      for (const r of R_CIRCLES) {
        const circleCx = cx + (r / (1 + r)) * radius;
        const circleR = (1 / (1 + r)) * radius;
        ctx.beginPath();
        ctx.arc(circleCx, cy, circleR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Constant reactance arcs: center = (1, ±1/x), radius = 1/|x|
      for (const x of X_ARCS) {
        const arcR = (1 / x) * radius;
        const arcCx = cx + radius;
        ctx.beginPath();
        ctx.arc(arcCx, cy - arcR, arcR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(arcCx, cy + arcR, arcR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Pure real axis (Im(Γ) = 0, X = 0)
      ctx.strokeStyle = variant === 'dashboard' ? '#000000' : '#475569';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(cx - radius, cy);
      ctx.lineTo(cx + radius, cy);
      ctx.stroke();
    }

    // Memory trace overlay
    if (showMemory && memoryPoints && memoryPoints.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      memoryPoints.forEach((p, idx) => {
        const [x, y] = toXY(isPolar ? p.s21Re : p.s11Re, isPolar ? p.s21Im : p.s11Im);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Active complex trajectory
    if (points.length > 1) {
      if (variant === 'dashboard' || isPolar) {
        ctx.strokeStyle = isPolar ? 'rgba(153, 232, 133, 0.7)' : 'rgba(153, 232, 133, 0.6)';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        points.forEach((p, idx) => {
          const [x, y] = toXY(isPolar ? p.s21Re : p.s11Re, isPolar ? p.s21Im : p.s11Im);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        ctx.strokeStyle = '#16A34A';
        ctx.lineWidth = 2.25;
      } else {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.25;
      }
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      points.forEach((p, idx) => {
        const [x, y] = toXY(isPolar ? p.s21Re : p.s11Re, isPolar ? p.s21Im : p.s11Im);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    ctx.restore();

    // Unit circle border
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = variant === 'dashboard' ? 2 : 1.75;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Reference ticks
    if (radius > 90) {
      ctx.fillStyle = '#475569';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      if (isPolar) {
        ctx.fillText('0 dB (0°)', cx + radius - 22, cy + 11);
        ctx.fillText('±180°', cx - radius + 18, cy + 11);
        ctx.fillText('+90°', cx, cy - radius - 5);
        ctx.fillText('-90°', cx, cy + radius + 11);
        ctx.fillText('-6dB', cx + 0.5 * radius, cy - 3);
      } else {
        ctx.fillText('0', cx - radius + 7, cy + 11);
        ctx.fillText(`${z0}Ω`, cx, cy + 11);
        ctx.fillText('∞', cx + radius - 8, cy + 11);
        ctx.fillText(`+j${z0}`, cx, cy - radius - 5);
        ctx.fillText(`-j${z0}`, cx, cy + radius + 11);
      }
    }

    // Hover crosshair pinned to nearest curve point
    if (hover && points[hover.idx]) {
      const hp = points[hover.idx];
      const [hx, hy] = toXY(isPolar ? hp.s21Re : hp.s11Re, isPolar ? hp.s21Im : hp.s11Im);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx - 14, hy);
      ctx.lineTo(hx + 14, hy);
      ctx.moveTo(hx, hy - 14);
      ctx.lineTo(hx, hy + 14);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#000000';
      ctx.fill();
    }

    // Markers (only enabled ones; active marker highlighted with signature color)
    if (points.length > 0) {
      markers
        .filter((m) => m.enabled && points[m.index])
        .forEach((m) => {
          const pt = points[m.index];
          const [mx, my] = toXY(isPolar ? pt.s21Re : pt.s11Re, isPolar ? pt.s21Im : pt.s11Im);
          const isActive = m.id === activeMarkerId;

          ctx.beginPath();
          ctx.arc(mx, my, isActive ? 6.5 : 5, 0, Math.PI * 2);
          ctx.fillStyle = m.color;
          ctx.fill();
          ctx.lineWidth = isActive ? 2.25 : 1.75;
          ctx.strokeStyle = '#000000';
          ctx.stroke();

          ctx.font = 'bold 10px "JetBrains Mono", monospace';
          const tw = ctx.measureText(m.id).width;
          const lx = Math.min(size.width - tw - 12, Math.max(4, mx - tw / 2 - 4));
          const ly = my > cy ? my - 22 : my + 10;
          ctx.fillStyle = isActive ? m.color : '#FFFFFF';
          ctx.fillRect(lx, ly, tw + 8, 14);
          ctx.lineWidth = isActive ? 2 : 1.5;
          ctx.strokeStyle = '#000000';
          ctx.strokeRect(lx, ly, tw + 8, 14);
          ctx.fillStyle = '#000000';
          ctx.textAlign = 'left';
          ctx.fillText(m.id, lx + 4, ly + 10.5);
        });
    }
  }, [size, points, memoryPoints, showMemory, markers, activeMarkerId, hover, variant, z0, isPolar]);

  const hoverPoint = hover ? points[hover.idx] : null;
  const tooltipW = 216;
  const tooltipH = 68;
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
          const hit = findNearestIndex(e.clientX, e.clientY);
          setHover(hit);
          if (isDragging && hit) {
            onSelectMarkerIndex(activeMarkerId, hit.idx);
          }
        }}
        onMouseDown={(e) => {
          const hit = findNearestIndex(e.clientX, e.clientY);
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
          className="pointer-events-none absolute z-10 rounded border-2 border-black bg-[#FFDC8B] px-2.5 py-1.5 font-mono text-[10.5px] leading-snug font-semibold text-black shadow-[2px_2px_0px_#000] tabular-nums"
        >
          <div className="font-bold">{formatFreq(hoverPoint.freq, 3)}</div>
          {isPolar ? (
            <>
              <div>
                S21: {hoverPoint.s21LogMagDb.toFixed(2)} dB · {hoverPoint.s21PhaseDeg >= 0 ? '+' : ''}
                {hoverPoint.s21PhaseDeg.toFixed(1)}°
              </div>
              <div>
                IL: {(-hoverPoint.s21LogMagDb).toFixed(2)} dB · τ: {hoverPoint.s21GroupDelayNs.toFixed(1)} ns
              </div>
              <div>
                {hoverPoint.s21Re.toFixed(3)} {hoverPoint.s21Im >= 0 ? '+' : '-'} j{Math.abs(hoverPoint.s21Im).toFixed(3)}
              </div>
            </>
          ) : (
            <>
              <div>Z: {formatImpedance(hoverPoint.zRe, hoverPoint.zIm, hoverPoint.zInfinite)}</div>
              <div>
                Γ: {hoverPoint.s11Re.toFixed(3)} {hoverPoint.s11Im >= 0 ? '+' : '-'} j{Math.abs(hoverPoint.s11Im).toFixed(3)}
              </div>
              <div>
                RL {hoverPoint.logMagDb.toFixed(1)} dB · SWR {hoverPoint.vswr >= 99 ? '∞' : hoverPoint.vswr.toFixed(2)} ·{' '}
                {hoverPoint.eqLabel}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
