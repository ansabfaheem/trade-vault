import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { api } from '@/services/api';
import { formatCurrencyCents } from '@/utilities/format';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/ToastProvider';

export function PlaybookPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rulesText, setRulesText] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: strategies = [], isLoading } = useQuery({
    queryKey: ['strategies'],
    queryFn: api.getStrategies,
  });

  const createMutation = useMutation({
    mutationFn: api.createStrategy,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['strategies'] });
      setCreating(false);
      setName('');
      setDescription('');
      setRulesText('');
      toast('Strategy added to Playbook');
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteStrategy,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['strategies'] });
      setDeleteId(null);
      toast('Strategy deleted');
    },
  });

  const inputStyle = { backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Trading Playbook</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
            Document your setups, entry rules, and track live strategy performance
          </p>
        </div>
        <button
          onClick={() => setCreating((c) => !c)}
          className="flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
        >
          <Plus className="h-4 w-4" /> New Strategy
        </button>
      </div>

      {creating && (
        <div
          className="rounded-xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
        >
          <h3 className="text-sm font-semibold">Create Playbook Strategy</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Strategy Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. London Session Liquidity Sweep"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary of market conditions"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={inputStyle}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>
              Execution Rules (one per line)
            </label>
            <textarea
              rows={4}
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
              placeholder={"1. HTF bias aligned on 4H\n2. Asian range sweep at London open\n3. 5m BOS + FVG entry"}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setCreating(false)}
              className="rounded-lg border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--tv-border)' }}
            >
              Cancel
            </button>
            <button
              onClick={() =>
                createMutation.mutate({
                  name,
                  description,
                  rules: rulesText
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="rounded-lg bg-[#3B82F6] px-4 py-1.5 text-xs font-semibold text-white"
            >
              Save Strategy
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="py-12 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>Loading strategies...</div>
      ) : strategies.length === 0 ? (
        <div
          className="rounded-xl border border-dashed py-16 text-center space-y-2"
          style={{ borderColor: 'var(--tv-border)', color: 'var(--tv-muted)' }}
        >
          <BookOpen className="h-8 w-8 mx-auto opacity-50" />
          <p className="text-sm font-medium">Your Trading Playbook is empty</p>
          <p className="text-xs">Create a strategy to link trades and measure setup win rates.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {strategies.map((s) => {
            const closed = Number(s.closed_trades || 0);
            const wins = Number(s.winning_trades || 0);
            const wr = closed > 0 ? Math.round((wins / closed) * 100) : 0;
            const net = Number(s.net_pnl_cents || 0);
            let rules: string[] = [];
            try {
              rules = JSON.parse(s.rules_json || '[]');
            } catch {
              rules = [];
            }

            return (
              <div
                key={s.id}
                className="rounded-xl border p-5 space-y-3"
                style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">{s.name}</h3>
                    {s.description && (
                      <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>{s.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => setDeleteId(s.id)}
                    className="rounded p-1.5 text-[#F43F5E] hover:bg-[#F43F5E]/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border p-3 text-center" style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}>
                  <div>
                    <div className="text-[10px] uppercase" style={{ color: 'var(--tv-muted)' }}>Trades</div>
                    <div className="text-sm font-bold font-mono-tabular">{closed}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase" style={{ color: 'var(--tv-muted)' }}>Win Rate</div>
                    <div className="text-sm font-bold font-mono-tabular">{wr}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase" style={{ color: 'var(--tv-muted)' }}>Net P&L</div>
                    <div className={`text-sm font-bold font-mono-tabular ${net > 0 ? 'text-[#22C55E]' : net < 0 ? 'text-[#F43F5E]' : ''}`}>
                      {formatCurrencyCents(net, { signed: true })}
                    </div>
                  </div>
                </div>

                {rules.length > 0 && (
                  <ul className="space-y-1 text-xs list-disc pl-4" style={{ color: 'var(--tv-muted)' }}>
                    {rules.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteId)}
        title="Delete Strategy"
        description="Delete this playbook strategy? Existing trades will remain intact."
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteId(null)}
        onConfirm={() => deleteId && deleteMutation.mutate(deleteId)}
      />
    </div>
  );
}
