import React, { useState } from 'react';
import { Save, X } from 'lucide-react';

interface SaveSnapshotModalProps {
  open: boolean;
  defaultName: string;
  onClose: () => void;
  onConfirm: (name: string, notes: string) => Promise<void>;
}

export const SaveSnapshotModal: React.FC<SaveSnapshotModalProps> = ({ open, defaultName, onClose, onConfirm }) => {
  const [name, setName] = useState(defaultName);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setName(defaultName);
      setNotes('');
      setError(null);
    }
  }, [open, defaultName]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a snapshot name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onConfirm(trimmed, notes.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save snapshot.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label="Save sweep snapshot">
      <form onSubmit={handleSubmit} className="neo-panel w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between border-b-2 border-black bg-[#99E885] px-4 py-3">
          <div className="font-bold tracking-tight text-black">SAVE SWEEP SNAPSHOT</div>
          <button type="button" onClick={onClose} className="neo-btn flex h-8 w-8 items-center justify-center bg-white" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <div>
            <label htmlFor="snap-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wide">
              Snapshot Name
            </label>
            <input
              id="snap-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="neo-input w-full px-3 py-2 text-sm font-sans"
              placeholder="e.g., 433 MHz Whip Tuned"
              autoFocus
            />
          </div>
          <div>
            <label htmlFor="snap-notes" className="mb-1.5 block text-xs font-bold uppercase tracking-wide">
              Notes (Optional)
            </label>
            <textarea
              id="snap-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="neo-input w-full resize-none px-3 py-2 text-sm font-sans"
              placeholder="Feedline length, connector, or environment notes..."
            />
          </div>
          {error && <div className="rounded border-2 border-black bg-[#FE90E8] px-3 py-2 text-xs font-bold">{error}</div>}
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="neo-btn bg-white px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="neo-btn flex items-center gap-1.5 bg-[#F7CB46] px-4 py-2 text-xs">
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save to SQLite'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
