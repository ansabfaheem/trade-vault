import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import archiver from 'archiver';
import AdmZip from 'adm-zip';
import { closeDb, getActiveDbPath, getDb, initDb } from '../database/db.js';
import { BACKUPS_DIR, STORAGE_DIR, ensureAppDirectories } from '../utilities/paths.js';

export function getEffectiveBackupDir(): string {
  try {
    const db = getDb();
    const row = db.prepare("SELECT value FROM settings WHERE key = 'backup_folder'").get() as
      | { value: string }
      | undefined;
    if (row && row.value && row.value.trim()) {
      const custom = path.resolve(row.value.trim());
      fs.mkdirSync(custom, { recursive: true });
      return custom;
    }
  } catch {
    // fallback to default
  }
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  return BACKUPS_DIR;
}

export async function createBackup(options?: { prefix?: string; targetDir?: string }): Promise<{
  filename: string;
  filePath: string;
  size: number;
  createdAt: string;
}> {
  ensureAppDirectories();
  const db = getDb();
  const backupDir = options?.targetDir || getEffectiveBackupDir();
  fs.mkdirSync(backupDir, { recursive: true });

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(
    now.getHours()
  )}-${pad(now.getMinutes())}`;
  const prefix = options?.prefix || 'TradeVault_Backup';
  let filename = `${prefix}_${stamp}.zip`;
  let outPath = path.join(backupDir, filename);
  if (fs.existsSync(outPath)) {
    filename = `${prefix}_${stamp}-${pad(now.getSeconds())}.zip`;
    outPath = path.join(backupDir, filename);
  }

  // Create atomic consistent SQLite snapshot using VACUUM INTO
  const tempDbSnapshot = path.join(os.tmpdir(), `tradevault-snapshot-${Date.now()}.sqlite`);
  if (fs.existsSync(tempDbSnapshot)) {
    fs.unlinkSync(tempDbSnapshot);
  }
  const escaped = tempDbSnapshot.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);

  const tradeCount = (db.prepare('SELECT COUNT(*) as cnt FROM trades').get() as { cnt: number }).cnt;
  const accountCount = (db.prepare('SELECT COUNT(*) as cnt FROM accounts').get() as { cnt: number }).cnt;
  const attachmentCount = (db.prepare('SELECT COUNT(*) as cnt FROM trade_attachments').get() as { cnt: number }).cnt;

  const manifest = {
    app: 'TRADEVAULT',
    version: '1.0.0',
    createdAt: now.toISOString(),
    counts: {
      accounts: accountCount,
      trades: tradeCount,
      attachments: attachmentCount,
    },
  };

  await new Promise<void>((resolve, reject) => {
    const output = fs.createWriteStream(outPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => resolve());
    output.on('error', (err) => reject(err));
    archive.on('error', (err) => reject(err));

    archive.pipe(output);
    archive.file(tempDbSnapshot, { name: 'database/trading-journal.sqlite' });
    archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });
    if (fs.existsSync(STORAGE_DIR)) {
      archive.directory(STORAGE_DIR, 'storage');
    }
    archive.finalize();
  });

  if (fs.existsSync(tempDbSnapshot)) {
    fs.unlinkSync(tempDbSnapshot);
  }

  const stat = fs.statSync(outPath);
  return {
    filename,
    filePath: outPath,
    size: stat.size,
    createdAt: now.toISOString(),
  };
}

export function listBackups() {
  const dir = getEffectiveBackupDir();
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.zip'))
    .map((f) => {
      const full = path.join(dir, f);
      const st = fs.statSync(full);
      return {
        filename: f,
        filePath: full,
        size: st.size,
        createdAt: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return files;
}

export async function restoreBackupFromZip(zipBufferOrPath: Buffer | string) {
  const zip = typeof zipBufferOrPath === 'string' ? new AdmZip(zipBufferOrPath) : new AdmZip(zipBufferOrPath);
  const dbEntry = zip.getEntry('database/trading-journal.sqlite');
  const manifestEntry = zip.getEntry('manifest.json');

  if (!dbEntry || !manifestEntry) {
    throw new Error('Invalid TRADEVAULT backup archive: missing database or manifest.json.');
  }

  // 1. Create a safety backup of current data first
  const safetyBackup = await createBackup({ prefix: 'TradeVault_PreRestore_Safety' });

  const activeDbPath = getActiveDbPath();
  // 2. Close active DB before replacing file
  closeDb();

  try {
    // 3. Extract database
    const dbDir = path.dirname(activeDbPath);
    fs.mkdirSync(dbDir, { recursive: true });
    // Remove WAL/SHM files if present
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(activeDbPath + suffix)) {
        fs.unlinkSync(activeDbPath + suffix);
      }
    }
    fs.writeFileSync(activeDbPath, dbEntry.getData());

    // 4. Extract storage directory entries safely
    const entries = zip.getEntries();
    for (const entry of entries) {
      if (entry.entryName.startsWith('storage/') && !entry.isDirectory) {
        const rel = entry.entryName.slice('storage/'.length);
        const dest = path.resolve(STORAGE_DIR, rel);
        if (!dest.startsWith(path.resolve(STORAGE_DIR))) {
          continue; // guard against zip slip
        }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, entry.getData());
      }
    }

    // 5. Re-initialize DB and verify integrity
    const db = initDb(activeDbPath, { skipSeed: true });
    const integrity = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    if (integrity.integrity_check !== 'ok') {
      throw new Error(`Restored database failed integrity check: ${integrity.integrity_check}`);
    }

    const tradeCount = (db.prepare('SELECT COUNT(*) as cnt FROM trades').get() as { cnt: number }).cnt;
    const accountCount = (db.prepare('SELECT COUNT(*) as cnt FROM accounts').get() as { cnt: number }).cnt;

    return {
      restored: true,
      safetyBackupFilename: safetyBackup.filename,
      counts: {
        trades: tradeCount,
        accounts: accountCount,
      },
    };
  } catch (err) {
    // Re-open DB even if restore failed
    initDb(activeDbPath);
    throw err;
  }
}

export async function runAutoDailyBackupIfEnabled(): Promise<void> {
  try {
    const db = getDb();
    const setting = db.prepare("SELECT value FROM settings WHERE key = 'auto_daily_backup'").get() as
      | { value: string }
      | undefined;
    if (setting?.value !== 'true') return;

    const today = new Date().toISOString().slice(0, 10);
    const existing = listBackups();
    const hasToday = existing.some((b) => b.filename.includes(`_${today}_`));
    if (!hasToday) {
      await createBackup({ prefix: 'TradeVault_Backup' });
    }
  } catch {
    // Do not crash server startup on auto-backup failure
  }
}
