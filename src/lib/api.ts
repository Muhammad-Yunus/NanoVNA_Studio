import type {
  AppSettings,
  CalibrationProfile,
  DeviceLogEntry,
  FrequencyPreset,
  SweepPointRaw,
  SweepRecord,
} from '../../shared/types.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(typeof errBody.error === 'string' ? errBody.error : `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const api = {
  getSweeps: () => requestJson<SweepRecord[]>('/api/sweeps'),
  getSweep: (id: number) => requestJson<SweepRecord>(`/api/sweeps/${id}`),
  createSweep: (payload: {
    name: string;
    startFreq: number;
    stopFreq: number;
    points: number;
    notes?: string;
    sweepPoints: SweepPointRaw[];
  }) =>
    requestJson<SweepRecord>('/api/sweeps', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSweep: (id: number, payload: { name?: string; notes?: string }) =>
    requestJson<SweepRecord>(`/api/sweeps/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSweep: (id: number) =>
    requestJson<{ deleted: boolean; id: number }>(`/api/sweeps/${id}`, {
      method: 'DELETE',
    }),

  getCalibrations: () => requestJson<CalibrationProfile[]>('/api/calibrations'),
  saveCalibration: (
    slot: number,
    payload: Partial<
      Pick<
        CalibrationProfile,
        'name' | 'z0' | 'delayPs' | 'standard' | 'openData' | 'shortData' | 'loadData' | 'thruData' | 'isolationData' | 'isActive'
      >
    >,
  ) =>
    requestJson<CalibrationProfile>(`/api/calibrations/${slot}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getPresets: () => requestJson<FrequencyPreset[]>('/api/presets'),
  createPreset: (payload: { label: string; shortLabel: string; startFreq: number; stopFreq: number; points?: number }) =>
    requestJson<FrequencyPreset>('/api/presets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePreset: (id: number) =>
    requestJson<{ deleted: boolean; id: number }>(`/api/presets/${id}`, {
      method: 'DELETE',
    }),

  getLogs: () => requestJson<DeviceLogEntry[]>('/api/logs'),
  appendLog: (direction: 'TX' | 'RX' | 'SYS' | 'ERR', message: string) =>
    requestJson<DeviceLogEntry>('/api/logs', {
      method: 'POST',
      body: JSON.stringify({ direction, message }),
    }),
  clearLogs: () =>
    requestJson<{ cleared: boolean }>('/api/logs', {
      method: 'DELETE',
    }),

  getSettings: () => requestJson<AppSettings>('/api/settings'),
  updateSettings: (payload: Partial<Omit<AppSettings, 'updatedAt'>>) =>
    requestJson<AppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
