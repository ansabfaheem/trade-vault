# TRADEVAULT — Personal Trading Journal & Analytics

TRADEVAULT is a private, offline-first personal trading journal and analytics application running locally on Windows (`http://localhost:3000`).

## Quick Start (Windows 10 / 11)

1. **First-time setup (optional)**: Double-click `Setup.bat` to install dependencies and build the application.
2. **Daily launch**: Double-click `Start Trading Journal.bat`.
   - Checks for Node.js, installs any missing dependencies, creates storage folders, runs safe SQLite migrations, starts the local server on `http://localhost:3000`, and opens your default browser.
   - If TRADEVAULT is already running, it opens the existing instance without starting duplicate servers.
3. **Stop server**: Double-click `Stop Trading Journal.bat` (stops only the TRADEVAULT server process).
4. **Create backup**: Double-click `Backup Trading Journal.bat` or click **Backup Now** inside the **Backup & Restore** page.

## Local Data Storage

All your trading data is stored permanently inside this project folder:

- **SQLite Database**: `data/trading-journal.sqlite`
- **Chart Screenshots**: `storage/screenshots/YYYY/MM/DD/<trade-id>/`
- **Voice Notes**: `storage/audio/YYYY/MM/DD/<trade-id>/`
- **Thumbnails**: `storage/thumbnails/`
- **ZIP Backups**: `backups/TradeVault_Backup_YYYY-MM-DD_HH-mm.zip`
- **Server Logs**: `logs/server.log`

All attachment paths in SQLite are stored as relative paths, so you can move the entire `TRADING VAULT` folder to another drive or PC and everything continues working.

## Keyboard Shortcuts

- `N` — New trade
- `T` — Jump to Today
- `C` — Trading Calendar
- `S` — Monthly Summary
- `A` — Analytics
- `Ctrl + K` — Search Trade History
- `Ctrl + S` — Save trade (inside trade form)
- `Ctrl + V` — Paste chart screenshot (inside trade form)
- `Left / Right Arrow` — Previous / Next date or month
- `Escape` — Close active modal or drawer
