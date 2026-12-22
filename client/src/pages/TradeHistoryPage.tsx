import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  Columns,
  Copy,
  Download,
  Edit3,
  Image as ImageIcon,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '@/services/api';
import type { Trade } from '@/types';
import { formatCurrencyCents, formatTimeFromDatetime } from '@/utilities/format';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/ToastProvider';

interface TradeHistoryPageProps {
  accountId: string;
  onEditTrade: (id: string) => void;
}

const ALL_COLUMNS = [
  { key: 'id', label: 'ID' },
  { key: 'date', label: 'Date' },
  { key: 'time', label: 'Time' },
  { key: 'pair', label: 'Pair' },
  { key: 'direction', label: 'Dir' },
  { key: 'setup', label: 'Setup' },
  { key: 'timeframe', label: 'TF' },
  { key: 'entry', label: 'Entry' },
  { key: 'sl', label: 'SL' },
  { key: 'tp', label: 'TP' },
  { key: 'exit', label: 'Exit' },
  { key: 'risk_pct', label: 'Risk %' },
  { key: 'risk_amt', label: 'Risk $' },
  { key: 'rr', label: 'R:R' },
  { key: 'outcome', label: 'Outcome' },
  { key: 'realized_r', label: 'Realized R' },
  { key: 'session', label: 'Session' },
  { key: 'screenshots', label: 'Img' },
  { key: 'account', label: 'Account' },
];

export function TradeHistoryPage({ accountId, onEditTrade }: TradeHistoryPageProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [symbol, setSymbol] = useState('all');
  const [direction, setDirection] = useState('all');
  const [outcome, setOutcome] = useState('all');
  const [session, setSession] = useState('all');
  const [sortBy, setSortBy] = useState('entry_datetime');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showColsMenu, setShowColsMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('tradevault_history_cols');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // ignore
      }
    }
    return {
      date: true,
      time: true,
      pair: true,
      direction: true,
      setup: true,
      timeframe: true,
      risk_amt: true,
      rr: true,
      outcome: true,
      realized_r: true,
      session: true,
      screenshots: true,
      account: true,
    };
  });
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  const { data: instruments = [] } = useQuery({ queryKey: ['instruments'], queryFn: api.getInstruments });
  const { data, isLoading } = useQuery({
    queryKey: ['trades', 'history', accountId, search, symbol, direction, outcome, session, sortBy, sortDir, page],
    queryFn: () =>
      api.getTrades({
        accountId,
        search,
        symbol,
        direction,
        outcome: outcome === 'all' ? undefined : outcome,
        session,
        sortBy,
        sortDir,
        page,
        pageSize: 25,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteTrade,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      setDeleteTarget(null);
      toast('Trade deleted');
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: api.duplicateTrade,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      toast('Trade duplicated');
    },
  });

  const toggleCol = (key: string) => {
    setVisibleCols((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem('tradevault_history_cols', JSON.stringify(next));
      return next;
    });
  };

  const toggleSort = (col: string) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const handleBulkDelete = async () => {
    for (const id of selectedIds) {
      await api.deleteTrade(id);
    }
    setSelectedIds([]);
    setBulkDeleteConfirm(false);
    queryClient.invalidateQueries({ queryKey: ['trades'] });
    queryClient.invalidateQueries({ queryKey: ['calendar'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    toast('Selected trades deleted');
  };

  const trades = data?.items || [];
  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / 25));

  return (
    <div className="space-y-4">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Trade History</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
            {data?.total ?? 0} total matching trades
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              onClick={() => setBulkDeleteConfirm(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#F43F5E] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete ({selectedIds.length})
            </button>
          )}
          <div className="relative">
            <button
              onClick={() => setShowColsMenu((s) => !s)}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-white/5"
              style={{ borderColor: 'var(--tv-border)' }}
            >
              <Columns className="h-3.5 w-3.5" /> Columns
            </button>
            {showColsMenu && (
              <div
                className="absolute right-0 top-full z-40 mt-1.5 w-48 rounded-xl border p-2 shadow-xl space-y-1 max-h-72 overflow-y-auto"
                style={{ backgroundColor: 'var(--tv-elevated)', borderColor: 'var(--tv-border)' }}
              >
                {ALL_COLUMNS.map((c) => (
                  <label key={c.key} className="flex items-center gap-2 px-2 py-1 text-xs cursor-pointer hover:bg-white/5 rounded">
                    <input
                      type="checkbox"
                      checked={Boolean(visibleCols[c.key])}
                      onChange={() => toggleCol(c.key)}
                    />
                    {c.label}
                  </label>
                ))}
              </div>
            )}
          </div>
          <a
            href={`/api/export/csv?accountId=${encodeURIComponent(accountId)}`}
            download
            className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-white/5"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV / Excel
          </a>
        </div>
      </div>

      {/* Filters */}
      <div
        className="flex flex-wrap items-center gap-2.5 rounded-xl border p-3"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        <div className="flex items-center gap-2 flex-1 min-w-[200px] rounded-lg border px-3 py-1.5" style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-bg)' }}>
          <Search className="h-4 w-4 opacity-50" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search pair, setup, trade name..."
            className="w-full bg-transparent text-xs focus:outline-none"
          />
        </div>

        <select
          value={symbol}
          onChange={(e) => {
            setSymbol(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border px-2.5 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
        >
          <option value="all">All Pairs</option>
          {instruments.map((i) => (
            <option key={i.id} value={i.symbol}>{i.symbol}</option>
          ))}
        </select>

        <select
          value={direction}
          onChange={(e) => {
            setDirection(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border px-2.5 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
        >
          <option value="all">All Directions</option>
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
        </select>

        <select
          value={outcome}
          onChange={(e) => {
            setOutcome(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border px-2.5 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
        >
          <option value="all">All Outcomes</option>
          <option value="win">Winners</option>
          <option value="loss">Losers</option>
          <option value="breakeven">Breakeven</option>
        </select>

        <select
          value={session}
          onChange={(e) => {
            setSession(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border px-2.5 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
        >
          <option value="all">All Sessions</option>
          <option value="Asian">Asian</option>
          <option value="London">London</option>
          <option value="New York">New York</option>
          <option value="London and New York overlap">London & NY Overlap</option>
        </select>
      </div>

      {/* Table */}
      <div
        className="rounded-xl border overflow-x-auto"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead className="border-b uppercase tracking-wider" style={{ borderColor: 'var(--tv-border)', color: 'var(--tv-muted)', backgroundColor: 'var(--tv-elevated)' }}>
            <tr>
              <th className="p-3 w-8">
                <input
                  type="checkbox"
                  checked={trades.length > 0 && selectedIds.length === trades.length}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? trades.map((t) => t.id) : [])
                  }
                />
              </th>
              {visibleCols.id && <th className="p-3">ID</th>}
              {visibleCols.date && (
                <th className="p-3 cursor-pointer" onClick={() => toggleSort('trade_date')}>
                  <span className="inline-flex items-center gap-1">Date <ArrowUpDown className="h-3 w-3" /></span>
                </th>
              )}
              {visibleCols.time && <th className="p-3">Time</th>}
              {visibleCols.pair && (
                <th className="p-3 cursor-pointer" onClick={() => toggleSort('symbol')}>
                  <span className="inline-flex items-center gap-1">Pair <ArrowUpDown className="h-3 w-3" /></span>
                </th>
              )}
              {visibleCols.direction && <th className="p-3">Dir</th>}
              {visibleCols.setup && <th className="p-3">Setup</th>}
              {visibleCols.timeframe && <th className="p-3">TF</th>}
              {visibleCols.entry && <th className="p-3">Entry</th>}
              {visibleCols.sl && <th className="p-3">SL</th>}
              {visibleCols.tp && <th className="p-3">TP</th>}
              {visibleCols.exit && <th className="p-3">Exit</th>}
              {visibleCols.risk_pct && <th className="p-3">Risk %</th>}
              {visibleCols.risk_amt && <th className="p-3">Risk $</th>}
              {visibleCols.rr && <th className="p-3">Planned R:R</th>}
              {visibleCols.outcome && (
                <th className="p-3 cursor-pointer" onClick={() => toggleSort('net_pnl_cents')}>
                  <span className="inline-flex items-center gap-1">Outcome <ArrowUpDown className="h-3 w-3" /></span>
                </th>
              )}
              {visibleCols.realized_r && <th className="p-3">Realized R</th>}
              {visibleCols.session && <th className="p-3">Session</th>}
              {visibleCols.screenshots && <th className="p-3">Img</th>}
              {visibleCols.account && <th className="p-3">Account</th>}
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--tv-border)' }}>
            {isLoading ? (
              <tr>
                <td colSpan={20} className="p-8 text-center" style={{ color: 'var(--tv-muted)' }}>
                  Loading trades...
                </td>
              </tr>
            ) : trades.length === 0 ? (
              <tr>
                <td colSpan={20} className="p-10 text-center" style={{ color: 'var(--tv-muted)' }}>
                  No trades match the selected filters.
                </td>
              </tr>
            ) : (
              trades.map((t: Trade) => (
                <tr key={t.id} className="hover:bg-white/5 transition-colors">
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(t.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)
                        )
                      }
                    />
                  </td>
                  {visibleCols.id && <td className="p-3 font-mono-tabular opacity-60">{t.id.slice(0, 8)}</td>}
                  {visibleCols.date && <td className="p-3 font-mono-tabular">{t.trade_date}</td>}
                  {visibleCols.time && (
                    <td className="p-3 font-mono-tabular" style={{ color: 'var(--tv-muted)' }}>
                      {formatTimeFromDatetime(t.entry_datetime)}
                    </td>
                  )}
                  {visibleCols.pair && <td className="p-3 font-semibold">{t.symbol}</td>}
                  {visibleCols.direction && (
                    <td className="p-3">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          t.direction === 'BUY' ? 'bg-[#22C55E]/15 text-[#22C55E]' : 'bg-[#F43F5E]/15 text-[#F43F5E]'
                        }`}
                      >
                        {t.direction}
                      </span>
                    </td>
                  )}
                  {visibleCols.setup && <td className="p-3 max-w-[140px] truncate">{t.setup_name || '—'}</td>}
                  {visibleCols.timeframe && <td className="p-3">{t.primary_timeframe}</td>}
                  {visibleCols.entry && <td className="p-3 font-mono-tabular">{t.entry_price ?? '—'}</td>}
                  {visibleCols.sl && <td className="p-3 font-mono-tabular">{t.stop_loss ?? '—'}</td>}
                  {visibleCols.tp && <td className="p-3 font-mono-tabular">{t.take_profit ?? '—'}</td>}
                  {visibleCols.exit && <td className="p-3 font-mono-tabular">{t.exit_price ?? '—'}</td>}
                  {visibleCols.risk_pct && <td className="p-3 font-mono-tabular">{t.risk_pct !== null ? `${t.risk_pct}%` : '—'}</td>}
                  {visibleCols.risk_amt && (
                    <td className="p-3 font-mono-tabular">
                      {t.risk_amount_cents !== null ? formatCurrencyCents(t.risk_amount_cents) : '—'}
                    </td>
                  )}
                  {visibleCols.rr && (
                    <td className="p-3 font-mono-tabular">{t.planned_rr !== null ? `1:${t.planned_rr}` : '—'}</td>
                  )}
                  {visibleCols.outcome && (
                    <td
                      className={`p-3 font-mono-tabular font-bold ${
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
                    </td>
                  )}
                  {visibleCols.realized_r && (
                    <td className="p-3 font-mono-tabular">
                      {t.realized_r !== null ? `${t.realized_r > 0 ? '+' : ''}${t.realized_r}R` : '—'}
                    </td>
                  )}
                  {visibleCols.session && <td className="p-3">{t.session}</td>}
                  {visibleCols.screenshots && (
                    <td className="p-3">
                      {(t.screenshot_count ?? 0) > 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <ImageIcon className="h-3.5 w-3.5 text-[#3B82F6]" /> {t.screenshot_count}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  )}
                  {visibleCols.account && <td className="p-3">{t.account_name || '—'}</td>}
                  <td className="p-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => onEditTrade(t.id)}
                        className="rounded p-1.5 hover:bg-white/10"
                        title="Edit"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => duplicateMutation.mutate(t.id)}
                        className="rounded p-1.5 hover:bg-white/10"
                        title="Duplicate"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(t.id)}
                        className="rounded p-1.5 text-[#F43F5E] hover:bg-[#F43F5E]/15"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs" style={{ color: 'var(--tv-muted)' }}>
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            Previous
          </button>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            Next
          </button>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Trade"
        description="Are you sure you want to permanently delete this trade?"
        confirmLabel="Delete"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
      />

      <ConfirmModal
        open={bulkDeleteConfirm}
        title="Delete Selected Trades"
        description={`Are you sure you want to permanently delete ${selectedIds.length} selected trades?`}
        confirmLabel="Delete All"
        danger
        onCancel={() => setBulkDeleteConfirm(false)}
        onConfirm={handleBulkDelete}
      />
    </div>
  );
}
