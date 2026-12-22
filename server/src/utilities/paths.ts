import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// server/src/utilities -> server -> project root
export const SERVER_DIR = path.resolve(__dirname, '..', '..');
export const ROOT_DIR = path.resolve(SERVER_DIR, '..');

export const DATA_DIR = process.env.TRADEVAULT_DATA_DIR || path.join(ROOT_DIR, 'data');
export const STORAGE_DIR = process.env.TRADEVAULT_STORAGE_DIR || path.join(ROOT_DIR, 'storage');
export const SCREENSHOTS_DIR = path.join(STORAGE_DIR, 'screenshots');
export const AUDIO_DIR = path.join(STORAGE_DIR, 'audio');
export const THUMBNAILS_DIR = path.join(STORAGE_DIR, 'thumbnails');
export const BACKUPS_DIR = process.env.TRADEVAULT_BACKUPS_DIR || path.join(ROOT_DIR, 'backups');
export const LOGS_DIR = process.env.TRADEVAULT_LOGS_DIR || path.join(ROOT_DIR, 'logs');
export const CLIENT_DIST_DIR = path.join(ROOT_DIR, 'client', 'dist');
export const DEFAULT_DB_PATH = process.env.TRADEVAULT_DB_PATH || path.join(DATA_DIR, 'trading-journal.sqlite');

export function ensureAppDirectories(): void {
  const dirs = [
    DATA_DIR,
    STORAGE_DIR,
    SCREENSHOTS_DIR,
    AUDIO_DIR,
    THUMBNAILS_DIR,
    BACKUPS_DIR,
    LOGS_DIR,
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function resolveStoragePath(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return path.resolve(STORAGE_DIR, normalized);
}

export function toRelativeStoragePath(absolutePath: string): string {
  return path.relative(STORAGE_DIR, absolutePath).replace(/\\/g, '/');
}
