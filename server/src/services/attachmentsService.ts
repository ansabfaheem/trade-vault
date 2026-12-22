import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { getDb, runTransaction } from '../database/db.js';
import {
  AUDIO_DIR,
  SCREENSHOTS_DIR,
  THUMBNAILS_DIR,
  resolveStoragePath,
  toRelativeStoragePath,
} from '../utilities/paths.js';

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ALLOWED_AUDIO_MIME = new Set(['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/mp4']);

function sanitizeSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'file';
}

export async function saveTradeAttachment(params: {
  tradeId: string;
  file: Express.Multer.File;
  category?: string;
  caption?: string;
}) {
  const db = getDb();
  const trade = db.prepare('SELECT id, trade_date FROM trades WHERE id = ?').get(params.tradeId) as
    | { id: string; trade_date: string }
    | undefined;
  if (!trade) {
    throw new Error('Trade not found');
  }

  const isImage = ALLOWED_IMAGE_MIME.has(params.file.mimetype);
  const isAudio = ALLOWED_AUDIO_MIME.has(params.file.mimetype);
  if (!isImage && !isAudio) {
    throw new Error(`Unsupported file type: ${params.file.mimetype}`);
  }

  const dateParts = (trade.trade_date || new Date().toISOString().slice(0, 10)).split('-');
  const year = dateParts[0] || String(new Date().getFullYear());
  const month = dateParts[1] || String(new Date().getMonth() + 1).padStart(2, '0');
  const day = dateParts[2] || String(new Date().getDate()).padStart(2, '0');

  const ext = path.extname(params.file.originalname).toLowerCase() || (isImage ? '.png' : '.webm');
  const catSlug = sanitizeSlug(params.category || (isImage ? 'chart' : 'voice'));
  const uniqueSuffix = crypto.randomBytes(4).toString('hex');
  const storedFilename = `${catSlug}-${uniqueSuffix}${ext}`;

  const baseDir = isImage ? SCREENSHOTS_DIR : AUDIO_DIR;
  const targetDir = path.join(baseDir, year, month, day, trade.id);
  fs.mkdirSync(targetDir, { recursive: true });

  const targetAbsPath = path.join(targetDir, storedFilename);
  fs.writeFileSync(targetAbsPath, params.file.buffer);
  const relativePath = toRelativeStoragePath(targetAbsPath);

  let thumbnailRelPath: string | null = null;
  if (isImage) {
    try {
      const thumbDir = path.join(THUMBNAILS_DIR, year, month, day, trade.id);
      fs.mkdirSync(thumbDir, { recursive: true });
      const thumbFilename = `${catSlug}-${uniqueSuffix}-thumb.webp`;
      const thumbAbsPath = path.join(thumbDir, thumbFilename);
      await sharp(params.file.buffer)
        .resize({ width: 480, height: 320, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(thumbAbsPath);
      thumbnailRelPath = toRelativeStoragePath(thumbAbsPath);
    } catch {
      thumbnailRelPath = relativePath;
    }
  }

  const maxSortRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) as max_order FROM trade_attachments WHERE trade_id = ?')
    .get(trade.id) as { max_order: number };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO trade_attachments (
      id, trade_id, media_type, category, caption,
      original_filename, stored_filename, relative_path, thumbnail_path,
      mime_type, file_size, sort_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    trade.id,
    isImage ? 'image' : 'audio',
    params.category || 'Other',
    params.caption || '',
    params.file.originalname,
    storedFilename,
    relativePath,
    thumbnailRelPath,
    params.file.mimetype,
    params.file.size,
    Number(maxSortRow.max_order) + 1,
    now
  );

  return db.prepare('SELECT * FROM trade_attachments WHERE id = ?').get(id);
}

export function updateAttachment(
  id: string,
  data: { category?: string; caption?: string; sort_order?: number }
) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM trade_attachments WHERE id = ?').get(id);
  if (!existing) return null;

  db.prepare(
    'UPDATE trade_attachments SET category = ?, caption = ?, sort_order = ? WHERE id = ?'
  ).run(
    data.category !== undefined ? data.category : existing.category,
    data.caption !== undefined ? data.caption : existing.caption,
    data.sort_order !== undefined ? data.sort_order : existing.sort_order,
    id
  );
  return db.prepare('SELECT * FROM trade_attachments WHERE id = ?').get(id);
}

export function reorderAttachments(tradeId: string, orderedIds: string[]) {
  const db = getDb();
  runTransaction(db, () => {
    const stmt = db.prepare('UPDATE trade_attachments SET sort_order = ? WHERE id = ? AND trade_id = ?');
    orderedIds.forEach((attId, idx) => {
      stmt.run(idx, attId, tradeId);
    });
  });
  return db
    .prepare('SELECT * FROM trade_attachments WHERE trade_id = ? ORDER BY sort_order ASC, created_at ASC')
    .all(tradeId);
}

export function deleteAttachment(id: string): boolean {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM trade_attachments WHERE id = ?').get(id) as
    | Record<string, any>
    | undefined;
  if (!existing) return false;

  const absFile = resolveStoragePath(String(existing.relative_path));
  if (fs.existsSync(absFile)) {
    fs.unlinkSync(absFile);
  }
  if (existing.thumbnail_path && existing.thumbnail_path !== existing.relative_path) {
    const absThumb = resolveStoragePath(String(existing.thumbnail_path));
    if (fs.existsSync(absThumb)) {
      fs.unlinkSync(absThumb);
    }
  }

  const res = db.prepare('DELETE FROM trade_attachments WHERE id = ?').run(id);
  return res.changes > 0;
}

export function listGalleryScreenshots(filters: {
  accountId?: string;
  symbol?: string;
  outcome?: 'win' | 'loss' | 'all';
  setup?: string;
  fromDate?: string;
  toDate?: string;
}) {
  const db = getDb();
  const conditions: string[] = ["ta.media_type = 'image'"];
  const params: any[] = [];

  if (filters.accountId && filters.accountId !== 'all') {
    conditions.push('t.account_id = ?');
    params.push(filters.accountId);
  }
  if (filters.symbol && filters.symbol !== 'all') {
    conditions.push('t.symbol = ?');
    params.push(filters.symbol);
  }
  if (filters.outcome === 'win') {
    conditions.push("t.status = 'Closed' AND t.net_pnl_cents > 0");
  } else if (filters.outcome === 'loss') {
    conditions.push("t.status = 'Closed' AND t.net_pnl_cents < 0");
  }
  if (filters.setup && filters.setup.trim()) {
    conditions.push('t.setup_name LIKE ?');
    params.push(`%${filters.setup.trim()}%`);
  }
  if (filters.fromDate) {
    conditions.push('t.trade_date >= ?');
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    conditions.push('t.trade_date <= ?');
    params.push(filters.toDate);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  return db
    .prepare(
      `SELECT ta.*,
        t.symbol, t.direction, t.trade_date, t.closing_date, t.net_pnl_cents,
        t.setup_name, t.status, t.account_id, a.name as account_name
       FROM trade_attachments ta
       INNER JOIN trades t ON t.id = ta.trade_id
       LEFT JOIN accounts a ON a.id = t.account_id
       ${where}
       ORDER BY t.trade_date DESC, ta.created_at DESC`
    )
    .all(...params);
}
