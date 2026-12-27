export interface ComplexPoint {
  re: number;
  im: number;
}

export interface SweepPointRaw {
  freq: number; // Hz
  s11_re: number;
  s11_im: number;
  s21_re: number;
  s21_im: number;
}

export interface ComputedRfPoint {
  index: number;
  freq: number; // Hz
  s11Re: number;
  s11Im: number;
  s21Re: number;
  s21Im: number;
  magS11: number;
  logMagDb: number; // 20 * log10(|S11|)
  s21LogMagDb: number; // 20 * log10(|S21|)
  vswr: number;
  phaseDeg: number; // -180..180
  unwrappedPhaseDeg: number;
  groupDelayNs: number;
  s21PhaseDeg: number; // -180..180
  s21UnwrappedPhaseDeg: number;
  s21GroupDelayNs: number;
  zRe: number; // Resistance R (ohms)
  zIm: number; // Reactance X (ohms)
  zInfinite: boolean;
  eqLabel: string; // e.g. "2.4 nH" or "12.5 pF"
}

export interface SweepRecord {
  id: number;
  name: string;
  startFreq: number;
  stopFreq: number;
  points: number;
  notes: string;
  createdAt: string;
  sweepPoints?: SweepPointRaw[];
}

export interface CalibrationStandardPoint {
  freq: number;
  re: number;
  im: number;
}

export interface CalibrationProfile {
  id: number;
  slot: number;
  name: string;
  z0: number;
  delayPs: number;
  standard: string;
  openData: CalibrationStandardPoint[] | null;
  shortData: CalibrationStandardPoint[] | null;
  loadData: CalibrationStandardPoint[] | null;
  thruData: CalibrationStandardPoint[] | null;
  isolationData: CalibrationStandardPoint[] | null;
  isActive: boolean;
  updatedAt: string;
}

export interface DeviceCalStatus {
  slot: number;
  startFreq: number | null;
  stopFreq: number | null;
  points: number | null;
  flags: {
    load: boolean;
    open: boolean;
    short: boolean;
    thru: boolean;
    isoln: boolean;
    es: boolean;
    er: boolean;
    et: boolean;
    caled: boolean;
  };
  raw: string;
}

export interface FrequencyPreset {
  id: number;
  label: string;
  shortLabel: string;
  startFreq: number;
  stopFreq: number;
  points: number;
  isDefault: boolean;
}

export interface DeviceLogEntry {
  id: number;
  direction: 'TX' | 'RX' | 'SYS' | 'ERR';
  message: string;
  createdAt: string;
}

export interface DeviceInfo {
  connected: boolean;
  portLabel: string;
  model: string;
  firmware: string;
  rangeText: string;
  batteryPct: number | null;
  batteryMv: number | null;
  interfaceName: string;
  adcMixer: string;
  sweepMs: number | null;
  lastError: string | null;
}

export type MarkerId = 'M1' | 'M2' | 'M3' | 'M4';

export interface MarkerState {
  id: MarkerId;
  index: number;
  color: string;
  labelColor: string;
  enabled: boolean;
}

export interface TraceVisibility {
  smith: boolean;
  logMag: boolean;
  vswr: boolean;
  s21Gain: boolean;
  s21Phase: boolean;
}

export type AnalysisMode = 's11' | 's21' | 'both';

export interface AppSettings {
  z0: number;
  sweepIntervalMs: number;
  showGroupDelay: boolean;
  soltEnabled: boolean;
  startFreq: number;
  stopFreq: number;
  numPoints: number;
  avgCount: number;
  traces: TraceVisibility;
  analysisMode: AnalysisMode;
  enabledMarkers: MarkerId[];
  dbMin: number;
  dbMax: number;
  dbAutoScale: boolean;
  updatedAt: string;
}

export type AppPage = 'dashboard' | 'analysis' | 'calibration' | 'device';
