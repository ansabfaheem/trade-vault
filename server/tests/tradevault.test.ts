import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDb, initDb } from '../src/database/db.js';
import { createAccount, createAccountTransaction, getAccountById } from '../src/services/accountsService.js';
import {
  createTrade,
  deleteTrade,
  getCalendarMonth,
  getMonthlySummary,
  updateTrade,
} from '../src/services/tradesService.js';
import { createBackup, restoreBackupFromZip } from '../src/services/backupService.js';
import { calculateAutoGrossPnlCents, calculatePlannedRR } from '../src/utilities/money.js';

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tradevault-test-'));
const testDbPath = path.join(testDir, 'test-journal.sqlite');

beforeEach(() => {
  closeDb();
  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  initDb(testDbPath);
});

afterAll(() => {
  closeDb();
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('TRADEVAULT Core Financial & Persistence Tests', () => {
  it('matches the exact prompt acceptance scenario calculations', () => {
    // Default account starts at $10,000 (1,000,000 cents)
    const acc = getAccountById('default-account')!;
    expect(acc.starting_balance_cents).toBe(1000000);

    // December 22: +$500, -$200, +$150
    createTrade({
      account_id: acc.id,
      trade_date: '2026-12-22',
      entry_datetime: '2026-12-22T09:00',
      closing_date: '2026-12-22',
      symbol: 'XAU/USD',
      direction: 'BUY',
      status: 'Closed',
      pnl_mode: 'manual',
      manual_pnl: 500,
    });
    createTrade({
      account_id: acc.id,
      trade_date: '2026-12-22',
      entry_datetime: '2026-12-22T11:00',
      closing_date: '2026-12-22',
      symbol: 'EUR/USD',
      direction: 'SELL',
      status: 'Closed',
      pnl_mode: 'manual',
      manual_pnl: -200,
    });
    createTrade({
      account_id: acc.id,
      trade_date: '2026-12-22',
      entry_datetime: '2026-12-22T14:00',
      closing_date: '2026-12-22',
      symbol: 'GBP/USD',
      direction: 'BUY',
      status: 'Closed',
      pnl_mode: 'manual',
      manual_pnl: 150,
    });

    // December 23: -$300
    createTrade({
      account_id: acc.id,
      trade_date: '2026-12-23',
      entry_datetime: '2026-12-23T10:00',
      closing_date: '2026-12-23',
      symbol: 'XAU/USD',
      direction: 'SELL',
      status: 'Closed',
      pnl_mode: 'manual',
      manual_pnl: -300,
    });

    // December 24: +$250
    createTrade({
      account_id: acc.id,
      trade_date: '2026-12-24',
      entry_datetime: '2026-12-24T10:00',
      closing_date: '2026-12-24',
      symbol: 'NAS100',
      direction: 'BUY',
      status: 'Closed',
      pnl_mode: 'manual',
      manual_pnl: 250,
    });

    const cal = getCalendarMonth(acc.id, 2026, 12);
    const byDate = Object.fromEntries(cal.days.map((d) => [d.date, Number(d.net_pnl_cents)]));
    expect(byDate['2026-12-22']).toBe(45000); // +$450
    expect(byDate['2026-12-23']).toBe(-30000); // -$300
    expect(byDate['2026-12-24']).toBe(25000); // +$250

    const summary = getMonthlySummary(acc.id, 2026, 12).stats;
    expect(summary.totalClosedTrades).toBe(5);
    expect(summary.winningTrades).toBe(3);
    expect(summary.losingTrades).toBe(2);
    expect(summary.winRate).toBe(60);
    expect(summary.grossProfitCents).toBe(90000); // $900
    expect(summary.grossLossCents).toBe(-50000); // -$500
    expect(summary.netPnlCents).toBe(40000); // +$400
    expect(summary.profitFactor).toBe(1.8);
    expect(summary.endingBalanceCents).toBe(1040000); // $10,400
    expect(summary.returnPct).toBe(4);
  });

  it('handles editing, deleting, breakeven, open trades, decimal precision, and leap years', () => {
    const t1 = createTrade({
      account_id: 'default-account',
      trade_date: '2028-02-29', // Leap year date
      entry_datetime: '2028-02-29T09:00',
      symbol: 'XAU/USD',
      direction: 'BUY',
      status: 'Closed',
      entry_price: 3000,
      stop_loss: 2990,
      take_profit: 3030,
      pnl_mode: 'manual',
      manual_pnl: 150.55,
      commission: 5.25,
    });

    expect(t1.planned_rr).toBe(3);
    expect(t1.gross_pnl_cents).toBe(15055);
    expect(t1.net_pnl_cents).toBe(14530); // 150.55 - 5.25 = 145.30 (exact integer cents)

    // Breakeven trade
    createTrade({
      account_id: 'default-account',
      trade_date: '2028-02-29',
      entry_datetime: '2028-02-29T12:00',
      symbol: 'EUR/USD',
      direction: 'BUY',
      status: 'Closed',
      pnl_mode: 'manual',
      manual_pnl: 0,
    });

    // Open trade must not be counted as realized win or loss
    createTrade({
      account_id: 'default-account',
      trade_date: '2028-02-29',
      entry_datetime: '2028-02-29T15:00',
      symbol: 'GBP/USD',
      direction: 'SELL',
      status: 'Open',
    });

    let summary = getMonthlySummary('default-account', 2028, 2).stats;
    expect(summary.totalClosedTrades).toBe(2);
    expect(summary.totalOpenTrades).toBe(1);
    expect(summary.breakevenTrades).toBe(1);

    // Edit and delete
    const updated = updateTrade(t1.id, { manual_pnl: 200, commission: 0 });
    expect(updated?.net_pnl_cents).toBe(20000);

    expect(deleteTrade(t1.id)).toBe(true);
    summary = getMonthlySummary('default-account', 2028, 2).stats;
    expect(summary.totalClosedTrades).toBe(1);
    expect(summary.netPnlCents).toBe(0);
  });

  it('keeps multiple accounts independent and separates deposits/withdrawals from P&L', () => {
    const propAcc = createAccount({
      name: 'Prop Challenge 50K',
      account_type: 'Prop Firm Challenge',
      starting_balance: 50000,
    });

    createAccountTransaction({
      account_id: propAcc.id,
      type: 'deposit',
      amount: 5000,
      transaction_date: '2026-12-01',
    });

    createTrade({
      account_id: propAcc.id,
      trade_date: '2026-12-10',
      entry_datetime: '2026-12-10T10:00',
      symbol: 'US30',
      direction: 'BUY',
      status: 'Closed',
      pnl_mode: 'manual',
      manual_pnl: 1000,
    });

    const refreshed = getAccountById(propAcc.id)!;
    expect(refreshed.current_balance_cents).toBe(5600000); // 50k + 5k deposit + 1k P&L
    expect(refreshed.closed_net_pnl_cents).toBe(100000); // Only trading P&L

    const defaultAcc = getAccountById('default-account')!;
    expect(defaultAcc.current_balance_cents).toBe(1000000); // Independent!
  });

  it('validates auto P&L missing fields and calculates planned R:R accurately', () => {
    expect(calculatePlannedRR(3000, 2990, 3030)).toBe(3);

    const missing = calculateAutoGrossPnlCents({
      direction: 'BUY',
      entryPrice: 1.1,
      exitPrice: 1.11,
      lotSize: 1,
      contractSize: 100000,
      quoteCurrency: 'JPY',
      accountCurrency: 'USD',
      quoteToAccountRate: null,
    });
    expect(missing.ok).toBe(false);
    expect(missing.missingFields?.[0]).toContain('quote_to_account_rate');

    const ok = calculateAutoGrossPnlCents({
      direction: 'BUY',
      entryPrice: 3000,
      exitPrice: 3010,
      lotSize: 1,
      contractSize: 100,
      quoteCurrency: 'USD',
      accountCurrency: 'USD',
    });
    expect(ok.ok).toBe(true);
    expect(ok.grossPnlCents).toBe(100000); // $1,000
  });

  it('creates and restores ZIP backups safely', async () => {
    const t = createTrade({
      account_id: 'default-account',
      trade_date: '2026-12-22',
      entry_datetime: '2026-12-22T09:30',
      symbol: 'XAU/USD',
      direction: 'BUY',
      status: 'Closed',
      pnl_mode: 'manual',
      manual_pnl: 777,
    });

    const backupDir = path.join(testDir, 'backups');
    const backup = await createBackup({ targetDir: backupDir });
    expect(fs.existsSync(backup.filePath)).toBe(true);

    // Delete trade, then restore backup
    deleteTrade(t.id);
    expect(getAccountById('default-account')!.total_trades).toBe(0);

    const restored = await restoreBackupFromZip(backup.filePath);
    expect(restored.restored).toBe(true);
    expect(restored.counts.trades).toBe(1);
    expect(getAccountById('default-account')!.closed_net_pnl_cents).toBe(77700);
  });
});
