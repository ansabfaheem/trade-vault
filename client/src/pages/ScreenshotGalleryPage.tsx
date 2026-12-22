import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Columns2, Download, ExternalLink } from 'lucide-react';
import { api } from '@/services/api';
import { formatCurrencyCents } from '@/utilities/format';
import { ImageLightbox, type LightboxImage } from '@/components/ui/ImageLightbox';

interface ScreenshotGalleryPageProps {
  accountId: string;
  onEditTrade: (id: string) => void;
}

export function ScreenshotGalleryPage({ accountId, onEditTrade }: ScreenshotGalleryPageProps) {
  const [symbol, setSymbol] = useState('all');
  const [outcome, setOutcome] = useState('all');
  const [setup, setSetup] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [compareMode, setCompareMode] = useState(false);
  const [comparePair, setComparePair] = useState<any[]>([]);
  const [lightbox, setLightbox] = useState<{ images: LightboxImage[]; index: number } | null>(null);

  const { data: instruments = [] } = useQuery({ queryKey: ['instruments'], queryFn: api.getInstruments });
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['gallery', accountId, symbol, outcome, setup, fromDate, toDate],
    queryFn: () =>
      api.getGallery({
        accountId,
        symbol,
        outcome,
        setup: setup || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      }),
  });

  const inputStyle = { backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Screenshot Gallery</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
            {items.length} chart screenshots stored locally on disk
          </p>
        </div>

        <button
          onClick={() => {
            setCompareMode((c) => !c);
            setComparePair([]);
          }}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
            compareMode ? 'bg-[#3B82F6] text-white border-[#3B82F6]' : ''
          }`}
          style={!compareMode ? { borderColor: 'var(--tv-border)' } : undefined}
        >
          <Columns2 className="h-3.5 w-3.5" />
          {compareMode ? 'Exit Compare Mode' : 'Before / After Compare'}
        </button>
      </div>

      {/* Filters */}
      <div
        className="flex flex-wrap items-center gap-2.5 rounded-xl border p-3"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={inputStyle}>
          <option value="all">All Pairs</option>
          {instruments.map((i) => (
            <option key={i.id} value={i.symbol}>{i.symbol}</option>
          ))}
        </select>
        <select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={inputStyle}>
          <option value="all">All Outcomes</option>
          <option value="win">Winning Trades</option>
          <option value="loss">Losing Trades</option>
        </select>
        <input
          type="text"
          value={setup}
          onChange={(e) => setSetup(e.target.value)}
          placeholder="Filter by setup..."
          className="rounded-lg border px-2.5 py-1.5 text-xs"
          style={inputStyle}
        />
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={inputStyle} />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs" style={inputStyle} />
      </div>

      {/* Before & After Comparison Split */}
      {compareMode && (
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
        >
          <div className="text-xs font-semibold" style={{ color: 'var(--tv-muted)' }}>
            Select any 2 screenshots below to compare side-by-side ({comparePair.length}/2 selected)
          </div>
          {comparePair.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {comparePair.map((img, i) => (
                <div key={img.id} className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--tv-border)' }}>
                  <div className="px-3 py-1.5 text-xs font-semibold bg-white/5">
                    {i === 0 ? 'Before / Image A' : 'After / Image B'} — {img.symbol} ({img.category})
                  </div>
                  <img src={`/storage/${img.relative_path}`} alt={img.caption} className="w-full max-h-96 object-contain bg-black" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Grid */}
      {isLoading ? (
        <div className="py-16 text-center text-sm" style={{ color: 'var(--tv-muted)' }}>
          Loading screenshots...
        </div>
      ) : items.length === 0 ? (
        <div
          className="rounded-xl border border-dashed py-16 text-center text-sm"
          style={{ borderColor: 'var(--tv-border)', color: 'var(--tv-muted)' }}
        >
          No screenshots found. Upload or paste chart screenshots inside any trade entry.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="group rounded-xl border overflow-hidden flex flex-col"
              style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
            >
              <div
                onClick={() => {
                  if (compareMode) {
                    setComparePair((prev) => (prev.length >= 2 ? [prev[1], item] : [...prev, item]));
                  } else {
                    setLightbox({
                      index: idx,
                      images: items.map((x) => ({
                        id: x.id,
                        url: `/storage/${x.relative_path}`,
                        downloadUrl: `/api/attachments/${x.id}/download`,
                        title: `${x.symbol} • ${x.trade_date}`,
                        category: x.category,
                        caption: x.caption,
                      })),
                    });
                  }
                }}
                className="relative h-44 bg-black cursor-pointer overflow-hidden"
              >
                <img
                  src={`/storage/${item.thumbnail_path || item.relative_path}`}
                  alt={item.caption || item.original_filename}
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                />
                <span className="absolute top-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {item.category}
                </span>
              </div>

              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">{item.symbol}</span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      item.net_pnl_cents > 0 ? 'text-[#22C55E]' : item.net_pnl_cents < 0 ? 'text-[#F43F5E]' : ''
                    }`}
                  >
                    {formatCurrencyCents(item.net_pnl_cents, { signed: true })}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--tv-muted)' }}>
                  <span>{item.trade_date}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onEditTrade(item.trade_id)}
                      className="hover:text-[#3B82F6] flex items-center gap-0.5"
                      title="Open associated trade"
                    >
                      <ExternalLink className="h-3 w-3" /> Trade
                    </button>
                    <a
                      href={`/api/attachments/${item.id}/download`}
                      download
                      className="hover:text-[#3B82F6]"
                      title="Download original"
                    >
                      <Download className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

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
