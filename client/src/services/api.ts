import type {
  Account,
  AccountTransaction,
  CalendarDayAgg,
  Instrument,
  Strategy,
  SummaryStats,
  Trade,
  TradeAttachment,
} from '@/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return res.json();
}

export const api = {
  // Accounts
  getAccounts: () => request<Account[]>('/api/accounts'),
  createAccount: (body: any) =>
    request<Account>('/api/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateAccount: (id: string, body: any) =>
    request<Account>(`/api/accounts/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteAccount: (id: string) =>
    request<{ deleted: boolean }>(`/api/accounts/${id}`, { method: 'DELETE' }),
  getAccountTransactions: (id: string) =>
    request<AccountTransaction[]>(`/api/accounts/${id}/transactions`),
  createAccountTransaction: (id: string, body: any) =>
    request<AccountTransaction>(`/api/accounts/${id}/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteTransaction: (id: string) =>
    request<{ deleted: boolean }>(`/api/transactions/${id}`, { method: 'DELETE' }),

  // Instruments
  getInstruments: () => request<Instrument[]>('/api/instruments'),
  createInstrument: (body: any) =>
    request<Instrument>('/api/instruments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  toggleFavoriteInstrument: (id: string) =>
    request<Instrument>(`/api/instruments/${id}/favorite`, { method: 'PATCH' }),

  // Strategies
  getStrategies: () => request<Strategy[]>('/api/strategies'),
  createStrategy: (body: any) =>
    request<Strategy>('/api/strategies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateStrategy: (id: string, body: any) =>
    request<Strategy>(`/api/strategies/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteStrategy: (id: string) =>
    request<{ deleted: boolean }>(`/api/strategies/${id}`, { method: 'DELETE' }),

  // Trades
  getTrades: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return request<{ items: Trade[]; total: number; page: number; pageSize: number }>(
      `/api/trades?${qs.toString()}`
    );
  },
  getTrade: (id: string) => request<Trade>(`/api/trades/${id}`),
  createTrade: (body: any) =>
    request<Trade>('/api/trades', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateTrade: (id: string, body: any) =>
    request<Trade>(`/api/trades/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteTrade: (id: string) =>
    request<{ deleted: boolean }>(`/api/trades/${id}`, { method: 'DELETE' }),
  duplicateTrade: (id: string) =>
    request<Trade>(`/api/trades/${id}/duplicate`, { method: 'POST' }),

  // Calendar & Summary & Analytics
  getCalendarMonth: (accountId: string, year: number, month: number) =>
    request<{ year: number; month: number; dateField: string; days: CalendarDayAgg[] }>(
      `/api/calendar/month?accountId=${encodeURIComponent(accountId)}&year=${year}&month=${month}`
    ),
  getCalendarYear: (accountId: string, year: number) =>
    request<{
      year: number;
      months: { year_month: string; closed_count: number; win_count: number; net_pnl_cents: number }[];
    }>(`/api/calendar/year?accountId=${encodeURIComponent(accountId)}&year=${year}`),
  getDayDetail: (accountId: string, date: string) =>
    request<{
      date: string;
      netPnlCents: number;
      totalTrades: number;
      closedTrades: number;
      openTrades: number;
      wins: number;
      losses: number;
      breakevens: number;
      winRate: number;
      totalRiskCents: number;
      trades: Trade[];
    }>(`/api/calendar/day?accountId=${encodeURIComponent(accountId)}&date=${encodeURIComponent(date)}`),
  getMonthlySummary: (accountId: string, year: number, month: number) =>
    request<{ year: number; month: number; stats: SummaryStats; dailySeries: { date: string; netPnl: number }[] }>(
      `/api/summary/monthly?accountId=${encodeURIComponent(accountId)}&year=${year}&month=${month}`
    ),
  getAnalytics: (params: Record<string, string | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, v);
    }
    return request<any>(`/api/analytics?${qs.toString()}`);
  },

  // Attachments & Gallery
  uploadAttachments: async (tradeId: string, files: File[], category: string, caption = '') => {
    const fd = new FormData();
    fd.append('category', category);
    fd.append('caption', caption);
    for (const f of files) {
      fd.append('files', f);
    }
    return request<TradeAttachment[]>(`/api/trades/${tradeId}/attachments`, {
      method: 'POST',
      body: fd,
    });
  },
  updateAttachment: (id: string, body: { category?: string; caption?: string }) =>
    request<TradeAttachment>(`/api/attachments/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  reorderAttachments: (tradeId: string, orderedIds: string[]) =>
    request<TradeAttachment[]>(`/api/trades/${tradeId}/attachments/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds }),
    }),
  deleteAttachment: (id: string) =>
    request<{ deleted: boolean }>(`/api/attachments/${id}`, { method: 'DELETE' }),
  getGallery: (params: Record<string, string | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, v);
    }
    return request<any[]>(`/api/gallery?${qs.toString()}`);
  },

  // Settings
  getSettings: () => request<Record<string, string>>('/api/settings'),
  updateSettings: (body: Record<string, string>) =>
    request<Record<string, string>>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  // Backups
  getBackups: () =>
    request<{ directory: string; backups: { filename: string; filePath: string; size: number; createdAt: string }[] }>(
      '/api/backups'
    ),
  createBackup: () =>
    request<{ filename: string; filePath: string; size: number; createdAt: string }>('/api/backups', {
      method: 'POST',
    }),
  restoreExistingBackup: (filename: string) =>
    request<{ restored: boolean; safetyBackupFilename: string; counts: { trades: number; accounts: number } }>(
      '/api/backups/restore-existing',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename }),
      }
    ),
  restoreUploadedBackup: async (file: File) => {
    const fd = new FormData();
    fd.append('backup', file);
    return request<{ restored: boolean; safetyBackupFilename: string; counts: { trades: number; accounts: number } }>(
      '/api/backups/restore',
      { method: 'POST', body: fd }
    );
  },
};
