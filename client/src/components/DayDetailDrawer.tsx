import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Image as ImageIcon,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import type { Trade } from '@/types';
import {
  formatCurrencyCents,
  formatDisplayDate,
  formatTimeFromDatetime,
  shiftIsoDate,
} from '@/utilities/format';
import { ConfirmModal } from './ui/ConfirmModal';
import { ImageLightbox, type LightboxImage } from './ui/ImageLightbox';
import { useToast } from './ui/ToastProvider';

interface DayDetailDrawerProps {
  date: string | null;
  accountId: string;
  onChangeDate: (newDate: string) => void;
  onClose: () => void;
  onAddTrade: (date: string) => void;
  onEditTrade: (tradeId: string) => void;
}

export function DayDetailDrawer({
  date,
  accountId,
  onChangeDate,
  onClose,
  onAddTrade,
  onEditTrade,
}: DayDetailDrawerProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [expandedTradeId, setExpandedTradeId] = useState<string | null>(null);
  const [deleteTradeId, setDeleteTradeId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ images: LightboxImage[]; index: number } | null>(null);

  const { data: dayData, isLoading } = useQuery({
    queryKey: ['day', accountId, date],
    queryFn: () => api.getDayDetail(accountId, date!),
    enabled: Boolean(date),
  });

  const { data: expandedTrade } = useQuery({
    queryKey: ['trade', expandedTradeId],
    queryFn: () => api.getTrade(expandedTradeId!),
    enabled: Boolean(expandedTradeId),
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteTrade,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['day'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['summary'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      setDeleteTradeId(null);
      setExpandedTradeId(null);
      toast('Trade deleted');
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: api.duplicateTrade,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['day'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast('Trade duplicated');
    },
  });

  if (!date) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div
        className="flex h-full w-full max-w-4xl flex-col border-l shadow-2xl"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        {/* Top bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4"
          style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
        >
          <div className="flex items-center gap-2">
            <button
              onClick={() => onChangeDate(shiftIsoDate(date, -1))}
              className="rounded-lg border p-1.5 hover:bg-white/10"
              style={{ borderColor: 'var(--tv-border)' }}
              title="Previous day"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => onChangeDate(shiftIsoDate(date, 1))}
              className="rounded-lg border p-1.5 hover:bg-white/10"
              style={{ borderColor: 'var(--tv-border)' }}
              title="Next day"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="ml-2">
              <h2 className="text-base sm:text-lg font-semibold">{formatDisplayDate(date)}</h2>
              <p className="text-xs" style={{ color: 'var(--tv-muted)' }}>
                Daily Trade Log & Journal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onAddTrade(date)}
              className="flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              <Plus className="h-3.5 w-3.5" /> Add New Trade
            </button>
            <button
              onClick={onClose}
              className="rounded-lg border px-3 py-2 text-xs font-medium hover:bg-white/10"
              style={{ borderColor: 'var(--tv-border)' }}
            >
              Return to Calendar
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        {dayData && (
          <div
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 border-b px-6 py-4"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            <div>
              <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                Daily Net P&L
              </div>
              <div
                className={`text-lg font-bold font-mono-tabular mt-0.5 ${
                  dayData.netPnlCents > 0
                    ? 'text-[#22C55E]'
                    : dayData.netPnlCents < 0
                    ? 'text-[#F43F5E]'
                    : ''
                }`}
              >
                {formatCurrencyCents(dayData.netPnlCents, { signed: true })}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                Total Trades
              </div>
              <div className="text-lg font-semibold font-mono-tabular mt-0.5">{dayData.totalTrades}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                Wins
              </div>
              <div className="text-lg font-semibold font-mono-tabular mt-0.5 text-[#22C55E]">
                {dayData.wins}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                Losses
              </div>
              <div className="text-lg font-semibold font-mono-tabular mt-0.5 text-[#F43F5E]">
                {dayData.losses}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                Breakevens
              </div>
              <div className="text-lg font-semibold font-mono-tabular mt-0.5">{dayData.breakevens}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                Win Rate
              </div>
              <div className="text-lg font-semibold font-mono-tabular mt-0.5">{dayData.winRate}%</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                Total Risk
              </div>
              <div className="text-lg font-semibold font-mono-tabular mt-0.5">
                {formatCurrencyCents(dayData.totalRiskCents)}
              </div>
            </div>
          </div>
        )}

        {/* Trades List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {isLoading ? (
            <div className="py-12 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>
              Loading trades...
            </div>
          ) : !dayData || dayData.trades.length === 0 ? (
            <div
              className="rounded-xl border border-dashed py-16 text-center space-y-3"
              style={{ borderColor: 'var(--tv-border)' }}
            >
              <p className="text-sm font-medium">No trades recorded on {date}</p>
              <button
                onClick={() => onAddTrade(date)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
              >
                <Plus className="h-3.5 w-3.5" /> Log Trade for This Date
              </button>
            </div>
          ) : (
            dayData.trades.map((t: Trade) => {
              const isExpanded = expandedTradeId === t.id;
              const pnlColor =
                t.status === 'Open'
                  ? 'text-[#3B82F6]'
                  : t.net_pnl_cents > 0
                  ? 'text-[#22C55E]'
                  : t.net_pnl_cents < 0
                  ? 'text-[#F43F5E]'
                  : '';
              return (
                <div
                  key={t.id}
                  className="rounded-xl border overflow-hidden transition-colors"
                  style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
                >
                  <div
                    onClick={() => setExpandedTradeId(isExpanded ? null : t.id)}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 cursor-pointer hover:bg-white/5"
                  >
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <span className="font-mono-tabular text-xs" style={{ color: 'var(--tv-muted)' }}>
                        {formatTimeFromDatetime(t.entry_datetime) || t.trade_date}
                      </span>
                      <span className="font-bold tracking-tight">{t.symbol}</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                          t.direction === 'BUY'
                            ? 'bg-[#22C55E]/15 text-[#22C55E]'
                            : 'bg-[#F43F5E]/15 text-[#F43F5E]'
                        }`}
                      >
                        {t.direction}
                      </span>
                      {t.setup_name && (
                        <span className="text-xs px-2 py-0.5 rounded bg-white/5" style={{ color: 'var(--tv-muted)' }}>
                          {t.setup_name}
                        </span>
                      )}
                      {t.status === 'Open' && (
                        <span className="rounded bg-[#3B82F6]/20 px-2 py-0.5 text-[11px] font-semibold text-[#3B82F6]">
                          OPEN
                        </span>
                      )}
                      {(t.screenshot_count ?? 0) > 0 && (
                        <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--tv-muted)' }}>
                          <ImageIcon className="h-3.5 w-3.5" /> {t.screenshot_count}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-4">
                      <span className={`text-sm font-bold font-mono-tabular ${pnlColor}`}>
                        {t.status === 'Open'
                          ? 'Open'
                          : formatCurrencyCents(t.net_pnl_cents, { signed: true })}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        style={{ color: 'var(--tv-muted)' }}
                      />
                    </div>
                  </div>

                  {isExpanded && expandedTrade && (
                    <div
                      className="border-t p-4 space-y-4"
                      style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-bg)' }}
                    >
                      {/* Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-4 text-xs" style={{ color: 'var(--tv-muted)' }}>
                          <span>Session: <strong style={{ color: 'var(--tv-text)' }}>{expandedTrade.session}</strong></span>
                          <span>TF: <strong style={{ color: 'var(--tv-text)' }}>{expandedTrade.primary_timeframe}</strong></span>
                          {expandedTrade.planned_rr && (
                            <span>Planned R:R: <strong style={{ color: 'var(--tv-text)' }}>1:{expandedTrade.planned_rr}</strong></span>
                          )}
                          {expandedTrade.realized_r !== null && (
                            <span>Realized R: <strong style={{ color: 'var(--tv-text)' }}>{expandedTrade.realized_r}R</strong></span>
                          )}
                          {expandedTrade.emotional_state && (
                            <span>Emotion: <strong style={{ color: 'var(--tv-text)' }}>{expandedTrade.emotional_state}</strong></span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onEditTrade(t.id)}
                            className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-white/10"
                            style={{ borderColor: 'var(--tv-border)' }}
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button
                            onClick={() => duplicateMutation.mutate(t.id)}
                            className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-white/10"
                            style={{ borderColor: 'var(--tv-border)' }}
                          >
                            <Copy className="h-3.5 w-3.5" /> Duplicate
                          </button>
                          <button
                            onClick={() => setDeleteTradeId(t.id)}
                            className="flex items-center gap-1 rounded-lg border border-[#F43F5E]/40 px-2.5 py-1.5 text-xs font-medium text-[#F43F5E] hover:bg-[#F43F5E]/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </div>

                      {/* Journal Notes */}
                      {expandedTrade.journal && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {Object.entries({
                            'Market Analysis': expandedTrade.journal.market_analysis,
                            'Trade Setup': expandedTrade.journal.trade_setup,
                            'Reason for Entry': expandedTrade.journal.reason_for_entry,
                            'Reason for Exit': expandedTrade.journal.reason_for_exit,
                            'What Went Well': expandedTrade.journal.what_went_well,
                            'Lessons Learned': expandedTrade.journal.lessons_learned,
                          })
                            .filter(([, v]) => v && v.trim() !== '')
                            .map(([label, html]) => (
                              <div
                                key={label}
                                className="rounded-lg border p-3"
                                style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-surface)' }}
                              >
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3B82F6] mb-1">
                                  {label}
                                </div>
                                <div
                                  className="text-xs leading-relaxed prose prose-invert max-w-none"
                                  dangerouslySetInnerHTML={{ __html: html }}
                                />
                              </div>
                            ))}
                        </div>
                      )}

                      {/* Screenshots */}
                      {expandedTrade.attachments && expandedTrade.attachments.length > 0 && (
                        <div>
                          <div className="text-xs font-semibold mb-2" style={{ color: 'var(--tv-muted)' }}>
                            Attachments ({expandedTrade.attachments.length})
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {expandedTrade.attachments
                              .filter((a) => a.media_type === 'image')
                              .map((att, idx, arr) => (
                                <div
                                  key={att.id}
                                  onClick={() =>
                                    setLightbox({
                                      index: idx,
                                      images: arr.map((x) => ({
                                        id: x.id,
                                        url: `/storage/${x.relative_path}`,
                                        downloadUrl: `/api/attachments/${x.id}/download`,
                                        title: `${t.symbol} • ${t.trade_date}`,
                                        category: x.category,
                                        caption: x.caption,
                                      })),
                                    })
                                  }
                                  className="group relative rounded-lg border overflow-hidden cursor-pointer"
                                  style={{ borderColor: 'var(--tv-border)' }}
                                >
                                  <img
                                    src={`/storage/${att.thumbnail_path || att.relative_path}`}
                                    alt={att.caption || att.original_filename}
                                    className="h-28 w-full object-cover transition-transform group-hover:scale-105"
                                  />
                                  <div className="px-2 py-1 text-[11px] truncate" style={{ backgroundColor: 'var(--tv-surface)' }}>
                                    {att.category}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTradeId)}
        title="Delete Trade"
        description="Are you sure you want to permanently delete this trade and its journal notes? This action cannot be undone."
        confirmLabel="Delete Trade"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTradeId(null)}
        onConfirm={() => deleteTradeId && deleteMutation.mutate(deleteTradeId)}
      />

      {lightbox && (
        <ImageLightbox
          images={lightbox.images}
          initialIndex={lightbox.index}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
