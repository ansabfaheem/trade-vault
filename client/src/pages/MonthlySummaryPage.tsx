import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/services/api';
import { MONTH_NAMES, formatCurrencyCents } from '@/utilities/format';

interface MonthlySummaryPageProps {
  accountId: string;
  year: number;
  month: number;
  onChangeYear: (y: number) => void;
  onChangeMonth: (m: number) => void;
  onBackToCalendar: () => void;
}

export function MonthlySummaryPage({
  accountId,
  year,
  month,
  onChangeYear,
  onChangeMonth,
  onBackToCalendar,
}: MonthlySummaryPageProps) {
  const { data, isLoading } = useQuery({
    queryKey: ['summary', 'monthly', accountId, year, month],
    queryFn: () => api.getMonthlySummary(accountId, year, month),
  });

  const prevMonth = () => {
    if (month === 1) {
      onChangeYear(year - 1);
      onChangeMonth(12);
    } else {
      onChangeMonth(month - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      onChangeYear(year + 1);
      onChangeMonth(1);
    } else {
      onChangeMonth(month + 1);
    }
  };

  const stats = data?.stats;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={prevMonth}
            className="rounded-lg border p-2 hover:bg-white/5"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h1 className="text-xl font-bold tracking-tight uppercase">
            {MONTH_NAMES[month - 1]} {year}
          </h1>
          <button
            onClick={nextMonth}
            className="rounded-lg border p-2 hover:bg-white/5"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={onBackToCalendar}
          className="rounded-lg border px-3.5 py-2 text-xs font-semibold hover:bg-white/5"
          style={{ borderColor: 'var(--tv-border)' }}
        >
          Back to Calendar
        </button>
      </div>

      {isLoading || !stats ? (
        <div className="py-16 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>
          Loading monthly summary...
        </div>
      ) : (
        <>
          {/* Primary 3x3 Hero Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard label="TOTAL TRADES" value={String(stats.totalClosedTrades)} sub={`${stats.totalOpenTrades} open`} />
            <StatCard label="WINS / LOSSES / BE" value={`${stats.winningTrades} / ${stats.losingTrades} / ${stats.breakevenTrades}`} />
            <StatCard label="WIN RATE" value={`${stats.winRate}%`} accent="blue" />

            <StatCard label="GROSS PROFIT" value={formatCurrencyCents(stats.grossProfitCents, { signed: true })} accent="profit" />
            <StatCard label="GROSS LOSS" value={formatCurrencyCents(stats.grossLossCents)} accent="loss" />
            <StatCard
              label="NET PROFIT"
              value={formatCurrencyCents(stats.netPnlCents, { signed: true })}
              accent={stats.netPnlCents > 0 ? 'profit' : stats.netPnlCents < 0 ? 'loss' : undefined}
            />

            <StatCard
              label="PROFIT FACTOR"
              value={stats.profitFactor === null ? '∞' : stats.profitFactor.toFixed(2)}
            />
            <StatCard
              label="AVERAGE R / TOTAL R"
              value={`${stats.avgRealizedR !== null ? `${stats.avgRealizedR}R` : '—'} / ${stats.totalR}R`}
            />
            <StatCard
              label="MAX DRAWDOWN"
              value={`${stats.maxDrawdownPct}% (${formatCurrencyCents(stats.maxDrawdownCents)})`}
              accent={stats.maxDrawdownCents > 0 ? 'loss' : undefined}
            />
          </div>

          {/* Secondary Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <MiniStat label="Starting Balance" value={formatCurrencyCents(stats.startingBalanceCents)} />
            <MiniStat label="Ending Balance" value={formatCurrencyCents(stats.endingBalanceCents)} />
            <MiniStat
              label="Monthly Return"
              value={`${stats.returnPct > 0 ? '+' : ''}${stats.returnPct}%`}
              color={stats.returnPct > 0 ? '#22C55E' : stats.returnPct < 0 ? '#F43F5E' : undefined}
            />
            <MiniStat label="Total Fees" value={formatCurrencyCents(stats.totalFeesCents)} />
            <MiniStat label="Avg Planned R:R" value={stats.avgPlannedRR !== null ? `1:${stats.avgPlannedRR}` : '—'} />

            <MiniStat label="Avg Winning Trade" value={formatCurrencyCents(stats.avgWinCents, { signed: true })} color="#22C55E" />
            <MiniStat label="Avg Losing Trade" value={formatCurrencyCents(stats.avgLossCents)} color="#F43F5E" />
            <MiniStat label="Largest Win" value={formatCurrencyCents(stats.largestWinCents, { signed: true })} color="#22C55E" />
            <MiniStat label="Largest Loss" value={formatCurrencyCents(stats.largestLossCents)} color="#F43F5E" />
            <MiniStat
              label="Best Pair"
              value={stats.mostProfitablePair ? `${stats.mostProfitablePair.symbol} (${formatCurrencyCents(stats.mostProfitablePair.netPnlCents, { signed: true })})` : '—'}
            />

            <MiniStat
              label="Best Trading Day"
              value={stats.bestDay ? `${stats.bestDay.date} (${formatCurrencyCents(stats.bestDay.netPnlCents, { signed: true })})` : '—'}
            />
            <MiniStat
              label="Worst Trading Day"
              value={stats.worstDay ? `${stats.worstDay.date} (${formatCurrencyCents(stats.worstDay.netPnlCents, { signed: true })})` : '—'}
            />
            <MiniStat
              label="Best Session"
              value={stats.mostProfitableSession ? `${stats.mostProfitableSession.session}` : '—'}
            />
          </div>

          {/* Daily Net P&L Bar Chart */}
          <div
            className="rounded-xl border p-5"
            style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
          >
            <h3 className="text-sm font-semibold mb-4">Daily Realized Net P&L</h3>
            {data.dailySeries.length === 0 ? (
              <div className="py-12 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>
                No closed trades in {MONTH_NAMES[month - 1]} {year}.
              </div>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,155,170,0.12)" />
                    <XAxis dataKey="date" tick={{ fill: '#929BAA', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#929BAA', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#171C25',
                        borderColor: '#262D38',
                        borderRadius: 8,
                        color: '#F3F4F6',
                      }}
                    />
                    <Bar dataKey="netPnl" name="Net P&L ($)" radius={[4, 4, 0, 0]}>
                      {data.dailySeries.map((entry, idx) => (
                        <Cell key={idx} fill={entry.netPnl >= 0 ? '#22C55E' : '#F43F5E'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: 'profit' | 'loss' | 'blue';
}) {
  const color =
    accent === 'profit'
      ? '#22C55E'
      : accent === 'loss'
      ? '#F43F5E'
      : accent === 'blue'
      ? '#3B82F6'
      : 'var(--tv-text)';

  return (
    <div
      className="rounded-xl border p-4 text-center"
      style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
        {label}
      </div>
      <div className="mt-2 text-2xl font-bold font-mono-tabular" style={{ color }}>
        {value}
      </div>
      {sub && (
        <div className="mt-1 text-xs" style={{ color: 'var(--tv-muted)' }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div
      className="rounded-xl border p-3.5"
      style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
    >
      <div className="text-[11px]" style={{ color: 'var(--tv-muted)' }}>
        {label}
      </div>
      <div
        className="mt-1 text-sm font-semibold font-mono-tabular truncate"
        style={{ color: color || 'var(--tv-text)' }}
      >
        {value}
      </div>
    </div>
  );
}
