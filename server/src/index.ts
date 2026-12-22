import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { initDb } from './database/db.js';
import { apiRouter } from './routes/api.js';
import { runAutoDailyBackupIfEnabled } from './services/backupService.js';
import { CLIENT_DIST_DIR, LOGS_DIR, STORAGE_DIR, ensureAppDirectories } from './utilities/paths.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';

async function bootstrap() {
  ensureAppDirectories();
  initDb();

  // Write PID file so Stop Trading Journal.bat stops only this server
  const pidFile = path.join(LOGS_DIR, 'server.pid');
  fs.writeFileSync(pidFile, String(process.pid), 'utf8');

  const cleanupPid = () => {
    try {
      if (fs.existsSync(pidFile) && fs.readFileSync(pidFile, 'utf8').trim() === String(process.pid)) {
        fs.unlinkSync(pidFile);
      }
    } catch {
      // ignore
    }
  };
  process.on('exit', cleanupPid);
  process.on('SIGINT', () => {
    cleanupPid();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanupPid();
    process.exit(0);
  });

  const app = express();
  app.use(cors({ origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/] }));
  app.use(express.json({ limit: '10mb' }));

  // Serve physical storage files (screenshots, thumbnails, audio)
  app.use('/storage', express.static(STORAGE_DIR));

  // REST API
  app.use('/api', apiRouter);

  // Serve built React frontend if available
  if (fs.existsSync(CLIENT_DIST_DIR)) {
    app.use(express.static(CLIENT_DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/storage')) {
        return next();
      }
      res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    const msg = `TRADEVAULT server running at http://localhost:${PORT} (bound to ${HOST})`;
    console.log(msg);
    const logLine = `[${new Date().toISOString()}] ${msg}\n`;
    fs.appendFileSync(path.join(LOGS_DIR, 'server.log'), logLine, 'utf8');
    // Optional automatic daily backup on launch
    void runAutoDailyBackupIfEnabled();
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start TRADEVAULT server:', err);
  process.exit(1);
});
