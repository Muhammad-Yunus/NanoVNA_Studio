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
          <text x="33" y="16" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="12" fontWeight="700" stroke="none" fill="#000">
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
          <text x="34" y="15.5" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8" fontWeight="700" stroke="none" fill="#000">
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
 * Interactive Neo-Brutalist wiring diagram showing exactly what physical SMA calibration
 * standard connects to NanoVNA-H CH0 (S11/TX) and CH1 (S21/RX) for each SOLT step.
 */
export const SoltWiringDiagram: React.FC<{
  step: SoltStepKey;
  z0: number;
  onSelectStep: (step: SoltStepKey) => void;
}> = ({ step, z0, onSelectStep }) => {
  const meta = SOLT_META[step];

  return (
    <div className="flex flex-1 flex-col gap-2 rounded-md border-2 border-black bg-[#F8FAFC] p-2.5 shadow-[2px_2px_0px_#000]">
      {/* Quick visual step selector so users can inspect every kit piece anytime */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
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

      {/* Physical CH0 / CH1 wiring SVG */}
      <div className="flex min-h-[120px] flex-1 items-center justify-center rounded border-2 border-black bg-white p-2">
        <svg viewBox="0 0 360 128" className="h-full max-h-[138px] w-full" role="img" aria-label={`${meta.title} calibration setup diagram`}>
          {/* NanoVNA-H left edge chassis */}
          <rect x="200" y="14" width="142" height="100" rx="10" fill="#1E293B" stroke="#000" strokeWidth="2.5" transform="translate(3,3)" />
          <rect x="200" y="14" width="142" height="100" rx="10" fill="#E2E8F0" stroke="#000" strokeWidth="2.5" />
          <rect x="234" y="26" width="94" height="68" rx="5" fill="#334155" stroke="#000" strokeWidth="2" />
          {/* Mini Smith hint inside device screen */}
          <circle cx="281" cy="60" r="22" fill="none" stroke="#94A3B8" strokeWidth="1" />
          <line x1="259" y1="60" x2="303" y2="60" stroke="#94A3B8" strokeWidth="0.9" />
          <text x="281" y="106" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="9.5" fill="#000">
            NanoVNA-H
          </text>

          {/* CH0 & CH1 brass SMA ports */}
          <rect x="186" y="31" width="14" height="18" rx="1.5" fill="#F7CB46" stroke="#000" strokeWidth="2" />
          <text x="220" y="39" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="9" fill="#000">CH0</text>
          <text x="220" y="48" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7" fill="#334155">S11</text>

          <rect x="186" y="79" width="14" height="18" rx="1.5" fill="#F7CB46" stroke="#000" strokeWidth="2" />
          <text x="220" y="87" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="9" fill="#000">CH1</text>
          <text x="220" y="96" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7" fill="#334155">S21</text>

          {/* Dynamic standard attached to CH0 / CH1 */}
          {step === 'open' && (
            <g>
              {/* Open coax cap with visible open air gap */}
              <rect x="160" y="34" width="26" height="12" rx="1.5" fill="#F7CB46" stroke="#000" strokeWidth="2" />
              <line x1="158" y1="40" x2="128" y2="40" stroke="#000" strokeWidth="2" strokeDasharray="4 4" />
              {/* Schematic open terminals */}
              <circle cx="122" cy="34" r="4" fill="#F7CB46" stroke="#000" strokeWidth="2" />
              <circle cx="122" cy="46" r="4" fill="#FFFFFF" stroke="#000" strokeWidth="2" />
              <line x1="122" y1="38" x2="122" y2="42" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="1.5 1.5" />
              <rect x="18" y="21" width="90" height="38" rx="6" fill="#F7CB46" stroke="#000" strokeWidth="2" />
              <text x="63" y="37" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="10.5" fill="#000">
                OPEN CAP
              </text>
              <text x="63" y="50" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="8.5" fill="#000">
                Air Gap (∞ Ω)
              </text>
              <text x="122" y="91" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="#64748B">
                CH1: Open (unused)
              </text>
            </g>
          )}

          {step === 'short' && (
            <g>
              {/* Brass shorting cap */}
              <rect x="150" y="30" width="36" height="20" rx="2.5" fill="#C0F7FE" stroke="#000" strokeWidth="2.2" />
              <path d="M 157 35 L 157 45" stroke="#000" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="157" y1="35" x2="180" y2="35" stroke="#000" strokeWidth="2" />
              <line x1="157" y1="45" x2="180" y2="45" stroke="#000" strokeWidth="2" />
              <line x1="148" y1="40" x2="112" y2="40" stroke="#000" strokeWidth="2" />
              <rect x="18" y="21" width="94" height="38" rx="6" fill="#C0F7FE" stroke="#000" strokeWidth="2" />
              <text x="65" y="37" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="10.5" fill="#000">
                SHORT CAP
              </text>
              <text x="65" y="50" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="8.5" fill="#000">
                Pin→GND (0 Ω)
              </text>
              <text x="122" y="91" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="#64748B">
                CH1: Open (unused)
              </text>
            </g>
          )}

          {step === 'load' && (
            <g>
              {/* 50 ohm terminator load with resistor box */}
              <rect x="148" y="30" width="38" height="20" rx="2.5" fill="#99E885" stroke="#000" strokeWidth="2.2" />
              <rect x="155" y="34" width="22" height="12" fill="#FFFFFF" stroke="#000" strokeWidth="1.6" />
              <text x="166" y="42.5" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="7.5" fill="#000">
                {z0}
              </text>
              <line x1="146" y1="40" x2="112" y2="40" stroke="#000" strokeWidth="2" />
              <rect x="18" y="21" width="94" height="38" rx="6" fill="#99E885" stroke="#000" strokeWidth="2" />
              <text x="65" y="37" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="10.5" fill="#000">
                {z0} Ω LOAD
              </text>
              <text x="65" y="50" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="8.5" fill="#000">
                Matched Term.
              </text>
              <text x="122" y="91" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="#64748B">
                CH1: Open (unused)
              </text>
            </g>
          )}

          {step === 'thru' && (
            <g>
              {/* Yellow coax jumper looping directly from CH0 to CH1 */}
              <path
                d="M 186 40 H 140 Q 124 40 124 56 V 72 Q 124 88 140 88 H 186"
                fill="none"
                stroke="#000"
                strokeWidth="9.5"
                strokeLinecap="round"
              />
              <path
                d="M 186 40 H 140 Q 124 40 124 56 V 72 Q 124 88 140 88 H 186"
                fill="none"
                stroke="#F7CB46"
                strokeWidth="4.8"
                strokeLinecap="round"
              />
              {/* SMA plug sleeves */}
              <rect x="168" y="33" width="18" height="14" rx="1.5" fill="#E8B931" stroke="#000" strokeWidth="2" />
              <rect x="168" y="81" width="18" height="14" rx="1.5" fill="#E8B931" stroke="#000" strokeWidth="2" />
              <rect x="18" y="45" width="90" height="38" rx="6" fill="#FFDC8B" stroke="#000" strokeWidth="2" />
              <text x="63" y="61" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="10.5" fill="#000">
                THRU CABLE
              </text>
              <text x="63" y="74" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="8.5" fill="#000">
                CH0 ⇄ CH1
              </text>
            </g>
          )}

          {step === 'isolation' && (
            <g>
              {/* CH0 terminator or open */}
              <rect x="150" y="31" width="36" height="18" rx="2" fill="#FE90E8" stroke="#000" strokeWidth="2" />
              <text x="168" y="43" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="7.5" fill="#000">
                {z0}Ω
              </text>
              {/* Separation dashed divider */}
              <line x1="126" y1="64" x2="196" y2="64" stroke="#000" strokeWidth="2" strokeDasharray="4 3" />
              {/* CH1 50 ohm load */}
              <rect x="150" y="79" width="36" height="18" rx="2" fill="#99E885" stroke="#000" strokeWidth="2" />
              <text x="168" y="91" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="7.5" fill="#000">
                {z0}Ω
              </text>
              <rect x="18" y="45" width="94" height="38" rx="6" fill="#FE90E8" stroke="#000" strokeWidth="2" />
              <text x="65" y="61" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="10" fill="#000">
                ISOLATION
              </text>
              <text x="65" y="74" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="8" fill="#000">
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
