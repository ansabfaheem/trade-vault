import crypto from 'node:crypto';
import { getDb, runTransaction } from '../database/db.js';
import { toCents } from '../utilities/money.js';

export interface AccountWithStats {
  id: string;
  name: string;
  broker: string;
  account_type: string;
  starting_balance_cents: number;
  currency: string;
  default_risk_pct: number;
  max_daily_loss_cents: number | null;
  max_overall_drawdown_cents: number | null;
  profit_target_cents: number | null;
  is_archived: number;
  created_at: string;
  updated_at: string;
  closed_net_pnl_cents: number;
  deposits_cents: number;
  withdrawals_cents: number;
  current_balance_cents: number;
  total_trades: number;
  closed_trades: number;
  win_count: number;
  loss_count: number;
  win_rate: number;
  today_pnl_cents: number;
  current_drawdown_cents: number;
  warnings: string[];
}

export function listAccounts(): AccountWithStats[] {
  const db = getDb();
  const accounts = db.prepare('SELECT * FROM accounts ORDER BY is_archived ASC, created_at ASC').all();
  return accounts.map((acc) => enrichAccount(acc));
}

export function getAccountById(id: string): AccountWithStats | null {
  const db = getDb();
  const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
  if (!acc) return null;
  return enrichAccount(acc);
}

function enrichAccount(acc: Record<string, any>): AccountWithStats {
  const db = getDb();
  const tradeAgg = db
    .prepare(
      `SELECT
        COUNT(*) as total_trades,
        COUNT(CASE WHEN status = 'Closed' THEN 1 END) as closed_trades,
        COUNT(CASE WHEN status = 'Closed' AND net_pnl_cents > 0 THEN 1 END) as win_count,
        COUNT(CASE WHEN status = 'Closed' AND net_pnl_cents < 0 THEN 1 END) as loss_count,
        COALESCE(SUM(CASE WHEN status = 'Closed' THEN net_pnl_cents ELSE 0 END), 0) as closed_net_pnl_cents
       FROM trades WHERE account_id = ?`
    )
    .get(acc.id) as {
      total_trades: number;
      closed_trades: number;
      win_count: number;
      loss_count: number;
      closed_net_pnl_cents: number;
    };

  const txAgg = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount_cents ELSE 0 END), 0) as deposits_cents,
        COALESCE(SUM(CASE WHEN type = 'withdrawal' THEN amount_cents ELSE 0 END), 0) as withdrawals_cents
       FROM account_transactions WHERE account_id = ?`
    )
    .get(acc.id) as { deposits_cents: number; withdrawals_cents: number };

  const today = new Date().toISOString().slice(0, 10);
  const todayAgg = db
    .prepare(
      `SELECT COALESCE(SUM(net_pnl_cents), 0) as today_pnl
       FROM trades WHERE account_id = ? AND status = 'Closed' AND closing_date = ?`
    )
    .get(acc.id, today) as { today_pnl: number };

  const currentBalance =
    Number(acc.starting_balance_cents) +
    Number(tradeAgg.closed_net_pnl_cents) +
    Number(txAgg.deposits_cents) -
    Number(txAgg.withdrawals_cents);

  // Peak equity calculation for overall drawdown warning
  const closedTrades = db
    .prepare(
      `SELECT net_pnl_cents FROM trades
       WHERE account_id = ? AND status = 'Closed'
       ORDER BY closing_date ASC, entry_datetime ASC, created_at ASC`
    )
    .all(acc.id) as { net_pnl_cents: number }[];

  let eq = Number(acc.starting_balance_cents) + Number(txAgg.deposits_cents) - Number(txAgg.withdrawals_cents);
  let peak = eq;
  for (const t of closedTrades) {
    eq += Number(t.net_pnl_cents);
    if (eq > peak) peak = eq;
  }
  const currentDrawdown = Math.max(0, peak - eq);

  const warnings: string[] = [];
  if (acc.max_daily_loss_cents && todayAgg.today_pnl < 0) {
    const absTodayLoss = Math.abs(todayAgg.today_pnl);
    if (absTodayLoss >= acc.max_daily_loss_cents) {
      warnings.push('Max daily loss limit reached or exceeded');
    } else if (absTodayLoss >= acc.max_daily_loss_cents * 0.8) {
      warnings.push('Approaching max daily loss limit (80%+)');
    }
  }
  if (acc.max_overall_drawdown_cents && currentDrawdown > 0) {
    if (currentDrawdown >= acc.max_overall_drawdown_cents) {
      warnings.push('Max overall drawdown limit reached or exceeded');
    } else if (currentDrawdown >= acc.max_overall_drawdown_cents * 0.8) {
      warnings.push('Approaching max overall drawdown limit (80%+)');
    }
  }

  const closedTradesCount = Number(tradeAgg.closed_trades);
  const winCount = Number(tradeAgg.win_count);
  const lossCount = Number(tradeAgg.loss_count);
  const winRate = closedTradesCount > 0 ? Math.round((winCount / closedTradesCount) * 10000) / 100 : 0;

  return {
    id: acc.id,
    name: acc.name,
    broker: acc.broker,
    account_type: acc.account_type,
    starting_balance_cents: Number(acc.starting_balance_cents),
    currency: acc.currency,
    default_risk_pct: Number(acc.default_risk_pct),
    max_daily_loss_cents: acc.max_daily_loss_cents !== null ? Number(acc.max_daily_loss_cents) : null,
    max_overall_drawdown_cents:
      acc.max_overall_drawdown_cents !== null ? Number(acc.max_overall_drawdown_cents) : null,
    profit_target_cents: acc.profit_target_cents !== null ? Number(acc.profit_target_cents) : null,
    is_archived: Number(acc.is_archived),
    created_at: acc.created_at,
    updated_at: acc.updated_at,
    closed_net_pnl_cents: Number(tradeAgg.closed_net_pnl_cents),
    deposits_cents: Number(txAgg.deposits_cents),
    withdrawals_cents: Number(txAgg.withdrawals_cents),
    current_balance_cents: currentBalance,
    total_trades: Number(tradeAgg.total_trades),
    closed_trades: closedTradesCount,
    win_count: winCount,
    loss_count: lossCount,
    win_rate: winRate,
    today_pnl_cents: Number(todayAgg.today_pnl),
    current_drawdown_cents: currentDrawdown,
    warnings,
  };
}

export function createAccount(data: {
  name: string;
  broker?: string;
  account_type: string;
  starting_balance: number;
  currency?: string;
  default_risk_pct?: number;
  max_daily_loss?: number | null;
  max_overall_drawdown?: number | null;
  profit_target?: number | null;
}): AccountWithStats {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO accounts (
      id, name, broker, account_type, starting_balance_cents, currency,
      default_risk_pct, max_daily_loss_cents, max_overall_drawdown_cents, profit_target_cents,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    data.name.trim(),
    (data.broker || '').trim(),
    data.account_type,
    toCents(data.starting_balance),
    (data.currency || 'USD').toUpperCase(),
    data.default_risk_pct ?? 1.0,
    data.max_daily_loss !== null && data.max_daily_loss !== undefined ? toCents(data.max_daily_loss) : null,
    data.max_overall_drawdown !== null && data.max_overall_drawdown !== undefined
      ? toCents(data.max_overall_drawdown)
      : null,
    data.profit_target !== null && data.profit_target !== undefined ? toCents(data.profit_target) : null,
    now,
    now
  );

  return getAccountById(id)!;
}

export function updateAccount(
  id: string,
  data: {
    name?: string;
    broker?: string;
    account_type?: string;
    starting_balance?: number;
    currency?: string;
    default_risk_pct?: number;
    max_daily_loss?: number | null;
    max_overall_drawdown?: number | null;
    profit_target?: number | null;
    is_archived?: number;
  }
): AccountWithStats | null {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE accounts SET
      name = ?,
      broker = ?,
      account_type = ?,
      starting_balance_cents = ?,
      currency = ?,
      default_risk_pct = ?,
      max_daily_loss_cents = ?,
      max_overall_drawdown_cents = ?,
      profit_target_cents = ?,
      is_archived = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    data.name !== undefined ? data.name.trim() : existing.name,
    data.broker !== undefined ? data.broker.trim() : existing.broker,
    data.account_type !== undefined ? data.account_type : existing.account_type,
    data.starting_balance !== undefined ? toCents(data.starting_balance) : existing.starting_balance_cents,
    data.currency !== undefined ? data.currency.toUpperCase() : existing.currency,
    data.default_risk_pct !== undefined ? data.default_risk_pct : existing.default_risk_pct,
    data.max_daily_loss !== undefined
      ? data.max_daily_loss === null
        ? null
        : toCents(data.max_daily_loss)
      : existing.max_daily_loss_cents,
    data.max_overall_drawdown !== undefined
      ? data.max_overall_drawdown === null
        ? null
        : toCents(data.max_overall_drawdown)
      : existing.max_overall_drawdown_cents,
    data.profit_target !== undefined
      ? data.profit_target === null
        ? null
        : toCents(data.profit_target)
      : existing.profit_target_cents,
    data.is_archived !== undefined ? data.is_archived : existing.is_archived,
    now,
    id
  );

  return getAccountById(id);
}

export function deleteAccount(id: string): boolean {
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM accounts').get() as { cnt: number }).cnt;
  if (count <= 1) {
    throw new Error('Cannot delete the last remaining trading account.');
  }
  const res = db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
  return res.changes > 0;
}

export function listAccountTransactions(accountId: string) {
  const db = getDb();
  return db
    .prepare('SELECT * FROM account_transactions WHERE account_id = ? ORDER BY transaction_date DESC, created_at DESC')
    .all(accountId);
}

export function createAccountTransaction(data: {
  account_id: string;
  type: 'deposit' | 'withdrawal';
  amount: number;
  transaction_date: string;
  notes?: string;
}) {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const amountCents = Math.abs(toCents(data.amount));
  if (amountCents <= 0) {
    throw new Error('Transaction amount must be greater than zero.');
  }

  runTransaction(db, () => {
    db.prepare(`
      INSERT INTO account_transactions (id, account_id, type, amount_cents, transaction_date, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.account_id, data.type, amountCents, data.transaction_date, (data.notes || '').trim(), now);
  });

  return db.prepare('SELECT * FROM account_transactions WHERE id = ?').get(id);
}

export function deleteAccountTransaction(id: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM account_transactions WHERE id = ?').run(id);
  return res.changes > 0;
}
