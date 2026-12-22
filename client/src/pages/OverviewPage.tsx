import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Calendar, Plus, TrendingUp, Wallet } from 'lucide-react';
import { api } from '@/services/api';
import { formatCurrencyCents } from '@/utilities/format';
import type { Account, AppPage, Trade } from '@/types';

interface OverviewPageProps {
  accountId: string;
  onNavigate: (page: AppPage) => void;
  onNewTrade: () => void;
  onEditTrade: (id: string) => void;
}

export function OverviewPage({ accountId, onNavigate, onNewTrade, onEditTrade }: OverviewPageProps) {
  const { data: accounts = [] } = useQuery({ queryKey: ['accounts'], queryFn: api.getAccounts });
  const { data: recentTrades } = useQuery({
    queryKey: ['trades', 'recent', accountId],
    queryFn: () => api.getTrades({ accountId, page: 1, pageSize: 8 }),
  });
  const { data: analytics } = useQuery({
    queryKey: ['analytics', 'overview', accountId],
    queryFn: () => api.getAnalytics({ accountId }),
  });

  const totalBalance = accounts.reduce((acc, a) => acc + a.current_balance_cents, 0);
  const selectedAccount = accounts.find((a) => a.id === accountId);
  const summary = analytics?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Portfolio Overview</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
            {selectedAccount ? `${selectedAccount.name} • ${selectedAccount.account_type}` : 'All Trading Accounts'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('calendar')}
            className="flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold hover:bg-white/5"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            <Calendar className="h-4 w-4" /> Open Calendar
          </button>
          <button
            onClick={onNewTrade}
            className="flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
          >
            <Plus className="h-4 w-4" /> New Trade
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--tv-muted)' }}>
            <span>Current Balance</span>
            <Wallet className="h-4 w-4 text-[#3B82F6]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular">
            {formatCurrencyCents(selectedAccount ? selectedAccount.current_balance_cents : totalBalance)}
          </div>
        </div>

        <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--tv-muted)' }}>
            <span>All-Time Net P&L</span>
            <TrendingUp className="h-4 w-4 text-[#22C55E]" />
          </div>
          <div
            className={`mt-2 text-2xl font-bold font-mono-tabular ${
              (summary?.netPnlCents ?? 0) > 0
                ? 'text-[#22C55E]'
                : (summary?.netPnlCents ?? 0) < 0
                ? 'text-[#F43F5E]'
                : ''
            }`}
          >
            {formatCurrencyCents(summary?.netPnlCents ?? 0, { signed: true })}
          </div>
        </div>

        <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}>
          <div className="text-xs" style={{ color: 'var(--tv-muted)' }}>Win Rate</div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular">{summary?.winRate ?? 0}%</div>
          <div className="text-xs mt-1" style={{ color: 'var(--tv-muted)' }}>
            {summary?.totalClosedTrades ?? 0} closed trades
          </div>
        </div>

        <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}>
          <div className="text-xs" style={{ color: 'var(--tv-muted)' }}>Profit Factor</div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular">
            {summary?.profitFactor === null ? '∞' : (summary?.profitFactor ?? 0).toFixed(2)}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--tv-muted)' }}>
            Max DD: {summary?.maxDrawdownPct ?? 0}%
          </div>
        </div>
      </div>

      {/* Recent Trades */}
      <div className="rounded-xl border overflow-hidden" style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}>
        <div className="flex items-center justify-between border-b px-5 py-3.5" style={{ borderColor: 'var(--tv-border)' }}>
          <h2 className="text-sm font-semibold">Recent Trades</h2>
          <button
            onClick={() => onNavigate('history')}
            className="flex items-center gap-1 text-xs font-medium text-[#3B82F6] hover:underline"
          >
            View All <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {!recentTrades || recentTrades.items.length === 0 ? (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>
            No trades logged yet. Click <strong>New Trade</strong> or select a date on the calendar to begin.
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--tv-border)' }}>
            {recentTrades.items.map((t: Trade) => (
              <div
                key={t.id}
                onClick={() => onEditTrade(t.id)}
                className="flex items-center justify-between px-5 py-3 cursor-pointer hover:bg-white/5"
              >
                <div className="flex items-center gap-3 text-sm">
                  <span className="font-mono-tabular text-xs" style={{ color: 'var(--tv-muted)' }}>{t.trade_date}</span>
                  <span className="font-semibold">{t.symbol}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      t.direction === 'BUY' ? 'bg-[#22C55E]/15 text-[#22C55E]' : 'bg-[#F43F5E]/15 text-[#F43F5E]'
                    }`}
                  >
                    {t.direction}
                  </span>
                  {t.setup_name && <span className="text-xs" style={{ color: 'var(--tv-muted)' }}>{t.setup_name}</span>}
                </div>
                <span
                  className={`font-mono-tabular text-sm font-bold ${
                    t.status === 'Open'
                      ? 'text-[#3B82F6]'
                      : t.net_pnl_cents > 0
                      ? 'text-[#22C55E]'
                      : t.net_pnl_cents < 0
                      ? 'text-[#F43F5E]'
                      : ''
                  }`}
                >
                  {t.status === 'Open' ? 'Open' : formatCurrencyCents(t.net_pnl_cents, { signed: true })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
