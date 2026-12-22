import React, { useMemo, useState } from 'react';
import { ChevronDown, Plus, Search, Star } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api';
import type { Instrument } from '@/types';
import { useToast } from './ToastProvider';

interface InstrumentSelectorProps {
  value: string;
  onChange: (symbol: string, inst?: Instrument) => void;
}

export function InstrumentSelector({ value, onChange }: InstrumentSelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);
  const [customSymbol, setCustomSymbol] = useState('');
  const [customName, setCustomName] = useState('');
  const [customQuote, setCustomQuote] = useState('USD');
  const [customContract, setCustomContract] = useState('100000');

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: instruments = [] } = useQuery({
    queryKey: ['instruments'],
    queryFn: api.getInstruments,
  });

  const favMutation = useMutation({
    mutationFn: api.toggleFavoriteInstrument,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['instruments'] }),
  });

  const createMutation = useMutation({
    mutationFn: api.createInstrument,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['instruments'] });
      onChange(created.symbol, created);
      setAddingCustom(false);
      setCustomSymbol('');
      setCustomName('');
      setOpen(false);
      toast(`Added custom instrument ${created.symbol}`);
    },
    onError: (err: any) => toast(err.message, 'error'),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return instruments;
    return instruments.filter(
      (i) =>
        i.symbol.toLowerCase().includes(q) ||
        i.display_name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [instruments, search]);

  const grouped = useMemo(() => {
    const favs = filtered.filter((i) => i.is_favorite === 1);
    const recent = filtered.filter((i) => i.last_used_at && i.is_favorite !== 1).slice(0, 5);
    const byCat = new Map<string, Instrument[]>();
    for (const i of filtered) {
      const arr = byCat.get(i.category) || [];
      arr.push(i);
      byCat.set(i.category, arr);
    }
    return { favs, recent, byCat };
  }, [filtered]);

  const selected = instruments.find((i) => i.symbol === value);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm font-medium transition-colors"
        style={{
          backgroundColor: 'var(--tv-bg)',
          borderColor: 'var(--tv-border)',
          color: 'var(--tv-text)',
        }}
      >
        <span className="flex items-center gap-2 truncate">
          <span className="font-semibold">{value || 'Select Pair'}</span>
          {selected && (
            <span className="text-xs truncate" style={{ color: 'var(--tv-muted)' }}>
              — {selected.display_name}
            </span>
          )}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 top-full z-50 mt-1.5 rounded-xl border shadow-2xl overflow-hidden"
          style={{ backgroundColor: 'var(--tv-elevated)', borderColor: 'var(--tv-border)' }}
        >
          <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: 'var(--tv-border)' }}>
            <Search className="h-4 w-4 opacity-50" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pair, metal, index, crypto..."
              className="w-full bg-transparent text-sm focus:outline-none"
              style={{ color: 'var(--tv-text)' }}
            />
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5 space-y-2">
            {grouped.favs.length > 0 && (
              <div>
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  Favorites
                </div>
                {grouped.favs.map((inst) => (
                  <InstrumentRow
                    key={`fav-${inst.id}`}
                    inst={inst}
                    active={inst.symbol === value}
                    onSelect={() => {
                      onChange(inst.symbol, inst);
                      setOpen(false);
                    }}
                    onToggleFav={() => favMutation.mutate(inst.id)}
                  />
                ))}
              </div>
            )}

            {grouped.recent.length > 0 && (
              <div>
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                  Recently Used
                </div>
                {grouped.recent.map((inst) => (
                  <InstrumentRow
                    key={`rec-${inst.id}`}
                    inst={inst}
                    active={inst.symbol === value}
                    onSelect={() => {
                      onChange(inst.symbol, inst);
                      setOpen(false);
                    }}
                    onToggleFav={() => favMutation.mutate(inst.id)}
                  />
                ))}
              </div>
            )}

            {Array.from(grouped.byCat.entries()).map(([cat, list]) => (
              <div key={cat}>
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--tv-muted)' }}>
                  {cat}
                </div>
                {list.map((inst) => (
                  <InstrumentRow
                    key={inst.id}
                    inst={inst}
                    active={inst.symbol === value}
                    onSelect={() => {
                      onChange(inst.symbol, inst);
                      setOpen(false);
                    }}
                    onToggleFav={() => favMutation.mutate(inst.id)}
                  />
                ))}
              </div>
            ))}
          </div>

          <div className="border-t p-2" style={{ borderColor: 'var(--tv-border)' }}>
            {!addingCustom ? (
              <button
                type="button"
                onClick={() => setAddingCustom(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-[#3B82F6] hover:bg-[#3B82F6]/10"
              >
                <Plus className="h-3.5 w-3.5" /> Add Custom Broker Symbol
              </button>
            ) : (
              <div className="space-y-2 p-1">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customSymbol}
                    onChange={(e) => setCustomSymbol(e.target.value)}
                    placeholder="Symbol (e.g. XAUUSDm)"
                    className="rounded border px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
                  />
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Display Name"
                    className="rounded border px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customQuote}
                    onChange={(e) => setCustomQuote(e.target.value)}
                    placeholder="Quote (USD)"
                    className="rounded border px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
                  />
                  <input
                    type="number"
                    value={customContract}
                    onChange={(e) => setCustomContract(e.target.value)}
                    placeholder="Contract Size"
                    className="rounded border px-2 py-1 text-xs"
                    style={{ backgroundColor: 'var(--tv-bg)', borderColor: 'var(--tv-border)' }}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingCustom(false)}
                    className="text-xs px-2 py-1"
                    style={{ color: 'var(--tv-muted)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      createMutation.mutate({
                        symbol: customSymbol,
                        display_name: customName || customSymbol,
                        quote_currency: customQuote || 'USD',
                        contract_size: Number(customContract) || 100000,
                      })
                    }
                    className="rounded bg-[#3B82F6] px-2.5 py-1 text-xs font-medium text-white"
                  >
                    Save Symbol
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function InstrumentRow({
  inst,
  active,
  onSelect,
  onToggleFav,
}: {
  inst: Instrument;
  active: boolean;
  onSelect: () => void;
  onToggleFav: () => void;
}) {
  return (
    <div
      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm cursor-pointer transition-colors ${
        active ? 'bg-[#3B82F6]/20 text-[#3B82F6]' : 'hover:bg-white/5'
      }`}
      onClick={onSelect}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-semibold">{inst.symbol}</span>
        <span className="text-xs truncate" style={{ color: 'var(--tv-muted)' }}>
          {inst.display_name}
        </span>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFav();
        }}
        className="p-1 opacity-70 hover:opacity-100"
        title="Toggle favorite"
      >
        <Star
          className={`h-3.5 w-3.5 ${
            inst.is_favorite ? 'fill-amber-400 text-amber-400' : ''
          }`}
        />
      </button>
    </div>
  );
}
