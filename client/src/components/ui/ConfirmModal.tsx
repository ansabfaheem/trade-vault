import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div
        className="w-full max-w-md rounded-xl border p-5 shadow-2xl"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {danger && (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F43F5E]/15 text-[#F43F5E]">
                <AlertTriangle className="h-5 w-5" />
              </div>
            )}
            <h3 className="text-base font-semibold" style={{ color: 'var(--tv-text)' }}>
              {title}
            </h3>
          </div>
          <button
            onClick={onCancel}
            className="rounded-lg p-1 opacity-60 hover:opacity-100"
            style={{ color: 'var(--tv-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--tv-muted)' }}>
          {description}
        </p>

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors hover:opacity-80"
            style={{ borderColor: 'var(--tv-border)', color: 'var(--tv-text)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium text-white transition-colors ${
              danger ? 'bg-[#F43F5E] hover:bg-[#E11D48]' : 'bg-[#3B82F6] hover:bg-[#2563EB]'
            } disabled:opacity-50`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
