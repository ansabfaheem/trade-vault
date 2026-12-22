export interface Account {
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
  closed_trades?: number;
  win_count?: number;
  loss_count?: number;
  win_rate?: number;
  today_pnl_cents: number;
  current_drawdown_cents: number;
  warnings: string[];
}

export interface AccountTransaction {
  id: string;
  account_id: string;
  type: 'deposit' | 'withdrawal';
  amount_cents: number;
  transaction_date: string;
  notes: string;
  created_at: string;
}

export interface Instrument {
  id: string;
  symbol: string;
  display_name: string;
  category: string;
  pip_size: number;
  contract_size: number;
  quote_currency: string;
  price_decimals: number;
  is_favorite: number;
  is_custom: number;
  last_used_at: string | null;
}

export interface Strategy {
  id: string;
  name: string;
  description: string;
  rules_json: string;
  checklist_json: string;
  color: string;
  created_at: string;
  updated_at: string;
  closed_trades?: number;
  winning_trades?: number;
  net_pnl_cents?: number;
}

export interface JournalNotes {
  id: string;
  trade_id: string;
  market_analysis: string;
  trade_setup: string;
  entry_confirmation: string;
  reason_for_entry: string;
  reason_for_exit: string;
  trade_management: string;
  psychological_state: string;
  mistakes_made: string;
  what_went_well: string;
  lessons_learned: string;
  improvements: string;
  additional_notes: string;
  updated_at: string;
}

export interface TradeAttachment {
  id: string;
  trade_id: string;
  media_type: 'image' | 'audio';
  category: string;
  caption: string;
  original_filename: string;
  stored_filename: string;
  relative_path: string;
  thumbnail_path: string | null;
  mime_type: string;
  file_size: number;
  sort_order: number;
  created_at: string;
}

export interface Trade {
  id: string;
  account_id: string;
  strategy_id: string | null;
  trade_name: string;
  setup_name: string;
  trade_date: string;
  entry_datetime: string;
  exit_datetime: string | null;
  closing_date: string;
  symbol: string;
  session: string;
  direction: 'BUY' | 'SELL';
  status: 'Open' | 'Closed';
  primary_timeframe: string;
  entry_price: number | null;
  exit_price: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  lot_size: number | null;
  position_size: number | null;
  instrument_spec: string;
  commission_cents: number;
  swap_cents: number;
  other_fees_cents: number;
  risk_pct: number | null;
  risk_amount_cents: number | null;
  planned_rr: number | null;
  actual_rr: number | null;
  realized_r: number | null;
  balance_before_cents: number | null;
  balance_after_cents: number | null;
  pnl_mode: 'manual' | 'auto';
  gross_pnl_cents: number;
  net_pnl_cents: number;
  emotional_state: string;
  rating: number | null;
  created_at: string;
  updated_at: string;
  account_name?: string;
  account_currency?: string;
  strategy_name?: string;
  screenshot_count?: number;
  timeframes?: string[];
  journal?: JournalNotes | null;
  attachments?: TradeAttachment[];
  tags?: { id: string; name: string; color: string }[];
}

export interface CalendarDayAgg {
  date: string;
  closed_count: number;
  open_count: number;
  total_count: number;
  net_pnl_cents: number;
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

export type AppPage =
  | 'overview'
  | 'calendar'
  | 'history'
  | 'summary'
  | 'analytics'
  | 'gallery'
  | 'playbook'
  | 'accounts'
  | 'backup'
  | 'settings';
