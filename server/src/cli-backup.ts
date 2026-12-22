import { initDb, closeDb } from './database/db.js';
import { createBackup } from './services/backupService.js';

async function main() {
  initDb();
  const info = await createBackup();
  console.log(`Backup created successfully: ${info.filePath} (${(info.size / 1024).toFixed(1)} KB)`);
  closeDb();
}

main().catch((err) => {
  console.error('Backup failed:', err);
  process.exit(1);
});
