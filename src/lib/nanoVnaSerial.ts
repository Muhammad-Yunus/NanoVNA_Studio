import type { DeviceCalStatus, SweepPointRaw } from '../../shared/types.ts';

interface WebSerialPort {
  open(options: { baudRate: number; dataBits?: number; stopBits?: number; parity?: 'none' | 'even' | 'odd'; bufferSize?: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  getInfo(): { usbVendorId?: number; usbProductId?: number };
  addEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
}

interface NavigatorSerial {
  requestPort(options?: { filters?: Array<{ usbVendorId?: number; usbProductId?: number }> }): Promise<WebSerialPort>;
  addEventListener?: (type: string, listener: (event: Event) => void) => void;
  removeEventListener?: (type: string, listener: (event: Event) => void) => void;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export type SerialLogCallback = (direction: 'TX' | 'RX' | 'SYS' | 'ERR', message: string) => void;
export type SerialDisconnectCallback = (reason: string) => void;

export interface ParsedDeviceInfo {
  model: string;
  firmware: string;
  rangeText: string;
  maxSweepPoints: number;
  maxFreqHz: number;
  supportsScanMask: boolean;
  raw: string;
}

export interface ScanSegment {
  startFreq: number;
  stopFreq: number;
  points: number;
}

// DiSlord/NanoVNA-D `scan` outmask bit definitions (main.c)
export const SCAN_MASK_OUT_FREQ = 0b00000001; // 1
export const SCAN_MASK_OUT_DATA0 = 0b00000010; // 2 (S11)
export const SCAN_MASK_OUT_DATA1 = 0b00000100; // 4 (S21)
export const SCAN_MASK_NO_CALIBRATION = 0b00001000; // 8
export const SCAN_MASK_NO_EDELAY = 0b00010000; // 16
export const SCAN_MASK_NO_S21OFFS = 0b00100000; // 32

export const SCAN_OUTMASK_CALIBRATED = SCAN_MASK_OUT_FREQ | SCAN_MASK_OUT_DATA0 | SCAN_MASK_OUT_DATA1; // 7
export const SCAN_OUTMASK_RAW = SCAN_OUTMASK_CALIBRATED | SCAN_MASK_NO_CALIBRATION; // 15

/**
 * Splits a wide/high-density sweep into hardware-safe segments so NanoVNA-H 2.8"
 * (STM32F072, max 101 points per `scan`) can acquire 201 or 401 unique frequency points cleanly.
 */
export function buildScanSegments(
  startFreq: number,
  stopFreq: number,
  totalPoints: number,
  maxSegmentPoints = 101,
): ScanSegment[] {
  const safeStart = Math.round(startFreq);
  const safeStop = Math.round(stopFreq);
  const safeTotal = Math.max(2, Math.round(totalPoints));
  const safeMax = Math.max(2, Math.round(maxSegmentPoints));

  if (safeStop <= safeStart) {
    throw new Error('Stop frequency must be greater than start frequency.');
  }

  if (safeTotal <= safeMax) {
    return [{ startFreq: safeStart, stopFreq: safeStop, points: safeTotal }];
  }

  const segments: ScanSegment[] = [];
  const stepHz = (safeStop - safeStart) / (safeTotal - 1);
  let cursor = 0;

  while (cursor < safeTotal) {
    const remaining = safeTotal - cursor;
    const count = Math.min(safeMax, remaining);
    if (count === 1) {
      // Avoid 1-point segment by merging into a 2-point final window and caller deduplicates by freq
      const segStart = Math.round(safeStart + (safeTotal - 2) * stepHz);
      segments.push({ startFreq: segStart, stopFreq: safeStop, points: 2 });
      break;
    }
    const segStart = Math.round(safeStart + cursor * stepHz);
    const segStop = cursor + count >= safeTotal ? safeStop : Math.round(safeStart + (cursor + count - 1) * stepHz);
    segments.push({ startFreq: segStart, stopFreq: Math.max(segStart + 1, segStop), points: count });
    cursor += count;
  }

  return segments;
}

/**
 * Parses ASCII output lines from DiSlord/NanoVNA-D `scan <start> <stop> <points> <outmask>`.
 * Each valid line contains 5 space-separated floats:
 *   freq s11_re s11_im s21_re s21_im
 */
export function parseScanAsciiResponse(raw: string): SweepPointRaw[] {
  const out: SweepPointRaw[] = [];
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === 'done' || trimmed.startsWith('usage:') || trimmed.startsWith('ch>')) {
      continue;
    }
    const parts = trimmed.split(/\s+/);
    if (parts.length < 5) continue;
    const freq = Number(parts[0]);
    const s11Re = Number(parts[1]);
    const s11Im = Number(parts[2]);
    const s21Re = Number(parts[3]);
    const s21Im = Number(parts[4]);
    if (
      !Number.isFinite(freq) ||
      freq <= 0 ||
      !Number.isFinite(s11Re) ||
      !Number.isFinite(s11Im) ||
      !Number.isFinite(s21Re) ||
      !Number.isFinite(s21Im)
    ) {
      continue;
    }
    out.push({ freq, s11_re: s11Re, s11_im: s11Im, s21_re: s21Re, s21_im: s21Im });
  }
  return out;
}

export function parseSweepQueryResponse(raw: string): { startFreq: number; stopFreq: number; points: number } | null {
  // DiSlord `sweep` (no args) outputs: "<start_hz> <stop_hz> <points>"
  const match = raw.match(/(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+)/);
  if (!match) return null;
  const startFreq = Number(match[1]);
  const stopFreq = Number(match[2]);
  const points = Number(match[3]);
  if (!Number.isFinite(startFreq) || !Number.isFinite(stopFreq) || !Number.isFinite(points)) return null;
  if (startFreq <= 0 || stopFreq <= startFreq || points < 2) return null;
  return { startFreq, stopFreq, points: Math.round(points) };
}

export function parseCalStatusResponse(
  raw: string,
  slot: number,
  sweep?: { startFreq: number; stopFreq: number; points: number } | null,
): DeviceCalStatus {
  // DiSlord `cal` (no args) prints active flag tokens:
  // "load open short thru isoln Es Er Et cal'ed"
  const tokens = raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const has = (t: string) => tokens.includes(t);
  return {
    slot,
    startFreq: sweep?.startFreq ?? null,
    stopFreq: sweep?.stopFreq ?? null,
    points: sweep?.points ?? null,
    flags: {
      load: has('load'),
      open: has('open'),
      short: has('short'),
      thru: has('thru'),
      isoln: has('isoln'),
      es: has('es'),
      er: has('er'),
      et: has('et'),
      caled: has("cal'ed") || has('caled'),
    },
    raw: raw.trim(),
  };
}

export function parseVbatResponse(raw: string): number | null {
  // DiSlord `vbat` outputs e.g. "4213mV", "4213 mV", or "4213"
  const match = raw.match(/\b(\d{4})\s*(?:mV)?\b/i);
  if (!match) return null;
  const mv = Number(match[1]);
  return Number.isFinite(mv) && mv >= 1800 && mv <= 5500 ? mv : null;
}

export function parseInfoResponse(raw: string): ParsedDeviceInfo {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const boardLine = lines.find((l) => /^board:/i.test(l));
  const versionLine = lines.find((l) => /^version:/i.test(l));
  const archLine = lines.find((l) => /^architecture:/i.test(l));
  const rangeLine = lines.find((l) => /hz|khz|mhz|ghz/i.test(l) && /[-–]/.test(l) && !/kernel|compiler|build/i.test(l));

  const model = boardLine ? boardLine.replace(/^board:\s*/i, '').trim() : lines[0] || 'NanoVNA-H';
  const firmware = versionLine ? versionLine.replace(/^version:\s*/i, '').trim() : lines[1] || 'Unknown';
  const isH4 = /\bH4\b/i.test(model) || /F303|Cortex-M4/i.test(archLine ?? raw);

  return {
    model,
    firmware,
    rangeText: rangeLine || (isH4 ? '50 kHz - 1.5 GHz' : '50 kHz - 900 MHz'),
    maxSweepPoints: isH4 ? 401 : 101,
    maxFreqHz: isH4 ? 1_500_000_000 : 1_500_000_000,
    supportsScanMask: true,
    raw,
  };
}

/**
 * Production-grade Web Serial API driver for NanoVNA-H (2.8" TFT, VID 0x0483 / PID 0x5740)
 * running DiSlord/NanoVNA-D firmware (ChibiOS shell).
 *
 * Key engineering guarantees:
 * - Single continuous background read loop (never leaks/overlaps `reader.read()` promises on timeout)
 * - Strict `\r` command terminator per ChibiOS shell (prevents double `ch>` prompt shifts)
 * - Serialized command mutex to prevent interleaved TX/RX frames
 * - Atomic `scan <start> <stop> <points> <outmask>` with calibrated (mask 7) vs raw (mask 15) selection
 * - Automatic segmented scanning when requested points exceed device `SWEEP_POINTS_MAX` (e.g. 101 on H)
 * - Automatic fallback to `sweep` + `frequencies` + `data 0` + `data 1` on older firmware
 * - Automatic hardware disconnect listener & graceful stream cleanup
 */
export class NanoVnaSerialClient {
  private port: WebSerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private textDecoder = new TextDecoder();
  private textEncoder = new TextEncoder();
  private commandQueue: Promise<unknown> = Promise.resolve();
  private onLog: SerialLogCallback | null = null;
  private onDisconnect: SerialDisconnectCallback | null = null;
  private disconnectHandler: (() => void) | null = null;

  // Single-reader background stream state
  private readLoopRunning = false;
  private rxBuffer = '';
  private rxWaiter: (() => void) | null = null;
  private streamClosedError: Error | null = null;

  public isConnected = false;
  public portLabel = '—';
  public maxSweepPoints = 101;
  private supportsScanMask: boolean | null = null;
  private devicePaused = false;

  setListeners(onLog: SerialLogCallback | null, onDisconnect: SerialDisconnectCallback | null) {
    this.onLog = onLog;
    this.onDisconnect = onDisconnect;
  }

  private emitLog(direction: 'TX' | 'RX' | 'SYS' | 'ERR', msg: string) {
    this.onLog?.(direction, msg);
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.commandQueue.then(task, task);
    this.commandQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private notifyWaiter() {
    if (this.rxWaiter) {
      const fn = this.rxWaiter;
      this.rxWaiter = null;
      fn();
    }
  }

  private startReadLoop(reader: ReadableStreamDefaultReader<Uint8Array>) {
    this.readLoopRunning = true;
    this.streamClosedError = null;
    this.rxBuffer = '';

    void (async () => {
      try {
        while (this.isConnected && this.reader === reader) {
          const { value, done } = await reader.read();
          if (done) {
            this.streamClosedError = new Error('Serial stream closed by device.');
            this.notifyWaiter();
            break;
          }
          if (value && value.length > 0) {
            this.rxBuffer += this.textDecoder.decode(value, { stream: true });
            this.notifyWaiter();
          }
        }
      } catch (err) {
        if (this.isConnected) {
          const msg = err instanceof Error ? err.message : 'USB serial read error';
          this.streamClosedError = new Error(msg);
          this.notifyWaiter();
        }
      } finally {
        this.readLoopRunning = false;
      }
    })();
  }

  private waitForPrompt(timeoutMs: number): Promise<{ found: boolean; buffer: string }> {
    const deadline = Date.now() + timeoutMs;

    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;

      const check = () => {
        if (this.streamClosedError) {
          if (timer) clearTimeout(timer);
          reject(this.streamClosedError);
          return;
        }
        if (/(?:^|\r?\n)ch>\s*$/.test(this.rxBuffer) || this.rxBuffer.endsWith('ch> ') || this.rxBuffer.endsWith('ch>')) {
          if (timer) clearTimeout(timer);
          const out = this.rxBuffer;
          this.rxBuffer = '';
          resolve({ found: true, buffer: out });
          return;
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          if (timer) clearTimeout(timer);
          const partial = this.rxBuffer;
          this.rxBuffer = '';
          resolve({ found: false, buffer: partial });
          return;
        }
        this.rxWaiter = check;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          if (this.rxWaiter === check) this.rxWaiter = null;
          const partial = this.rxBuffer;
          this.rxBuffer = '';
          resolve({ found: false, buffer: partial });
        }, remaining);
      };

      check();
    });
  }

  async connect(): Promise<{ ok: boolean; portLabel: string; info?: ParsedDeviceInfo; error?: string }> {
    if (!isWebSerialSupported()) {
      const error = 'Web Serial API is unavailable in this browser. Open in Chrome or Edge over HTTPS/localhost.';
      this.emitLog('ERR', error);
      return { ok: false, portLabel: '—', error };
    }

    try {
      const serial = (navigator as unknown as { serial: NavigatorSerial }).serial;
      this.emitLog('SYS', 'Requesting NanoVNA-H USB serial port (VID 0x0483 / PID 0x5740)...');
      const port = await serial.requestPort({
        filters: [{ usbVendorId: 0x0483, usbProductId: 0x5740 }],
      });

      await port.open({
        baudRate: 115200,
        dataBits: 8,
        stopBits: 1,
        parity: 'none',
        bufferSize: 131072,
      });

      if (!port.readable || !port.writable) {
        await port.close().catch(() => undefined);
        throw new Error('Selected serial port has no readable/writable streams.');
      }

      this.port = port;
      this.reader = port.readable.getReader();
      this.writer = port.writable.getWriter();
      this.isConnected = true;
      this.supportsScanMask = null;
      this.devicePaused = false;
      this.maxSweepPoints = 101;
      this.textDecoder = new TextDecoder();

      const infoObj = port.getInfo();
      const vid = infoObj.usbVendorId ? `0x${infoObj.usbVendorId.toString(16).toUpperCase().padStart(4, '0')}` : 'USB';
      const pid = infoObj.usbProductId ? `0x${infoObj.usbProductId.toString(16).toUpperCase().padStart(4, '0')}` : 'CDC';
      this.portLabel = `${vid}:${pid}`;

      const handler = () => {
        if (this.isConnected) {
          this.emitLog('ERR', `USB device ${this.portLabel} physically disconnected.`);
          void this.cleanup('USB device disconnected');
        }
      };
      this.disconnectHandler = handler;
      port.addEventListener?.('disconnect', handler);

      this.startReadLoop(this.reader);
      this.emitLog('SYS', `Opened ${this.portLabel} at 115200 8N1.`);

      // Sync ChibiOS shell prompt using CR only
      await this.enqueue(() => this.rawCommand('', 700)).catch(() => '');
      const rawInfo = await this.sendCommand('info', 2500);
      const parsed = parseInfoResponse(rawInfo);
      this.maxSweepPoints = parsed.maxSweepPoints;
      this.emitLog(
        'SYS',
        `Detected ${parsed.model} | FW ${parsed.firmware} | max ${parsed.maxSweepPoints} pts/scan`,
      );
      return { ok: true, portLabel: this.portLabel, info: parsed };
    } catch (err) {
      await this.cleanup();
      const msg = err instanceof Error ? err.message : 'USB serial connection cancelled or failed.';
      this.emitLog('ERR', `Connect failed: ${msg}`);
      return { ok: false, portLabel: '—', error: msg };
    }
  }

  private async cleanup(reason?: string): Promise<void> {
    const wasConnected = this.isConnected;
    this.isConnected = false;
    this.devicePaused = false;
    this.notifyWaiter();

    if (this.port && this.disconnectHandler) {
      this.port.removeEventListener?.('disconnect', this.disconnectHandler);
      this.disconnectHandler = null;
    }

    const activeReader = this.reader;
    const activeWriter = this.writer;
    const activePort = this.port;
    this.reader = null;
    this.writer = null;
    this.port = null;
    this.portLabel = '—';
    this.rxBuffer = '';
    this.streamClosedError = null;

    try {
      await activeReader?.cancel().catch(() => undefined);
      activeReader?.releaseLock();
    } catch {
      // ignore release errors after physical disconnect
    }
    try {
      activeWriter?.releaseLock();
    } catch {
      // ignore
    }
    try {
      await activePort?.close().catch(() => undefined);
    } catch {
      // ignore
    }

    if (wasConnected && reason) {
      this.onDisconnect?.(reason);
    }
  }

  async disconnect(): Promise<void> {
    this.emitLog('SYS', 'Closing USB serial session...');
    if (this.isConnected && this.devicePaused) {
      await this.sendCommand('resume', 800).catch(() => undefined);
      this.devicePaused = false;
    }
    await this.cleanup('Disconnected by user');
  }

  private async rawCommand(cmd: string, timeoutMs: number): Promise<string> {
    if (!this.isConnected || !this.writer || !this.reader) {
      throw new Error('NanoVNA USB serial port is not connected.');
    }

    // Clear stale unread data before issuing a fresh shell command
    if (this.rxBuffer.length > 0) {
      this.rxBuffer = '';
    }

    const trimmedCmd = cmd.trim();
    // ChibiOS shell (DiSlord/NanoVNA-D) uses CR (\r) as command terminator; avoid \r\n extra prompt
    const payload = `${trimmedCmd}\r`;
    await this.writer.write(this.textEncoder.encode(payload));

    const { found, buffer } = await this.waitForPrompt(timeoutMs);
    if (!found) {
      const label = trimmedCmd || 'CR';
      this.emitLog('ERR', `Timeout (${timeoutMs}ms) waiting for ch> prompt after "${label}"`);
      if (trimmedCmd && !this.readLoopRunning && this.isConnected) {
        throw new Error(`Serial read loop stopped while running "${label}".`);
      }
      if (trimmedCmd && buffer.trim().length === 0) {
        throw new Error(`No response from NanoVNA-H to "${label}" within ${timeoutMs}ms.`);
      }
    }

    const cleaned = buffer
      .replace(/\r/g, '')
      .replace(new RegExp(`^\\s*${trimmedCmd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\n?`), '')
      .replace(/\n?ch>\s*$/, '')
      .trim();

    return cleaned;
  }

  async sendCommand(cmd: string, timeoutMs = 2500): Promise<string> {
    const cleanCmd = cmd.trim();
    return this.enqueue(async () => {
      if (cleanCmd) this.emitLog('TX', cleanCmd);
      try {
        const resp = await this.rawCommand(cleanCmd, timeoutMs);
        if (resp) {
          const preview = resp.length > 220 ? `${resp.slice(0, 220)}… (${resp.length} chars)` : resp.replace(/\n/g, ' | ');
          this.emitLog('RX', preview);
        } else {
          this.emitLog('RX', 'OK');
        }
        return resp;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Serial command failed';
        this.emitLog('ERR', msg);
        if (/stream closed|network|device lost|not connected|read loop stopped/i.test(msg)) {
          await this.cleanup(msg);
        }
        throw err;
      }
    });
  }

  async readBatteryMv(): Promise<number | null> {
    const resp = await this.sendCommand('vbat', 1500);
    return parseVbatResponse(resp);
  }

  async readDeviceSweep(): Promise<{ startFreq: number; stopFreq: number; points: number } | null> {
    const resp = await this.sendCommand('sweep', 2000);
    return parseSweepQueryResponse(resp);
  }

  async readDeviceCalStatus(slot: number): Promise<DeviceCalStatus> {
    const sweepInfo = await this.readDeviceSweep().catch(() => null);
    const calResp = await this.sendCommand('cal', 2000);
    return parseCalStatusResponse(calResp, slot, sweepInfo);
  }

  async recallSlotAndRead(slot: number): Promise<DeviceCalStatus> {
    const safeSlot = Math.max(0, Math.min(4, Math.round(slot)));
    await this.sendCommand(`recall ${safeSlot}`, 2500);
    // Allow STM32F072 flash recall + frequency update to settle before querying sweep & cal flags
    await new Promise((r) => setTimeout(r, 120));
    return this.readDeviceCalStatus(safeSlot);
  }

  async resetDeviceCalibration(): Promise<void> {
    await this.sendCommand('cal reset', 2000);
  }

  async configureSweep(startFreq: number, stopFreq: number, points: number): Promise<void> {
    const hwPoints = Math.min(Math.max(11, Math.round(points)), this.maxSweepPoints);
    const resp = await this.sendCommand(`sweep ${Math.round(startFreq)} ${Math.round(stopFreq)} ${hwPoints}`, 3000);
    const maxMatch = resp.match(/exceeds\s+range\s+(\d+)/i);
    if (maxMatch) {
      const detectedMax = Number(maxMatch[1]);
      if (Number.isFinite(detectedMax) && detectedMax >= 11 && detectedMax <= 1001) {
        this.maxSweepPoints = detectedMax;
        this.emitLog('SYS', `Firmware reported SWEEP_POINTS_MAX=${detectedMax}; retrying sweep.`);
        await this.sendCommand(`sweep ${Math.round(startFreq)} ${Math.round(stopFreq)} ${detectedMax}`, 3000);
      }
    }
  }

  async setDevicePaused(paused: boolean): Promise<void> {
    if (paused && !this.devicePaused) {
      await this.sendCommand('pause', 1500);
      this.devicePaused = true;
    } else if (!paused && this.devicePaused) {
      await this.sendCommand('resume', 1500);
      this.devicePaused = false;
    }
  }

  /**
   * Acquires S11/S21 data atomically using DiSlord/NanoVNA-D `scan` with outmask:
   * - `useRawUncalibrated = false` -> outmask 7 (freq + S11 + S21 using device onboard calibration)
   * - `useRawUncalibrated = true`  -> outmask 15 (freq + S11 + S21 bypassing device calibration)
   *
   * Automatically segments sweeps when requested points > `maxSweepPoints` (e.g., 201/401 on NanoVNA-H 2.8").
   * Falls back to `frequencies` + `data 0` + `data 1` if firmware does not support `scan ... outmask`.
   */
  async fetchSweepData(
    startFreq: number,
    stopFreq: number,
    points: number,
    options?: { rawUncalibrated?: boolean },
  ): Promise<SweepPointRaw[]> {
    const rawUncalibrated = options?.rawUncalibrated ?? false;
    const outmask = rawUncalibrated ? SCAN_OUTMASK_RAW : SCAN_OUTMASK_CALIBRATED;

    // Prefer DiSlord `scan <start> <stop> <points> <outmask>`
    if (this.supportsScanMask !== false) {
      try {
        const result = await this.fetchSegmentedScan(startFreq, stopFreq, points, outmask);
        this.supportsScanMask = true;
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!this.isConnected) throw err;
        // Detect older firmware without `outmask` support and fall back cleanly
        if (/usage:|unknown|invalid|exceeds/i.test(msg)) {
          this.emitLog('SYS', `scan outmask unavailable (${msg}); falling back to frequencies/data commands.`);
          this.supportsScanMask = false;
        } else {
          this.emitLog('ERR', `scan command failed (${msg}); retrying via frequencies/data fallback.`);
          return this.fetchLegacyData(startFreq, stopFreq, points);
        }
      }
    }

    return this.fetchLegacyData(startFreq, stopFreq, points);
  }

  private async fetchSegmentedScan(
    startFreq: number,
    stopFreq: number,
    points: number,
    outmask: number,
  ): Promise<SweepPointRaw[]> {
    await this.setDevicePaused(true).catch(() => undefined);
    const segments = buildScanSegments(startFreq, stopFreq, points, this.maxSweepPoints);
    const stitched: SweepPointRaw[] = [];
    const seenFreq = new Set<number>();

    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const seg = segments[sIdx];
      // Scale timeout with point count for STM32F072 sweep timing (~15-35ms/pt at narrow RBW)
      const timeoutMs = Math.max(6000, seg.points * 90);
      const resp = await this.sendCommand(`scan ${seg.startFreq} ${seg.stopFreq} ${seg.points} ${outmask}`, timeoutMs);

      const maxMatch = resp.match(/exceeds\s+range\s+(\d+)/i);
      if (maxMatch) {
        const detectedMax = Number(maxMatch[1]);
        if (Number.isFinite(detectedMax) && detectedMax >= 11 && detectedMax < this.maxSweepPoints) {
          this.maxSweepPoints = detectedMax;
          this.emitLog('SYS', `Adjusting scan segment size to SWEEP_POINTS_MAX=${detectedMax}.`);
          return this.fetchSegmentedScan(startFreq, stopFreq, points, outmask);
        }
        throw new Error(resp);
      }

      if (/^usage:|unknown command/i.test(resp)) {
        throw new Error(resp);
      }

      const segPoints = parseScanAsciiResponse(resp);
      if (segPoints.length < 2) {
        throw new Error(
          `Incomplete scan segment ${sIdx + 1}/${segments.length} (${segPoints.length}/${seg.points} pts).`,
        );
      }

      for (const p of segPoints) {
        const key = Math.round(p.freq);
        if (!seenFreq.has(key)) {
          seenFreq.add(key);
          stitched.push(p);
        }
      }
    }

    stitched.sort((a, b) => a.freq - b.freq);
    if (stitched.length < 2) {
      throw new Error(`Incomplete sweep frame (${stitched.length} valid points received).`);
    }
    return stitched;
  }

  private async fetchLegacyData(startFreq: number, stopFreq: number, points: number): Promise<SweepPointRaw[]> {
    const maxAttempts = 2;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.configureSweep(startFreq, stopFreq, points);
        // Allow STM32F072 time to refresh at least one sweep frame when running legacy data commands
        const waitMs = Math.min(1800, Math.max(450, Math.min(points, this.maxSweepPoints) * 8));
        await new Promise((r) => setTimeout(r, waitMs));

        const freqText = await this.sendCommand('frequencies', 3500);
        const s11Raw = await this.sendCommand('data 0', 4500);
        const s21Raw = await this.sendCommand('data 1', 4500);

        const freqs = freqText
          .split(/\r?\n/)
          .map((l) => Number(l.trim()))
          .filter((f) => Number.isFinite(f) && f > 0);

        const parsePairs = (text: string): Array<[number, number]> =>
          text
            .split(/\r?\n/)
            .map((line) => line.trim().split(/\s+/).map(Number))
            .filter((pair) => pair.length >= 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
            .map((pair) => [pair[0], pair[1]]);

        const s11Pairs = parsePairs(s11Raw);
        const s21Pairs = parsePairs(s21Raw);

        if (s11Pairs.length < 2) {
          throw new Error(`Incomplete S11 frame (${s11Pairs.length} valid points received).`);
        }

        const n = s11Pairs.length;
        const out: SweepPointRaw[] = [];
        for (let i = 0; i < n; i++) {
          const freq =
            freqs.length === n
              ? freqs[i]
              : startFreq + ((stopFreq - startFreq) * i) / Math.max(1, n - 1);
          const s21 = s21Pairs[i] ?? [0, 0];
          out.push({
            freq,
            s11_re: s11Pairs[i][0],
            s11_im: s11Pairs[i][1],
            s21_re: s21[0],
            s21_im: s21[1],
          });
        }
        return out;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Serial sweep read failed');
        this.emitLog('ERR', `Legacy sweep attempt ${attempt}/${maxAttempts} failed: ${lastError.message}`);
        if (!this.isConnected) throw lastError;
      }
    }

    throw lastError ?? new Error(`Failed to fetch sweep (${points} pts).`);
  }
}

export function batteryMvToPercent(mv: number | null): number | null {
  if (mv === null || !Number.isFinite(mv)) return null;
  // Standard single-cell LiPo discharge curve approximation
  const pct = Math.round(((mv - 3300) / (4180 - 3300)) * 100);
  return Math.max(0, Math.min(100, pct));
}

export const sharedSerialClient = new NanoVnaSerialClient();
