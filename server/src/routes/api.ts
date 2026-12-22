import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getDb } from '../database/db.js';
import {
  createAccount,
  createAccountTransaction,
  deleteAccount,
  deleteAccountTransaction,
  getAccountById,
  listAccountTransactions,
  listAccounts,
  updateAccount,
} from '../services/accountsService.js';
import {
  deleteAttachment,
  listGalleryScreenshots,
  reorderAttachments,
  saveTradeAttachment,
  updateAttachment,
} from '../services/attachmentsService.js';
import {
  createBackup,
  getEffectiveBackupDir,
  listBackups,
  restoreBackupFromZip,
} from '../services/backupService.js';
import {
  createTrade,
  deleteTrade,
  duplicateTrade,
  getAnalytics,
  getCalendarMonth,
  getCalendarYear,
  getDayDetail,
  getMonthlySummary,
  getTradeById,
  listTrades,
  updateTrade,
} from '../services/tradesService.js';
import { resolveStoragePath } from '../utilities/paths.js';

export const apiRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB per file
});

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, app: 'TRADEVAULT', timestamp: new Date().toISOString() });
});

// ==================== ACCOUNTS ====================
apiRouter.get('/accounts', (_req, res) => {
  res.json(listAccounts());
});

apiRouter.get('/accounts/:id', (req, res) => {
  const acc = getAccountById(req.params.id);
  if (!acc) return res.status(404).json({ error: 'Account not found' });
  res.json(acc);
});

const accountSchema = z.object({
  name: z.string().min(1),
  broker: z.string().optional(),
  account_type: z.string().min(1),
  starting_balance: z.number(),
  currency: z.string().optional(),
  default_risk_pct: z.number().min(0).max(100).optional(),
  max_daily_loss: z.number().nullable().optional(),
  max_overall_drawdown: z.number().nullable().optional(),
  profit_target: z.number().nullable().optional(),
});

apiRouter.post('/accounts', (req, res) => {
  try {
    const parsed = accountSchema.parse(req.body);
    const created = createAccount(parsed);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid account payload' });
  }
});

apiRouter.put('/accounts/:id', (req, res) => {
  try {
    const updated = updateAccount(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Account not found' });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update account' });
  }
});

apiRouter.delete('/accounts/:id', (req, res) => {
  try {
    const ok = deleteAccount(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Account not found' });
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to delete account' });
  }
});

apiRouter.get('/accounts/:id/transactions', (req, res) => {
  res.json(listAccountTransactions(req.params.id));
});

apiRouter.post('/accounts/:id/transactions', (req, res) => {
  try {
    const tx = createAccountTransaction({
      account_id: req.params.id,
      type: req.body.type,
      amount: Number(req.body.amount),
      transaction_date: req.body.transaction_date,
      notes: req.body.notes,
    });
    res.status(201).json(tx);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid transaction' });
  }
});

apiRouter.delete('/transactions/:id', (req, res) => {
  const ok = deleteAccountTransaction(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Transaction not found' });
  res.json({ deleted: true });
});

// ==================== INSTRUMENTS ====================
apiRouter.get('/instruments', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM instruments
       ORDER BY is_favorite DESC, (last_used_at IS NOT NULL) DESC, last_used_at DESC, category ASC, symbol ASC`
    )
    .all();
  res.json(rows);
});

apiRouter.post('/instruments', (req, res) => {
  try {
    const db = getDb();
    const symbol = String(req.body.symbol || '').trim().toUpperCase();
    if (!symbol) return res.status(400).json({ error: 'Symbol is required' });
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO instruments (
        id, symbol, display_name, category, pip_size, contract_size, quote_currency, price_decimals, is_favorite, is_custom
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      id,
      symbol,
      String(req.body.display_name || symbol).trim(),
      req.body.category || 'Custom',
      Number(req.body.pip_size || 0.0001),
      Number(req.body.contract_size || 100000),
      String(req.body.quote_currency || 'USD').toUpperCase(),
      Number(req.body.price_decimals ?? 5),
      req.body.is_favorite ? 1 : 0
    );
    const created = db.prepare('SELECT * FROM instruments WHERE id = ?').get(id);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to add instrument' });
  }
});

apiRouter.patch('/instruments/:id/favorite', (req, res) => {
  const db = getDb();
  const inst = db.prepare('SELECT * FROM instruments WHERE id = ?').get(req.params.id) as
    | { is_favorite: number }
    | undefined;
  if (!inst) return res.status(404).json({ error: 'Instrument not found' });
  const next = inst.is_favorite ? 0 : 1;
  db.prepare('UPDATE instruments SET is_favorite = ? WHERE id = ?').run(next, req.params.id);
  res.json(db.prepare('SELECT * FROM instruments WHERE id = ?').get(req.params.id));
});

// ==================== STRATEGIES (PLAYBOOK) ====================
apiRouter.get('/strategies', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM trades t WHERE t.strategy_id = s.id AND t.status = 'Closed') as closed_trades,
        (SELECT COUNT(*) FROM trades t WHERE t.strategy_id = s.id AND t.status = 'Closed' AND t.net_pnl_cents > 0) as winning_trades,
        (SELECT COALESCE(SUM(t.net_pnl_cents), 0) FROM trades t WHERE t.strategy_id = s.id AND t.status = 'Closed') as net_pnl_cents
       FROM strategies s ORDER BY s.name ASC`
    )
    .all();
  res.json(rows);
});

apiRouter.post('/strategies', (req, res) => {
  try {
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Strategy name is required' });
    db.prepare(`
      INSERT INTO strategies (id, name, description, rules_json, checklist_json, color, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      name,
      req.body.description || '',
      JSON.stringify(req.body.rules || []),
      JSON.stringify(req.body.checklist || []),
      req.body.color || '#3B82F6',
      now,
      now
    );
    res.status(201).json(db.prepare('SELECT * FROM strategies WHERE id = ?').get(id));
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create strategy' });
  }
});

apiRouter.put('/strategies/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM strategies WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Strategy not found' });
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE strategies SET name = ?, description = ?, rules_json = ?, checklist_json = ?, color = ?, updated_at = ?
    WHERE id = ?
  `).run(
    req.body.name !== undefined ? String(req.body.name).trim() : existing.name,
    req.body.description !== undefined ? req.body.description : existing.description,
    req.body.rules !== undefined ? JSON.stringify(req.body.rules) : existing.rules_json,
    req.body.checklist !== undefined ? JSON.stringify(req.body.checklist) : existing.checklist_json,
    req.body.color !== undefined ? req.body.color : existing.color,
    now,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM strategies WHERE id = ?').get(req.params.id));
});

apiRouter.delete('/strategies/:id', (req, res) => {
  const db = getDb();
  const resDel = db.prepare('DELETE FROM strategies WHERE id = ?').run(req.params.id);
  if (resDel.changes === 0) return res.status(404).json({ error: 'Strategy not found' });
  res.json({ deleted: true });
});

// ==================== TRADES ====================
apiRouter.get('/trades', (req, res) => {
  const result = listTrades({
    accountId: req.query.accountId as string,
    symbol: req.query.symbol as string,
    strategyId: req.query.strategyId as string,
    session: req.query.session as string,
    direction: req.query.direction as string,
    status: req.query.status as string,
    outcome: req.query.outcome as any,
    timeframe: req.query.timeframe as string,
    fromDate: req.query.fromDate as string,
    toDate: req.query.toDate as string,
    search: req.query.search as string,
    page: req.query.page ? Number(req.query.page) : 1,
    pageSize: req.query.pageSize ? Number(req.query.pageSize) : 50,
    sortBy: req.query.sortBy as string,
    sortDir: (req.query.sortDir as 'asc' | 'desc') || 'desc',
  });
  res.json(result);
});

apiRouter.get('/trades/:id', (req, res) => {
  const trade = getTradeById(req.params.id);
  if (!trade) return res.status(404).json({ error: 'Trade not found' });
  res.json(trade);
});

apiRouter.post('/trades', (req, res) => {
  try {
    const trade = createTrade(req.body);
    res.status(201).json(trade);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create trade' });
  }
});

apiRouter.put('/trades/:id', (req, res) => {
  try {
    const updated = updateTrade(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Trade not found' });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update trade' });
  }
});

apiRouter.delete('/trades/:id', (req, res) => {
  const ok = deleteTrade(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Trade not found' });
  res.json({ deleted: true });
});

apiRouter.post('/trades/:id/duplicate', (req, res) => {
  const dup = duplicateTrade(req.params.id);
  if (!dup) return res.status(404).json({ error: 'Trade not found' });
  res.status(201).json(dup);
});

// ==================== CALENDAR & SUMMARY & ANALYTICS ====================
apiRouter.get('/calendar/month', (req, res) => {
  const accountId = (req.query.accountId as string) || 'all';
  const now = new Date();
  const year = Number(req.query.year || now.getFullYear());
  const month = Number(req.query.month || now.getMonth() + 1);
  res.json(getCalendarMonth(accountId, year, month));
});

apiRouter.get('/calendar/year', (req, res) => {
  const accountId = (req.query.accountId as string) || 'all';
  const now = new Date();
  const year = Number(req.query.year || now.getFullYear());
  res.json(getCalendarYear(accountId, year));
});

apiRouter.get('/calendar/day', (req, res) => {
  const accountId = (req.query.accountId as string) || 'all';
  const date = (req.query.date as string) || new Date().toISOString().slice(0, 10);
  res.json(getDayDetail(accountId, date));
});

apiRouter.get('/summary/monthly', (req, res) => {
  const accountId = (req.query.accountId as string) || 'all';
  const now = new Date();
  const year = Number(req.query.year || now.getFullYear());
  const month = Number(req.query.month || now.getMonth() + 1);
  res.json(getMonthlySummary(accountId, year, month));
});

apiRouter.get('/analytics', (req, res) => {
  res.json(
    getAnalytics({
      accountId: req.query.accountId as string,
      symbol: req.query.symbol as string,
      strategyId: req.query.strategyId as string,
      session: req.query.session as string,
      direction: req.query.direction as string,
      outcome: req.query.outcome as any,
      timeframe: req.query.timeframe as string,
      fromDate: req.query.fromDate as string,
      toDate: req.query.toDate as string,
    })
  );
});

// ==================== ATTACHMENTS & GALLERY ====================
apiRouter.post('/trades/:id/attachments', upload.array('files', 20), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }
    const category = (req.body.category as string) || 'Other';
    const caption = (req.body.caption as string) || '';
    const saved = [];
    for (const file of files) {
      const item = await saveTradeAttachment({
        tradeId: String(req.params.id),
        file,
        category,
        caption,
      });
      saved.push(item);
    }
    res.status(201).json(saved);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Upload failed' });
  }
});

apiRouter.patch('/attachments/:id', (req, res) => {
  const updated = updateAttachment(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Attachment not found' });
  res.json(updated);
});

apiRouter.put('/trades/:id/attachments/reorder', (req, res) => {
  const orderedIds = Array.isArray(req.body.orderedIds) ? req.body.orderedIds : [];
  const items = reorderAttachments(req.params.id, orderedIds);
  res.json(items);
});

apiRouter.delete('/attachments/:id', (req, res) => {
  const ok = deleteAttachment(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Attachment not found' });
  res.json({ deleted: true });
});

apiRouter.get('/attachments/:id/download', (req, res) => {
  const db = getDb();
  const att = db.prepare('SELECT * FROM trade_attachments WHERE id = ?').get(req.params.id) as
    | Record<string, any>
    | undefined;
  if (!att) return res.status(404).json({ error: 'Attachment not found' });
  const abs = resolveStoragePath(String(att.relative_path));
  if (!fs.existsSync(abs)) return res.status(404).json({ error: 'File missing on disk' });
  res.download(abs, String(att.original_filename));
});

apiRouter.get('/gallery', (req, res) => {
  res.json(
    listGalleryScreenshots({
      accountId: req.query.accountId as string,
      symbol: req.query.symbol as string,
      outcome: req.query.outcome as any,
      setup: req.query.setup as string,
      fromDate: req.query.fromDate as string,
      toDate: req.query.toDate as string,
    })
  );
});

// ==================== SETTINGS ====================
apiRouter.get('/settings', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  res.json(out);
});

apiRouter.put('/settings', (req, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  for (const [k, v] of Object.entries(req.body || {})) {
    stmt.run(k, String(v ?? ''), now);
  }
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  res.json(out);
});

// ==================== BACKUP & RESTORE & EXPORT ====================
apiRouter.get('/backups', (_req, res) => {
  res.json({ directory: getEffectiveBackupDir(), backups: listBackups() });
});

apiRouter.post('/backups', async (_req, res) => {
  try {
    const info = await createBackup();
    res.status(201).json(info);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Backup failed' });
  }
});

apiRouter.get('/backups/:filename/download', (req, res) => {
  const dir = getEffectiveBackupDir();
  const safeName = path.basename(String(req.params.filename));
  const full = path.join(dir, safeName);
  if (!fs.existsSync(full)) return res.status(404).json({ error: 'Backup not found' });
  res.download(full, safeName);
});

apiRouter.post('/backups/restore', upload.single('backup'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No backup ZIP file provided' });
    const result = await restoreBackupFromZip(req.file.buffer);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Restore failed' });
  }
});

apiRouter.post('/backups/restore-existing', async (req, res) => {
  try {
    const safeName = path.basename(String(req.body.filename || ''));
    const full = path.join(getEffectiveBackupDir(), safeName);
    if (!fs.existsSync(full)) return res.status(404).json({ error: 'Backup file not found' });
    const result = await restoreBackupFromZip(full);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Restore failed' });
  }
});

apiRouter.get('/export/csv', (req, res) => {
  const result = listTrades({
    accountId: req.query.accountId as string,
    fromDate: req.query.fromDate as string,
    toDate: req.query.toDate as string,
    page: 1,
    pageSize: 500,
  });

  const headers = [
    'ID',
    'Trade Date',
    'Closing Date',
    'Entry Time',
    'Exit Time',
    'Account',
    'Pair',
    'Direction',
    'Status',
    'Setup',
    'Timeframe',
    'Session',
    'Entry Price',
    'Stop Loss',
    'Take Profit',
    'Exit Price',
    'Lot Size',
    'Risk %',
    'Risk Amount ($)',
    'Planned RR',
    'Realized R',
    'Gross P&L ($)',
    'Fees ($)',
    'Net P&L ($)',
    'Emotional State',
    'Rating',
  ];

  const escapeCsv = (val: any) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.join(',')];
  for (const t of result.items as any[]) {
    const fees = (Number(t.commission_cents) + Number(t.swap_cents) + Number(t.other_fees_cents)) / 100;
    const row = [
      t.id,
      t.trade_date,
      t.closing_date,
      t.entry_datetime,
      t.exit_datetime || '',
      t.account_name || '',
      t.symbol,
      t.direction,
      t.status,
      t.setup_name,
      t.primary_timeframe,
      t.session,
      t.entry_price ?? '',
      t.stop_loss ?? '',
      t.take_profit ?? '',
      t.exit_price ?? '',
      t.lot_size ?? '',
      t.risk_pct ?? '',
      t.risk_amount_cents !== null ? (Number(t.risk_amount_cents) / 100).toFixed(2) : '',
      t.planned_rr ?? '',
      t.realized_r ?? '',
      (Number(t.gross_pnl_cents) / 100).toFixed(2),
      fees.toFixed(2),
      (Number(t.net_pnl_cents) / 100).toFixed(2),
      t.emotional_state,
      t.rating ?? '',
    ];
    lines.push(row.map(escapeCsv).join(','));
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="tradevault-trades.csv"');
  res.send('\uFEFF' + lines.join('\r\n'));
});

apiRouter.get('/export/json', (_req, res) => {
  const db = getDb();
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'TRADEVAULT',
    accounts: db.prepare('SELECT * FROM accounts').all(),
    account_transactions: db.prepare('SELECT * FROM account_transactions').all(),
    strategies: db.prepare('SELECT * FROM strategies').all(),
    trades: db.prepare('SELECT * FROM trades').all(),
    journal_notes: db.prepare('SELECT * FROM journal_notes').all(),
    trade_attachments: db.prepare('SELECT * FROM trade_attachments').all(),
    settings: db.prepare('SELECT * FROM settings').all(),
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="tradevault-export.json"');
  res.send(JSON.stringify(payload, null, 2));
});
