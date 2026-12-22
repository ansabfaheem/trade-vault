import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

interface InstrumentSeed {
  symbol: string;
  displayName: string;
  category: string;
  pipSize: number;
  contractSize: number;
  quoteCurrency: string;
  priceDecimals: number;
  isFavorite?: number;
}

const DEFAULT_INSTRUMENTS: InstrumentSeed[] = [
  // Forex Majors
  { symbol: 'EUR/USD', displayName: 'Euro / US Dollar', category: 'Forex Majors', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'USD', priceDecimals: 5 },
  { symbol: 'GBP/USD', displayName: 'British Pound / US Dollar', category: 'Forex Majors', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'USD', priceDecimals: 5 },
  { symbol: 'USD/JPY', displayName: 'US Dollar / Japanese Yen', category: 'Forex Majors', pipSize: 0.01, contractSize: 100000, quoteCurrency: 'JPY', priceDecimals: 3 },
  { symbol: 'USD/CHF', displayName: 'US Dollar / Swiss Franc', category: 'Forex Majors', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CHF', priceDecimals: 5 },
  { symbol: 'USD/CAD', displayName: 'US Dollar / Canadian Dollar', category: 'Forex Majors', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CAD', priceDecimals: 5 },
  { symbol: 'AUD/USD', displayName: 'Australian Dollar / US Dollar', category: 'Forex Majors', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'USD', priceDecimals: 5 },
  { symbol: 'NZD/USD', displayName: 'New Zealand Dollar / US Dollar', category: 'Forex Majors', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'USD', priceDecimals: 5 },

  // Forex Crosses
  { symbol: 'EUR/GBP', displayName: 'Euro / British Pound', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'GBP', priceDecimals: 5 },
  { symbol: 'EUR/JPY', displayName: 'Euro / Japanese Yen', category: 'Forex Crosses', pipSize: 0.01, contractSize: 100000, quoteCurrency: 'JPY', priceDecimals: 3 },
  { symbol: 'EUR/AUD', displayName: 'Euro / Australian Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'AUD', priceDecimals: 5 },
  { symbol: 'EUR/CAD', displayName: 'Euro / Canadian Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CAD', priceDecimals: 5 },
  { symbol: 'EUR/CHF', displayName: 'Euro / Swiss Franc', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CHF', priceDecimals: 5 },
  { symbol: 'EUR/NZD', displayName: 'Euro / New Zealand Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'NZD', priceDecimals: 5 },
  { symbol: 'GBP/JPY', displayName: 'British Pound / Japanese Yen', category: 'Forex Crosses', pipSize: 0.01, contractSize: 100000, quoteCurrency: 'JPY', priceDecimals: 3 },
  { symbol: 'GBP/AUD', displayName: 'British Pound / Australian Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'AUD', priceDecimals: 5 },
  { symbol: 'GBP/CAD', displayName: 'British Pound / Canadian Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CAD', priceDecimals: 5 },
  { symbol: 'GBP/CHF', displayName: 'British Pound / Swiss Franc', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CHF', priceDecimals: 5 },
  { symbol: 'GBP/NZD', displayName: 'British Pound / New Zealand Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'NZD', priceDecimals: 5 },
  { symbol: 'AUD/JPY', displayName: 'Australian Dollar / Japanese Yen', category: 'Forex Crosses', pipSize: 0.01, contractSize: 100000, quoteCurrency: 'JPY', priceDecimals: 3 },
  { symbol: 'AUD/CAD', displayName: 'Australian Dollar / Canadian Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CAD', priceDecimals: 5 },
  { symbol: 'AUD/CHF', displayName: 'Australian Dollar / Swiss Franc', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CHF', priceDecimals: 5 },
  { symbol: 'AUD/NZD', displayName: 'Australian Dollar / New Zealand Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'NZD', priceDecimals: 5 },
  { symbol: 'NZD/JPY', displayName: 'New Zealand Dollar / Japanese Yen', category: 'Forex Crosses', pipSize: 0.01, contractSize: 100000, quoteCurrency: 'JPY', priceDecimals: 3 },
  { symbol: 'NZD/CAD', displayName: 'New Zealand Dollar / Canadian Dollar', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CAD', priceDecimals: 5 },
  { symbol: 'NZD/CHF', displayName: 'New Zealand Dollar / Swiss Franc', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CHF', priceDecimals: 5 },
  { symbol: 'CAD/JPY', displayName: 'Canadian Dollar / Japanese Yen', category: 'Forex Crosses', pipSize: 0.01, contractSize: 100000, quoteCurrency: 'JPY', priceDecimals: 3 },
  { symbol: 'CAD/CHF', displayName: 'Canadian Dollar / Swiss Franc', category: 'Forex Crosses', pipSize: 0.0001, contractSize: 100000, quoteCurrency: 'CHF', priceDecimals: 5 },
  { symbol: 'CHF/JPY', displayName: 'Swiss Franc / Japanese Yen', category: 'Forex Crosses', pipSize: 0.01, contractSize: 100000, quoteCurrency: 'JPY', priceDecimals: 3 },

  // Metals
  { symbol: 'XAU/USD', displayName: 'Gold / US Dollar', category: 'Metals', pipSize: 0.01, contractSize: 100, quoteCurrency: 'USD', priceDecimals: 2, isFavorite: 1 },
  { symbol: 'XAG/USD', displayName: 'Silver / US Dollar', category: 'Metals', pipSize: 0.001, contractSize: 5000, quoteCurrency: 'USD', priceDecimals: 3 },
  { symbol: 'XPT/USD', displayName: 'Platinum / US Dollar', category: 'Metals', pipSize: 0.01, contractSize: 100, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'XPD/USD', displayName: 'Palladium / US Dollar', category: 'Metals', pipSize: 0.01, contractSize: 100, quoteCurrency: 'USD', priceDecimals: 2 },

  // Indices
  { symbol: 'NAS100', displayName: 'US Tech 100 (NASDAQ)', category: 'Indices', pipSize: 0.1, contractSize: 1, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'US30', displayName: 'Wall Street 30 (Dow Jones)', category: 'Indices', pipSize: 0.1, contractSize: 1, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'US500', displayName: 'US 500 (S&P 500)', category: 'Indices', pipSize: 0.1, contractSize: 1, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'GER40', displayName: 'Germany 40 (DAX)', category: 'Indices', pipSize: 0.1, contractSize: 1, quoteCurrency: 'EUR', priceDecimals: 2 },
  { symbol: 'UK100', displayName: 'UK 100 (FTSE)', category: 'Indices', pipSize: 0.1, contractSize: 1, quoteCurrency: 'GBP', priceDecimals: 2 },
  { symbol: 'JP225', displayName: 'Japan 225 (Nikkei)', category: 'Indices', pipSize: 1, contractSize: 1, quoteCurrency: 'JPY', priceDecimals: 0 },

  // Cryptocurrency
  { symbol: 'BTC/USD', displayName: 'Bitcoin / US Dollar', category: 'Cryptocurrency', pipSize: 1, contractSize: 1, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'ETH/USD', displayName: 'Ethereum / US Dollar', category: 'Cryptocurrency', pipSize: 0.1, contractSize: 1, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'SOL/USD', displayName: 'Solana / US Dollar', category: 'Cryptocurrency', pipSize: 0.01, contractSize: 1, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'XRP/USD', displayName: 'Ripple / US Dollar', category: 'Cryptocurrency', pipSize: 0.0001, contractSize: 1, quoteCurrency: 'USD', priceDecimals: 4 },

  // Commodities
  { symbol: 'USOIL', displayName: 'WTI Crude Oil', category: 'Commodities', pipSize: 0.01, contractSize: 1000, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'UKOIL', displayName: 'Brent Crude Oil', category: 'Commodities', pipSize: 0.01, contractSize: 1000, quoteCurrency: 'USD', priceDecimals: 2 },
  { symbol: 'NATGAS', displayName: 'Natural Gas', category: 'Commodities', pipSize: 0.001, contractSize: 10000, quoteCurrency: 'USD', priceDecimals: 3 },
];

const DEFAULT_SETTINGS: Record<string, string> = {
  theme: 'dark',
  week_start: 'monday',
  show_trade_count: 'true',
  pnl_grouping: 'closing_date',
  auto_daily_backup: 'true',
  sidebar_collapsed: 'false',
  backup_folder: '',
};

export function seedInitialData(db: DatabaseSync): void {
  const now = new Date().toISOString();

  // Seed instruments idempotently
  const insertInst = db.prepare(`
    INSERT OR IGNORE INTO instruments (
      id, symbol, display_name, category, pip_size, contract_size, quote_currency, price_decimals, is_favorite, is_custom
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);

  for (const inst of DEFAULT_INSTRUMENTS) {
    insertInst.run(
      crypto.randomUUID(),
      inst.symbol,
      inst.displayName,
      inst.category,
      inst.pipSize,
      inst.contractSize,
      inst.quoteCurrency,
      inst.priceDecimals,
      inst.isFavorite ?? 0
    );
  }

  // Seed default settings idempotently
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)
  `);
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(key, value, now);
  }

  // Create default Personal Live Account only if no accounts exist (never overwrite or add demo trades)
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM accounts').get() as { cnt: number };
  if (countRow.cnt === 0) {
    db.prepare(`
      INSERT INTO accounts (
        id, name, broker, account_type, starting_balance_cents, currency, default_risk_pct, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'default-account',
      'Personal Live Account',
      'Primary Broker',
      'Personal Live',
      1000000, // $10,000.00
      'USD',
      1.0,
      now,
      now
    );
  }
}
