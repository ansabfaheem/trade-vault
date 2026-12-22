/**
 * Exact integer-cent arithmetic utilities to prevent IEEE-754 floating point drift.
 */

export function toCents(amount: number | string | null | undefined): number {
  if (amount === null || amount === undefined || amount === '') return 0;
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromCents(cents: number | null | undefined): number {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

export function calculateRiskAmountCents(
  balanceBeforeCents: number | null | undefined,
  riskPct: number | null | undefined
): number | null {
  if (
    balanceBeforeCents === null ||
    balanceBeforeCents === undefined ||
    riskPct === null ||
    riskPct === undefined ||
    !Number.isFinite(balanceBeforeCents) ||
    !Number.isFinite(riskPct)
  ) {
    return null;
  }
  return Math.round((balanceBeforeCents * riskPct) / 100);
}

export function calculatePlannedRR(
  entryPrice: number | null | undefined,
  stopLoss: number | null | undefined,
  takeProfit: number | null | undefined
): number | null {
  if (
    entryPrice === null ||
    entryPrice === undefined ||
    stopLoss === null ||
    stopLoss === undefined ||
    takeProfit === null ||
    takeProfit === undefined
  ) {
    return null;
  }
  const riskDist = Math.abs(entryPrice - stopLoss);
  if (riskDist <= 0) return null;
  const rewardDist = Math.abs(takeProfit - entryPrice);
  return Math.round((rewardDist / riskDist) * 100) / 100;
}

export function calculateRealizedR(
  netPnlCents: number,
  riskAmountCents: number | null | undefined
): number | null {
  if (!riskAmountCents || riskAmountCents <= 0) return null;
  return Math.round((netPnlCents / riskAmountCents) * 100) / 100;
}

export interface AutoPnlInput {
  direction: 'BUY' | 'SELL';
  entryPrice?: number | null;
  exitPrice?: number | null;
  positionSize?: number | null; // units, or lotSize * contractSize
  lotSize?: number | null;
  contractSize?: number | null;
  quoteToAccountRate?: number | null; // 1.0 when quote currency == account currency (e.g. USD)
  quoteCurrency?: string;
  accountCurrency?: string;
}

export interface AutoPnlResult {
  ok: boolean;
  grossPnlCents?: number;
  missingFields?: string[];
}

/**
 * Computes gross P&L in cents using verified instrument specs.
 * Never assumes pip value or quote conversion if missing.
 */
export function calculateAutoGrossPnlCents(input: AutoPnlInput): AutoPnlResult {
  const missing: string[] = [];
  if (input.entryPrice === null || input.entryPrice === undefined || !Number.isFinite(input.entryPrice)) {
    missing.push('entry_price');
  }
  if (input.exitPrice === null || input.exitPrice === undefined || !Number.isFinite(input.exitPrice)) {
    missing.push('exit_price');
  }

  let units: number | null = null;
  if (input.positionSize && input.positionSize > 0) {
    units = input.positionSize;
  } else if (input.lotSize && input.lotSize > 0 && input.contractSize && input.contractSize > 0) {
    units = input.lotSize * input.contractSize;
  } else {
    missing.push('position_size or (lot_size + contract_size)');
  }

  const quoteCurr = (input.quoteCurrency || 'USD').toUpperCase();
  const acctCurr = (input.accountCurrency || 'USD').toUpperCase();
  let conversionRate = input.quoteToAccountRate ?? null;
  if (quoteCurr === acctCurr) {
    conversionRate = 1;
  } else if (!conversionRate || conversionRate <= 0) {
    missing.push(`quote_to_account_rate (${quoteCurr}->${acctCurr})`);
  }

  if (missing.length > 0 || units === null || conversionRate === null) {
    return { ok: false, missingFields: missing };
  }

  const priceDiff =
    input.direction === 'BUY'
      ? (input.exitPrice as number) - (input.entryPrice as number)
      : (input.entryPrice as number) - (input.exitPrice as number);

  const grossQuote = priceDiff * units;
  const grossAccount = grossQuote * conversionRate;
  return { ok: true, grossPnlCents: Math.round(grossAccount * 100) };
}

export interface TradeRowForStats {
  id: string;
  status: string;
  closing_date: string;
  trade_date: string;
  symbol: string;
  session: string;
  net_pnl_cents: number;
  gross_pnl_cents: number;
  commission_cents: number;
  swap_cents: number;
  other_fees_cents: number;
  planned_rr: number | null;
  realized_r: number | null;
  risk_amount_cents: number | null;
}

export interface SummaryStats {
  totalClosedTrades: number;
  totalOpenTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRate: number;
  grossProfitCents: number;
  grossLossCents: number;
  netPnlCents: number;
  totalFeesCents: number;
  avgWinCents: number;
  avgLossCents: number;
  largestWinCents: number;
  largestLossCents: number;
  profitFactor: number | null;
  avgPlannedRR: number | null;
  avgRealizedR: number | null;
  totalR: number;
  maxDrawdownCents: number;
  maxDrawdownPct: number;
  bestDay: { date: string; netPnlCents: number } | null;
  worstDay: { date: string; netPnlCents: number } | null;
  mostProfitablePair: { symbol: string; netPnlCents: number } | null;
  mostProfitableSession: { session: string; netPnlCents: number } | null;
  startingBalanceCents: number;
  endingBalanceCents: number;
  returnPct: number;
}

export function computeSummaryStats(
  trades: TradeRowForStats[],
  startingBalanceCents: number,
  dateField: 'closing_date' | 'trade_date' = 'closing_date'
): SummaryStats {
  const closed = trades.filter((t) => t.status === 'Closed');
  const open = trades.filter((t) => t.status === 'Open');

  let winningTrades = 0;
  let losingTrades = 0;
  let breakevenTrades = 0;
  let grossProfitCents = 0;
  let grossLossCents = 0;
  let totalFeesCents = 0;
  let largestWinCents = 0;
  let largestLossCents = 0;

  let plannedRRSum = 0;
  let plannedRRCount = 0;
  let realizedRSum = 0;
  let realizedRCount = 0;
  let totalR = 0;

  const dailyMap = new Map<string, number>();
  const pairMap = new Map<string, number>();
  const sessionMap = new Map<string, number>();

  for (const t of closed) {
    const net = t.net_pnl_cents;
    const fees = (t.commission_cents || 0) + (t.swap_cents || 0) + (t.other_fees_cents || 0);
    totalFeesCents += fees;

    if (net > 0) {
      winningTrades++;
      grossProfitCents += net;
      if (net > largestWinCents) largestWinCents = net;
    } else if (net < 0) {
      losingTrades++;
      grossLossCents += net;
      if (net < largestLossCents) largestLossCents = net;
    } else {
      breakevenTrades++;
    }

    if (t.planned_rr !== null && Number.isFinite(t.planned_rr)) {
      plannedRRSum += t.planned_rr;
      plannedRRCount++;
    }
    if (t.realized_r !== null && Number.isFinite(t.realized_r)) {
      realizedRSum += t.realized_r;
      realizedRCount++;
      totalR += t.realized_r;
    }

    const dKey = t[dateField] || t.closing_date || t.trade_date;
    dailyMap.set(dKey, (dailyMap.get(dKey) || 0) + net);
    pairMap.set(t.symbol, (pairMap.get(t.symbol) || 0) + net);
    sessionMap.set(t.session, (sessionMap.get(t.session) || 0) + net);
  }

  const totalClosedTrades = winningTrades + losingTrades + breakevenTrades;
  const winRate = totalClosedTrades > 0 ? Math.round((winningTrades / totalClosedTrades) * 10000) / 100 : 0;
  const netPnlCents = grossProfitCents + grossLossCents;
  const avgWinCents = winningTrades > 0 ? Math.round(grossProfitCents / winningTrades) : 0;
  const avgLossCents = losingTrades > 0 ? Math.round(grossLossCents / losingTrades) : 0;

  const absGrossLoss = Math.abs(grossLossCents);
  const profitFactor =
    absGrossLoss > 0
      ? Math.round((grossProfitCents / absGrossLoss) * 100) / 100
      : grossProfitCents > 0
      ? null
      : 0;

  // Drawdown calculation over chronological closed trades
  let equity = startingBalanceCents;
  let peak = startingBalanceCents;
  let maxDrawdownCents = 0;
  let maxDrawdownPct = 0;

  for (const t of closed) {
    equity += t.net_pnl_cents;
    if (equity > peak) {
      peak = equity;
    }
    const dd = peak - equity;
    if (dd > maxDrawdownCents) {
      maxDrawdownCents = dd;
      maxDrawdownPct = peak > 0 ? Math.round((dd / peak) * 10000) / 100 : 0;
    }
  }

  let bestDay: { date: string; netPnlCents: number } | null = null;
  let worstDay: { date: string; netPnlCents: number } | null = null;
  for (const [date, pnl] of dailyMap.entries()) {
    if (!bestDay || pnl > bestDay.netPnlCents) bestDay = { date, netPnlCents: pnl };
    if (!worstDay || pnl < worstDay.netPnlCents) worstDay = { date, netPnlCents: pnl };
  }

  let mostProfitablePair: { symbol: string; netPnlCents: number } | null = null;
  for (const [symbol, pnl] of pairMap.entries()) {
    if (!mostProfitablePair || pnl > mostProfitablePair.netPnlCents) {
      mostProfitablePair = { symbol, netPnlCents: pnl };
    }
  }

  let mostProfitableSession: { session: string; netPnlCents: number } | null = null;
  for (const [session, pnl] of sessionMap.entries()) {
    if (!mostProfitableSession || pnl > mostProfitableSession.netPnlCents) {
      mostProfitableSession = { session, netPnlCents: pnl };
    }
  }

  const endingBalanceCents = startingBalanceCents + netPnlCents;
  const returnPct =
    startingBalanceCents > 0
      ? Math.round((netPnlCents / startingBalanceCents) * 10000) / 100
      : 0;

  return {
    totalClosedTrades,
    totalOpenTrades: open.length,
    winningTrades,
    losingTrades,
    breakevenTrades,
    winRate,
    grossProfitCents,
    grossLossCents,
    netPnlCents,
    totalFeesCents,
    avgWinCents,
    avgLossCents,
    largestWinCents,
    largestLossCents,
    profitFactor,
    avgPlannedRR: plannedRRCount > 0 ? Math.round((plannedRRSum / plannedRRCount) * 100) / 100 : null,
    avgRealizedR: realizedRCount > 0 ? Math.round((realizedRSum / realizedRCount) * 100) / 100 : null,
    totalR: Math.round(totalR * 100) / 100,
    maxDrawdownCents,
    maxDrawdownPct,
    bestDay,
    worstDay,
    mostProfitablePair,
    mostProfitableSession,
    startingBalanceCents,
    endingBalanceCents,
    returnPct,
  };
}
