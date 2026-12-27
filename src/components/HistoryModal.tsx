import React, { useState } from 'react';
import { Check, Edit3, FolderOpen, Layers, Trash2, X } from 'lucide-react';
import type { SweepRecord } from '../../shared/types.ts';
import { formatFreq } from '../lib/rfMath.ts';

interface HistoryModalProps {
  open: boolean;
  sweeps: SweepRecord[];
  onClose: () => void;
  onLoadSweep: (id: number) => Promise<void>;
  onLoadAsMemory: (id: number) => Promise<void>;
  onRenameSweep: (id: number, name: string) => Promise<void>;
  onDeleteSweep: (id: number) => Promise<void>;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  open,
  sweeps,
  onClose,
  onLoadSweep,
  onLoadAsMemory,
  onRenameSweep,
  onDeleteSweep,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  if (!open) return null;

  const commitRename = async (id: number) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    setBusyId(id);
    try {
      await onRenameSweep(id, trimmed);
    } finally {
      setBusyId(null);
      setEditingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Saved sweep history">
      <div className="neo-panel flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b-2 border-black bg-[#F7CB46] px-4 py-3">
          <div className="font-bold tracking-tight text-black">SAVED SWEEP HISTORY (SQLite)</div>
          <button
            type="button"
            onClick={onClose}
            className="neo-btn flex h-8 w-8 items-center justify-center bg-white text-black"
            aria-label="Close history"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {sweeps.length === 0 ? (
            <div className="rounded-md border-2 border-dashed border-black bg-[#F8FAFC] p-8 text-center text-sm font-medium text-slate-600">
              No saved sweeps yet. Use &quot;Save Snapshot&quot; on the Dashboard to persist measurements to SQLite.
            </div>
          ) : (
            <div className="space-y-3">
              {sweeps.map((sw) => {
                const isEditing = editingId === sw.id;
                const isBusy = busyId === sw.id;
                return (
                  <div
                    key={sw.id}
                    className="flex flex-col gap-3 rounded-md border-2 border-black bg-white p-3 shadow-[2px_2px_0px_#000] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void commitRename(sw.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="neo-input w-full px-2 py-1 text-sm font-sans"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void commitRename(sw.id)}
                            className="neo-btn bg-[#99E885] p-1.5"
                            aria-label="Confirm rename"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="truncate font-bold text-black">{sw.name}</div>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-700 tabular-nums">
                        <span>
                          {formatFreq(sw.startFreq)} – {formatFreq(sw.stopFreq)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{sw.points} pts</span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(sw.createdAt).toLocaleString()}</span>
                      </div>
                      {sw.notes && <p className="mt-1 text-xs text-slate-600">{sw.notes}</p>}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(sw.id);
                          try {
                            await onLoadSweep(sw.id);
                            onClose();
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="neo-btn flex items-center gap-1 bg-[#99E885] px-2.5 py-1 text-xs whitespace-nowrap"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        <span>Load</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(sw.id);
                          try {
                            await onLoadAsMemory(sw.id);
                            onClose();
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="neo-btn flex items-center gap-1 bg-[#C0F7FE] px-2.5 py-1 text-xs whitespace-nowrap"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>MEM_0</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingId(sw.id);
                          setEditName(sw.name);
                        }}
                        className="neo-btn flex items-center justify-center bg-white p-1.5"
                        title="Rename sweep"
                        aria-label="Rename sweep"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(sw.id);
                          try {
                            await onDeleteSweep(sw.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="neo-btn flex items-center justify-center bg-[#FE90E8] p-1.5"
                        title="Delete sweep"
                        aria-label="Delete sweep"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
