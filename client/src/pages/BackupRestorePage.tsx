import React, { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Download, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { api } from '@/services/api';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/ToastProvider';

export function BackupRestorePage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [restoreTargetFilename, setRestoreTargetFilename] = useState<string | null>(null);
  const [restoreUploadFile, setRestoreUploadFile] = useState<File | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ['backups'], queryFn: api.getBackups });

  const backupMutation = useMutation({
    mutationFn: api.createBackup,
    onSuccess: (info) => {
      queryClient.invalidateQueries({ queryKey: ['backups'] });
      toast(`Backup created: ${info.filename}`);
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  const restoreExistingMutation = useMutation({
    mutationFn: api.restoreExistingBackup,
    onSuccess: (res) => {
      setRestoreTargetFilename(null);
      queryClient.invalidateQueries();
      toast(`Restored ${res.counts.trades} trades safely (safety backup: ${res.safetyBackupFilename})`);
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  const restoreUploadMutation = useMutation({
    mutationFn: api.restoreUploadedBackup,
    onSuccess: (res) => {
      setRestoreUploadFile(null);
      queryClient.invalidateQueries();
      toast(`Restored ${res.counts.trades} trades safely (safety backup: ${res.safetyBackupFilename})`);
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Backup & Restore</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
            Local folder: <span className="font-mono-tabular">{data?.directory || 'backups/'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => backupMutation.mutate()}
            disabled={backupMutation.isPending}
            className="flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50"
          >
            <Archive className="h-4 w-4" />
            {backupMutation.isPending ? 'Creating Backup...' : 'Backup Now'}
          </button>

          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold hover:bg-white/5"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            <Upload className="h-4 w-4" /> Restore from ZIP
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setRestoreUploadFile(f);
            }}
          />
        </div>
      </div>

      {/* Exports */}
      <div
        className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        <div className="flex items-center gap-2.5 text-sm">
          <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
          <div>
            <div className="font-semibold">Portable Data Exports</div>
            <div className="text-xs" style={{ color: 'var(--tv-muted)' }}>
              Export your complete trading ledger in CSV (Excel) or structured JSON format
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/export/csv"
            download
            className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-white/5"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <a
            href="/api/export/json"
            download
            className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-white/5"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </a>
        </div>
      </div>

      {/* Backup History */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        <div className="border-b px-5 py-3.5 text-sm font-semibold" style={{ borderColor: 'var(--tv-border)' }}>
          Local Backup History
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>Loading backups...</div>
        ) : !data?.backups || data.backups.length === 0 ? (
          <div className="p-10 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>
            No backups created yet. Click <strong>Backup Now</strong> to create a full ZIP archive.
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--tv-border)' }}>
            {data.backups.map((b) => (
              <div key={b.filename} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                <div>
                  <div className="font-semibold font-mono-tabular">{b.filename}</div>
                  <div className="mt-0.5" style={{ color: 'var(--tv-muted)' }}>
                    {(b.size / 1024).toFixed(1)} KB • {new Date(b.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/backups/${encodeURIComponent(b.filename)}/download`}
                    download
                    className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 hover:bg-white/5"
                    style={{ borderColor: 'var(--tv-border)' }}
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                  <button
                    onClick={() => setRestoreTargetFilename(b.filename)}
                    className="flex items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 py-1.5 text-amber-400 hover:bg-amber-500/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(restoreTargetFilename)}
        title="Restore Backup Archive"
        description={`Restore from "${restoreTargetFilename}"? A safety backup of your current database and screenshots will be created automatically before restoring.`}
        confirmLabel="Restore Safely"
        danger
        loading={restoreExistingMutation.isPending}
        onCancel={() => setRestoreTargetFilename(null)}
        onConfirm={() => restoreTargetFilename && restoreExistingMutation.mutate(restoreTargetFilename)}
      />

      <ConfirmModal
        open={Boolean(restoreUploadFile)}
        title="Restore Uploaded ZIP Backup"
        description={`Restore from "${restoreUploadFile?.name}"? A safety backup of your current data will be created automatically before restoring.`}
        confirmLabel="Restore Safely"
        danger
        loading={restoreUploadMutation.isPending}
        onCancel={() => setRestoreUploadFile(null)}
        onConfirm={() => restoreUploadFile && restoreUploadMutation.mutate(restoreUploadFile)}
      />
    </div>
  );
}
