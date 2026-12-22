import crypto from 'node:crypto';
import { getDb, runTransaction } from '../database/db.js';
import {
  calculateAutoGrossPnlCents,
  calculatePlannedRR,
  calculateRealizedR,
  calculateRiskAmountCents,
  computeSummaryStats,
  toCents,
} from '../utilities/money.js';
import { getAccountById } from './accountsService.js';

export interface JournalNoteInput {
  market_analysis?: string;
  trade_setup?: string;
  entry_confirmation?: string;
  reason_for_entry?: string;
  reason_for_exit?: string;
  trade_management?: string;
  psychological_state?: string;
  mistakes_made?: string;
  what_went_well?: string;
  lessons_learned?: string;
  improvements?: string;
  additional_notes?: string;
}

export interface TradeInput {
  account_id: string;
  strategy_id?: string | null;
  trade_name?: string;
  setup_name?: string;
  trade_date: string;
  entry_datetime: string;
  exit_datetime?: string | null;
  closing_date?: string;
  symbol: string;
  session?: string;
  direction: 'BUY' | 'SELL';
  status: 'Open' | 'Closed';
  primary_timeframe?: string;
  timeframes?: string[];
  entry_price?: number | null;
  exit_price?: number | null;
  stop_loss?: number | null;
  take_profit?: number | null;
  lot_size?: number | null;
  position_size?: number | null;
  instrument_spec?: string;
  commission?: number;
  swap?: number;
  other_fees?: number;
  risk_pct?: number | null;
  risk_amount?: number | null;
  balance_before?: number | null;
  pnl_mode?: 'manual' | 'auto';
  manual_pnl?: number | null;
  manual_pnl_is_net?: boolean;
  quote_to_account_rate?: number | null;
  emotional_state?: string;
  rating?: number | null;
  tags?: string[];
  journal?: JournalNoteInput;
}

function getDateFieldFromSettings(): 'closing_date' | 'trade_date' {
  const db = getDb();
  const row = db.prepare("SELECT value FROM settings WHERE key = 'pnl_grouping'").get() as { value: string } | undefined;
  return row?.value === 'trade_date' ? 'trade_date' : 'closing_date';
}

export function getTradeById(id: string): Record<string, any> | null {
  const db = getDb();
  const trade = db.prepare('SELECT * FROM trades WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!trade) return null;

  const timeframes = db
    .prepare('SELECT timeframe FROM trade_timeframes WHERE trade_id = ?')
    .all(id)
    .map((r) => r.timeframe as string);

  const journal = db.prepare('SELECT * FROM journal_notes WHERE trade_id = ?').get(id) || null;
  const attachments = db
    .prepare('SELECT * FROM trade_attachments WHERE trade_id = ? ORDER BY sort_order ASC, created_at ASC')
    .all(id);

  const tags = db
    .prepare(
      `SELECT t.* FROM tags t
       INNER JOIN trade_tags tt ON tt.tag_id = t.id
       WHERE tt.trade_id = ?`
    )
    .all(id);

  const account = db.prepare('SELECT id, name, currency FROM accounts WHERE id = ?').get(trade.account_id);
  const strategy = trade.strategy_id
    ? db.prepare('SELECT id, name, color FROM strategies WHERE id = ?').get(trade.strategy_id)
    : null;

  return {
    ...trade,
    timeframes,
    journal,
    attachments,
    tags,
    account,
    strategy,
  };
}

export function createTrade(input: TradeInput) {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const account = getAccountById(input.account_id);
  if (!account) {
    throw new Error('Selected trading account not found.');
  }

  const instrument = db.prepare('SELECT * FROM instruments WHERE symbol = ?').get(input.symbol) as
    | Record<string, any>
    | undefined;

  const closingDate =
    input.closing_date ||
    (input.exit_datetime ? input.exit_datetime.slice(0, 10) : input.trade_date);

  const commissionCents = toCents(input.commission ?? 0);
  const swapCents = toCents(input.swap ?? 0);
  const otherFeesCents = toCents(input.other_fees ?? 0);
  const totalFeesCents = commissionCents + swapCents + otherFeesCents;

  const balanceBeforeCents =
    input.balance_before !== null && input.balance_before !== undefined
      ? toCents(input.balance_before)
      : account.current_balance_cents;

  const riskPct = input.risk_pct ?? account.default_risk_pct ?? null;
  const riskAmountCents =
    input.risk_amount !== null && input.risk_amount !== undefined
      ? toCents(input.risk_amount)
      : calculateRiskAmountCents(balanceBeforeCents, riskPct);

  const plannedRR = calculatePlannedRR(input.entry_price, input.stop_loss, input.take_profit);

  let grossPnlCents = 0;
  let netPnlCents = 0;

  if (input.status === 'Closed') {
    if (input.pnl_mode === 'auto') {
      const autoRes = calculateAutoGrossPnlCents({
        direction: input.direction,
        entryPrice: input.entry_price,
        exitPrice: input.exit_price,
        positionSize: input.position_size,
        lotSize: input.lot_size,
        contractSize: instrument ? Number(instrument.contract_size) : undefined,
        quoteToAccountRate: input.quote_to_account_rate,
        quoteCurrency: instrument ? String(instrument.quote_currency) : 'USD',
        accountCurrency: account.currency,
      });
      if (!autoRes.ok) {
        throw new Error(
          `Automatic P&L calculation requires: ${autoRes.missingFields?.join(', ')}`
        );
      }
      grossPnlCents = autoRes.grossPnlCents!;
      netPnlCents = grossPnlCents - totalFeesCents;
    } else {
      const enteredCents = toCents(input.manual_pnl ?? 0);
      if (input.manual_pnl_is_net) {
        netPnlCents = enteredCents;
        grossPnlCents = enteredCents + totalFeesCents;
      } else {
        grossPnlCents = enteredCents;
        netPnlCents = enteredCents - totalFeesCents;
      }
    }
  }

  const realizedR = input.status === 'Closed' ? calculateRealizedR(netPnlCents, riskAmountCents) : null;
  const actualRR = realizedR;
  const balanceAfterCents =
    input.status === 'Closed' ? balanceBeforeCents + netPnlCents : balanceBeforeCents;

  runTransaction(db, () => {
    db.prepare(`
      INSERT INTO trades (
        id, account_id, strategy_id, trade_name, setup_name,
        trade_date, entry_datetime, exit_datetime, closing_date,
        symbol, session, direction, status, primary_timeframe,
        entry_price, exit_price, stop_loss, take_profit,
        lot_size, position_size, instrument_spec,
        commission_cents, swap_cents, other_fees_cents,
        risk_pct, risk_amount_cents, planned_rr, actual_rr, realized_r,
        balance_before_cents, balance_after_cents,
        pnl_mode, gross_pnl_cents, net_pnl_cents,
        emotional_state, rating, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?
      )
    `).run(
      id,
      input.account_id,
      input.strategy_id || null,
      (input.trade_name || '').trim(),
      (input.setup_name || '').trim(),
      input.trade_date,
      input.entry_datetime,
      input.exit_datetime || null,
      closingDate,
      input.symbol,
      input.session || 'New York',
      input.direction,
      input.status,
      input.primary_timeframe || '15m',
      input.entry_price ?? null,
      input.exit_price ?? null,
      input.stop_loss ?? null,
      input.take_profit ?? null,
      input.lot_size ?? null,
      input.position_size ?? null,
      (input.instrument_spec || '').trim(),
      commissionCents,
      swapCents,
      otherFeesCents,
      riskPct,
      riskAmountCents,
      plannedRR,
      actualRR,
      realizedR,
      balanceBeforeCents,
      balanceAfterCents,
      input.pnl_mode || 'manual',
      grossPnlCents,
      netPnlCents,
      input.emotional_state || '',
      input.rating ?? null,
      now,
      now
    );

    const tfs = input.timeframes && input.timeframes.length > 0
      ? input.timeframes
      : [input.primary_timeframe || '15m'];
    const insertTf = db.prepare('INSERT OR IGNORE INTO trade_timeframes (trade_id, timeframe) VALUES (?, ?)');
    for (const tf of tfs) {
      insertTf.run(id, tf);
    }

    const j = input.journal || {};
    db.prepare(`
      INSERT INTO journal_notes (
        id, trade_id, market_analysis, trade_setup, entry_confirmation,
        reason_for_entry, reason_for_exit, trade_management, psychological_state,
        mistakes_made, what_went_well, lessons_learned, improvements, additional_notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      id,
      j.market_analysis || '',
      j.trade_setup || '',
      j.entry_confirmation || '',
      j.reason_for_entry || '',
      j.reason_for_exit || '',
      j.trade_management || '',
      j.psychological_state || '',
      j.mistakes_made || '',
      j.what_went_well || '',
      j.lessons_learned || '',
      j.improvements || '',
      j.additional_notes || '',
      now
    );

    if (input.tags && input.tags.length > 0) {
      const insertTag = db.prepare('INSERT OR IGNORE INTO tags (id, name) VALUES (?, ?)');
      const getTag = db.prepare('SELECT id FROM tags WHERE name = ?');
      const linkTag = db.prepare('INSERT OR IGNORE INTO trade_tags (trade_id, tag_id) VALUES (?, ?)');
      for (const tagName of input.tags) {
        const clean = tagName.trim();
        if (!clean) continue;
        insertTag.run(crypto.randomUUID(), clean);
        const tagRow = getTag.get(clean) as { id: string };
        linkTag.run(id, tagRow.id);
      }
    }

    // Update instrument last_used_at
    db.prepare('UPDATE instruments SET last_used_at = ? WHERE symbol = ?').run(now, input.symbol);
  });

  return getTradeById(id)!;
}

export function updateTrade(id: string, input: Partial<TradeInput>) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM trades WHERE id = ?').get(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const accountId = input.account_id ?? (existing.account_id as string);
  const account = getAccountById(accountId);
  if (!account) throw new Error('Account not found');

  const symbol = input.symbol ?? (existing.symbol as string);
  const instrument = db.prepare('SELECT * FROM instruments WHERE symbol = ?').get(symbol) as
    | Record<string, any>
    | undefined;

  const direction = (input.direction ?? existing.direction) as 'BUY' | 'SELL';
  const status = (input.status ?? existing.status) as 'Open' | 'Closed';
  const tradeDate = input.trade_date ?? (existing.trade_date as string);
  const entryDatetime = input.entry_datetime ?? (existing.entry_datetime as string);
  const exitDatetime = input.exit_datetime !== undefined ? input.exit_datetime : (existing.exit_datetime as string | null);
  const closingDate =
    input.closing_date ??
    (exitDatetime ? exitDatetime.slice(0, 10) : tradeDate);

  const entryPrice = input.entry_price !== undefined ? input.entry_price : (existing.entry_price as number | null);
  const exitPrice = input.exit_price !== undefined ? input.exit_price : (existing.exit_price as number | null);
  const stopLoss = input.stop_loss !== undefined ? input.stop_loss : (existing.stop_loss as number | null);
  const takeProfit = input.take_profit !== undefined ? input.take_profit : (existing.take_profit as number | null);
  const lotSize = input.lot_size !== undefined ? input.lot_size : (existing.lot_size as number | null);
  const positionSize = input.position_size !== undefined ? input.position_size : (existing.position_size as number | null);

  const commissionCents = input.commission !== undefined ? toCents(input.commission) : Number(existing.commission_cents);
  const swapCents = input.swap !== undefined ? toCents(input.swap) : Number(existing.swap_cents);
  const otherFeesCents = input.other_fees !== undefined ? toCents(input.other_fees) : Number(existing.other_fees_cents);
  const totalFeesCents = commissionCents + swapCents + otherFeesCents;

  const balanceBeforeCents =
    input.balance_before !== undefined && input.balance_before !== null
      ? toCents(input.balance_before)
      : Number(existing.balance_before_cents ?? account.current_balance_cents);

  const riskPct = input.risk_pct !== undefined ? input.risk_pct : (existing.risk_pct as number | null);
  const riskAmountCents =
    input.risk_amount !== undefined && input.risk_amount !== null
      ? toCents(input.risk_amount)
      : calculateRiskAmountCents(balanceBeforeCents, riskPct);

  const plannedRR = calculatePlannedRR(entryPrice, stopLoss, takeProfit);
  const pnlMode = (input.pnl_mode ?? existing.pnl_mode) as 'manual' | 'auto';

  let grossPnlCents = Number(existing.gross_pnl_cents);
  let netPnlCents = Number(existing.net_pnl_cents);

  if (status === 'Open') {
    grossPnlCents = 0;
    netPnlCents = 0;
  } else if (pnlMode === 'auto') {
    const autoRes = calculateAutoGrossPnlCents({
      direction,
      entryPrice,
      exitPrice,
      positionSize,
      lotSize,
      contractSize: instrument ? Number(instrument.contract_size) : undefined,
      quoteToAccountRate: input.quote_to_account_rate,
      quoteCurrency: instrument ? String(instrument.quote_currency) : 'USD',
      accountCurrency: account.currency,
    });
    if (!autoRes.ok) {
      throw new Error(`Automatic P&L calculation requires: ${autoRes.missingFields?.join(', ')}`);
    }
    grossPnlCents = autoRes.grossPnlCents!;
    netPnlCents = grossPnlCents - totalFeesCents;
  } else if (input.manual_pnl !== undefined && input.manual_pnl !== null) {
    const enteredCents = toCents(input.manual_pnl);
    if (input.manual_pnl_is_net) {
      netPnlCents = enteredCents;
      grossPnlCents = enteredCents + totalFeesCents;
    } else {
      grossPnlCents = enteredCents;
      netPnlCents = enteredCents - totalFeesCents;
    }
  } else {
    // Recompute net if only fees changed
    netPnlCents = grossPnlCents - totalFeesCents;
  }

  const realizedR = status === 'Closed' ? calculateRealizedR(netPnlCents, riskAmountCents) : null;
  const actualRR = realizedR;
  const balanceAfterCents = status === 'Closed' ? balanceBeforeCents + netPnlCents : balanceBeforeCents;

  runTransaction(db, () => {
    db.prepare(`
      UPDATE trades SET
        account_id = ?,
        strategy_id = ?,
        trade_name = ?,
        setup_name = ?,
        trade_date = ?,
        entry_datetime = ?,
        exit_datetime = ?,
        closing_date = ?,
        symbol = ?,
        session = ?,
        direction = ?,
        status = ?,
        primary_timeframe = ?,
        entry_price = ?,
        exit_price = ?,
        stop_loss = ?,
        take_profit = ?,
        lot_size = ?,
        position_size = ?,
        instrument_spec = ?,
        commission_cents = ?,
        swap_cents = ?,
        other_fees_cents = ?,
        risk_pct = ?,
        risk_amount_cents = ?,
        planned_rr = ?,
        actual_rr = ?,
        realized_r = ?,
        balance_before_cents = ?,
        balance_after_cents = ?,
        pnl_mode = ?,
        gross_pnl_cents = ?,
        net_pnl_cents = ?,
        emotional_state = ?,
        rating = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      accountId,
      input.strategy_id !== undefined ? input.strategy_id : existing.strategy_id,
      input.trade_name !== undefined ? input.trade_name.trim() : existing.trade_name,
      input.setup_name !== undefined ? input.setup_name.trim() : existing.setup_name,
      tradeDate,
      entryDatetime,
      exitDatetime,
      closingDate,
      symbol,
      input.session ?? existing.session,
      direction,
      status,
      input.primary_timeframe ?? existing.primary_timeframe,
      entryPrice,
      exitPrice,
      stopLoss,
      takeProfit,
      lotSize,
      positionSize,
      input.instrument_spec !== undefined ? input.instrument_spec.trim() : existing.instrument_spec,
      commissionCents,
      swapCents,
      otherFeesCents,
      riskPct,
      riskAmountCents,
      plannedRR,
      actualRR,
      realizedR,
      balanceBeforeCents,
      balanceAfterCents,
      pnlMode,
      grossPnlCents,
      netPnlCents,
      input.emotional_state !== undefined ? input.emotional_state : existing.emotional_state,
      input.rating !== undefined ? input.rating : existing.rating,
      now,
      id
    );

    if (input.timeframes) {
      db.prepare('DELETE FROM trade_timeframes WHERE trade_id = ?').run(id);
      const insertTf = db.prepare('INSERT OR IGNORE INTO trade_timeframes (trade_id, timeframe) VALUES (?, ?)');
      for (const tf of input.timeframes) {
        insertTf.run(id, tf);
      }
    }

    if (input.journal) {
      const existingJournal = db.prepare('SELECT * FROM journal_notes WHERE trade_id = ?').get(id) || {};
      const j = input.journal;
      db.prepare(`
        UPDATE journal_notes SET
          market_analysis = ?,
          trade_setup = ?,
          entry_confirmation = ?,
          reason_for_entry = ?,
          reason_for_exit = ?,
          trade_management = ?,
          psychological_state = ?,
          mistakes_made = ?,
          what_went_well = ?,
          lessons_learned = ?,
          improvements = ?,
          additional_notes = ?,
          updated_at = ?
        WHERE trade_id = ?
      `).run(
        j.market_analysis ?? existingJournal.market_analysis ?? '',
        j.trade_setup ?? existingJournal.trade_setup ?? '',
        j.entry_confirmation ?? existingJournal.entry_confirmation ?? '',
        j.reason_for_entry ?? existingJournal.reason_for_entry ?? '',
        j.reason_for_exit ?? existingJournal.reason_for_exit ?? '',
        j.trade_management ?? existingJournal.trade_management ?? '',
        j.psychological_state ?? existingJournal.psychological_state ?? '',
        j.mistakes_made ?? existingJournal.mistakes_made ?? '',
        j.what_went_well ?? existingJournal.what_went_well ?? '',
        j.lessons_learned ?? existingJournal.lessons_learned ?? '',
        j.improvements ?? existingJournal.improvements ?? '',
        j.additional_notes ?? existingJournal.additional_notes ?? '',
        now,
        id
      );
    }

    if (input.tags) {
      db.prepare('DELETE FROM trade_tags WHERE trade_id = ?').run(id);
      const insertTag = db.prepare('INSERT OR IGNORE INTO tags (id, name) VALUES (?, ?)');
      const getTag = db.prepare('SELECT id FROM tags WHERE name = ?');
      const linkTag = db.prepare('INSERT OR IGNORE INTO trade_tags (trade_id, tag_id) VALUES (?, ?)');
      for (const tagName of input.tags) {
        const clean = tagName.trim();
        if (!clean) continue;
        insertTag.run(crypto.randomUUID(), clean);
        const tagRow = getTag.get(clean) as { id: string };
        linkTag.run(id, tagRow.id);
      }
    }
  });

  return getTradeById(id)!;
}

export function deleteTrade(id: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM trades WHERE id = ?').run(id);
  return res.changes > 0;
}

export function duplicateTrade(id: string): Record<string, any> | null {
  const existing = getTradeById(id);
  if (!existing) return null;

  const j = (existing.journal as Record<string, any>) || {};
  return createTrade({
    account_id: existing.account_id as string,
    strategy_id: (existing.strategy_id as string | null) || null,
    trade_name: existing.trade_name ? `${existing.trade_name} (Copy)` : '',
    setup_name: existing.setup_name as string,
    trade_date: existing.trade_date as string,
    entry_datetime: existing.entry_datetime as string,
    exit_datetime: existing.exit_datetime as string | null,
    closing_date: existing.closing_date as string,
    symbol: existing.symbol as string,
    session: existing.session as string,
    direction: existing.direction as 'BUY' | 'SELL',
    status: existing.status as 'Open' | 'Closed',
    primary_timeframe: existing.primary_timeframe as string,
    timeframes: existing.timeframes as string[],
    entry_price: existing.entry_price as number | null,
    exit_price: existing.exit_price as number | null,
    stop_loss: existing.stop_loss as number | null,
    take_profit: existing.take_profit as number | null,
    lot_size: existing.lot_size as number | null,
    position_size: existing.position_size as number | null,
    instrument_spec: existing.instrument_spec as string,
    commission: Number(existing.commission_cents) / 100,
    swap: Number(existing.swap_cents) / 100,
    other_fees: Number(existing.other_fees_cents) / 100,
    risk_pct: existing.risk_pct as number | null,
    risk_amount: existing.risk_amount_cents !== null ? Number(existing.risk_amount_cents) / 100 : null,
    pnl_mode: 'manual',
    manual_pnl: Number(existing.net_pnl_cents) / 100,
    manual_pnl_is_net: true,
    emotional_state: existing.emotional_state as string,
    rating: existing.rating as number | null,
    journal: {
      market_analysis: j.market_analysis || '',
      trade_setup: j.trade_setup || '',
      entry_confirmation: j.entry_confirmation || '',
      reason_for_entry: j.reason_for_entry || '',
      reason_for_exit: j.reason_for_exit || '',
      trade_management: j.trade_management || '',
      psychological_state: j.psychological_state || '',
      mistakes_made: j.mistakes_made || '',
      what_went_well: j.what_went_well || '',
      lessons_learned: j.lessons_learned || '',
      improvements: j.improvements || '',
      additional_notes: j.additional_notes || '',
    },
  });
}

export interface TradeQueryFilters {
  accountId?: string;
  symbol?: string;
  strategyId?: string;
  session?: string;
  direction?: string;
  status?: string;
  outcome?: 'win' | 'loss' | 'breakeven';
  timeframe?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

export function listTrades(filters: TradeQueryFilters) {
  const db = getDb();
  const dateField = getDateFieldFromSettings();
  const conditions: string[] = [];
  const params: any[] = [];

  if (filters.accountId && filters.accountId !== 'all') {
    conditions.push('t.account_id = ?');
    params.push(filters.accountId);
  }
  if (filters.symbol && filters.symbol !== 'all') {
    conditions.push('t.symbol = ?');
    params.push(filters.symbol);
  }
  if (filters.strategyId && filters.strategyId !== 'all') {
    conditions.push('t.strategy_id = ?');
    params.push(filters.strategyId);
  }
  if (filters.session && filters.session !== 'all') {
    conditions.push('t.session = ?');
    params.push(filters.session);
  }
  if (filters.direction && filters.direction !== 'all') {
    conditions.push('t.direction = ?');
    params.push(filters.direction);
  }
  if (filters.status && filters.status !== 'all') {
    conditions.push('t.status = ?');
    params.push(filters.status);
  }
  if (filters.outcome === 'win') {
    conditions.push("t.status = 'Closed' AND t.net_pnl_cents > 0");
  } else if (filters.outcome === 'loss') {
    conditions.push("t.status = 'Closed' AND t.net_pnl_cents < 0");
  } else if (filters.outcome === 'breakeven') {
    conditions.push("t.status = 'Closed' AND t.net_pnl_cents = 0");
  }
  if (filters.timeframe && filters.timeframe !== 'all') {
    conditions.push('t.primary_timeframe = ?');
    params.push(filters.timeframe);
  }
  if (filters.fromDate) {
    conditions.push(`t.${dateField} >= ?`);
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    conditions.push(`t.${dateField} <= ?`);
    params.push(filters.toDate);
  }
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim()}%`;
    conditions.push('(t.symbol LIKE ? OR t.setup_name LIKE ? OR t.trade_name LIKE ? OR t.session LIKE ?)');
    params.push(q, q, q, q);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const allowedSort: Record<string, string> = {
    trade_date: 't.trade_date',
    closing_date: 't.closing_date',
    entry_datetime: 't.entry_datetime',
    symbol: 't.symbol',
    net_pnl_cents: 't.net_pnl_cents',
    realized_r: 't.realized_r',
    created_at: 't.created_at',
  };
  const sortCol = allowedSort[filters.sortBy || 'entry_datetime'] || 't.entry_datetime';
  const sortDir = filters.sortDir === 'asc' ? 'ASC' : 'DESC';

  const countRow = db.prepare(`SELECT COUNT(*) as total FROM trades t ${where}`).get(...params) as {
    total: number;
  };

  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.min(500, Math.max(1, filters.pageSize || 50));
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT t.*,
        a.name as account_name,
        a.currency as account_currency,
        s.name as strategy_name,
        (SELECT COUNT(*) FROM trade_attachments ta WHERE ta.trade_id = t.id AND ta.media_type = 'image') as screenshot_count
       FROM trades t
       LEFT JOIN accounts a ON a.id = t.account_id
       LEFT JOIN strategies s ON s.id = t.strategy_id
       ${where}
       ORDER BY ${sortCol} ${sortDir}, t.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  return {
    items: rows,
    total: Number(countRow.total),
    page,
    pageSize,
  };
}

export function getCalendarMonth(accountId: string, year: number, month: number) {
  const db = getDb();
  const dateField = getDateFieldFromSettings();
  const monthStr = String(month).padStart(2, '0');
  const prefix = `${year}-${monthStr}%`;

  const params: any[] = [prefix];
  let accountClause = '';
  if (accountId && accountId !== 'all') {
    accountClause = 'AND account_id = ?';
    params.push(accountId);
  }

  const days = db
    .prepare(
      `SELECT
        ${dateField} as date,
        COUNT(CASE WHEN status = 'Closed' THEN 1 END) as closed_count,
        COUNT(CASE WHEN status = 'Open' THEN 1 END) as open_count,
        COUNT(*) as total_count,
        COALESCE(SUM(CASE WHEN status = 'Closed' THEN net_pnl_cents ELSE 0 END), 0) as net_pnl_cents
       FROM trades
       WHERE ${dateField} LIKE ? ${accountClause}
       GROUP BY ${dateField}
       ORDER BY ${dateField} ASC`
    )
    .all(...params);

  return {
    year,
    month,
    dateField,
    days,
  };
}

export function getCalendarYear(accountId: string, year: number) {
  const db = getDb();
  const dateField = getDateFieldFromSettings();
  const prefix = `${year}-%`;

  const params: any[] = [prefix];
  let accountClause = '';
  if (accountId && accountId !== 'all') {
    accountClause = 'AND account_id = ?';
    params.push(accountId);
  }

  const months = db
    .prepare(
      `SELECT
        substr(${dateField}, 1, 7) as year_month,
        COUNT(CASE WHEN status = 'Closed' THEN 1 END) as closed_count,
        COUNT(CASE WHEN status = 'Closed' AND net_pnl_cents > 0 THEN 1 END) as win_count,
        COALESCE(SUM(CASE WHEN status = 'Closed' THEN net_pnl_cents ELSE 0 END), 0) as net_pnl_cents
       FROM trades
       WHERE ${dateField} LIKE ? ${accountClause}
       GROUP BY substr(${dateField}, 1, 7)
       ORDER BY year_month ASC`
    )
    .all(...params);

  return { year, months };
}

export function getDayDetail(accountId: string, date: string) {
  const db = getDb();
  const dateField = getDateFieldFromSettings();
  const params: any[] = [date];
  let accountClause = '';
  if (accountId && accountId !== 'all') {
    accountClause = 'AND t.account_id = ?';
    params.push(accountId);
  }

  const trades = db
    .prepare(
      `SELECT t.*,
        a.name as account_name,
        s.name as strategy_name,
        (SELECT COUNT(*) FROM trade_attachments ta WHERE ta.trade_id = t.id AND ta.media_type = 'image') as screenshot_count
       FROM trades t
       LEFT JOIN accounts a ON a.id = t.account_id
       LEFT JOIN strategies s ON s.id = t.strategy_id
       WHERE t.${dateField} = ? ${accountClause}
       ORDER BY t.entry_datetime ASC, t.created_at ASC`
    )
    .all(...params);

  let netPnlCents = 0;
  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let openCount = 0;
  let totalRiskCents = 0;

  for (const t of trades) {
    if (t.status === 'Closed') {
      const net = Number(t.net_pnl_cents);
      netPnlCents += net;
      if (net > 0) wins++;
      else if (net < 0) losses++;
      else breakevens++;
    } else {
      openCount++;
    }
    if (t.risk_amount_cents) totalRiskCents += Number(t.risk_amount_cents);
  }

  const closedCount = wins + losses + breakevens;
  const winRate = closedCount > 0 ? Math.round((wins / closedCount) * 10000) / 100 : 0;

  return {
    date,
    netPnlCents,
    totalTrades: trades.length,
    closedTrades: closedCount,
    openTrades: openCount,
    wins,
    losses,
    breakevens,
    winRate,
    totalRiskCents,
    trades,
  };
}

export function getMonthlySummary(accountId: string, year: number, month: number) {
  const db = getDb();
  const dateField = getDateFieldFromSettings();
  const monthStr = String(month).padStart(2, '0');
  const monthStart = `${year}-${monthStr}-01`;
  const monthPrefix = `${year}-${monthStr}%`;

  let startingBalanceCents = 0;
  if (accountId && accountId !== 'all') {
    const acc = db.prepare('SELECT starting_balance_cents FROM accounts WHERE id = ?').get(accountId) as
      | { starting_balance_cents: number }
      | undefined;
    const priorTrades = db
      .prepare(
        `SELECT COALESCE(SUM(net_pnl_cents), 0) as pnl FROM trades
         WHERE account_id = ? AND status = 'Closed' AND ${dateField} < ?`
      )
      .get(accountId, monthStart) as { pnl: number };
    const priorTx = db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount_cents ELSE -amount_cents END), 0) as tx
         FROM account_transactions WHERE account_id = ? AND transaction_date < ?`
      )
      .get(accountId, monthStart) as { tx: number };
    startingBalanceCents =
      (acc ? Number(acc.starting_balance_cents) : 0) + Number(priorTrades.pnl) + Number(priorTx.tx);
  } else {
    const accs = db.prepare('SELECT COALESCE(SUM(starting_balance_cents), 0) as s FROM accounts').get() as { s: number };
    const priorTrades = db
      .prepare(`SELECT COALESCE(SUM(net_pnl_cents), 0) as pnl FROM trades WHERE status = 'Closed' AND ${dateField} < ?`)
      .get(monthStart) as { pnl: number };
    const priorTx = db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount_cents ELSE -amount_cents END), 0) as tx
         FROM account_transactions WHERE transaction_date < ?`
      )
      .get(monthStart) as { tx: number };
    startingBalanceCents = Number(accs.s) + Number(priorTrades.pnl) + Number(priorTx.tx);
  }

  const params: any[] = [monthPrefix];
  let accountClause = '';
  if (accountId && accountId !== 'all') {
    accountClause = 'AND account_id = ?';
    params.push(accountId);
  }

  const trades = db
    .prepare(
      `SELECT * FROM trades
       WHERE ${dateField} LIKE ? ${accountClause}
       ORDER BY ${dateField} ASC, entry_datetime ASC, created_at ASC`
    )
    .all(...params) as any[];

  const stats = computeSummaryStats(trades, startingBalanceCents, dateField);

  // Daily breakdown for chart
  const dailyMap = new Map<string, number>();
  for (const t of trades) {
    if (t.status !== 'Closed') continue;
    const d = t[dateField] || t.closing_date;
    dailyMap.set(d, (dailyMap.get(d) || 0) + Number(t.net_pnl_cents));
  }
  const dailySeries = Array.from(dailyMap.entries()).map(([date, netPnlCents]) => ({
    date,
    netPnl: netPnlCents / 100,
  }));

  return {
    year,
    month,
    stats,
    dailySeries,
  };
}

export function getAnalytics(filters: TradeQueryFilters) {
  const db = getDb();
  const dateField = getDateFieldFromSettings();
  const conditions: string[] = [];
  const params: any[] = [];

  if (filters.accountId && filters.accountId !== 'all') {
    conditions.push('t.account_id = ?');
    params.push(filters.accountId);
  }
  if (filters.symbol && filters.symbol !== 'all') {
    conditions.push('t.symbol = ?');
    params.push(filters.symbol);
  }
  if (filters.strategyId && filters.strategyId !== 'all') {
    conditions.push('t.strategy_id = ?');
    params.push(filters.strategyId);
  }
  if (filters.session && filters.session !== 'all') {
    conditions.push('t.session = ?');
    params.push(filters.session);
  }
  if (filters.direction && filters.direction !== 'all') {
    conditions.push('t.direction = ?');
    params.push(filters.direction);
  }
  if (filters.timeframe && filters.timeframe !== 'all') {
    conditions.push('t.primary_timeframe = ?');
    params.push(filters.timeframe);
  }
  if (filters.fromDate) {
    conditions.push(`t.${dateField} >= ?`);
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    conditions.push(`t.${dateField} <= ?`);
    params.push(filters.toDate);
  }
  if (filters.outcome === 'win') {
    conditions.push('t.net_pnl_cents > 0');
  } else if (filters.outcome === 'loss') {
    conditions.push('t.net_pnl_cents < 0');
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const trades = db
    .prepare(
      `SELECT t.*, s.name as strategy_name
       FROM trades t
       LEFT JOIN strategies s ON s.id = t.strategy_id
       ${where}
       ORDER BY t.${dateField} ASC, t.entry_datetime ASC, t.created_at ASC`
    )
    .all(...params) as any[];

  let startingBalanceCents = 0;
  if (filters.accountId && filters.accountId !== 'all') {
    const acc = db.prepare('SELECT starting_balance_cents FROM accounts WHERE id = ?').get(filters.accountId) as
      | { starting_balance_cents: number }
      | undefined;
    startingBalanceCents = acc ? Number(acc.starting_balance_cents) : 0;
  } else {
    const accs = db.prepare('SELECT COALESCE(SUM(starting_balance_cents), 0) as s FROM accounts').get() as { s: number };
    startingBalanceCents = Number(accs.s);
  }

  const summary = computeSummaryStats(trades, startingBalanceCents, dateField);
  const closed = trades.filter((t) => t.status === 'Closed');

  // Equity curve & drawdown series
  let equity = startingBalanceCents;
  let cumulativePnl = 0;
  let peak = startingBalanceCents;
  const equityCurve: { index: number; date: string; equity: number; cumulativePnl: number; drawdown: number }[] = [];

  // Streaks
  let maxWinStreak = 0;
  let maxLossStreak = 0;
  let curWinStreak = 0;
  let curLossStreak = 0;

  const dailyMap = new Map<string, number>();
  const monthlyMap = new Map<string, number>();
  const yearlyMap = new Map<string, number>();
  const pairMap = new Map<string, { pnl: number; count: number; wins: number }>();
  const sessionMap = new Map<string, { pnl: number; count: number; wins: number }>();
  const weekdayMap = new Map<number, { pnl: number; count: number; wins: number }>();
  const hourMap = new Map<number, { pnl: number; count: number; wins: number }>();
  const strategyMap = new Map<string, { pnl: number; count: number; wins: number }>();
  const timeframeMap = new Map<string, { pnl: number; count: number; wins: number }>();
  const rrBuckets = new Map<string, number>([
    ['< -2R', 0],
    ['-2R to -1R', 0],
    ['-1R to 0R', 0],
    ['0R to 1R', 0],
    ['1R to 2R', 0],
    ['2R to 3R', 0],
    ['> 3R', 0],
  ]);

  closed.forEach((t, idx) => {
    const net = Number(t.net_pnl_cents);
    const d = (t[dateField] || t.closing_date) as string;
    equity += net;
    cumulativePnl += net;
    if (equity > peak) peak = equity;
    const dd = peak - equity;

    equityCurve.push({
      index: idx + 1,
      date: d,
      equity: equity / 100,
      cumulativePnl: cumulativePnl / 100,
      drawdown: -(dd / 100),
    });

    if (net > 0) {
      curWinStreak++;
      curLossStreak = 0;
      if (curWinStreak > maxWinStreak) maxWinStreak = curWinStreak;
    } else if (net < 0) {
      curLossStreak++;
      curWinStreak = 0;
      if (curLossStreak > maxLossStreak) maxLossStreak = curLossStreak;
    }

    dailyMap.set(d, (dailyMap.get(d) || 0) + net);
    monthlyMap.set(d.slice(0, 7), (monthlyMap.get(d.slice(0, 7)) || 0) + net);
    yearlyMap.set(d.slice(0, 4), (yearlyMap.get(d.slice(0, 4)) || 0) + net);

    const addGroup = <K,>(map: Map<K, { pnl: number; count: number; wins: number }>, key: K) => {
      const cur = map.get(key) || { pnl: 0, count: 0, wins: 0 };
      cur.pnl += net;
      cur.count += 1;
      if (net > 0) cur.wins += 1;
      map.set(key, cur);
    };

    addGroup(pairMap, t.symbol);
    addGroup(sessionMap, t.session || 'Other');
    addGroup(strategyMap, t.strategy_name || t.setup_name || 'Unassigned');
    addGroup(timeframeMap, t.primary_timeframe || '15m');

    const dt = new Date(`${d}T12:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      addGroup(weekdayMap, dt.getDay());
    }
    const entryStr = String(t.entry_datetime || '');
    const hourMatch = entryStr.match(/T(\d{2}):/);
    if (hourMatch) {
      addGroup(hourMap, Number(hourMatch[1]));
    }

    if (t.realized_r !== null && Number.isFinite(Number(t.realized_r))) {
      const r = Number(t.realized_r);
      if (r < -2) rrBuckets.set('< -2R', rrBuckets.get('< -2R')! + 1);
      else if (r < -1) rrBuckets.set('-2R to -1R', rrBuckets.get('-2R to -1R')! + 1);
      else if (r < 0) rrBuckets.set('-1R to 0R', rrBuckets.get('-1R to 0R')! + 1);
      else if (r < 1) rrBuckets.set('0R to 1R', rrBuckets.get('0R to 1R')! + 1);
      else if (r < 2) rrBuckets.set('1R to 2R', rrBuckets.get('1R to 2R')! + 1);
      else if (r < 3) rrBuckets.set('2R to 3R', rrBuckets.get('2R to 3R')! + 1);
      else rrBuckets.set('> 3R', rrBuckets.get('> 3R')! + 1);
    }
  });

  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const toArr = (map: Map<string, { pnl: number; count: number; wins: number }>) =>
    Array.from(map.entries()).map(([name, v]) => ({
      name,
      pnl: v.pnl / 100,
      count: v.count,
      winRate: v.count > 0 ? Math.round((v.wins / v.count) * 10000) / 100 : 0,
    }));

  return {
    summary,
    streaks: {
      maxWinStreak,
      maxLossStreak,
      currentWinStreak: curWinStreak,
      currentLossStreak: curLossStreak,
    },
    equityCurve,
    dailyPnl: Array.from(dailyMap.entries()).map(([date, pnl]) => ({ date, pnl: pnl / 100 })),
    monthlyPnl: Array.from(monthlyMap.entries()).map(([month, pnl]) => ({ month, pnl: pnl / 100 })),
    yearlyPnl: Array.from(yearlyMap.entries()).map(([year, pnl]) => ({ year, pnl: pnl / 100 })),
    byPair: toArr(pairMap).sort((a, b) => b.pnl - a.pnl),
    bySession: toArr(sessionMap).sort((a, b) => b.pnl - a.pnl),
    byStrategy: toArr(strategyMap).sort((a, b) => b.pnl - a.pnl),
    byTimeframe: toArr(timeframeMap).sort((a, b) => b.pnl - a.pnl),
    byWeekday: [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const v = weekdayMap.get(d) || { pnl: 0, count: 0, wins: 0 };
      return {
        name: weekdayNames[d],
        pnl: v.pnl / 100,
        count: v.count,
        winRate: v.count > 0 ? Math.round((v.wins / v.count) * 10000) / 100 : 0,
      };
    }),
    byHour: Array.from({ length: 24 }, (_, h) => {
      const v = hourMap.get(h) || { pnl: 0, count: 0, wins: 0 };
      return {
        hour: `${String(h).padStart(2, '0')}:00`,
        pnl: v.pnl / 100,
        count: v.count,
      };
    }),
    rrDistribution: Array.from(rrBuckets.entries()).map(([bucket, count]) => ({ bucket, count })),
  };
}
