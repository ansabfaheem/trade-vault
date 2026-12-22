import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_DB_PATH, ensureAppDirectories } from '../utilities/paths.js';
import { seedInitialData } from './seed.js';

let activeDb: DatabaseSync | null = null;
let activeDbPath: string = DEFAULT_DB_PATH;

export function getDb(): DatabaseSync {
  if (!activeDb) {
    return initDb(DEFAULT_DB_PATH);
  }
  return activeDb;
}

export function getActiveDbPath(): string {
  return activeDbPath;
}

export function closeDb(): void {
  if (activeDb) {
    try {
      activeDb.close();
    } catch {
      // ignore if already closed
    }
    activeDb = null;
  }
}

export function runTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        broker TEXT NOT NULL DEFAULT '',
        account_type TEXT NOT NULL DEFAULT 'Personal Live',
        starting_balance_cents INTEGER NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'USD',
        default_risk_pct REAL NOT NULL DEFAULT 1.0,
        max_daily_loss_cents INTEGER,
        max_overall_drawdown_cents INTEGER,
        profit_target_cents INTEGER,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS account_transactions (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK(type IN ('deposit', 'withdrawal')),
        amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
        transaction_date TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_account_tx_account ON account_transactions(account_id, transaction_date);

      CREATE TABLE IF NOT EXISTS instruments (
        id TEXT PRIMARY KEY,
        symbol TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        category TEXT NOT NULL,
        pip_size REAL NOT NULL DEFAULT 0.0001,
        contract_size REAL NOT NULL DEFAULT 100000,
        quote_currency TEXT NOT NULL DEFAULT 'USD',
        price_decimals INTEGER NOT NULL DEFAULT 5,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        is_custom INTEGER NOT NULL DEFAULT 0,
        last_used_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_instruments_category ON instruments(category);

      CREATE TABLE IF NOT EXISTS strategies (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        rules_json TEXT NOT NULL DEFAULT '[]',
        checklist_json TEXT NOT NULL DEFAULT '[]',
        color TEXT NOT NULL DEFAULT '#3B82F6',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS trades (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        strategy_id TEXT REFERENCES strategies(id) ON DELETE SET NULL,
        trade_name TEXT NOT NULL DEFAULT '',
        setup_name TEXT NOT NULL DEFAULT '',
        trade_date TEXT NOT NULL,
        entry_datetime TEXT NOT NULL,
        exit_datetime TEXT,
        closing_date TEXT NOT NULL,
        symbol TEXT NOT NULL,
        session TEXT NOT NULL DEFAULT 'New York',
        direction TEXT NOT NULL CHECK(direction IN ('BUY', 'SELL')),
        status TEXT NOT NULL CHECK(status IN ('Open', 'Closed')),
        primary_timeframe TEXT NOT NULL DEFAULT '15m',
        entry_price REAL,
        exit_price REAL,
        stop_loss REAL,
        take_profit REAL,
        lot_size REAL,
        position_size REAL,
        instrument_spec TEXT NOT NULL DEFAULT '',
        commission_cents INTEGER NOT NULL DEFAULT 0,
        swap_cents INTEGER NOT NULL DEFAULT 0,
        other_fees_cents INTEGER NOT NULL DEFAULT 0,
        risk_pct REAL,
        risk_amount_cents INTEGER,
        planned_rr REAL,
        actual_rr REAL,
        realized_r REAL,
        balance_before_cents INTEGER,
        balance_after_cents INTEGER,
        pnl_mode TEXT NOT NULL DEFAULT 'manual' CHECK(pnl_mode IN ('manual', 'auto')),
        gross_pnl_cents INTEGER NOT NULL DEFAULT 0,
        net_pnl_cents INTEGER NOT NULL DEFAULT 0,
        emotional_state TEXT NOT NULL DEFAULT '',
        rating INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_trades_account_closing ON trades(account_id, closing_date);
      CREATE INDEX IF NOT EXISTS idx_trades_account_date ON trades(account_id, trade_date);
      CREATE INDEX IF NOT EXISTS idx_trades_symbol ON trades(symbol);
      CREATE INDEX IF NOT EXISTS idx_trades_status ON trades(status);

      CREATE TABLE IF NOT EXISTS trade_timeframes (
        trade_id TEXT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
        timeframe TEXT NOT NULL,
        PRIMARY KEY (trade_id, timeframe)
      );

      CREATE TABLE IF NOT EXISTS journal_notes (
        id TEXT PRIMARY KEY,
        trade_id TEXT NOT NULL UNIQUE REFERENCES trades(id) ON DELETE CASCADE,
        market_analysis TEXT NOT NULL DEFAULT '',
        trade_setup TEXT NOT NULL DEFAULT '',
        entry_confirmation TEXT NOT NULL DEFAULT '',
        reason_for_entry TEXT NOT NULL DEFAULT '',
        reason_for_exit TEXT NOT NULL DEFAULT '',
        trade_management TEXT NOT NULL DEFAULT '',
        psychological_state TEXT NOT NULL DEFAULT '',
        mistakes_made TEXT NOT NULL DEFAULT '',
        what_went_well TEXT NOT NULL DEFAULT '',
        lessons_learned TEXT NOT NULL DEFAULT '',
        improvements TEXT NOT NULL DEFAULT '',
        additional_notes TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS trade_attachments (
        id TEXT PRIMARY KEY,
        trade_id TEXT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
        media_type TEXT NOT NULL DEFAULT 'image' CHECK(media_type IN ('image', 'audio')),
        category TEXT NOT NULL DEFAULT 'Other',
        caption TEXT NOT NULL DEFAULT '',
        original_filename TEXT NOT NULL,
        stored_filename TEXT NOT NULL,
        relative_path TEXT NOT NULL,
        thumbnail_path TEXT,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_attachments_trade ON trade_attachments(trade_id, sort_order);

      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        color TEXT NOT NULL DEFAULT '#3B82F6'
      );

      CREATE TABLE IF NOT EXISTS trade_tags (
        trade_id TEXT NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY (trade_id, tag_id)
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
];

export function initDb(dbPath: string = DEFAULT_DB_PATH, options?: { skipSeed?: boolean }): DatabaseSync {
  ensureAppDirectories();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  closeDb();

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS database_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM database_migrations').all();
  const applied = new Set(appliedRows.map((r) => Number(r.version)));

  for (const m of MIGRATIONS) {
    if (!applied.has(m.version)) {
      runTransaction(db, () => {
        db.exec(m.sql);
        db.prepare('INSERT INTO database_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
          m.version,
          m.name,
          new Date().toISOString()
        );
      });
    }
  }

  activeDb = db;
  activeDbPath = dbPath;

  if (!options?.skipSeed) {
    seedInitialData(db);
  }

  return db;
}
