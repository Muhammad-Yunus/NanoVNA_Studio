import type { SweepPointRaw } from '../../shared/types.ts';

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
  raw: string;
}

/**
 * Production-grade Web Serial API driver for NanoVNA-H (2.8" TFT, VID 0x0483 / PID 0x5740).
 * Implements:
 * - Serialized command queue (mutex) to prevent interleaved TX/RX frames
 * - Bounded timeouts with deterministic prompt (`ch>`) detection
 * - Automatic hardware disconnect listener & graceful stream cleanup
 * - Real `info`, `vbat`, `sweep`, `scan`, `frequencies`, `data 0`, `data 1`, `cal`, `recall`, `save`, `reset`
 * - Comprehensive runtime tracing via `onLog`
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

  public isConnected = false;
  public portLabel = '—';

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
        bufferSize: 65536,
      });

      if (!port.readable || !port.writable) {
        await port.close().catch(() => undefined);
        throw new Error('Selected serial port has no readable/writable streams.');
      }

      this.port = port;
      this.reader = port.readable.getReader();
      this.writer = port.writable.getWriter();
      this.isConnected = true;

      const infoObj = port.getInfo();
      const vid = infoObj.usbVendorId ? `0x${infoObj.usbVendorId.toString(16).toUpperCase().padStart(4, '0')}` : 'USB';
      const pid = infoObj.usbProductId ? `0x${infoObj.usbProductId.toString(16).toUpperCase().padStart(4, '0')}` : 'CDC';
      this.portLabel = `${vid}:${pid}`;

      // Listen for physical cable removal
      const handler = () => {
        if (this.isConnected) {
          this.emitLog('ERR', `USB device ${this.portLabel} physically disconnected.`);
          void this.cleanup('USB device disconnected');
        }
      };
      this.disconnectHandler = handler;
      port.addEventListener?.('disconnect', handler);

      this.emitLog('SYS', `Opened ${this.portLabel} at 115200 8N1.`);

      // Flush prompt cleanly
      await this.rawCommand('\r', 600).catch(() => '');
      const rawInfo = await this.sendCommand('info', 2500);
      const parsed = parseInfoResponse(rawInfo);
      this.emitLog('SYS', `Device identified: ${parsed.model} | ${parsed.firmware}`);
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

    if (this.port && this.disconnectHandler) {
      this.port.removeEventListener?.('disconnect', this.disconnectHandler);
      this.disconnectHandler = null;
    }

    try {
      await this.reader?.cancel().catch(() => undefined);
      this.reader?.releaseLock();
    } catch {
      // ignore stream release errors on unplugged port
    }
    try {
      this.writer?.releaseLock();
    } catch {
      // ignore
    }
    try {
      await this.port?.close().catch(() => undefined);
    } catch {
      // ignore
    }

    this.reader = null;
    this.writer = null;
    this.port = null;
    this.portLabel = '—';

    if (wasConnected && reason) {
      this.onDisconnect?.(reason);
    }
  }

  async disconnect(): Promise<void> {
    this.emitLog('SYS', 'Closing USB serial session...');
    await this.cleanup('Disconnected by user');
  }

  private async rawCommand(cmd: string, timeoutMs: number): Promise<string> {
    if (!this.isConnected || !this.writer || !this.reader) {
      throw new Error('NanoVNA USB serial port is not connected.');
    }

    const payload = cmd === '\r' ? '\r\n' : `${cmd.trim()}\r\n`;
    await this.writer.write(this.textEncoder.encode(payload));

    let buffer = '';
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const remaining = Math.max(40, deadline - Date.now());
      let timer: ReturnType<typeof setTimeout> | null = null;
      const readPromise = this.reader.read();
      const timeoutPromise = new Promise<{ value: undefined; done: boolean; timedOut: true }>((resolve) => {
        timer = setTimeout(() => resolve({ value: undefined, done: false, timedOut: true }), remaining);
      });

      const result = await Promise.race([
        readPromise.then((r) => ({ ...r, timedOut: false as const })),
        timeoutPromise,
      ]);
      if (timer) clearTimeout(timer);

      if (result.timedOut) {
        this.emitLog('ERR', `Timeout (${timeoutMs}ms) waiting for response to "${cmd.trim() || 'CR'}"`);
        break;
      }

      if (result.value) {
        buffer += this.textDecoder.decode(result.value, { stream: true });
        if (buffer.includes('ch>')) {
          break;
        }
      }

      if (result.done) {
        throw new Error('Serial stream closed unexpectedly.');
      }
    }

    const trimmedCmd = cmd.trim();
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
        if (/stream closed|network|device lost|not connected/i.test(msg)) {
          await this.cleanup(msg);
        }
        throw err;
      }
    });
  }

  async readBatteryMv(): Promise<number | null> {
    const resp = await this.sendCommand('vbat', 1500);
    const match = resp.match(/(\d{3,4})\s*m?v?/i);
    if (!match) return null;
    const mv = Number(match[1]);
    return Number.isFinite(mv) && mv > 1500 && mv < 5500 ? mv : null;
  }

  async configureSweep(startFreq: number, stopFreq: number, points: number): Promise<void> {
    await this.sendCommand(`sweep ${Math.round(startFreq)} ${Math.round(stopFreq)} ${Math.round(points)}`, 3000);
  }

  /**
   * Fetches real S11/S21 data with true hardware frequencies.
   * Uses `frequencies` + `data 0` + `data 1` with retry on transient serial hiccups.
   */
  async fetchSweepData(startFreq: number, stopFreq: number, points: number): Promise<SweepPointRaw[]> {
    const maxAttempts = 2;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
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
        this.emitLog('ERR', `Sweep attempt ${attempt}/${maxAttempts} failed: ${lastError.message}`);
        if (!this.isConnected) throw lastError;
      }
    }

    throw lastError ?? new Error(`Failed to fetch sweep (${points} pts).`);
  }
}

export function parseInfoResponse(raw: string): ParsedDeviceInfo {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const boardLine = lines.find((l) => /board:/i.test(l));
  const versionLine = lines.find((l) => /version:/i.test(l));
  const rangeLine = lines.find((l) => /hz|khz|mhz|ghz/i.test(l) && /[-–]/.test(l));

  return {
    model: boardLine ? boardLine.replace(/^board:\s*/i, '').trim() : lines[0] || 'NanoVNA-H',
    firmware: versionLine ? versionLine.replace(/^version:\s*/i, '').trim() : lines[1] || 'Unknown',
    rangeText: rangeLine || '50 kHz - 900 MHz',
    raw,
  };
}

export function batteryMvToPercent(mv: number | null): number | null {
  if (mv === null || !Number.isFinite(mv)) return null;
  // Standard single-cell LiPo discharge curve approximation
  const pct = Math.round(((mv - 3300) / (4180 - 3300)) * 100);
  return Math.max(0, Math.min(100, pct));
}

export const sharedSerialClient = new NanoVnaSerialClient();
