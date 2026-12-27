import type { CalibrationStandardPoint, ComplexPoint, ComputedRfPoint, SweepPointRaw } from '../../shared/types.ts';

// Exact complex arithmetic helpers
export function cAdd(a: ComplexPoint, b: ComplexPoint): ComplexPoint {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a: ComplexPoint, b: ComplexPoint): ComplexPoint {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cMul(a: ComplexPoint, b: ComplexPoint): ComplexPoint {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

export function cDiv(a: ComplexPoint, b: ComplexPoint): ComplexPoint {
  const denom = b.re * b.re + b.im * b.im;
  if (denom < 1e-18) return { re: 0, im: 0 };
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
}

export function cAbs(a: ComplexPoint): number {
  return Math.hypot(a.re, a.im);
}

export function formatFreq(hz: number, decimals = 2): string {
  if (!Number.isFinite(hz)) return '—';
  if (hz >= 1_000_000_000) return `${(hz / 1_000_000_000).toFixed(decimals)} GHz`;
  if (hz >= 1_000_000) return `${(hz / 1_000_000).toFixed(decimals)} MHz`;
  if (hz >= 1_000) return `${(hz / 1_000).toFixed(decimals)} kHz`;
  return `${hz.toFixed(0)} Hz`;
}

export function parseFreqInput(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/,/g, '');
  const match = cleaned.match(/^([+-]?\d*\.?\d+)\s*(hz|khz|k|mhz|m|ghz|g)?$/);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const unit = match[2] ?? 'hz';
  if (unit === 'ghz' || unit === 'g') return val * 1_000_000_000;
  if (unit === 'mhz' || unit === 'm') return val * 1_000_000;
  if (unit === 'khz' || unit === 'k') return val * 1_000;
  return val;
}

export function formatImpedance(zRe: number, zIm: number, zInfinite = false): string {
  if (zInfinite || !Number.isFinite(zRe) || !Number.isFinite(zIm)) return '∞ Ω';
  const sign = zIm >= 0 ? '+' : '-';
  return `${zRe.toFixed(1)} ${sign} j${Math.abs(zIm).toFixed(1)} Ω`;
}

export function formatEquivalentLC(freqHz: number, reactanceOhms: number, zInfinite = false): string {
  if (zInfinite || !Number.isFinite(freqHz) || freqHz <= 0 || !Number.isFinite(reactanceOhms)) return '—';
  if (Math.abs(reactanceOhms) < 0.15) return 'Resonant';
  const omega = 2 * Math.PI * freqHz;
  if (reactanceOhms > 0) {
    const l = reactanceOhms / omega;
    if (l >= 1e-3) return `${(l * 1e3).toFixed(2)} mH`;
    if (l >= 1e-6) return `${(l * 1e6).toFixed(2)} µH`;
    return `${(l * 1e9).toFixed(2)} nH`;
  }
  const c = -1 / (omega * reactanceOhms);
  if (c >= 1e-6) return `${(c * 1e6).toFixed(2)} µF`;
  if (c >= 1e-9) return `${(c * 1e9).toFixed(2)} nF`;
  return `${(c * 1e12).toFixed(2)} pF`;
}

/**
 * Exact VNA RF calculations from complex reflection coefficient Γ = S11:
 *   |Γ|        = sqrt(Re² + Im²)
 *   LogMag(dB) = 20 · log10(|Γ|)
 *   VSWR       = (1 + |Γ|) / (1 - |Γ|)
 *   Z          = Z0 · (1 + Γ) / (1 - Γ)
 *   Phase(deg) = atan2(Im, Re) · (180 / π)
 */
export function computeRfPoint(raw: SweepPointRaw, index: number, z0 = 50): ComputedRfPoint {
  const gamma: ComplexPoint = { re: raw.s11_re, im: raw.s11_im };
  const s21: ComplexPoint = { re: raw.s21_re, im: raw.s21_im };

  const magS11 = cAbs(gamma);
  const logMagDb = 20 * Math.log10(Math.max(magS11, 1e-6));
  const magS21 = cAbs(s21);
  const s21LogMagDb = 20 * Math.log10(Math.max(magS21, 1e-6));

  const vswr = magS11 >= 0.999 ? 999 : (1 + magS11) / (1 - magS11);
  const phaseDeg = (Math.atan2(gamma.im, gamma.re) * 180) / Math.PI;
  const s21PhaseDeg = (Math.atan2(s21.im, s21.re) * 180) / Math.PI;

  const oneMinus: ComplexPoint = { re: 1 - gamma.re, im: -gamma.im };
  const denomMag = cAbs(oneMinus);
  const zInfinite = denomMag < 1e-4;

  let zRe = Infinity;
  let zIm = Infinity;
  if (!zInfinite) {
    const zNorm = cDiv({ re: 1 + gamma.re, im: gamma.im }, oneMinus);
    zRe = zNorm.re * z0;
    zIm = zNorm.im * z0;
  }

  return {
    index,
    freq: raw.freq,
    s11Re: raw.s11_re,
    s11Im: raw.s11_im,
    s21Re: raw.s21_re,
    s21Im: raw.s21_im,
    magS11,
    logMagDb,
    s21LogMagDb,
    vswr,
    phaseDeg,
    unwrappedPhaseDeg: phaseDeg,
    groupDelayNs: 0,
    s21PhaseDeg,
    s21UnwrappedPhaseDeg: s21PhaseDeg,
    s21GroupDelayNs: 0,
    zRe,
    zIm,
    zInfinite,
    eqLabel: formatEquivalentLC(raw.freq, zIm, zInfinite),
  };
}

export function computeSweepAnalysis(points: SweepPointRaw[], z0 = 50): ComputedRfPoint[] {
  if (points.length === 0) return [];
  const computed = points.map((p, idx) => computeRfPoint(p, idx, z0));

  // Unwrap S11 & S21 phase continuously for accurate finite-difference group delay
  let offset = 0;
  let s21Offset = 0;
  computed[0].unwrappedPhaseDeg = computed[0].phaseDeg;
  computed[0].s21UnwrappedPhaseDeg = computed[0].s21PhaseDeg;
  for (let i = 1; i < computed.length; i++) {
    const diff = computed[i].phaseDeg - computed[i - 1].phaseDeg;
    if (diff > 180) offset -= 360;
    if (diff < -180) offset += 360;
    computed[i].unwrappedPhaseDeg = computed[i].phaseDeg + offset;

    const s21Diff = computed[i].s21PhaseDeg - computed[i - 1].s21PhaseDeg;
    if (s21Diff > 180) s21Offset -= 360;
    if (s21Diff < -180) s21Offset += 360;
    computed[i].s21UnwrappedPhaseDeg = computed[i].s21PhaseDeg + s21Offset;
  }

  // Group delay: τg = -dφ/dω = -(Δφ_deg / (360 · Δf)) in seconds -> * 1e9 for ns
  for (let i = 0; i < computed.length; i++) {
    const a = computed[Math.max(0, i - 1)];
    const b = computed[Math.min(computed.length - 1, i + 1)];
    const df = b.freq - a.freq;
    if (df <= 0) {
      computed[i].groupDelayNs = 0;
      computed[i].s21GroupDelayNs = 0;
      continue;
    }
    const dPhiDeg = b.unwrappedPhaseDeg - a.unwrappedPhaseDeg;
    computed[i].groupDelayNs = -(dPhiDeg / (360 * df)) * 1e9;
    const dS21PhiDeg = b.s21UnwrappedPhaseDeg - a.s21UnwrappedPhaseDeg;
    computed[i].s21GroupDelayNs = -(dS21PhiDeg / (360 * df)) * 1e9;
  }

  return computed;
}

export function findMinReturnLossIndex(pts: ComputedRfPoint[]): number {
  if (pts.length === 0) return 0;
  let bestIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].logMagDb < pts[bestIdx].logMagDb) bestIdx = i;
  }
  return bestIdx;
}

export function findPeakReturnLossIndex(pts: ComputedRfPoint[]): number {
  if (pts.length === 0) return 0;
  let bestIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].logMagDb > pts[bestIdx].logMagDb) bestIdx = i;
  }
  return bestIdx;
}

export function findPeakS21Index(pts: ComputedRfPoint[]): number {
  if (pts.length === 0) return 0;
  let bestIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].s21LogMagDb > pts[bestIdx].s21LogMagDb) bestIdx = i;
  }
  return bestIdx;
}

export function findMinS21Index(pts: ComputedRfPoint[]): number {
  if (pts.length === 0) return 0;
  let bestIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].s21LogMagDb < pts[bestIdx].s21LogMagDb) bestIdx = i;
  }
  return bestIdx;
}

export interface BandwidthResult {
  centerFreq: number;
  lowFreq: number;
  highFreq: number;
  bwHz: number;
  qFactor: number;
  minDb: number;
  thresholdDb: number;
  kind?: 's11' | 's21';
}

export function calculateBandwidth3dB(pts: ComputedRfPoint[], anchorIndex?: number): BandwidthResult | null {
  if (pts.length < 3) return null;
  const centerIdx =
    anchorIndex !== undefined && anchorIndex >= 0 && anchorIndex < pts.length
      ? anchorIndex
      : findMinReturnLossIndex(pts);
  const minDb = pts[centerIdx].logMagDb;
  const thresholdDb = Math.min(-3, minDb + 3);

  let leftIdx = centerIdx;
  while (leftIdx > 0 && pts[leftIdx].logMagDb <= thresholdDb) {
    leftIdx--;
  }
  let rightIdx = centerIdx;
  while (rightIdx < pts.length - 1 && pts[rightIdx].logMagDb <= thresholdDb) {
    rightIdx++;
  }

  const lowFreq = pts[leftIdx].freq;
  const highFreq = pts[rightIdx].freq;
  const bwHz = Math.max(1, highFreq - lowFreq);
  const centerFreq = pts[centerIdx].freq;

  return {
    centerFreq,
    lowFreq,
    highFreq,
    bwHz,
    qFactor: centerFreq / bwHz,
    minDb,
    thresholdDb,
    kind: 's11',
  };
}

/**
 * Filter passband -3 dB bandwidth measured downward from S21 peak transmission gain.
 */
export function calculateS21Bandwidth3dB(pts: ComputedRfPoint[], anchorIndex?: number): BandwidthResult | null {
  if (pts.length < 3) return null;
  const centerIdx =
    anchorIndex !== undefined && anchorIndex >= 0 && anchorIndex < pts.length
      ? anchorIndex
      : findPeakS21Index(pts);
  const peakDb = pts[centerIdx].s21LogMagDb;
  const thresholdDb = peakDb - 3;

  let leftIdx = centerIdx;
  while (leftIdx > 0 && pts[leftIdx].s21LogMagDb >= thresholdDb) {
    leftIdx--;
  }
  let rightIdx = centerIdx;
  while (rightIdx < pts.length - 1 && pts[rightIdx].s21LogMagDb >= thresholdDb) {
    rightIdx++;
  }

  const lowFreq = pts[leftIdx].freq;
  const highFreq = pts[rightIdx].freq;
  const bwHz = Math.max(1, highFreq - lowFreq);
  const centerFreq = pts[centerIdx].freq;

  return {
    centerFreq,
    lowFreq,
    highFreq,
    bwHz,
    qFactor: centerFreq / bwHz,
    minDb: peakDb,
    thresholdDb,
    kind: 's21',
  };
}

function interpolateCalPoint(cal: CalibrationStandardPoint[], freq: number): ComplexPoint {
  if (cal.length === 0) return { re: 0, im: 0 };
  if (freq <= cal[0].freq) return { re: cal[0].re, im: cal[0].im };
  if (freq >= cal[cal.length - 1].freq) {
    const last = cal[cal.length - 1];
    return { re: last.re, im: last.im };
  }
  let lo = 0;
  let hi = cal.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cal[mid].freq <= freq) lo = mid;
    else hi = mid;
  }
  const a = cal[lo];
  const b = cal[hi];
  const t = (freq - a.freq) / Math.max(1e-9, b.freq - a.freq);
  return {
    re: a.re + (b.re - a.re) * t,
    im: a.im + (b.im - a.im) * t,
  };
}

/**
 * 1-Port SOLT 3-term error correction (plus optional 2-port THRU/ISOLATION response correction).
 * Ideal standards: Γ_open = +1, Γ_short = -1, Γ_load = 0.
 *   e00 = Γ_mL
 *   e11 = (Γ_mO + Γ_mS - 2·e00) / (Γ_mO - Γ_mS)
 *   T   = (Γ_mO - e00) · (1 - e11)
 *   Γ_a = (Γ_m - e00) / (e11 · (Γ_m - e00) + T)
 */
export function applySoltCorrection(
  raw: SweepPointRaw[],
  openData: CalibrationStandardPoint[] | null,
  shortData: CalibrationStandardPoint[] | null,
  loadData: CalibrationStandardPoint[] | null,
  thruData: CalibrationStandardPoint[] | null = null,
  isolationData: CalibrationStandardPoint[] | null = null,
  delayPs = 0,
): SweepPointRaw[] {
  const hasOnePort = Boolean(openData?.length && shortData?.length && loadData?.length);
  const hasThru = Boolean(thruData?.length);

  const corrected = raw.map((pt) => {
    let s11Re = pt.s11_re;
    let s11Im = pt.s11_im;
    let s21Re = pt.s21_re;
    let s21Im = pt.s21_im;

    if (hasOnePort && openData && shortData && loadData) {
      const gO = interpolateCalPoint(openData, pt.freq);
      const gS = interpolateCalPoint(shortData, pt.freq);
      const gL = interpolateCalPoint(loadData, pt.freq);
      const e00 = gL;
      const num = cSub(cAdd(gO, gS), { re: 2 * e00.re, im: 2 * e00.im });
      const den = cSub(gO, gS);
      if (cAbs(den) > 1e-6) {
        const e11 = cDiv(num, den);
        const tracking = cMul(cSub(gO, e00), { re: 1 - e11.re, im: -e11.im });
        const diff = cSub({ re: pt.s11_re, im: pt.s11_im }, e00);
        const denom = cAdd(cMul(e11, diff), tracking);
        if (cAbs(denom) > 1e-6) {
          const actual = cDiv(diff, denom);
          s11Re = actual.re;
          s11Im = actual.im;
        }
      }
    }

    if (hasThru && thruData) {
      const s21Thru = interpolateCalPoint(thruData, pt.freq);
      const s21Iso = isolationData?.length ? interpolateCalPoint(isolationData, pt.freq) : { re: 0, im: 0 };
      const thruDen = cSub(s21Thru, s21Iso);
      if (cAbs(thruDen) > 1e-6) {
        const s21Corr = cDiv(cSub({ re: pt.s21_re, im: pt.s21_im }, s21Iso), thruDen);
        s21Re = s21Corr.re;
        s21Im = s21Corr.im;
      }
    }

    return { freq: pt.freq, s11_re: s11Re, s11_im: s11Im, s21_re: s21Re, s21_im: s21Im };
  });

  return applyElectricalDelay(corrected, delayPs);
}

/**
 * Removes round-trip electrical delay τd (picoseconds) from reflection coefficient S11:
 *   Γ_corr = Γ · exp(+j · 2πf · 2τd)
 */
export function applyElectricalDelay(points: SweepPointRaw[], delayPs: number): SweepPointRaw[] {
  if (!delayPs) return points;
  const delaySec = delayPs * 1e-12;
  return points.map((pt) => {
    const theta = 2 * Math.PI * pt.freq * delaySec * 2;
    const rot: ComplexPoint = { re: Math.cos(theta), im: Math.sin(theta) };
    const s11 = cMul({ re: pt.s11_re, im: pt.s11_im }, rot);
    return { ...pt, s11_re: s11.re, s11_im: s11.im };
  });
}
