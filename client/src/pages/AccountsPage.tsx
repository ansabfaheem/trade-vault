import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Edit3,
  History,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { api } from '@/services/api';
import type { Account } from '@/types';
import { formatCurrencyCents, getLocalTodayIso } from '@/utilities/format';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/ToastProvider';

const ACCOUNT_TYPES = [
  'Personal Live',
  'Prop Firm Challenge',
  'Funded',
  'Demo',
  'Backtesting',
];

interface AccountsPageProps {
  activeAccountId?: string;
  onSelectAccount?: (accountId: string) => void;
}

export function AccountsPage({ activeAccountId, onSelectAccount }: AccountsPageProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Form state (used for both Create and Edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [broker, setBroker] = useState('');
  const [accountType, setAccountType] = useState('Personal Live');
  const [startingBalance, setStartingBalance] = useState('5000');
  const [currency, setCurrency] = useState('USD');
  const [defaultRisk, setDefaultRisk] = useState('1');
  const [maxDailyLoss, setMaxDailyLoss] = useState('');
  const [maxOverallDd, setMaxOverallDd] = useState('');
  const [profitTarget, setProfitTarget] = useState('');

  // Deposit / Withdraw & Transaction History state
  const [txAccountId, setTxAccountId] = useState<string | null>(null);
  const [txType, setTxType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(getLocalTodayIso());
  const [txNotes, setTxNotes] = useState('');
  const [historyAccountId, setHistoryAccountId] = useState<string | null>(null);

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: accounts = [] } = useQuery({ queryKey: ['accounts'], queryFn: api.getAccounts });
  const { data: transactions = [] } = useQuery({
    queryKey: ['account-transactions', historyAccountId],
    queryFn: () => api.getAccountTransactions(historyAccountId!),
    enabled: Boolean(historyAccountId),
  });

  // Combined Accounts Summary
  const portfolioSummary = useMemo(() => {
    let totalCurrent = 0;
    let totalStarting = 0;
    let totalTradingPnl = 0;
    let totalNetDeposits = 0;
    let totalTodayPnl = 0;
    let totalTrades = 0;

    for (const a of accounts) {
      totalCurrent += a.current_balance_cents;
      totalStarting += a.starting_balance_cents;
      totalTradingPnl += a.closed_net_pnl_cents;
      totalNetDeposits += a.deposits_cents - a.withdrawals_cents;
      totalTodayPnl += a.today_pnl_cents;
      totalTrades += a.total_trades;
    }

    const baseCapital = totalStarting + totalNetDeposits;
    const returnPct =
      baseCapital > 0 ? Math.round((totalTradingPnl / baseCapital) * 10000) / 100 : 0;

    return {
      totalCurrent,
      totalStarting,
      totalTradingPnl,
      totalNetDeposits,
      totalTodayPnl,
      totalTrades,
      returnPct,
    };
  }, [accounts]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['summary'] });
  };

  const createMutation = useMutation({
    mutationFn: api.createAccount,
    onSuccess: (created) => {
      invalidateAll();
      setFormOpen(false);
      resetForm();
      toast(`Created account "${created.name}"`);
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) => api.updateAccount(id, body),
    onSuccess: (updated) => {
      invalidateAll();
      setFormOpen(false);
      setEditingAccount(null);
      resetForm();
      toast(`Updated account "${updated.name}"`);
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteAccount,
    onSuccess: (_res, deletedId) => {
      invalidateAll();
      if (activeAccountId === deletedId && onSelectAccount) {
        onSelectAccount('all');
      }
      setDeleteId(null);
      toast('Account deleted');
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  const txMutation = useMutation({
    mutationFn: ({ accId, body }: { accId: string; body: any }) =>
      api.createAccountTransaction(accId, body),
    onSuccess: () => {
      invalidateAll();
      queryClient.invalidateQueries({ queryKey: ['account-transactions'] });
      setTxAccountId(null);
      setTxAmount('');
      setTxNotes('');
      toast('Account transaction recorded');
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  const deleteTxMutation = useMutation({
    mutationFn: api.deleteTransaction,
    onSuccess: () => {
      invalidateAll();
      queryClient.invalidateQueries({ queryKey: ['account-transactions'] });
      toast('Transaction removed');
    },
  });

  function resetForm() {
    setName('');
    setBroker('');
    setAccountType('Personal Live');
    setStartingBalance('5000');
    setCurrency('USD');
    setDefaultRisk('1');
    setMaxDailyLoss('');
    setMaxOverallDd('');
    setProfitTarget('');
  }

  function openCreateForm() {
    setEditingAccount(null);
    resetForm();
    setFormOpen(true);
  }

  function openEditForm(acc: Account) {
    setEditingAccount(acc);
    setName(acc.name);
    setBroker(acc.broker || '');
    setAccountType(acc.account_type);
    setStartingBalance(String(acc.starting_balance_cents / 100));
    setCurrency(acc.currency || 'USD');
    setDefaultRisk(String(acc.default_risk_pct ?? 1));
    setMaxDailyLoss(acc.max_daily_loss_cents !== null ? String(acc.max_daily_loss_cents / 100) : '');
    setMaxOverallDd(
      acc.max_overall_drawdown_cents !== null ? String(acc.max_overall_drawdown_cents / 100) : ''
    );
    setProfitTarget(acc.profit_target_cents !== null ? String(acc.profit_target_cents / 100) : '');
    setFormOpen(true);
  }

  function handleSaveAccount() {
    if (!name.trim()) {
      toast('Account name is required', 'error');
      return;
    }
    const payload = {
      name: name.trim(),
      broker: broker.trim(),
      account_type: accountType,
      starting_balance: Number(startingBalance) || 0,
      currency: currency.trim() || 'USD',
      default_risk_pct: Number(defaultRisk) || 1,
      max_daily_loss: maxDailyLoss.trim() !== '' ? Number(maxDailyLoss) : null,
      max_overall_drawdown: maxOverallDd.trim() !== '' ? Number(maxOverallDd) : null,
      profit_target: profitTarget.trim() !== '' ? Number(profitTarget) : null,
    };

    if (editingAccount) {
      updateMutation.mutate({ id: editingAccount.id, body: payload });
    } else {
      createMutation.mutate(payload);
    }
  }

  const inputStyle = { backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Trading Accounts & Balances</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
            Track multiple Live, Prop Firm, Funded, Demo, and Backtesting accounts with automatic P&L balance updates
          </p>
        </div>
        <button
          onClick={openCreateForm}
          className="flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] transition-colors"
        >
          <Plus className="h-4 w-4" /> Add New Account
        </button>
      </div>

      {/* Combined Accounts Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <SummaryCard
          label="Combined Balance"
          value={formatCurrencyCents(portfolioSummary.totalCurrent)}
          icon={<Wallet className="h-4 w-4 text-[#3B82F6]" />}
        />
        <SummaryCard
          label="Starting Capital"
          value={formatCurrencyCents(portfolioSummary.totalStarting)}
        />
        <SummaryCard
          label="Total Trading P&L"
          value={formatCurrencyCents(portfolioSummary.totalTradingPnl, { signed: true })}
          sub={`${portfolioSummary.returnPct > 0 ? '+' : ''}${portfolioSummary.returnPct}% return`}
          color={
            portfolioSummary.totalTradingPnl > 0
              ? '#22C55E'
              : portfolioSummary.totalTradingPnl < 0
              ? '#F43F5E'
              : undefined
          }
          icon={<TrendingUp className="h-4 w-4 text-[#22C55E]" />}
        />
        <SummaryCard
          label="Today's Combined P&L"
          value={formatCurrencyCents(portfolioSummary.totalTodayPnl, { signed: true })}
          color={
            portfolioSummary.totalTodayPnl > 0
              ? '#22C55E'
              : portfolioSummary.totalTodayPnl < 0
              ? '#F43F5E'
              : undefined
          }
        />
        <SummaryCard
          label="Accounts / Total Trades"
          value={`${accounts.length} / ${portfolioSummary.totalTrades}`}
          sub={`Net deposits: ${formatCurrencyCents(portfolioSummary.totalNetDeposits, { signed: true })}`}
        />
      </div>

      {/* Create / Edit Account Form */}
      {formOpen && (
        <div
          className="rounded-xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--tv-surface)', borderColor: '#3B82F6' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {editingAccount ? `Edit Account — ${editingAccount.name}` : 'Create New Trading Account'}
            </h3>
            <button
              onClick={() => {
                setFormOpen(false);
                setEditingAccount(null);
              }}
              className="text-xs hover:underline"
              style={{ color: 'var(--tv-muted)' }}
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Account Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. FTMO 5K Challenge or IC Markets Live"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Broker / Prop Firm</label>
              <input
                type="text"
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                placeholder="e.g. FTMO, FundedNext, Exness, IC Markets"
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Account Type</label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={inputStyle}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>
                Starting Balance ($) *
              </label>
              <input
                type="number"
                step="any"
                value={startingBalance}
                onChange={(e) => setStartingBalance(e.target.value)}
                placeholder="e.g. 5000"
                className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Currency</label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Default Risk %</label>
              <input
                type="number"
                step="any"
                value={defaultRisk}
                onChange={(e) => setDefaultRisk(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Max Daily Loss ($ optional)</label>
              <input
                type="number"
                step="any"
                value={maxDailyLoss}
                onChange={(e) => setMaxDailyLoss(e.target.value)}
                placeholder="e.g. 250"
                className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Max Overall Drawdown ($ optional)</label>
              <input
                type="number"
                step="any"
                value={maxOverallDd}
                onChange={(e) => setMaxOverallDd(e.target.value)}
                placeholder="e.g. 500"
                className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Profit Target ($ optional)</label>
              <input
                type="number"
                step="any"
                value={profitTarget}
                onChange={(e) => setProfitTarget(e.target.value)}
                placeholder="e.g. 500"
                className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular"
                style={inputStyle}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => {
                setFormOpen(false);
                setEditingAccount(null);
              }}
              className="rounded-lg border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--tv-border)' }}
            >
              Cancel
            </button>
            <button
              onClick={handleSaveAccount}
              disabled={createMutation.isPending || updateMutation.isPending}
              className="rounded-lg bg-[#3B82F6] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50"
            >
              {editingAccount ? 'Save Changes' : 'Create Account'}
            </button>
          </div>
        </div>
      )}

      {/* Account Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {accounts.map((acc) => {
          const isSelected = activeAccountId === acc.id;
          const netDeposits = acc.deposits_cents - acc.withdrawals_cents;
          const baseCap = acc.starting_balance_cents + netDeposits;
          const accReturnPct =
            baseCap > 0 ? Math.round((acc.closed_net_pnl_cents / baseCap) * 10000) / 100 : 0;

          const targetProgressPct =
            acc.profit_target_cents && acc.profit_target_cents > 0
              ? Math.max(0, Math.min(100, Math.round((acc.closed_net_pnl_cents / acc.profit_target_cents) * 100)))
              : null;

          const ddProgressPct =
            acc.max_overall_drawdown_cents && acc.max_overall_drawdown_cents > 0
              ? Math.max(0, Math.min(100, Math.round((acc.current_drawdown_cents / acc.max_overall_drawdown_cents) * 100)))
              : null;

          return (
            <div
              key={acc.id}
              className="rounded-xl border p-5 space-y-4 transition-colors"
              style={{
                backgroundColor: 'var(--tv-surface)',
                borderColor: isSelected ? '#3B82F6' : 'var(--tv-border)',
              }}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold">{acc.name}</h3>
                    <span className="rounded bg-[#3B82F6]/15 px-2 py-0.5 text-[10px] font-semibold text-[#3B82F6]">
                      {acc.account_type}
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#22C55E]/15 px-2 py-0.5 text-[10px] font-semibold text-[#22C55E]">
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--tv-muted)' }}>
                    {acc.broker || 'No broker specified'} • {acc.currency} • Default Risk: {acc.default_risk_pct}%
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEditForm(acc)}
                    className="rounded p-1.5 hover:bg-white/10"
                    title="Edit account & starting balance"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  {accounts.length > 1 && (
                    <button
                      onClick={() => setDeleteId(acc.id)}
                      className="rounded p-1.5 text-[#F43F5E] hover:bg-[#F43F5E]/15"
                      title="Delete account"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Prop Firm Warnings */}
              {acc.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-1">
                  {acc.warnings.map((w, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-amber-400 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {w}
                    </div>
                  ))}
                </div>
              )}

              {/* Account Balance & Performance Summary */}
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border p-3.5 text-xs"
                style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
              >
                <div>
                  <div style={{ color: 'var(--tv-muted)' }}>Starting Balance</div>
                  <div className="font-mono-tabular font-semibold mt-0.5">
                    {formatCurrencyCents(acc.starting_balance_cents)}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--tv-muted)' }}>Trading P&L</div>
                  <div
                    className={`font-mono-tabular font-semibold mt-0.5 ${
                      acc.closed_net_pnl_cents > 0
                        ? 'text-[#22C55E]'
                        : acc.closed_net_pnl_cents < 0
                        ? 'text-[#F43F5E]'
                        : ''
                    }`}
                  >
                    {formatCurrencyCents(acc.closed_net_pnl_cents, { signed: true })}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--tv-muted)' }}>Return %</div>
                  <div
                    className={`font-mono-tabular font-semibold mt-0.5 ${
                      accReturnPct > 0 ? 'text-[#22C55E]' : accReturnPct < 0 ? 'text-[#F43F5E]' : ''
                    }`}
                  >
                    {accReturnPct > 0 ? '+' : ''}{accReturnPct}%
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--tv-muted)' }}>Current Balance</div>
                  <div className="font-mono-tabular font-bold text-sm mt-0.5">
                    {formatCurrencyCents(acc.current_balance_cents)}
                  </div>
                </div>

                <div>
                  <div style={{ color: 'var(--tv-muted)' }}>Today's P&L</div>
                  <div
                    className={`font-mono-tabular font-semibold mt-0.5 ${
                      acc.today_pnl_cents > 0
                        ? 'text-[#22C55E]'
                        : acc.today_pnl_cents < 0
                        ? 'text-[#F43F5E]'
                        : ''
                    }`}
                  >
                    {formatCurrencyCents(acc.today_pnl_cents, { signed: true })}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--tv-muted)' }}>Trades (W/L)</div>
                  <div className="font-mono-tabular font-semibold mt-0.5">
                    {acc.total_trades} ({acc.win_count ?? 0}/{acc.loss_count ?? 0})
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--tv-muted)' }}>Win Rate</div>
                  <div className="font-mono-tabular font-semibold mt-0.5">{acc.win_rate ?? 0}%</div>
                </div>
                <div>
                  <div style={{ color: 'var(--tv-muted)' }}>Net Deposits</div>
                  <div className="font-mono-tabular font-semibold mt-0.5">
                    {formatCurrencyCents(netDeposits, { signed: true })}
                  </div>
                </div>
              </div>

              {/* Prop Firm Progress Bars */}
              {(targetProgressPct !== null || ddProgressPct !== null) && (
                <div className="space-y-2 text-xs">
                  {targetProgressPct !== null && acc.profit_target_cents && (
                    <div>
                      <div className="flex justify-between mb-1">
                        <span style={{ color: 'var(--tv-muted)' }}>
                          Profit Target ({formatCurrencyCents(acc.profit_target_cents)})
                        </span>
                        <span className="font-mono-tabular text-[#22C55E] font-semibold">
                          {targetProgressPct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#22C55E] transition-all"
                          style={{ width: `${targetProgressPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {ddProgressPct !== null && acc.max_overall_drawdown_cents && (
                    <div>
                      <div className="flex justify-between mb-1">
                        <span style={{ color: 'var(--tv-muted)' }}>
                          Max Drawdown Used ({formatCurrencyCents(acc.current_drawdown_cents)} /{' '}
                          {formatCurrencyCents(acc.max_overall_drawdown_cents)})
                        </span>
                        <span className="font-mono-tabular text-[#F43F5E] font-semibold">
                          {ddProgressPct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#F43F5E] transition-all"
                          style={{ width: `${ddProgressPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--tv-border)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      setTxAccountId(txAccountId === acc.id && txType === 'deposit' ? null : acc.id);
                      setTxType('deposit');
                    }}
                    className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-white/5 text-[#22C55E]"
                    style={{ borderColor: 'var(--tv-border)' }}
                  >
                    <ArrowDownCircle className="h-3.5 w-3.5" /> Deposit
                  </button>
                  <button
                    onClick={() => {
                      setTxAccountId(txAccountId === acc.id && txType === 'withdrawal' ? null : acc.id);
                      setTxType('withdrawal');
                    }}
                    className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-white/5 text-[#F43F5E]"
                    style={{ borderColor: 'var(--tv-border)' }}
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" /> Withdraw
                  </button>
                  <button
                    onClick={() => setHistoryAccountId(historyAccountId === acc.id ? null : acc.id)}
                    className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-white/5"
                    style={{ borderColor: 'var(--tv-border)' }}
                  >
                    <History className="h-3.5 w-3.5" /> Ledger
                  </button>
                </div>

                {onSelectAccount && !isSelected && (
                  <button
                    onClick={() => {
                      onSelectAccount(acc.id);
                      toast(`Switched active account to "${acc.name}"`);
                    }}
                    className="rounded-lg bg-[#3B82F6]/15 px-3 py-1.5 text-xs font-semibold text-[#3B82F6] hover:bg-[#3B82F6]/25"
                  >
                    Set Active
                  </button>
                )}
              </div>

              {/* Deposit / Withdraw Inline Form */}
              {txAccountId === acc.id && (
                <div
                  className="rounded-lg border p-3 space-y-2.5"
                  style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
                >
                  <div className="text-xs font-semibold capitalize">Record {txType}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      step="any"
                      value={txAmount}
                      onChange={(e) => setTxAmount(e.target.value)}
                      placeholder="Amount ($)"
                      className="rounded border px-2.5 py-1.5 text-xs font-mono-tabular"
                      style={inputStyle}
                    />
                    <input
                      type="date"
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="rounded border px-2.5 py-1.5 text-xs"
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      value={txNotes}
                      onChange={(e) => setTxNotes(e.target.value)}
                      placeholder="Notes (optional)"
                      className="rounded border px-2.5 py-1.5 text-xs"
                      style={inputStyle}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setTxAccountId(null)}
                      className="text-xs px-2 py-1"
                      style={{ color: 'var(--tv-muted)' }}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() =>
                        txMutation.mutate({
                          accId: acc.id,
                          body: {
                            type: txType,
                            amount: Number(txAmount),
                            transaction_date: txDate,
                            notes: txNotes,
                          },
                        })
                      }
                      className="rounded bg-[#3B82F6] px-3 py-1 text-xs font-semibold text-white"
                    >
                      Save {txType}
                    </button>
                  </div>
                </div>
              )}

              {/* Account Transactions Ledger */}
              {historyAccountId === acc.id && (
                <div
                  className="rounded-lg border p-3 space-y-2"
                  style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-bg)' }}
                >
                  <div className="text-xs font-semibold" style={{ color: 'var(--tv-muted)' }}>
                    Deposits & Withdrawals History
                  </div>
                  {transactions.length === 0 ? (
                    <div className="text-xs py-2" style={{ color: 'var(--tv-muted)' }}>
                      No deposits or withdrawals recorded for this account.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {transactions.map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between text-xs py-1 border-b last:border-0" style={{ borderColor: 'var(--tv-border)' }}>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular" style={{ color: 'var(--tv-muted)' }}>{tx.transaction_date}</span>
                            <span className={`capitalize font-semibold ${tx.type === 'deposit' ? 'text-[#22C55E]' : 'text-[#F43F5E]'}`}>
                              {tx.type}
                            </span>
                            {tx.notes && <span style={{ color: 'var(--tv-muted)' }}>— {tx.notes}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular font-semibold">
                              {tx.type === 'deposit' ? '+' : '-'}{formatCurrencyCents(tx.amount_cents)}
                            </span>
                            <button
                              onClick={() => deleteTxMutation.mutate(tx.id)}
                              className="text-[#F43F5E] opacity-70 hover:opacity-100"
                              title="Remove transaction"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmModal
        open={Boolean(deleteId)}
        title="Delete Trading Account"
        description="Deleting an account permanently deletes all trades and transactions associated with it. Are you sure?"
        confirmLabel="Delete Account"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => deleteId && deleteMutation.mutate(deleteId)}
      />
    </div>
  );
}

function SummaryCard({
  label,
  value,
  sub,
  color,
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div
      className="rounded-xl border p-3.5"
      style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
    >
      <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--tv-muted)' }}>
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-1.5 text-lg font-bold font-mono-tabular" style={{ color: color || 'var(--tv-text)' }}>
        {value}
      </div>
      {sub && (
        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--tv-muted)' }}>
          {sub}
        </div>
      )}
    </div>
  );
}
