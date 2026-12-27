import React from 'react';

export type SoltStepKey = 'open' | 'short' | 'load' | 'thru' | 'isolation';

export const SOLT_META: Record<
  SoltStepKey,
  {
    title: string;
    kitPiece: string;
    instruction: string;
    theory: string;
    badgeBg: string;
  }
> = {
  open: {
    title: 'OPEN',
    kitPiece: 'SMA Open cap (or leave CH0 open)',
    instruction: 'Attach Open standard to CH0. Leave CH1 unconnected.',
    theory: 'Γ = +1 · Z = ∞ Ω',
    badgeBg: '#F7CB46',
  },
  short: {
    title: 'SHORT',
    kitPiece: 'SMA Shorting cap (0 Ω brass cap)',
    instruction: 'Screw Short cap firmly onto CH0. Leave CH1 unconnected.',
    theory: 'Γ = −1 · Z = 0 Ω',
    badgeBg: '#C0F7FE',
  },
  load: {
    title: 'LOAD',
    kitPiece: 'SMA 50 Ω precision terminator',
    instruction: 'Attach 50 Ω Load terminator to CH0. Leave CH1 unconnected.',
    theory: 'Γ = 0 · Z = Z0',
    badgeBg: '#99E885',
  },
  thru: {
    title: 'THRU',
    kitPiece: 'SMA–SMA coax jumper cable',
    instruction: 'Connect CH0 directly to CH1 using the supplied coax jumper.',
    theory: 'S21 = 1 · 0 dB',
    badgeBg: '#FFDC8B',
  },
  isolation: {
    title: 'ISOLATION',
    kitPiece: '50 Ω Load on CH1 (and CH0 optional)',
    instruction: 'Disconnect jumper. Terminate CH1 with 50 Ω Load (CH0 open or 50 Ω).',
    theory: 'S21 ≈ 0 · Crosstalk',
    badgeBg: '#FE90E8',
  },
};

/**
 * Compact Neo-Brutalist circuit symbol icon shown inside each SOLT step button.
 */
export const SoltMiniIcon: React.FC<{ step: SoltStepKey }> = ({ step }) => {
  return (
    <svg viewBox="0 0 40 24" className="h-5 w-8 shrink-0" aria-hidden="true">
      {step === 'open' && (
        <g stroke="#000" strokeWidth="2.2" fill="none" strokeLinecap="round">
          <line x1="2" y1="6" x2="21" y2="6" />
          <line x1="2" y1="18" x2="21" y2="18" />
          <circle cx="24" cy="6" r="2.5" fill="#F7CB46" />
          <circle cx="24" cy="18" r="2.5" fill="#FFFFFF" />
          <text
            x="33"
            y="16"
            textAnchor="middle"
            fontFamily="JetBrains Mono, monospace"
            fontSize="12"
            fontWeight="700"
            stroke="none"
            fill="#000"
          >
            ∞
          </text>
        </g>
      )}
      {step === 'short' && (
        <g stroke="#000" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <line x1="2" y1="6" x2="26" y2="6" />
          <line x1="2" y1="18" x2="26" y2="18" />
          <line x1="26" y1="6" x2="26" y2="18" stroke="#000" strokeWidth="3.2" />
          <rect x="29" y="5" width="7" height="14" rx="1.5" fill="#C0F7FE" stroke="#000" strokeWidth="1.8" />
        </g>
      )}
      {step === 'load' && (
        <g stroke="#000" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <line x1="2" y1="6" x2="23" y2="6" />
          <line x1="2" y1="18" x2="23" y2="18" />
          <rect x="19" y="6" width="8" height="12" fill="#99E885" stroke="#000" strokeWidth="1.8" />
          <text
            x="34"
            y="15.5"
            textAnchor="middle"
            fontFamily="JetBrains Mono, monospace"
            fontSize="8"
            fontWeight="700"
            stroke="none"
            fill="#000"
          >
            50
          </text>
        </g>
      )}
      {step === 'thru' && (
        <g stroke="#000" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="8" height="14" rx="1.5" fill="#F7CB46" strokeWidth="1.8" />
          <rect x="30" y="5" width="8" height="14" rx="1.5" fill="#F7CB46" strokeWidth="1.8" />
          <line x1="10" y1="12" x2="30" y2="12" strokeWidth="3.5" />
          <line x1="10" y1="12" x2="30" y2="12" stroke="#F7CB46" strokeWidth="1.8" />
        </g>
      )}
      {step === 'isolation' && (
        <g stroke="#000" strokeWidth="2" fill="none" strokeLinecap="round">
          <rect x="2" y="4" width="10" height="7" rx="1" fill="#FE90E8" strokeWidth="1.6" />
          <rect x="28" y="13" width="10" height="7" rx="1" fill="#99E885" strokeWidth="1.6" />
          <line x1="15" y1="7.5" x2="19" y2="7.5" />
          <line x1="21" y1="16.5" x2="25" y2="16.5" />
          <line x1="20" y1="3" x2="20" y2="21" strokeDasharray="2.5 2.5" stroke="#000" />
        </g>
      )}
    </svg>
  );
};

/**
 * Pixel-calibrated geometry matching `/images/nanovna_cal_transparent.png` (1000 x 475):
 *   Placed at x=224, y=15, width=396, height=188.1 (scale = 0.396)
 *   CH0 (top SMA) center tip:    (224, 68.1)  [y spans 56.2 .. 79.9]
 *   CH1 (bottom SMA) center tip: (224, 157.6) [y spans 145.7 .. 169.4]
 */
const IMG_X = 224;
const IMG_Y = 15;
const IMG_W = 396;
const IMG_H = 188.1;
const CH0_Y = 68.1;
const CH1_Y = 157.6;

/** Reusable detailed brass hex SMA male plug matching the 2D NanoVNA illustration style. */
const SmaMalePlug: React.FC<{ x: number; y: number; bodyFill: string; label?: string; textColor?: string }> = ({
  x,
  y,
  bodyFill,
  label,
  textColor = '#000',
}) => (
  <g>
    {/* Threaded brass ferrule mating onto the SMA port */}
    <rect x={x - 10} y={y - 8} width="10" height="16" rx="1.5" fill="#E8B931" stroke="#000" strokeWidth="2" />
    <line x1={x - 5} y1={y - 8} x2={x - 5} y2={y + 8} stroke="#000" strokeWidth="1.2" opacity="0.55" />
    {/* Knurled hex nut collar */}
    <rect x={x - 24} y={y - 12} width="14" height="24" rx="2.5" fill="#F7CB46" stroke="#000" strokeWidth="2.2" />
    <rect x={x - 22} y={y - 9.5} width="10" height="4.5" rx="0.8" fill="#FFE68A" opacity="0.85" />
    <line x1={x - 24} y1={y - 4.5} x2={x - 10} y2={y - 4.5} stroke="#000" strokeWidth="1.4" />
    <line x1={x - 24} y1={y + 4.5} x2={x - 10} y2={y + 4.5} stroke="#000" strokeWidth="1.4" />
    {/* Main barrel of standard cap */}
    <rect x={x - 62} y={y - 11} width="38" height="22" rx="3" fill="#000" transform="translate(2,2)" />
    <rect x={x - 62} y={y - 11} width="38" height="22" rx="3" fill={bodyFill} stroke="#000" strokeWidth="2.2" />
    <rect x={x - 59} y={y - 8.5} width="32" height="4" rx="1" fill="#FFFFFF" opacity="0.45" />
    {label && (
      <text
        x={x - 43}
        y={y + 4}
        textAnchor="middle"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="700"
        fontSize="10"
        fill={textColor}
      >
        {label}
      </text>
    )}
  </g>
);

/** Compact CH0 / CH1 Neo-Brutalist port pill sitting neatly beside each connector. */
const PortTag: React.FC<{ x: number; y: number; name: string; sub: string; bg: string }> = ({ x, y, name, sub, bg }) => (
  <g transform={`translate(${x}, ${y})`}>
    <rect x="0" y="0" width="44" height="24" rx="4" fill="#000" transform="translate(2,2)" />
    <rect x="0" y="0" width="44" height="24" rx="4" fill={bg} stroke="#000" strokeWidth="1.8" />
    <text x="22" y="10.5" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="9" fill="#000">
      {name}
    </text>
    <text x="22" y="19.5" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="7" fill="#1E293B">
      {sub}
    </text>
  </g>
);

/**
 * Interactive Neo-Brutalist wiring diagram built on the user's crisp 2D NanoVNA-H asset,
 * visually connecting each physical SMA calibration piece directly to CH0 / CH1.
 */
export const SoltWiringDiagram: React.FC<{
  step: SoltStepKey;
  z0: number;
  onSelectStep: (step: SoltStepKey) => void;
}> = ({ step, z0, onSelectStep }) => {
  const meta = SOLT_META[step];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 rounded-md border-2 border-black bg-[#F8FAFC] p-2 shadow-[2px_2px_0px_#000]">
      {/* Quick visual step selector so users can inspect every kit piece anytime */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap gap-1">
          {(['open', 'short', 'load', 'thru', 'isolation'] as SoltStepKey[]).map((key) => {
            const active = key === step;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectStep(key)}
                style={active ? { backgroundColor: SOLT_META[key].badgeBg } : undefined}
                className={`rounded border-2 border-black px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase transition-transform active:translate-y-[1px] ${
                  active ? 'shadow-[1px_1px_0px_#000]' : 'bg-white hover:bg-slate-100'
                }`}
              >
                {key === 'isolation' ? 'ISO' : key}
              </button>
            );
          })}
        </div>
        <span
          style={{ backgroundColor: meta.badgeBg }}
          className="rounded border-2 border-black px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-black"
        >
          {meta.theory}
        </span>
      </div>

      {/* Physical 2D NanoVNA-H + Dynamic SMA Calibration Standard Overlay */}
      <div className="flex min-h-[120px] flex-1 items-center justify-center overflow-hidden rounded border-2 border-black bg-white px-2 py-0.5">
        <svg
          viewBox="0 0 620 218"
          className="h-full max-h-[210px] w-full"
          role="img"
          aria-label={`${meta.title} calibration setup diagram on NanoVNA-H`}
        >
          {/* Subtle dotted engineering mat behind the device */}
          <defs>
            <pattern id="cal-dots" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="#CBD5E1" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="620" height="218" fill="url(#cal-dots)" opacity="0.65" />

          {/* User's accurate 2D NanoVNA-H illustration (transparent PNG cutout) */}
          <image
            href="/images/nanovna_cal_transparent.png"
            x={IMG_X}
            y={IMG_Y}
            width={IMG_W}
            height={IMG_H}
            preserveAspectRatio="xMidYMid meet"
          />

          {/* Subtle CH0 / CH1 labels neatly tucked between the ports */}
          <PortTag x={206} y={96} name="CH0 ↑" sub="S11/TX" bg="#FFDC8B" />
          <PortTag x={206} y={180} name="CH1 ↑" sub="S21/RX" bg="#E2E8F0" />

          {/* Dynamic standard attached directly to pixel-exact CH0 / CH1 coordinates */}
          {step === 'open' && (
            <g>
              {/* Open protective cap slightly offset with clear air gap */}
              <SmaMalePlug x={IMG_X - 4} y={CH0_Y} bodyFill="#F7CB46" label="OPEN" />
              <line
                x1={IMG_X - 68}
                y1={CH0_Y}
                x2={IMG_X - 88}
                y2={CH0_Y}
                stroke="#000"
                strokeWidth="2.2"
                strokeDasharray="4 4"
              />
              {/* Schematic open-circuit symbol */}
              <circle cx={IMG_X - 96} cy={CH0_Y - 7} r="4.5" fill="#F7CB46" stroke="#000" strokeWidth="2.2" />
              <circle cx={IMG_X - 96} cy={CH0_Y + 7} r="4.5" fill="#FFFFFF" stroke="#000" strokeWidth="2.2" />
              <line
                x1={IMG_X - 96}
                y1={CH0_Y - 2}
                x2={IMG_X - 96}
                y2={CH0_Y + 2}
                stroke="#EF4444"
                strokeWidth="2"
                strokeDasharray="1.5 1.5"
              />
              {/* Callout badge */}
              <rect x="14" y="42" width="102" height="50" rx="7" fill="#000" transform="translate(3,3)" />
              <rect x="14" y="42" width="102" height="50" rx="7" fill="#F7CB46" stroke="#000" strokeWidth="2.4" />
              <text x="65" y="63" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="13" fill="#000">
                OPEN CAP
              </text>
              <text x="65" y="80" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="10" fill="#000">
                Air Gap (∞ Ω)
              </text>
              {/* CH1 open note */}
              <rect x="108" y={CH1_Y - 12} width="104" height="24" rx="5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.8" strokeDasharray="4 3" />
              <text x="160" y={CH1_Y + 4} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="9.5" fill="#64748B">
                CH1: Unused
              </text>
            </g>
          )}

          {step === 'short' && (
            <g>
              {/* Shorting cap bolted directly to CH0 with bold short bar */}
              <SmaMalePlug x={IMG_X} y={CH0_Y} bodyFill="#C0F7FE" />
              <line x1={IMG_X - 49} y1={CH0_Y - 6} x2={IMG_X - 31} y2={CH0_Y - 6} stroke="#000" strokeWidth="2.2" />
              <line x1={IMG_X - 49} y1={CH0_Y + 6} x2={IMG_X - 31} y2={CH0_Y + 6} stroke="#000" strokeWidth="2.2" />
              <line x1={IMG_X - 49} y1={CH0_Y - 6} x2={IMG_X - 49} y2={CH0_Y + 6} stroke="#000" strokeWidth="3.8" strokeLinecap="round" />
              {/* Callout connector */}
              <line x1="126" y1={CH0_Y} x2={IMG_X - 64} y2={CH0_Y} stroke="#000" strokeWidth="2.2" />
              <rect x="14" y="42" width="110" height="50" rx="7" fill="#000" transform="translate(3,3)" />
              <rect x="14" y="42" width="110" height="50" rx="7" fill="#C0F7FE" stroke="#000" strokeWidth="2.4" />
              <text x="69" y="63" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="13" fill="#000">
                SHORT CAP
              </text>
              <text x="69" y="80" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="10" fill="#000">
                Pin → GND (0 Ω)
              </text>
              {/* CH1 open note */}
              <rect x="108" y={CH1_Y - 12} width="104" height="24" rx="5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.8" strokeDasharray="4 3" />
              <text x="160" y={CH1_Y + 4} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="9.5" fill="#64748B">
                CH1: Unused
              </text>
            </g>
          )}

          {step === 'load' && (
            <g>
              {/* Matched 50Ω terminator screwed directly to CH0 */}
              <SmaMalePlug x={IMG_X} y={CH0_Y} bodyFill="#99E885" label={`${z0}Ω`} />
              <line x1="126" y1={CH0_Y} x2={IMG_X - 64} y2={CH0_Y} stroke="#000" strokeWidth="2.2" />
              <rect x="14" y="42" width="110" height="50" rx="7" fill="#000" transform="translate(3,3)" />
              <rect x="14" y="42" width="110" height="50" rx="7" fill="#99E885" stroke="#000" strokeWidth="2.4" />
              <text x="69" y="63" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="13" fill="#000">
                {z0} Ω LOAD
              </text>
              <text x="69" y="80" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="10" fill="#000">
                Matched Term.
              </text>
              {/* CH1 open note */}
              <rect x="108" y={CH1_Y - 12} width="104" height="24" rx="5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.8" strokeDasharray="4 3" />
              <text x="160" y={CH1_Y + 4} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="9.5" fill="#64748B">
                CH1: Unused
              </text>
            </g>
          )}

          {step === 'thru' && (
            <g>
              {/* Coax jumper loop curving smoothly from CH0 to CH1 */}
              <path
                d={`M ${IMG_X - 20} ${CH0_Y} H 166 Q 140 ${CH0_Y} 140 ${CH0_Y + 26} V ${CH1_Y - 26} Q 140 ${CH1_Y} 166 ${CH1_Y} H ${IMG_X - 20}`}
                fill="none"
                stroke="#000"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d={`M ${IMG_X - 20} ${CH0_Y} H 166 Q 140 ${CH0_Y} 140 ${CH0_Y + 26} V ${CH1_Y - 26} Q 140 ${CH1_Y} 166 ${CH1_Y} H ${IMG_X - 20}`}
                fill="none"
                stroke="#F7CB46"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              {/* Brass hex plugs mating onto CH0 and CH1 */}
              <rect x={IMG_X - 24} y={CH0_Y - 11} width="24" height="22" rx="2.5" fill="#E8B931" stroke="#000" strokeWidth="2.2" />
              <rect x={IMG_X - 22} y={CH0_Y - 8.5} width="20" height="4.5" rx="0.8" fill="#FFE68A" opacity="0.85" />
              <rect x={IMG_X - 24} y={CH1_Y - 11} width="24" height="22" rx="2.5" fill="#E8B931" stroke="#000" strokeWidth="2.2" />
              <rect x={IMG_X - 22} y={CH1_Y - 8.5} width="20" height="4.5" rx="0.8" fill="#FFE68A" opacity="0.85" />

              {/* Callout badge */}
              <rect x="14" y="88" width="108" height="50" rx="7" fill="#000" transform="translate(3,3)" />
              <rect x="14" y="88" width="108" height="50" rx="7" fill="#FFDC8B" stroke="#000" strokeWidth="2.4" />
              <text x="68" y="109" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="13" fill="#000">
                THRU CABLE
              </text>
              <text x="68" y="126" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="10" fill="#000">
                CH0 ⇄ CH1
              </text>
            </g>
          )}

          {step === 'isolation' && (
            <g>
              {/* 50Ω terminators independently on CH0 and CH1 */}
              <SmaMalePlug x={IMG_X} y={CH0_Y} bodyFill="#FE90E8" label={`${z0}Ω`} />
              <SmaMalePlug x={IMG_X} y={CH1_Y} bodyFill="#99E885" label={`${z0}Ω`} />
              {/* Isolation barrier */}
              <line
                x1="138"
                y1="113"
                x2="198"
                y2="113"
                stroke="#000"
                strokeWidth="2.4"
                strokeDasharray="6 4"
              />
              {/* Callout badge */}
              <rect x="14" y="88" width="112" height="50" rx="7" fill="#000" transform="translate(3,3)" />
              <rect x="14" y="88" width="112" height="50" rx="7" fill="#FE90E8" stroke="#000" strokeWidth="2.4" />
              <text x="70" y="109" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="12.5" fill="#000">
                ISOLATION
              </text>
              <text x="70" y="126" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="9.5" fill="#000">
                No Jumper Cable
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Crisp single-line instruction footer */}
      <div className="flex flex-col gap-0.5 text-[11px] leading-snug">
        <div className="font-bold text-black">
          {meta.title}: <span className="font-medium text-slate-800">{meta.kitPiece}</span>
        </div>
        <div className="text-[10.5px] text-slate-700">{meta.instruction}</div>
      </div>
    </div>
  );
};
