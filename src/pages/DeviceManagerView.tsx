import React, { useState } from 'react';
import { Info, Plus, RotateCcw, Send, Trash2, Usb } from 'lucide-react';
import type { DeviceInfo, DeviceLogEntry, FrequencyPreset } from '../../shared/types.ts';
import { formatFreq, parseFreqInput } from '../lib/rfMath.ts';
import { NanoVnaSchematic } from '../components/NanoVnaSchematic.tsx';

interface DeviceManagerViewProps {
  device: DeviceInfo;
  presets: FrequencyPreset[];
  logs: DeviceLogEntry[];
  onApplyPreset: (preset: FrequencyPreset) => void;
  onCreatePreset: (preset: { label: string; shortLabel: string; startFreq: number; stopFreq: number }) => Promise<void>;
  onDeletePreset: (id: number) => Promise<void>;
  onSendCommand: (cmd: string) => Promise<void>;
  onTestConnection: () => Promise<void>;
  onRebootDevice: () => Promise<void>;
  onClearLogs: () => Promise<void>;
}

export const DeviceManagerView: React.FC<DeviceManagerViewProps> = ({
  device,
  presets,
  logs,
  onApplyPreset,
  onCreatePreset,
  onDeletePreset,
  onSendCommand,
  onTestConnection,
  onRebootDevice,
  onClearLogs,
}) => {
  const [cmdInput, setCmdInput] = useState('');
  const [showFwModal, setShowFwModal] = useState(false);
  const [showAddPreset, setShowAddPreset] = useState(false);
  const [newPresetLabel, setNewPresetLabel] = useState('');
  const [newPresetStart, setNewPresetStart] = useState('144 MHz');
  const [newPresetStop, setNewPresetStop] = useState('148 MHz');

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cmdInput.trim();
    if (!trimmed) return;
    setCmdInput('');
    await onSendCommand(trimmed);
  };

  const handleCreatePresetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const s = parseFreqInput(newPresetStart);
    const eFreq = parseFreqInput(newPresetStop);
    const lbl = newPresetLabel.trim();
    if (!lbl || s === null || eFreq === null || eFreq <= s) return;
    await onCreatePreset({
      label: lbl,
      shortLabel: lbl.slice(0, 12),
      startFreq: s,
      stopFreq: eFreq,
    });
    setNewPresetLabel('');
    setShowAddPreset(false);
  };

  return (
    <div className="mx-auto flex h-full max-w-[1440px] flex-col p-2.5 lg:overflow-hidden">
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-2">
        {/* Hardware & USB Connection Card */}
        <section className="neo-panel flex min-h-0 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between border-b-2 border-black bg-[#C0F7FE] px-3 py-1.5">
            <h2 className="text-[11px] font-bold tracking-tight text-black">HARDWARE &amp; USB CONNECTION</h2>
            <button
              type="button"
              onClick={() => setShowFwModal(true)}
              className="neo-btn flex items-center gap-1 bg-white px-2 py-0.5 text-[10px] hover:bg-[#F1F5F9]"
            >
              <Info className="h-3 w-3" />
              <span>DFU Guide</span>
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden p-2.5">
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
              <NanoVnaSchematic connected={device.connected} />
            </div>

            <div className="shrink-0 overflow-hidden rounded-md border-2 border-black bg-white">
              <table className="w-full border-collapse text-xs">
                <tbody>
                  {[
                    ['MODEL', device.connected ? device.model : '—'],
                    ['FIRMWARE', device.connected ? device.firmware : '—'],
                    ['RANGE', device.connected ? device.rangeText : '—'],
                    [
                      'BATTERY',
                      device.connected && device.batteryMv !== null
                        ? `${(device.batteryMv / 1000).toFixed(2)}V (${device.batteryPct ?? '—'}%)`
                        : '—',
                    ],
                    ['INTERFACE', device.connected ? device.interfaceName : 'Disconnected'],
                    ['ADC/MIXER', device.connected ? device.adcMixer : '—'],
                  ].map(([k, v]) => (
                    <tr key={k} className="border-b border-slate-200 last:border-b-0">
                      <th className="w-28 bg-[#F8FAFC] px-2.5 py-1 text-left text-[10px] font-bold tracking-wide text-black">
                        {k}
                      </th>
                      <td className="px-2.5 py-1 text-right font-mono text-[10px] font-medium text-black tabular-nums">
                        {v}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {device.lastError && (
              <div className="shrink-0 truncate rounded-md border-2 border-black bg-[#FE90E8] px-2.5 py-1 font-mono text-[10px] font-bold">
                {device.lastError}
              </div>
            )}
          </div>
        </section>

        {/* Presets & Serial Log Card */}
        <section className="neo-panel flex min-h-0 flex-col overflow-hidden">
          <div className="shrink-0 border-b-2 border-black bg-[#FE90E8] px-3 py-1.5 text-[11px] font-bold tracking-tight text-black">
            PRESETS &amp; SERIAL LOG
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2.5">
            <div className="shrink-0">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wide">RANGE PRESETS</span>
                <button
                  type="button"
                  onClick={() => setShowAddPreset((v) => !v)}
                  className="neo-btn flex items-center gap-1 bg-white px-2 py-0.5 text-[10px] hover:bg-[#FFDC8B]"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add</span>
                </button>
              </div>

              {showAddPreset && (
                <form onSubmit={handleCreatePresetSubmit} className="mb-2 grid grid-cols-[1.2fr_1fr_1fr_auto] gap-1.5 rounded-md border-2 border-black bg-[#F8FAFC] p-2">
                  <input
                    type="text"
                    value={newPresetLabel}
                    onChange={(e) => setNewPresetLabel(e.target.value)}
                    placeholder="Label"
                    className="neo-input w-full px-2 py-1 text-[11px] font-sans"
                  />
                  <input
                    type="text"
                    value={newPresetStart}
                    onChange={(e) => setNewPresetStart(e.target.value)}
                    placeholder="Start"
                    className="neo-input w-full px-2 py-1 text-[11px]"
                  />
                  <input
                    type="text"
                    value={newPresetStop}
                    onChange={(e) => setNewPresetStop(e.target.value)}
                    placeholder="Stop"
                    className="neo-input w-full px-2 py-1 text-[11px]"
                  />
                  <button type="submit" className="neo-btn bg-[#99E885] px-2.5 py-1 text-[10.5px]">
                    Save
                  </button>
                </form>
              )}

              <div className="grid max-h-[104px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-3">
                {presets.map((p) => (
                  <div key={p.id} className="flex items-stretch gap-1">
                    <button
                      type="button"
                      onClick={() => onApplyPreset(p)}
                      className="neo-btn flex-1 truncate bg-white px-2 py-1 text-[10.5px] font-bold hover:bg-[#FFDC8B]"
                      title={`${formatFreq(p.startFreq)} – ${formatFreq(p.stopFreq)}`}
                    >
                      {p.label}
                    </button>
                    {!p.isDefault && (
                      <button
                        type="button"
                        onClick={() => void onDeletePreset(p.id)}
                        className="neo-btn bg-[#FE90E8] px-1.5"
                        aria-label="Delete preset"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-1 flex shrink-0 items-center justify-between">
                <span className="text-[11px] font-bold tracking-wide">SERIAL CONSOLE</span>
                <button
                  type="button"
                  onClick={() => void onClearLogs()}
                  className="text-[10px] font-bold underline hover:text-slate-600"
                >
                  Clear
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto rounded-md border-2 border-black bg-white p-2 font-mono text-[10.5px] leading-relaxed shadow-[2px_2px_0px_#000]">
                {logs.length === 0 ? (
                  <div className="text-slate-400">No logs recorded yet.</div>
                ) : (
                  logs.map((entry) => (
                    <div key={entry.id} className="break-words">
                      <span className="text-slate-400">
                        [{new Date(entry.createdAt).toLocaleTimeString()}]
                      </span>{' '}
                      <span
                        className={`font-bold ${
                          entry.direction === 'ERR'
                            ? 'text-rose-600'
                            : entry.direction === 'TX'
                              ? 'text-blue-700'
                              : entry.direction === 'RX'
                                ? 'text-emerald-700'
                                : 'text-slate-600'
                        }`}
                      >
                        {entry.direction}
                      </span>{' '}
                      <span className="text-black">{entry.message}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSend} className="mt-1.5 flex shrink-0 gap-1.5">
                <input
                  type="text"
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  placeholder="Command (info, vbat, frequencies, reset...)"
                  disabled={!device.connected}
                  className="neo-input flex-1 px-2 py-1 text-[11px] disabled:bg-slate-100"
                />
                <button
                  type="submit"
                  disabled={!device.connected}
                  className="neo-btn flex items-center gap-1 bg-[#F7CB46] px-2.5 py-1 text-[11px]"
                >
                  <Send className="h-3 w-3" />
                  <span>Send</span>
                </button>
              </form>
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!device.connected}
                onClick={() => void onTestConnection()}
                className="neo-btn flex items-center justify-center gap-1.5 bg-[#99E885] px-2 py-1 text-[11px] whitespace-nowrap"
              >
                <Usb className="h-3 w-3" />
                <span>TEST</span>
              </button>
              <button
                type="button"
                disabled={!device.connected}
                onClick={() => void onRebootDevice()}
                className="neo-btn flex items-center justify-center gap-1.5 bg-[#FE90E8] px-2 py-1 text-[11px] whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>REBOOT</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {showFwModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <div className="neo-panel w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between border-b-2 border-black bg-[#F7CB46] px-4 py-3 font-bold">
              <span>DFU Firmware Guide</span>
              <button type="button" onClick={() => setShowFwModal(false)} className="neo-btn bg-white px-2 py-0.5 text-xs">
                Close
              </button>
            </div>
            <div className="space-y-2 p-4 text-xs leading-relaxed">
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>Power off NanoVNA-H and disconnect SMA cables.</li>
                <li>Enter DFU mode: CONFIG → DFU → RESET AND ENTER DFU.</li>
                <li>Flash verified `.dfu` binary via STM32 DfuSe or WebDFU.</li>
                <li>Reconnect USB in NanoVNA Studio and re-run SOLT calibration.</li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
