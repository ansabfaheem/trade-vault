import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/services/api';
import { formatCurrencyCents, getLocalTodayIso, shiftIsoDate } from '@/utilities/format';

interface AnalyticsPageProps {
  accountId: string;
}

type DatePreset = 'all' | 'today' | 'week' | 'month' | 'prev_month' | 'quarter' | 'year' | 'custom';

export function AnalyticsPage({ accountId }: AnalyticsPageProps) {
  const [preset, setPreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [symbol, setSymbol] = useState('all');
  const [strategyId, setStrategyId] = useState('all');
  const [session, setSession] = useState('all');
  const [direction, setDirection] = useState('all');
  const [timeframe, setTimeframe] = useState('all');
  const [outcome, setOutcome] = useState('all');

  const { fromDate, toDate } = useMemo(() => {
    const today = getLocalTodayIso();
    const now = new Date();
    if (preset === 'today') return { fromDate: today, toDate: today };
    if (preset === 'week') return { fromDate: shiftIsoDate(today, -6), toDate: today };
    if (preset === 'month') {
      const mStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      return { fromDate: mStart, toDate: today };
    }
    if (preset === 'prev_month') {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      const f = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-01`;
      const t = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
      return { fromDate: f, toDate: t };
    }
    if (preset === 'quarter') {
      const qMonth = Math.floor(now.getMonth() / 3) * 3 + 1;
      return { fromDate: `${now.getFullYear()}-${String(qMonth).padStart(2, '0')}-01`, toDate: today };
    }
    if (preset === 'year') {
      return { fromDate: `${now.getFullYear()}-01-01`, toDate: today };
    }
    if (preset === 'custom') {
      return { fromDate: customFrom || undefined, toDate: customTo || undefined };
    }
    return { fromDate: undefined, toDate: undefined };
  }, [preset, customFrom, customTo]);

  const { data: instruments = [] } = useQuery({ queryKey: ['instruments'], queryFn: api.getInstruments });
  const { data: strategies = [] } = useQuery({ queryKey: ['strategies'], queryFn: api.getStrategies });

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', accountId, fromDate, toDate, symbol, strategyId, session, direction, timeframe, outcome],
    queryFn: () =>
      api.getAnalytics({
        accountId,
        fromDate,
        toDate,
        symbol,
        strategyId,
        session,
        direction,
        timeframe,
        outcome: outcome === 'all' ? undefined : outcome,
      }),
  });

  const summary = data?.summary;
  const winLossPie = summary
    ? [
        { name: 'Wins', value: summary.winningTrades, color: '#22C55E' },
        { name: 'Losses', value: summary.losingTrades, color: '#F43F5E' },
        { name: 'Breakeven', value: summary.breakevenTrades, color: '#929BAA' },
      ].filter((x) => x.value > 0)
    : [];

  const selectStyle = { backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' };
  const tooltipStyle = { backgroundColor: '#171C25', borderColor: '#262D38', borderRadius: 8, color: '#F3F4F6' };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Trading Analytics</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
          Real-time performance metrics computed directly from your SQLite trade ledger
        </p>
      </div>

      {/* Filters Bar */}
      <div
        className="flex flex-wrap items-center gap-2.5 rounded-xl border p-3"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        <select value={preset} onChange={(e) => setPreset(e.target.value as DatePreset)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={selectStyle}>
          <option value="all">All Time</option>
          <option value="today">Today</option>
          <option value="week">This Week</option>
          <option value="month">This Month</option>
          <option value="prev_month">Previous Month</option>
          <option value="quarter">This Quarter</option>
          <option value="year">This Year</option>
          <option value="custom">Custom Range</option>
        </select>

        {preset === 'custom' && (
          <>
            <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="rounded-lg border px-2 py-1 text-xs" style={selectStyle} />
            <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="rounded-lg border px-2 py-1 text-xs" style={selectStyle} />
          </>
        )}

        <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={selectStyle}>
          <option value="all">All Pairs</option>
          {instruments.map((i) => (
            <option key={i.id} value={i.symbol}>{i.symbol}</option>
          ))}
        </select>

        <select value={strategyId} onChange={(e) => setStrategyId(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={selectStyle}>
          <option value="all">All Strategies</option>
          {strategies.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>

        <select value={session} onChange={(e) => setSession(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={selectStyle}>
          <option value="all">All Sessions</option>
          <option value="Asian">Asian</option>
          <option value="London">London</option>
          <option value="New York">New York</option>
          <option value="London and New York overlap">London & NY Overlap</option>
        </select>

        <select value={direction} onChange={(e) => setDirection(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={selectStyle}>
          <option value="all">Buy & Sell</option>
          <option value="BUY">Buy Only</option>
          <option value="SELL">Sell Only</option>
        </select>

        <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={selectStyle}>
          <option value="all">All Timeframes</option>
          {['1m', '5m', '15m', '30m', '1h', '4h', '1D'].map((tf) => (
            <option key={tf} value={tf}>{tf}</option>
          ))}
        </select>

        <select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={selectStyle}>
          <option value="all">All Outcomes</option>
          <option value="win">Winning Trades</option>
          <option value="loss">Losing Trades</option>
        </select>
      </div>

      {isLoading || !data ? (
        <div className="py-16 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>
          Computing analytics...
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <KpiCard label="Net P&L" value={formatCurrencyCents(summary.netPnlCents, { signed: true })} color={summary.netPnlCents >= 0 ? '#22C55E' : '#F43F5E'} />
            <KpiCard label="Win Rate" value={`${summary.winRate}%`} />
            <KpiCard label="Profit Factor" value={summary.profitFactor === null ? '∞' : summary.profitFactor.toFixed(2)} />
            <KpiCard label="Max Drawdown" value={`${summary.maxDrawdownPct}%`} color="#F43F5E" />
            <KpiCard label="Max Win Streak" value={String(data.streaks.maxWinStreak)} color="#22C55E" />
            <KpiCard label="Max Loss Streak" value={String(data.streaks.maxLossStreak)} color="#F43F5E" />
          </div>

          {/* Equity Curve & Drawdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Account Equity Curve ($)">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.equityCurve}>
                  <defs>
                    <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,155,170,0.12)" />
                  <XAxis dataKey="date" tick={{ fill: '#929BAA', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#929BAA', fontSize: 10 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="equity" stroke="#3B82F6" fill="url(#eqGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Drawdown Curve ($)">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.equityCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,155,170,0.12)" />
                  <XAxis dataKey="date" tick={{ fill: '#929BAA', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#929BAA', fontSize: 10 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="drawdown" stroke="#F43F5E" fill="rgba(244,63,94,0.2)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Cumulative P&L & Win/Loss Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <ChartCard title="Cumulative Realized P&L ($)">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.equityCurve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,155,170,0.12)" />
                    <XAxis dataKey="date" tick={{ fill: '#929BAA', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#929BAA', fontSize: 10 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area type="monotone" dataKey="cumulativePnl" stroke="#22C55E" fill="rgba(34,197,94,0.15)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            <ChartCard title="Win / Loss Distribution">
              {winLossPie.length === 0 ? (
                <EmptyChart />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={winLossPie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3}>
                      {winLossPie.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </div>

          {/* Daily, Monthly, Yearly P&L */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <ChartCard title="Daily P&L ($)">
              <PnlBarChart data={data.dailyPnl} xKey="date" yKey="pnl" tooltipStyle={tooltipStyle} />
            </ChartCard>
            <ChartCard title="Monthly P&L ($)">
              <PnlBarChart data={data.monthlyPnl} xKey="month" yKey="pnl" tooltipStyle={tooltipStyle} />
            </ChartCard>
            <ChartCard title="Yearly P&L ($)">
              <PnlBarChart data={data.yearlyPnl} xKey="year" yKey="pnl" tooltipStyle={tooltipStyle} />
            </ChartCard>
          </div>

          {/* Pair, Session, Strategy, Weekday */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Performance by Currency Pair ($)">
              <PnlBarChart data={data.byPair} xKey="name" yKey="pnl" tooltipStyle={tooltipStyle} />
            </ChartCard>
            <ChartCard title="Performance by Trading Session ($)">
              <PnlBarChart data={data.bySession} xKey="name" yKey="pnl" tooltipStyle={tooltipStyle} />
            </ChartCard>
            <ChartCard title="Performance by Weekday ($)">
              <PnlBarChart data={data.byWeekday} xKey="name" yKey="pnl" tooltipStyle={tooltipStyle} />
            </ChartCard>
            <ChartCard title="Performance by Entry Hour ($)">
              <PnlBarChart data={data.byHour} xKey="hour" yKey="pnl" tooltipStyle={tooltipStyle} />
            </ChartCard>
            <ChartCard title="Performance by Strategy ($)">
              <PnlBarChart data={data.byStrategy} xKey="name" yKey="pnl" tooltipStyle={tooltipStyle} />
            </ChartCard>
            <ChartCard title="Realized R-Multiple Distribution">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.rrDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,155,170,0.12)" />
                  <XAxis dataKey="bucket" tick={{ fill: '#929BAA', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#929BAA', fontSize: 10 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-xl border p-3.5" style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}>
      <div className="text-[11px]" style={{ color: 'var(--tv-muted)' }}>{label}</div>
      <div className="mt-1 text-lg font-bold font-mono-tabular" style={{ color: color || 'var(--tv-text)' }}>
        {value}
      </div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}>
      <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--tv-muted)' }}>
        {title}
      </h3>
      <div className="h-64">{children}</div>
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--tv-muted)' }}>
      No closed trades in range
    </div>
  );
}

function PnlBarChart({
  data,
  xKey,
  yKey,
  tooltipStyle,
}: {
  data: any[];
  xKey: string;
  yKey: string;
  tooltipStyle: any;
}) {
  if (!data || data.length === 0) return <EmptyChart />;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,155,170,0.12)" />
        <XAxis dataKey={xKey} tick={{ fill: '#929BAA', fontSize: 10 }} />
        <YAxis tick={{ fill: '#929BAA', fontSize: 10 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey={yKey} radius={[4, 4, 0, 0]}>
          {data.map((entry, idx) => (
            <Cell key={idx} fill={entry[yKey] >= 0 ? '#22C55E' : '#F43F5E'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
