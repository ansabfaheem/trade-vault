import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/ToastProvider';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings });

  const [theme, setTheme] = useState('dark');
  const [weekStart, setWeekStart] = useState('monday');
  const [showTradeCount, setShowTradeCount] = useState('true');
  const [pnlGrouping, setPnlGrouping] = useState('closing_date');
  const [autoDailyBackup, setAutoDailyBackup] = useState('true');
  const [backupFolder, setBackupFolder] = useState('');

  useEffect(() => {
    if (!settings) return;
    setTheme(settings.theme || 'dark');
    setWeekStart(settings.week_start || 'monday');
    setShowTradeCount(settings.show_trade_count || 'true');
    setPnlGrouping(settings.pnl_grouping || 'closing_date');
    setAutoDailyBackup(settings.auto_daily_backup || 'true');
    setBackupFolder(settings.backup_folder || '');
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: api.updateSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['summary'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast('Settings saved');
    },
  });

  const inputStyle = { backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Settings</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
          Customize calendar behavior, theme, P&L reporting, and backup preferences
        </p>
      </div>

      <div
        className="rounded-xl border p-6 space-y-5"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--tv-muted)' }}>
              Interface Theme
            </label>
            <select value={theme} onChange={(e) => setTheme(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
              <option value="dark">Premium Dark Mode</option>
              <option value="light">Clean Light Mode</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--tv-muted)' }}>
              Calendar Week Start
            </label>
            <select value={weekStart} onChange={(e) => setWeekStart(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--tv-muted)' }}>
              Calendar Trade Count Display
            </label>
            <select value={showTradeCount} onChange={(e) => setShowTradeCount(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
              <option value="true">Show trade count on date cards</option>
              <option value="false">Hide trade count (dollar-only calendar)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--tv-muted)' }}>
              Realized P&L Date Grouping
            </label>
            <select value={pnlGrouping} onChange={(e) => setPnlGrouping(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
              <option value="closing_date">By Closing Date (Default)</option>
              <option value="trade_date">By Entry Date</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--tv-muted)' }}>
              Automatic Daily Backup on Launch
            </label>
            <select value={autoDailyBackup} onChange={(e) => setAutoDailyBackup(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--tv-muted)' }}>
              Custom Backup Folder (optional)
            </label>
            <input
              type="text"
              value={backupFolder}
              onChange={(e) => setBackupFolder(e.target.value)}
              placeholder="Default: ./backups"
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            />
          </div>
        </div>

        <div className="pt-3 border-t flex justify-end" style={{ borderColor: 'var(--tv-border)' }}>
          <button
            onClick={() =>
              saveMutation.mutate({
                theme,
                week_start: weekStart,
                show_trade_count: showTradeCount,
                pnl_grouping: pnlGrouping,
                auto_daily_backup: autoDailyBackup,
                backup_folder: backupFolder,
              })
            }
            disabled={saveMutation.isPending}
            className="flex items-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2563EB]"
          >
            <Save className="h-4 w-4" /> Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
