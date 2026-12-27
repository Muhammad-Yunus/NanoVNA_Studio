import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnalysisMode,
  AppPage,
  AppSettings,
  CalibrationProfile,
  DeviceCalStatus,
  DeviceInfo,
  DeviceLogEntry,
  FrequencyPreset,
  MarkerId,
  MarkerState,
  SweepPointRaw,
  SweepRecord,
  TraceVisibility,
} from '../shared/types.ts';
import { api } from './lib/api.ts';
import { applySoltCorrection, computeSweepAnalysis } from './lib/rfMath.ts';
import { batteryMvToPercent, sharedSerialClient } from './lib/nanoVnaSerial.ts';
import { TopNav } from './components/TopNav.tsx';
import { HistoryModal } from './components/HistoryModal.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { SaveSnapshotModal } from './components/SaveSnapshotModal.tsx';
import { DashboardView } from './pages/DashboardView.tsx';
import { AnalysisView } from './pages/AnalysisView.tsx';
import { CalibrationView } from './pages/CalibrationView.tsx';
import { DeviceManagerView } from './pages/DeviceManagerView.tsx';

const INITIAL_MARKERS: MarkerState[] = [
  { id: 'M1', index: 0, color: '#C0F7FE', labelColor: '#000000', enabled: true },
  { id: 'M2', index: 0, color: '#FE90E8', labelColor: '#000000', enabled: true },
  { id: 'M3', index: 0, color: '#F7CB46', labelColor: '#000000', enabled: true },
  { id: 'M4', index: 0, color: '#99E885', labelColor: '#000000', enabled: false },
];

const DISCONNECTED_DEVICE: DeviceInfo = {
  connected: false,
  portLabel: '—',
  model: '—',
  firmware: '—',
  rangeText: '—',
  batteryPct: null,
  batteryMv: null,
  interfaceName: 'Disconnected',
  adcMixer: 'Si5351A + SA612A',
  sweepMs: null,
  lastError: null,
};

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [startFreq, setStartFreq] = useState(50_000);
  const [stopFreq, setStopFreq] = useState(900_000_000);
  const [numPoints, setNumPoints] = useState(101);
  const [avgCount, setAvgCount] = useState(1);
  const [isRunning, setIsRunning] = useState(false);
  const [isSingleSweeping, setIsSingleSweeping] = useState(false);
  const [z0, setZ0] = useState(50);
  const [sweepIntervalMs, setSweepIntervalMs] = useState(1000);
  const [showGroupDelay, setShowGroupDelay] = useState(true);
  // Default false: use NanoVNA-H onboard calibration (scan outmask 7) to avoid double-calibration.
  // Enable only when running host-side SOLT correction on raw data (scan outmask 15).
  const [soltEnabled, setSoltEnabled] = useState(false);
  const [traces, setTraces] = useState<TraceVisibility>({
    smith: true,
    logMag: true,
    vswr: true,
    s21Gain: false,
    s21Phase: false,
  });
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('s11');
  const [dbMin, setDbMin] = useState(-40);
  const [dbMax, setDbMax] = useState(5);
  const [dbAutoScale, setDbAutoScale] = useState(false);

  const [rawSweep, setRawSweep] = useState<SweepPointRaw[]>([]);
  const [memoryRaw, setMemoryRaw] = useState<SweepPointRaw[] | null>(null);
  const [showMemory, setShowMemory] = useState(false);

  const [markers, setMarkers] = useState<MarkerState[]>(INITIAL_MARKERS);
  const [activeMarkerId, setActiveMarkerId] = useState<MarkerId>('M1');

  const [sweeps, setSweeps] = useState<SweepRecord[]>([]);
  const [calibrations, setCalibrations] = useState<CalibrationProfile[]>([]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [presets, setPresets] = useState<FrequencyPreset[]>([]);
  const [logs, setLogs] = useState<DeviceLogEntry[]>([]);
  const [device, setDevice] = useState<DeviceInfo>(DISCONNECTED_DEVICE);
  const [deviceCalStatus, setDeviceCalStatus] = useState<DeviceCalStatus | null>(null);
  const [recallingSlot, setRecallingSlot] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSaveSnapshot, setShowSaveSnapshot] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'lime' | 'yellow' | 'pink' | 'cyan' } | null>(null);
  const [loadedSweepLabel, setLoadedSweepLabel] = useState('nanovna-sweep');

  const avgBufferRef = useRef<SweepPointRaw[] | null>(null);
  const serialBusyRef = useRef(false);

  const notify = useCallback((text: string, tone: 'lime' | 'yellow' | 'pink' | 'cyan' = 'lime') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const appendLog = useCallback(async (direction: 'TX' | 'RX' | 'SYS' | 'ERR', message: string) => {
    const clean = message.trim().slice(0, 480);
    if (!clean) return;
    try {
      const entry = await api.appendLog(direction, clean);
      setLogs((prev) => [...prev.slice(-149), entry]);
    } catch (err) {
      console.error('[NanoVNA Studio Log API]', direction, clean, err);
      setLogs((prev) => [
        ...prev.slice(-149),
        { id: Date.now() + Math.random(), direction, message: clean, createdAt: new Date().toISOString() },
      ]);
    }
  }, []);

  // Wire Web Serial structured logging & physical disconnect handler
  useEffect(() => {
    sharedSerialClient.setListeners(
      (dir, msg) => {
        void appendLog(dir, msg);
      },
      (reason) => {
        setIsRunning(false);
        setDeviceCalStatus(null);
        setDevice({ ...DISCONNECTED_DEVICE, lastError: reason });
        notify(reason, 'pink');
      },
    );
    return () => {
      sharedSerialClient.setListeners(null, null);
    };
  }, [appendLog, notify]);

  const persistSettings = useCallback(
    (patch: Partial<Omit<AppSettings, 'updatedAt'>>) => {
      void api.updateSettings(patch).catch((err) => {
        console.error('[NanoVNA Studio Settings API]', err);
        notify('Failed saving settings to SQLite.', 'pink');
      });
    },
    [notify],
  );

  const loadBackendData = useCallback(async () => {
    try {
      const [sweepList, calList, presetList, logList, savedSettings] = await Promise.all([
        api.getSweeps(),
        api.getCalibrations(),
        api.getPresets(),
        api.getLogs(),
        api.getSettings(),
      ]);
      setSweeps(sweepList);
      setCalibrations(calList);
      const activeCal = calList.find((c) => c.isActive) ?? calList[0];
      if (activeCal) {
        setActiveSlot(activeCal.slot);
      }
      setZ0(savedSettings.z0);
      setSweepIntervalMs(savedSettings.sweepIntervalMs);
      setShowGroupDelay(savedSettings.showGroupDelay);
      setSoltEnabled(savedSettings.soltEnabled);
      setStartFreq(savedSettings.startFreq);
      setStopFreq(savedSettings.stopFreq);
      setNumPoints(savedSettings.numPoints);
      setAvgCount(savedSettings.avgCount);
      setTraces({
        smith: savedSettings.traces.smith,
        logMag: savedSettings.traces.logMag,
        vswr: savedSettings.traces.vswr,
        s21Gain: savedSettings.traces.s21Gain,
        s21Phase: Boolean(savedSettings.traces.s21Phase),
      });
      setAnalysisMode(savedSettings.analysisMode ?? 's11');
      if (typeof savedSettings.dbMin === 'number') setDbMin(savedSettings.dbMin);
      if (typeof savedSettings.dbMax === 'number') setDbMax(savedSettings.dbMax);
      if (typeof savedSettings.dbAutoScale === 'boolean') setDbAutoScale(savedSettings.dbAutoScale);
      if (Array.isArray(savedSettings.enabledMarkers)) {
        const enabledSet = new Set<MarkerId>(savedSettings.enabledMarkers);
        setMarkers((prev) => prev.map((m) => ({ ...m, enabled: enabledSet.has(m.id) })));
        setActiveMarkerId((prevActive) =>
          enabledSet.has(prevActive) ? prevActive : (savedSettings.enabledMarkers[0] ?? 'M1'),
        );
      }
      setPresets(presetList);
      setLogs(logList);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backend API unreachable';
      notify(`SQLite backend error: ${msg}`, 'pink');
    }
  }, [notify]);

  useEffect(() => {
    void loadBackendData();
  }, [loadBackendData]);

  const distributeMarkers = useCallback((len: number) => {
    if (len < 2) return;
    const defaultPositions: Record<MarkerId, number> = {
      M1: Math.round((len - 1) * 0.5),
      M2: Math.round((len - 1) * 0.25),
      M3: Math.round((len - 1) * 0.75),
      M4: Math.round((len - 1) * 0.65),
    };
    setMarkers((prev) => prev.map((m) => ({ ...m, index: defaultPositions[m.id] })));
  }, []);

  const activeCal = useMemo(
    () => calibrations.find((c) => c.slot === activeSlot) ?? null,
    [calibrations, activeSlot],
  );

  const hasActiveHostSolt = Boolean(
    soltEnabled && activeCal?.openData?.length && activeCal?.shortData?.length && activeCal?.loadData?.length,
  );

  const performSweep = useCallback(async () => {
    if (!sharedSerialClient.isConnected || serialBusyRef.current) return;
    serialBusyRef.current = true;
    const t0 = performance.now();

    try {
      const nextRaw = await sharedSerialClient.fetchSweepData(startFreq, stopFreq, numPoints, {
        rawUncalibrated: hasActiveHostSolt,
      });
      if (avgCount > 1 && avgBufferRef.current && avgBufferRef.current.length === nextRaw.length) {
        const alpha = 1 / avgCount;
        const blended = nextRaw.map((p, i) => {
          const prev = avgBufferRef.current![i];
          return {
            freq: p.freq,
            s11_re: prev.s11_re + (p.s11_re - prev.s11_re) * alpha,
            s11_im: prev.s11_im + (p.s11_im - prev.s11_im) * alpha,
            s21_re: prev.s21_re + (p.s21_re - prev.s21_re) * alpha,
            s21_im: prev.s21_im + (p.s21_im - prev.s21_im) * alpha,
          };
        });
        avgBufferRef.current = blended;
        setRawSweep((prev) => {
          if (prev.length === 0) distributeMarkers(blended.length);
          return blended;
        });
      } else {
        avgBufferRef.current = nextRaw;
        setRawSweep((prev) => {
          if (prev.length === 0) distributeMarkers(nextRaw.length);
          return nextRaw;
        });
      }

      const elapsed = Math.round(performance.now() - t0);
      setDevice((prev) => ({ ...prev, sweepMs: elapsed, lastError: null }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'USB sweep read error';
      setIsRunning(false);
      setDevice((prev) => ({ ...prev, lastError: msg }));
      notify(msg, 'pink');
    } finally {
      serialBusyRef.current = false;
    }
  }, [startFreq, stopFreq, numPoints, avgCount, hasActiveHostSolt, distributeMarkers, notify]);

  // Continuous polling strictly when USB hardware is connected & running
  useEffect(() => {
    if (!isRunning || !device.connected) return;
    const id = setInterval(() => {
      void performSweep();
    }, sweepIntervalMs);
    return () => clearInterval(id);
  }, [isRunning, device.connected, sweepIntervalMs, performSweep]);

  const computedPoints = useMemo(() => {
    if (rawSweep.length === 0) return [];
    const corrected =
      hasActiveHostSolt && activeCal
        ? applySoltCorrection(
            rawSweep,
            activeCal.openData,
            activeCal.shortData,
            activeCal.loadData,
            activeCal.thruData,
            activeCal.isolationData,
            activeCal.delayPs,
          )
        : rawSweep;
    return computeSweepAnalysis(corrected, z0);
  }, [rawSweep, hasActiveHostSolt, activeCal, z0]);

  const computedMemory = useMemo(
    () => (memoryRaw ? computeSweepAnalysis(memoryRaw, z0) : null),
    [memoryRaw, z0],
  );

  const handleChangeSweepConfig = (cfg: {
    startFreq?: number;
    stopFreq?: number;
    numPoints?: number;
    avgCount?: number;
  }) => {
    const nextStart = cfg.startFreq ?? startFreq;
    const nextStop = cfg.stopFreq ?? stopFreq;
    const nextPts = cfg.numPoints ?? numPoints;
    const nextAvg = cfg.avgCount ?? avgCount;
    setStartFreq(nextStart);
    setStopFreq(nextStop);
    setNumPoints(nextPts);
    setAvgCount(nextAvg);
    avgBufferRef.current = null;
    persistSettings({ startFreq: nextStart, stopFreq: nextStop, numPoints: nextPts, avgCount: nextAvg });

    if (sharedSerialClient.isConnected) {
      void sharedSerialClient
        .configureSweep(nextStart, nextStop, nextPts)
        .then(() => performSweep())
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Failed to configure sweep';
          setDevice((prev) => ({ ...prev, lastError: msg }));
          notify(msg, 'pink');
        });
    }
  };

  const handleChangeDbScale = (next: { dbMin?: number; dbMax?: number; dbAutoScale?: boolean }) => {
    const nextMin = next.dbMin ?? dbMin;
    const nextMax = next.dbMax ?? dbMax;
    const nextAuto = next.dbAutoScale ?? dbAutoScale;
    if (nextMax <= nextMin) {
      notify('Max dB must be greater than Min dB.', 'yellow');
      return;
    }
    setDbMin(nextMin);
    setDbMax(nextMax);
    setDbAutoScale(nextAuto);
    persistSettings({ dbMin: nextMin, dbMax: nextMax, dbAutoScale: nextAuto });
  };

  const handleApplyPreset = (preset: FrequencyPreset) => {
    setLoadedSweepLabel(preset.label);
    handleChangeSweepConfig({ startFreq: preset.startFreq, stopFreq: preset.stopFreq, numPoints: preset.points });
    notify(`Sweep range set: ${preset.label}`, 'cyan');
  };

  const handleConnectToggle = async () => {
    if (sharedSerialClient.isConnected) {
      setIsRunning(false);
      await sharedSerialClient.disconnect();
      setDevice(DISCONNECTED_DEVICE);
      setDeviceCalStatus(null);
      notify('Disconnected from NanoVNA-H.', 'yellow');
      return;
    }

    const result = await sharedSerialClient.connect();
    if (!result.ok) {
      setDevice((prev) => ({ ...prev, lastError: result.error ?? 'Connection failed' }));
      notify(result.error ?? 'Could not connect NanoVNA-H USB.', 'pink');
      return;
    }

    const batteryMv = await sharedSerialClient.readBatteryMv().catch(() => null);
    setDevice({
      connected: true,
      portLabel: result.portLabel,
      model: result.info?.model ?? 'NanoVNA-H',
      firmware: result.info?.firmware ?? 'Unknown',
      rangeText: result.info?.rangeText ?? '50 kHz - 900 MHz',
      batteryMv,
      batteryPct: batteryMvToPercent(batteryMv),
      interfaceName: `USB CDC-ACM (${result.portLabel})`,
      adcMixer: 'Si5351A + SA612A',
      sweepMs: null,
      lastError: null,
    });

    notify(`Connected to ${result.info?.model ?? 'NanoVNA-H'}`, 'lime');
    setIsRunning(true);
    try {
      // Read real active slot state & range stored on NanoVNA-H first
      const calStatus = await sharedSerialClient.readDeviceCalStatus(activeSlot).catch(() => null);
      if (calStatus) {
        setDeviceCalStatus(calStatus);
        if (calStatus.startFreq && calStatus.stopFreq) {
          setStartFreq(calStatus.startFreq);
          setStopFreq(calStatus.stopFreq);
          if (calStatus.points) setNumPoints(calStatus.points);
          persistSettings({
            startFreq: calStatus.startFreq,
            stopFreq: calStatus.stopFreq,
            ...(calStatus.points ? { numPoints: calStatus.points } : {}),
          });
        }
      } else {
        await sharedSerialClient.configureSweep(startFreq, stopFreq, numPoints);
      }
      await performSweep();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Initial sweep read failed';
      setDevice((prev) => ({ ...prev, lastError: msg }));
      notify(msg, 'pink');
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      await loadBackendData();
      if (sharedSerialClient.isConnected) {
        const mv = await sharedSerialClient.readBatteryMv().catch(() => null);
        if (mv !== null) {
          setDevice((prev) => ({ ...prev, batteryMv: mv, batteryPct: batteryMvToPercent(mv) }));
        }
        await performSweep();
      }
      notify('Synced.', 'lime');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveSnapshot = async (name: string, notes: string) => {
    if (rawSweep.length === 0) return;
    const saved = await api.createSweep({
      name,
      startFreq: rawSweep[0].freq,
      stopFreq: rawSweep[rawSweep.length - 1].freq,
      points: rawSweep.length,
      notes,
      sweepPoints: rawSweep,
    });
    setSweeps((prev) => [saved, ...prev]);
    setLoadedSweepLabel(name);
    await appendLog('SYS', `Saved sweep "${name}" (${rawSweep.length} pts) to SQLite`);
    notify(`Saved "${name}".`, 'lime');
  };

  const handleLoadSweep = async (id: number) => {
    const detail = await api.getSweep(id);
    if (!detail.sweepPoints?.length) return;
    setIsRunning(false);
    avgBufferRef.current = null;
    setStartFreq(detail.startFreq);
    setStopFreq(detail.stopFreq);
    setNumPoints(detail.sweepPoints.length);
    setRawSweep(detail.sweepPoints);
    setLoadedSweepLabel(detail.name);
    distributeMarkers(detail.sweepPoints.length);
    notify(`Loaded "${detail.name}"`, 'cyan');
  };

  const handleLoadAsMemory = async (id: number) => {
    const detail = await api.getSweep(id);
    if (!detail.sweepPoints?.length) return;
    setMemoryRaw(detail.sweepPoints);
    setShowMemory(true);
    notify(`Loaded "${detail.name}" to MEM_0.`, 'cyan');
  };

  const handleRenameSweep = async (id: number, name: string) => {
    const updated = await api.updateSweep(id, { name });
    setSweeps((prev) => prev.map((s) => (s.id === id ? { ...s, name: updated.name } : s)));
    notify('Renamed snapshot.', 'lime');
  };

  const handleDeleteSweep = async (id: number) => {
    await api.deleteSweep(id);
    setSweeps((prev) => prev.filter((s) => s.id !== id));
    notify('Deleted snapshot.', 'yellow');
  };

  const handleSelectSlot = async (slot: number) => {
    setActiveSlot(slot);
    try {
      const updated = await api.saveCalibration(slot, { isActive: true });
      setCalibrations((prev) => prev.map((c) => (c.slot === slot ? updated : { ...c, isActive: false })));
      setZ0(updated.z0);
      persistSettings({ z0: updated.z0 });

      if (sharedSerialClient.isConnected) {
        const wasRunning = isRunning;
        setIsRunning(false);
        setRecallingSlot(true);
        try {
          const calStatus = await sharedSerialClient.recallSlotAndRead(slot);
          setDeviceCalStatus(calStatus);
          if (calStatus.startFreq && calStatus.stopFreq) {
            setStartFreq(calStatus.startFreq);
            setStopFreq(calStatus.stopFreq);
            if (calStatus.points) setNumPoints(calStatus.points);
            avgBufferRef.current = null;
            persistSettings({
              startFreq: calStatus.startFreq,
              stopFreq: calStatus.stopFreq,
              ...(calStatus.points ? { numPoints: calStatus.points } : {}),
            });
          }
          await appendLog(
            'SYS',
            `Recalled SLOT ${slot}: ${calStatus.flags.caled ? "CAL'ED" : "NOT CAL'ED"}${
              calStatus.raw ? ` [${calStatus.raw}]` : ''
            }`,
          );
          notify(
            calStatus.flags.caled
              ? `SLOT ${slot} loaded (${calStatus.points ?? numPoints} pts, CAL'ED).`
              : `SLOT ${slot} loaded (not calibrated on device).`,
            calStatus.flags.caled ? 'lime' : 'yellow',
          );
          // Immediately refresh plot with recalled slot's real sweep
          void performSweep();
        } finally {
          setRecallingSlot(false);
          if (wasRunning && sharedSerialClient.isConnected) setIsRunning(true);
        }
      } else {
        setDeviceCalStatus(null);
        notify(`Active calibration: SLOT ${slot}`, 'cyan');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to switch slot', 'pink');
    }
  };

  const handleMeasureStandard = async (step: 'open' | 'short' | 'load' | 'thru' | 'isolation') => {
    if (!sharedSerialClient.isConnected) {
      notify('Connect NanoVNA-H over USB before capturing standards.', 'yellow');
      return;
    }

    const wasRunning = isRunning;
    setIsRunning(false);
    try {
      // DiSlord/NanoVNA-D uses `cal isoln` (not `cal isolation`)
      const fwStep = step === 'isolation' ? 'isoln' : step;
      await sharedSerialClient.configureSweep(startFreq, stopFreq, numPoints);
      await sharedSerialClient.setDevicePaused(false).catch(() => undefined);
      // Record standard inside NanoVNA-H onboard RAM calibration state on the full-band sweep grid
      await sharedSerialClient.sendCommand(`cal ${fwStep}`, 6000);
      // Capture raw uncalibrated sweep via scan outmask 15 for clean host SOLT dataset
      const pts = await sharedSerialClient.fetchSweepData(startFreq, stopFreq, numPoints, {
        rawUncalibrated: true,
      });
      const calStatus = await sharedSerialClient.readDeviceCalStatus(activeSlot).catch(() => null);
      if (calStatus) setDeviceCalStatus(calStatus);

      const stdData = pts.map((p) => ({
        freq: p.freq,
        re: step === 'thru' || step === 'isolation' ? p.s21_re : p.s11_re,
        im: step === 'thru' || step === 'isolation' ? p.s21_im : p.s11_im,
      }));

      const fieldMap = {
        open: 'openData',
        short: 'shortData',
        load: 'loadData',
        thru: 'thruData',
        isolation: 'isolationData',
      } as const;

      const updated = await api.saveCalibration(activeSlot, { [fieldMap[step]]: stdData });
      setCalibrations((prev) => prev.map((c) => (c.slot === activeSlot ? updated : c)));
      notify(`Captured ${step.toUpperCase()} (${stdData.length} pts).`, 'lime');
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Failed capturing ${step}`;
      notify(msg, 'pink');
    } finally {
      if (wasRunning && sharedSerialClient.isConnected) setIsRunning(true);
    }
  };

  const handleApplyCalibration = async () => {
    if (!sharedSerialClient.isConnected) {
      notify('Connect NanoVNA-H over USB first.', 'yellow');
      return;
    }
    const hasLocal = Boolean(activeCal?.openData?.length && activeCal?.shortData?.length && activeCal?.loadData?.length);
    const hasDevice = Boolean(
      deviceCalStatus &&
        deviceCalStatus.slot === activeSlot &&
        deviceCalStatus.flags.open &&
        deviceCalStatus.flags.short &&
        deviceCalStatus.flags.load,
    );
    if (!hasLocal && !hasDevice) {
      notify('Capture OPEN, SHORT, and LOAD before applying.', 'yellow');
      return;
    }
    try {
      await sharedSerialClient.sendCommand('cal done', 3000);
      await sharedSerialClient.sendCommand(`save ${activeSlot}`, 3000);
      await sharedSerialClient.setDevicePaused(false).catch(() => undefined);
      const calStatus = await sharedSerialClient.readDeviceCalStatus(activeSlot).catch(() => null);
      if (calStatus) setDeviceCalStatus(calStatus);
      const updated = await api.saveCalibration(activeSlot, { isActive: true });
      setCalibrations((prev) => prev.map((c) => (c.slot === activeSlot ? updated : { ...c, isActive: false })));
      // Use the hardware's newly computed & saved onboard calibration directly (no double-cal)
      setSoltEnabled(false);
      persistSettings({ soltEnabled: false });
      notify(`Calibration applied & saved to SLOT ${activeSlot}.`, 'lime');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed applying calibration', 'pink');
    }
  };

  const handleClearLocalSlot = async () => {
    try {
      const updated = await api.saveCalibration(activeSlot, {
        openData: null,
        shortData: null,
        loadData: null,
        thruData: null,
        isolationData: null,
      });
      setCalibrations((prev) => prev.map((c) => (c.slot === activeSlot ? updated : c)));
      setDeviceCalStatus((prev) => (prev && prev.slot === activeSlot ? null : prev));
      await appendLog('SYS', `Cleared local calibration view for SLOT ${activeSlot} in SQLite`);
      notify(`Cleared local view for SLOT ${activeSlot}.`, 'yellow');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed clearing slot view', 'pink');
    }
  };

  const handleResetDeviceCalibration = async () => {
    if (!sharedSerialClient.isConnected) {
      notify('Connect NanoVNA-H over USB first.', 'yellow');
      return;
    }
    const wasRunning = isRunning;
    setIsRunning(false);
    try {
      await sharedSerialClient.resetDeviceCalibration();
      const updated = await api.saveCalibration(activeSlot, {
        openData: null,
        shortData: null,
        loadData: null,
        thruData: null,
        isolationData: null,
      });
      setCalibrations((prev) => prev.map((c) => (c.slot === activeSlot ? updated : c)));
      const calStatus = await sharedSerialClient.readDeviceCalStatus(activeSlot).catch(() => null);
      setDeviceCalStatus(calStatus);
      setSoltEnabled(false);
      persistSettings({ soltEnabled: false });
      await appendLog('SYS', `Reset calibration on NanoVNA-H (cal reset) and cleared SLOT ${activeSlot}`);
      notify('Device calibration reset (cal reset).', 'yellow');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed resetting device calibration', 'pink');
    } finally {
      if (wasRunning && sharedSerialClient.isConnected) setIsRunning(true);
    }
  };

  const handleUpdateSlotMeta = async (slot: number, meta: { z0: number; delayPs: number; standard: string }) => {
    const updated = await api.saveCalibration(slot, meta);
    setCalibrations((prev) => prev.map((c) => (c.slot === slot ? updated : c)));
    if (slot === activeSlot) {
      setZ0(meta.z0);
      persistSettings({ z0: meta.z0 });
    }
    notify(`Updated SLOT ${slot}.`, 'cyan');
  };

  const handleImportCalFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<CalibrationProfile>;
      const updated = await api.saveCalibration(activeSlot, {
        name: parsed.name ?? `SLOT ${activeSlot}`,
        z0: typeof parsed.z0 === 'number' ? parsed.z0 : 50,
        delayPs: typeof parsed.delayPs === 'number' ? parsed.delayPs : 0,
        standard: typeof parsed.standard === 'string' ? parsed.standard : 'SMA Female',
        openData: Array.isArray(parsed.openData) ? parsed.openData : null,
        shortData: Array.isArray(parsed.shortData) ? parsed.shortData : null,
        loadData: Array.isArray(parsed.loadData) ? parsed.loadData : null,
        thruData: Array.isArray(parsed.thruData) ? parsed.thruData : null,
        isolationData: Array.isArray(parsed.isolationData) ? parsed.isolationData : null,
        isActive: true,
      });
      setCalibrations((prev) => prev.map((c) => (c.slot === activeSlot ? updated : { ...c, isActive: false })));
      await appendLog('SYS', `Imported calibration kit "${file.name}" into SLOT ${activeSlot}`);
      notify(`Imported ${file.name}.`, 'lime');
    } catch {
      await appendLog('ERR', `Invalid calibration file "${file.name}"`);
      notify('Invalid .cal file.', 'pink');
    }
  };

  const handleCreatePreset = async (preset: { label: string; shortLabel: string; startFreq: number; stopFreq: number }) => {
    const created = await api.createPreset({ ...preset, points: numPoints });
    setPresets((prev) => [...prev, created]);
    await appendLog('SYS', `Added preset "${preset.label}"`);
    notify(`Saved "${preset.label}".`, 'lime');
  };

  const handleDeletePreset = async (id: number) => {
    await api.deletePreset(id);
    setPresets((prev) => prev.filter((p) => p.id !== id));
    notify('Deleted preset.', 'yellow');
  };

  const handleSendCommand = async (cmd: string) => {
    if (!sharedSerialClient.isConnected) {
      notify('Connect NanoVNA-H over USB first.', 'yellow');
      return;
    }
    try {
      await sharedSerialClient.sendCommand(cmd, 3000);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Serial command failed', 'pink');
    }
  };

  const handleTestConnection = async () => {
    if (!sharedSerialClient.isConnected) return;
    try {
      const resp = await sharedSerialClient.sendCommand('info', 2000);
      const mv = await sharedSerialClient.readBatteryMv().catch(() => null);
      if (mv !== null) {
        setDevice((prev) => ({ ...prev, batteryMv: mv, batteryPct: batteryMvToPercent(mv) }));
      }
      if (resp) notify('Device responded OK.', 'lime');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Connection test failed', 'pink');
    }
  };

  const handleRebootDevice = async () => {
    if (!sharedSerialClient.isConnected) return;
    setIsRunning(false);
    try {
      await sharedSerialClient.sendCommand('reset', 1200);
    } catch {
      // reset drops USB CDC immediately by design on STM32
    }
    await sharedSerialClient.disconnect().catch(() => undefined);
    setDevice(DISCONNECTED_DEVICE);
    setDeviceCalStatus(null);
    notify('Reboot sent — reconnect USB after device restarts.', 'yellow');
  };

  const handleSelectMarker = (id: MarkerId) => {
    setActiveMarkerId(id);
    setMarkers((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target && !target.enabled) {
        const next = prev.map((m) => (m.id === id ? { ...m, enabled: true } : m));
        persistSettings({ enabledMarkers: next.filter((m) => m.enabled).map((m) => m.id) });
        return next;
      }
      return prev;
    });
  };

  const handleToggleMarker = (id: MarkerId) => {
    setMarkers((prev) => {
      const next = prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m));
      const nextEnabled = next.filter((m) => m.enabled).map((m) => m.id);
      persistSettings({ enabledMarkers: nextEnabled });
      const toggled = next.find((m) => m.id === id);
      if (toggled?.enabled) {
        setActiveMarkerId(id);
      } else if (activeMarkerId === id && nextEnabled.length > 0) {
        setActiveMarkerId(nextEnabled[0]);
      }
      return next;
    });
  };

  const handleSelectMarkerIndex = (id: MarkerId, idx: number) => {
    if (rawSweep.length === 0) return;
    setMarkers((prev) => {
      const clamped = Math.max(0, Math.min(rawSweep.length - 1, idx));
      const target = prev.find((m) => m.id === id);
      if (!target || !target.enabled) {
        const firstEnabled = prev.find((m) => m.enabled);
        if (!firstEnabled) return prev;
        setActiveMarkerId(firstEnabled.id);
        return prev.map((m) => (m.id === firstEnabled.id ? { ...m, index: clamped } : m));
      }
      return prev.map((m) => (m.id === id ? { ...m, index: clamped } : m));
    });
  };

  return (
    <div className="flex min-h-screen flex-col lg:h-screen lg:overflow-hidden">
      <TopNav
        activePage={activePage}
        onNavigate={setActivePage}
        device={device}
        isSyncing={isSyncing}
        onConnectToggle={() => void handleConnectToggle()}
        onOpenSettings={() => setShowSettings(true)}
        onSync={() => void handleSync()}
      />

      <main className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
        {activePage === 'dashboard' && (
          <DashboardView
            startFreq={startFreq}
            stopFreq={stopFreq}
            numPoints={numPoints}
            avgCount={avgCount}
            isRunning={isRunning}
            isSingleSweeping={isSingleSweeping}
            connected={device.connected}
            z0={z0}
            showGroupDelay={showGroupDelay}
            dbMin={dbMin}
            dbMax={dbMax}
            dbAutoScale={dbAutoScale}
            points={computedPoints}
            memoryPoints={computedMemory}
            showMemory={showMemory}
            presets={presets}
            traces={traces}
            markers={markers}
            activeMarkerId={activeMarkerId}
            onChangeSweepConfig={handleChangeSweepConfig}
            onChangeDbScale={handleChangeDbScale}
            onRunToggle={(run) => setIsRunning(run)}
            onSingleSweep={() => {
              setIsRunning(false);
              setIsSingleSweeping(true);
              void performSweep().finally(() => setIsSingleSweeping(false));
            }}
            onConnectUsb={() => void handleConnectToggle()}
            onApplyPreset={handleApplyPreset}
            onChangeTraces={(next) => {
              setTraces(next);
              persistSettings({ traces: next });
            }}
            onSelectMarker={handleSelectMarker}
            onToggleMarker={handleToggleMarker}
            onSelectMarkerIndex={handleSelectMarkerIndex}
            onOpenSaveSnapshot={() => setShowSaveSnapshot(true)}
          />
        )}

        {activePage === 'analysis' && (
          <AnalysisView
            points={computedPoints}
            memoryPoints={computedMemory}
            showMemory={showMemory}
            onToggleShowMemory={setShowMemory}
            onSaveToMemory={() => {
              setMemoryRaw([...rawSweep]);
              setShowMemory(true);
              notify('Saved to MEM_0.', 'lime');
            }}
            onClearMemory={() => {
              setMemoryRaw(null);
              setShowMemory(false);
              notify('Cleared MEM_0.', 'yellow');
            }}
            analysisMode={analysisMode}
            onChangeAnalysisMode={(mode) => {
              setAnalysisMode(mode);
              persistSettings({ analysisMode: mode });
            }}
            markers={markers}
            activeMarkerId={activeMarkerId}
            onSelectMarker={handleSelectMarker}
            onToggleMarker={handleToggleMarker}
            onSelectMarkerIndex={handleSelectMarkerIndex}
            onOpenHistory={() => setShowHistory(true)}
            showGroupDelay={showGroupDelay}
            dbMin={dbMin}
            dbMax={dbMax}
            dbAutoScale={dbAutoScale}
            z0={z0}
            sweepMs={device.sweepMs}
            currentLabel={loadedSweepLabel}
          />
        )}

        {activePage === 'calibration' && (
          <CalibrationView
            connected={device.connected}
            startFreq={startFreq}
            stopFreq={stopFreq}
            numPoints={numPoints}
            calibrations={calibrations}
            activeSlot={activeSlot}
            deviceCalStatus={deviceCalStatus}
            recallingSlot={recallingSlot}
            onChangeSweepConfig={handleChangeSweepConfig}
            onSelectSlot={(s) => void handleSelectSlot(s)}
            onMeasureStandard={handleMeasureStandard}
            onApplyCalibration={handleApplyCalibration}
            onClearLocalSlot={handleClearLocalSlot}
            onResetDeviceCalibration={handleResetDeviceCalibration}
            onUpdateSlotMeta={handleUpdateSlotMeta}
            onImportCalFile={handleImportCalFile}
          />
        )}

        {activePage === 'device' && (
          <DeviceManagerView
            device={device}
            presets={presets}
            logs={logs}
            onApplyPreset={(p) => {
              handleApplyPreset(p);
              setActivePage('dashboard');
            }}
            onCreatePreset={handleCreatePreset}
            onDeletePreset={handleDeletePreset}
            onSendCommand={handleSendCommand}
            onTestConnection={handleTestConnection}
            onRebootDevice={handleRebootDevice}
            onClearLogs={async () => {
              await api.clearLogs();
              setLogs([]);
            }}
          />
        )}
      </main>

      <HistoryModal
        open={showHistory}
        sweeps={sweeps}
        onClose={() => setShowHistory(false)}
        onLoadSweep={handleLoadSweep}
        onLoadAsMemory={handleLoadAsMemory}
        onRenameSweep={handleRenameSweep}
        onDeleteSweep={handleDeleteSweep}
      />

      <SettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        z0={z0}
        onChangeZ0={(v) => {
          setZ0(v);
          persistSettings({ z0: v });
        }}
        sweepIntervalMs={sweepIntervalMs}
        onChangeSweepIntervalMs={(v) => {
          setSweepIntervalMs(v);
          persistSettings({ sweepIntervalMs: v });
        }}
        showGroupDelay={showGroupDelay}
        onChangeShowGroupDelay={(v) => {
          setShowGroupDelay(v);
          persistSettings({ showGroupDelay: v });
        }}
        soltEnabled={soltEnabled}
        onChangeSoltEnabled={(v) => {
          setSoltEnabled(v);
          persistSettings({ soltEnabled: v });
        }}
        dbMin={dbMin}
        dbMax={dbMax}
        dbAutoScale={dbAutoScale}
        onChangeDbScale={handleChangeDbScale}
      />

      <SaveSnapshotModal
        open={showSaveSnapshot}
        defaultName={`Sweep ${new Date().toLocaleTimeString()}`}
        onClose={() => setShowSaveSnapshot(false)}
        onConfirm={handleSaveSnapshot}
      />

      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-5 z-50 rounded-md border-2 border-black px-4 py-2.5 text-xs font-bold shadow-[4px_4px_0px_#000] ${
            toast.tone === 'lime'
              ? 'bg-[#99E885]'
              : toast.tone === 'yellow'
                ? 'bg-[#F7CB46]'
                : toast.tone === 'cyan'
                  ? 'bg-[#C0F7FE]'
                  : 'bg-[#FE90E8]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
