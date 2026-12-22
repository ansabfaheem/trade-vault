import React, { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import {
  Archive,
  BarChart3,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  History,
  Image,
  LayoutDashboard,
  Moon,
  PieChart,
  Plus,
  Settings,
  Sun,
  Wallet,
} from 'lucide-react';
import { api } from './services/api';
import type { AppPage } from './types';
import { formatCurrencyCents, shiftIsoDate } from './utilities/format';
import { ToastProvider } from './components/ui/ToastProvider';
import { TradingCalendarPage } from './pages/TradingCalendarPage';
import { MonthlySummaryPage } from './pages/MonthlySummaryPage';
import { OverviewPage } from './pages/OverviewPage';
import { TradeHistoryPage } from './pages/TradeHistoryPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ScreenshotGalleryPage } from './pages/ScreenshotGalleryPage';
import { PlaybookPage } from './pages/PlaybookPage';
import { AccountsPage } from './pages/AccountsPage';
import { BackupRestorePage } from './pages/BackupRestorePage';
import { SettingsPage } from './pages/SettingsPage';
import { DayDetailDrawer } from './components/DayDetailDrawer';
import { TradeFormModal } from './components/TradeFormModal';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10000,
      refetchOnWindowFocus: false,
    },
  },
});

const NAV_ITEMS: { id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'calendar', label: 'Trading Calendar', icon: Calendar },
  { id: 'history', label: 'Trade History', icon: History },
  { id: 'summary', label: 'Monthly Summary', icon: BarChart3 },
  { id: 'analytics', label: 'Analytics', icon: PieChart },
  { id: 'gallery', label: 'Screenshot Gallery', icon: Image },
  { id: 'playbook', label: 'Trading Playbook', icon: BookOpen },
  { id: 'accounts', label: 'Accounts', icon: Wallet },
  { id: 'backup', label: 'Backup & Restore', icon: Archive },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function TradeVaultShell() {
  const now = new Date();
  const [activePage, setActivePage] = useState<AppPage>('calendar');
  const [accountId, setAccountId] = useState<string>(
    () => localStorage.getItem('tv_last_account') || 'all'
  );
  const [year, setYear] = useState<number>(() => {
    const saved = Number(localStorage.getItem('tv_last_year'));
    return saved >= 2020 ? saved : now.getFullYear();
  });
  const [month, setMonth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('tv_last_month'));
    return saved >= 1 && saved <= 12 ? saved : now.getMonth() + 1;
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => localStorage.getItem('tv_sidebar_collapsed') === 'true'
  );
  const [focusMode, setFocusMode] = useState(false);

  // Modals & Drawers
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [tradeModalDate, setTradeModalDate] = useState<string | undefined>(undefined);
  const [editTradeId, setEditTradeId] = useState<string | null>(null);

  const { data: accounts = [] } = useQuery({ queryKey: ['accounts'], queryFn: api.getAccounts });
  const { data: settings, refetch: refetchSettings } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const theme = settings?.theme || localStorage.getItem('tv_theme') || 'dark';
  const weekStart = (settings?.week_start === 'sunday' ? 'sunday' : 'monday') as 'monday' | 'sunday';
  const showTradeCount = settings?.show_trade_count !== 'false';

  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'light') {
      html.classList.remove('dark');
      html.classList.add('light');
    } else {
      html.classList.remove('light');
      html.classList.add('dark');
    }
    localStorage.setItem('tv_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('tv_last_account', accountId);
  }, [accountId]);

  useEffect(() => {
    localStorage.setItem('tv_last_year', String(year));
  }, [year]);

  useEffect(() => {
    localStorage.setItem('tv_last_month', String(month));
  }, [month]);

  useEffect(() => {
    localStorage.setItem('tv_sidebar_collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const toggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    await api.updateSettings({ theme: next });
    await refetchSettings();
  };

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId),
    [accounts, accountId]
  );

  const displayBalanceCents = selectedAccount
    ? selectedAccount.current_balance_cents
    : accounts.reduce((sum, a) => sum + a.current_balance_cents, 0);

  const displayTodayPnlCents = selectedAccount
    ? selectedAccount.today_pnl_cents
    : accounts.reduce((sum, a) => sum + a.today_pnl_cents, 0);

  const goToday = () => {
    const d = new Date();
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };

  const openNewTrade = (date?: string) => {
    setEditTradeId(null);
    setTradeModalDate(date);
    setTradeModalOpen(true);
  };

  const openEditTrade = (id: string) => {
    setEditTradeId(id);
    setTradeModalDate(undefined);
    setTradeModalOpen(true);
  };

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActivePage('history');
        return;
      }

      if (e.key === 'Escape') {
        if (tradeModalOpen) setTradeModalOpen(false);
        else if (selectedDate) setSelectedDate(null);
        else if (focusMode) setFocusMode(false);
        return;
      }

      if (isTyping || tradeModalOpen) return;

      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        openNewTrade(selectedDate || undefined);
      } else if (key === 't') {
        e.preventDefault();
        goToday();
      } else if (key === 'c') {
        e.preventDefault();
        setActivePage('calendar');
      } else if (key === 's') {
        e.preventDefault();
        setActivePage('summary');
      } else if (key === 'a') {
        e.preventDefault();
        setActivePage('analytics');
      } else if (e.key === 'ArrowLeft') {
        if (selectedDate) {
          setSelectedDate(shiftIsoDate(selectedDate, -1));
        } else if (activePage === 'calendar') {
          if (month === 1) {
            setYear((y) => y - 1);
            setMonth(12);
          } else {
            setMonth((m) => m - 1);
          }
        }
      } else if (e.key === 'ArrowRight') {
        if (selectedDate) {
          setSelectedDate(shiftIsoDate(selectedDate, 1));
        } else if (activePage === 'calendar') {
          if (month === 12) {
            setYear((y) => y + 1);
            setMonth(1);
          } else {
            setMonth((m) => m + 1);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tradeModalOpen, selectedDate, focusMode, activePage, month]);

  return (
    <div className="flex h-screen w-screen overflow-hidden" style={{ backgroundColor: 'var(--tv-bg)', color: 'var(--tv-text)' }}>
      {/* Left Collapsible Sidebar */}
      {!focusMode && (
        <aside
          className={`flex flex-col border-r transition-all duration-200 shrink-0 ${
            sidebarCollapsed ? 'w-16' : 'w-60'
          }`}
          style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
        >
          {/* Brand */}
          <div className="flex items-center justify-between border-b px-4 h-14" style={{ borderColor: 'var(--tv-border)' }}>
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-lg bg-[#3B82F6] flex items-center justify-center text-white font-bold text-sm">
                  TV
                </div>
                <span className="font-bold tracking-tight text-sm">TRADEVAULT</span>
              </div>
            )}
            <button
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="rounded-lg p-1.5 hover:bg-white/5 mx-auto"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          {/* Nav Links */}
          <nav className="flex-1 overflow-y-auto p-2 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#3B82F6]/15 text-[#3B82F6]'
                      : 'hover:bg-white/5 opacity-80 hover:opacity-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {/* Footer shortcuts hint */}
          {!sidebarCollapsed && (
            <div className="border-t px-4 py-3 text-[11px]" style={{ borderColor: 'var(--tv-border)', color: 'var(--tv-muted)' }}>
              <div><kbd className="rounded bg-white/10 px-1">N</kbd> New Trade • <kbd className="rounded bg-white/10 px-1">T</kbd> Today</div>
              <div className="mt-1"><kbd className="rounded bg-white/10 px-1">C</kbd> Calendar • <kbd className="rounded bg-white/10 px-1">S</kbd> Summary</div>
            </div>
          )}
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        {!focusMode && (
          <header
            className="flex flex-wrap items-center justify-between gap-3 border-b px-5 h-14 shrink-0"
            style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
          >
            <div className="flex items-center gap-3">
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                aria-label="Trading Account"
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold focus:outline-none"
                style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
              >
                <option value="all">All Accounts</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>

              <div className="hidden sm:flex items-center gap-4 text-xs pl-2 border-l" style={{ borderColor: 'var(--tv-border)' }}>
                <div>
                  <span style={{ color: 'var(--tv-muted)' }}>Balance: </span>
                  <span className="font-mono-tabular font-bold">{formatCurrencyCents(displayBalanceCents)}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--tv-muted)' }}>Today: </span>
                  <span
                    className={`font-mono-tabular font-bold ${
                      displayTodayPnlCents > 0
                        ? 'text-[#22C55E]'
                        : displayTodayPnlCents < 0
                        ? 'text-[#F43F5E]'
                        : ''
                    }`}
                  >
                    {formatCurrencyCents(displayTodayPnlCents, { signed: true })}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={toggleTheme}
                className="rounded-lg border p-2 hover:bg-white/5"
                style={{ borderColor: 'var(--tv-border)' }}
                title="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                onClick={() => openNewTrade()}
                className="flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] transition-colors"
              >
                <Plus className="h-4 w-4" /> New Trade
              </button>
            </div>
          </header>
        )}

        {/* Active Page */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {activePage === 'calendar' && (
            <TradingCalendarPage
              accountId={accountId}
              year={year}
              month={month}
              weekStart={weekStart}
              showTradeCount={showTradeCount}
              focusMode={focusMode}
              onToggleFocusMode={() => setFocusMode((f) => !f)}
              onChangeYear={setYear}
              onChangeMonth={setMonth}
              onGoToday={goToday}
              onSelectDate={(d) => setSelectedDate(d)}
              onAddTradeOnDate={(d) => openNewTrade(d)}
              onOpenMonthlySummary={() => setActivePage('summary')}
            />
          )}

          {activePage === 'summary' && (
            <MonthlySummaryPage
              accountId={accountId}
              year={year}
              month={month}
              onChangeYear={setYear}
              onChangeMonth={setMonth}
              onBackToCalendar={() => setActivePage('calendar')}
            />
          )}

          {activePage === 'overview' && (
            <OverviewPage
              accountId={accountId}
              onNavigate={setActivePage}
              onNewTrade={() => openNewTrade()}
              onEditTrade={openEditTrade}
            />
          )}

          {activePage === 'history' && (
            <TradeHistoryPage accountId={accountId} onEditTrade={openEditTrade} />
          )}

          {activePage === 'analytics' && <AnalyticsPage accountId={accountId} />}

          {activePage === 'gallery' && (
            <ScreenshotGalleryPage accountId={accountId} onEditTrade={openEditTrade} />
          )}

          {activePage === 'playbook' && <PlaybookPage />}
          {activePage === 'accounts' && (
            <AccountsPage
              activeAccountId={accountId}
              onSelectAccount={(id) => setAccountId(id)}
            />
          )}
          {activePage === 'backup' && <BackupRestorePage />}
          {activePage === 'settings' && <SettingsPage />}
        </main>
      </div>

      {/* Date Detail Drawer */}
      <DayDetailDrawer
        date={selectedDate}
        accountId={accountId}
        onChangeDate={(d) => setSelectedDate(d)}
        onClose={() => setSelectedDate(null)}
        onAddTrade={(d) => openNewTrade(d)}
        onEditTrade={openEditTrade}
      />

      {/* Add / Edit Trade Modal */}
      <TradeFormModal
        open={tradeModalOpen}
        defaultDate={tradeModalDate}
        defaultAccountId={accountId}
        editTradeId={editTradeId}
        onClose={() => setTradeModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <TradeVaultShell />
      </ToastProvider>
    </QueryClientProvider>
  );
}
