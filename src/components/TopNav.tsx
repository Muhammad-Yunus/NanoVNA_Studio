import React from 'react';
import {
  Activity,
  BatteryCharging,
  Cpu,
  LayoutGrid,
  RefreshCw,
  Settings,
  Sliders,
  Usb,
} from 'lucide-react';
import type { AppPage, DeviceInfo } from '../../shared/types.ts';

interface TopNavProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  device: DeviceInfo;
  isSyncing: boolean;
  onConnectToggle: () => void;
  onOpenSettings: () => void;
  onSync: () => void;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'analysis', label: 'Analysis', icon: Activity },
  { id: 'calibration', label: 'Calibration', icon: Sliders },
  { id: 'device', label: 'Device Manager', icon: Cpu },
];

export const TopNav: React.FC<TopNavProps> = ({
  activePage,
  onNavigate,
  device,
  isSyncing,
  onConnectToggle,
  onOpenSettings,
  onSync,
}) => {
  const batteryText =
    device.connected && device.batteryMv !== null
      ? `${device.batteryPct ?? '—'}% [${(device.batteryMv / 1000).toFixed(2)}V]`
      : '—';

  return (
    <header className="shrink-0 border-b-2 border-black bg-white px-3 py-1.5">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
        {/* Left: Brand badge only */}
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="neo-btn shrink-0 bg-[#F7CB46] px-3 py-1 text-sm font-bold tracking-tight whitespace-nowrap text-black sm:text-[15px]"
        >
          NanoVNA Studio
        </button>

        {/* Center: Navigation tabs */}
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className={`neo-btn flex items-center gap-1.5 px-2.5 py-1 text-xs whitespace-nowrap sm:text-[13px] ${
                  active ? 'bg-[#99E885] text-black' : 'bg-white text-black hover:bg-[#F1F5F9]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: USB action, battery readout, settings, sync */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onConnectToggle}
            className={`neo-btn flex items-center gap-1.5 px-2.5 py-1 font-mono text-[11.5px] whitespace-nowrap ${
              device.connected ? 'bg-[#C0F7FE] text-black' : 'bg-[#FFDC8B] text-black'
            }`}
          >
            <Usb className="h-3.5 w-3.5 shrink-0" />
            <span>{device.connected ? `USB ${device.portLabel}` : 'Connect USB'}</span>
          </button>

          {device.connected && (
            <div className="neo-badge flex items-center gap-1.5 bg-white px-2 py-1 font-mono text-[11.5px] font-bold whitespace-nowrap tabular-nums">
              <BatteryCharging className="h-3.5 w-3.5 shrink-0" />
              <span>{batteryText}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="neo-btn flex items-center justify-center bg-white p-1.5 text-black hover:bg-[#F1F5F9]"
            title="Analyzer settings"
            aria-label="Analyzer settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            className="neo-btn flex items-center gap-1.5 bg-white px-2.5 py-1 text-[11.5px] whitespace-nowrap text-black hover:bg-[#C0F7FE]"
            title="Refresh device telemetry and SQLite records"
          >
            <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing' : 'Sync'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
