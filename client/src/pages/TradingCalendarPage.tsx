import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Maximize2,
  Minimize2,
  Plus,
} from 'lucide-react';
import { api } from '@/services/api';
import {
  MONTH_NAMES,
  MONTH_SHORT,
  buildCalendarGrid,
  formatCurrencyCents,
} from '@/utilities/format';
import type { CalendarDayAgg } from '@/types';

interface TradingCalendarPageProps {
  accountId: string;
  year: number;
  month: number;
  weekStart: 'monday' | 'sunday';
  showTradeCount: boolean;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onChangeYear: (y: number) => void;
  onChangeMonth: (m: number) => void;
  onGoToday: () => void;
  onSelectDate: (date: string) => void;
  onAddTradeOnDate: (date: string) => void;
  onOpenMonthlySummary: () => void;
}

export function TradingCalendarPage({
  accountId,
  year,
  month,
  weekStart,
  showTradeCount,
  focusMode,
  onToggleFocusMode,
  onChangeYear,
  onChangeMonth,
  onGoToday,
  onSelectDate,
  onAddTradeOnDate,
  onOpenMonthlySummary,
}: TradingCalendarPageProps) {
  const [viewMode, setViewMode] = useState<'monthly' | 'yearly'>('monthly');

  const { data: monthData, isLoading } = useQuery({
    queryKey: ['calendar', 'month', accountId, year, month],
    queryFn: () => api.getCalendarMonth(accountId, year, month),
    enabled: viewMode === 'monthly',
  });

  const { data: yearData } = useQuery({
    queryKey: ['calendar', 'year', accountId, year],
    queryFn: () => api.getCalendarYear(accountId, year),
    enabled: viewMode === 'yearly',
  });

  const dayMap = useMemo(() => {
    const map = new Map<string, CalendarDayAgg>();
    if (monthData?.days) {
      for (const d of monthData.days) {
        map.set(d.date, d);
      }
    }
    return map;
  }, [monthData]);

  const cells = useMemo(() => buildCalendarGrid(year, month, weekStart), [year, month, weekStart]);

  const weekdayHeaders =
    weekStart === 'monday'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Dynamic unlimited year range: 2025 .. currentYear + 15 (and always includes selected year)
  const yearOptions = useMemo(() => {
    const currentY = new Date().getFullYear();
    const minY = Math.min(2025, year);
    const maxY = Math.max(currentY + 15, year + 5);
    const arr: number[] = [];
    for (let y = minY; y <= maxY; y++) arr.push(y);
    return arr;
  }, [year]);

  const monthlyNetCents = useMemo(() => {
    let sum = 0;
    let trades = 0;
    if (monthData?.days) {
      for (const d of monthData.days) {
        sum += Number(d.net_pnl_cents);
        trades += Number(d.closed_count);
      }
    }
    return { sum, trades };
  }, [monthData]);

  const handlePrevMonth = () => {
    if (month === 1) {
      onChangeYear(year - 1);
      onChangeMonth(12);
    } else {
      onChangeMonth(month - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      onChangeYear(year + 1);
      onChangeMonth(1);
    } else {
      onChangeMonth(month + 1);
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Calendar Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        {/* Left: Year & Month Navigation */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Year controls */}
          <div className="flex items-center rounded-lg border overflow-hidden" style={{ borderColor: 'var(--tv-border)' }}>
            <button
              onClick={() => onChangeYear(year - 1)}
              className="p-2 hover:bg-white/5"
              title="Previous year"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <select
              value={year}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              aria-label="Select Year"
              className="bg-transparent px-2 py-1.5 text-sm font-semibold focus:outline-none cursor-pointer"
              style={{ color: 'var(--tv-text)' }}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y} style={{ backgroundColor: 'var(--tv-surface)' }}>
                  {y}
                </option>
              ))}
            </select>
            <button
              onClick={() => onChangeYear(year + 1)}
              className="p-2 hover:bg-white/5"
              title="Next year"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>

          {/* Month controls */}
          {viewMode === 'monthly' && (
            <div className="flex items-center rounded-lg border overflow-hidden" style={{ borderColor: 'var(--tv-border)' }}>
              <button
                onClick={handlePrevMonth}
                className="p-2 hover:bg-white/5"
                title="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={month}
                onChange={(e) => onChangeMonth(Number(e.target.value))}
                aria-label="Select Month"
                className="bg-transparent px-2.5 py-1.5 text-sm font-semibold focus:outline-none cursor-pointer"
                style={{ color: 'var(--tv-text)' }}
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1} style={{ backgroundColor: 'var(--tv-surface)' }}>
                    {name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleNextMonth}
                className="p-2 hover:bg-white/5"
                title="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <button
            onClick={onGoToday}
            className="rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-white/5 transition-colors"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            Today
          </button>

          {/* View toggle */}
          <div className="flex rounded-lg border overflow-hidden text-xs" style={{ borderColor: 'var(--tv-border)' }}>
            <button
              onClick={() => setViewMode('monthly')}
              className={`px-3 py-1.5 font-medium transition-colors ${
                viewMode === 'monthly' ? 'bg-[#3B82F6] text-white' : 'opacity-70 hover:opacity-100'
              }`}
            >
              Month
            </button>
            <button
              onClick={() => setViewMode('yearly')}
              className={`px-3 py-1.5 font-medium transition-colors ${
                viewMode === 'yearly' ? 'bg-[#3B82F6] text-white' : 'opacity-70 hover:opacity-100'
              }`}
            >
              Year
            </button>
          </div>
        </div>

        {/* Center/Right: Monthly P&L Pill + Prominent Monthly Summary Button + Focus Mode */}
        <div className="flex flex-wrap items-center gap-3">
          {viewMode === 'monthly' && (
            <div className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs" style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}>
              <span style={{ color: 'var(--tv-muted)' }}>
                {MONTH_SHORT[month - 1]} {year} Net:
              </span>
              <span
                className={`font-bold font-mono-tabular ${
                  monthlyNetCents.sum > 0
                    ? 'text-[#22C55E]'
                    : monthlyNetCents.sum < 0
                    ? 'text-[#F43F5E]'
                    : ''
                }`}
              >
                {formatCurrencyCents(monthlyNetCents.sum, { signed: true })}
              </span>
            </div>
          )}

          <button
            onClick={onOpenMonthlySummary}
            className="flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#2563EB] transition-colors"
          >
            <BarChart3 className="h-4 w-4" />
            Monthly Summary
          </button>

          <button
            onClick={onToggleFocusMode}
            className="rounded-lg border p-2 hover:bg-white/5 transition-colors"
            style={{ borderColor: 'var(--tv-border)' }}
            title={focusMode ? 'Exit distraction-free mode' : 'Distraction-free full-screen calendar'}
          >
            {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Calendar Grid or Full-Year Overview */}
      {viewMode === 'monthly' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Weekday Header */}
          <div className="grid grid-cols-7 gap-2.5 mb-2">
            {weekdayHeaders.map((day) => (
              <div
                key={day}
                className="text-center text-xs font-semibold uppercase tracking-wider py-1"
                style={{ color: 'var(--tv-muted)' }}
              >
                {day}
              </div>
            ))}
          </div>

          {/* 7-column Calendar Cards */}
          <div className="grid grid-cols-7 gap-2.5 flex-1 auto-rows-fr">
            {cells.map((cell) => {
              const agg = dayMap.get(cell.date);
              const hasClosed = Boolean(agg && agg.closed_count > 0);
              const hasAny = Boolean(agg && agg.total_count > 0);
              const net = agg?.net_pnl_cents ?? 0;

              let cardBg = 'var(--tv-surface)';
              let cardBorder = 'var(--tv-border)';
              let pnlColor = 'var(--tv-muted)';

              if (hasClosed) {
                if (net > 0) {
                  cardBg = 'rgba(34, 197, 94, 0.08)';
                  cardBorder = 'rgba(34, 197, 94, 0.35)';
                  pnlColor = '#22C55E';
                } else if (net < 0) {
                  cardBg = 'rgba(244, 63, 94, 0.08)';
                  cardBorder = 'rgba(244, 63, 94, 0.35)';
                  pnlColor = '#F43F5E';
                } else {
                  cardBg = 'rgba(146, 155, 170, 0.08)';
                  cardBorder = 'rgba(146, 155, 170, 0.35)';
                  pnlColor = 'var(--tv-muted)';
                }
              }

              return (
                <motion.div
                  key={cell.date}
                  whileHover={{ y: -2, scale: 1.01 }}
                  transition={{ duration: 0.14 }}
                  onClick={() => onSelectDate(cell.date)}
                  style={{
                    backgroundColor: cardBg,
                    borderColor: cell.isToday ? '#3B82F6' : cardBorder,
                  }}
                  className={`group relative flex flex-col items-center justify-between rounded-xl border p-2.5 min-h-[104px] sm:min-h-[118px] cursor-pointer transition-shadow hover:shadow-lg ${
                    !cell.inCurrentMonth ? 'opacity-35' : cell.isWeekend && !hasAny ? 'opacity-70' : ''
                  } ${cell.isToday ? 'ring-1 ring-[#3B82F6]/60' : ''}`}
                >
                  {/* Add trade hover button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddTradeOnDate(cell.date);
                    }}
                    title={`Add trade on ${cell.date}`}
                    className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 rounded-md p-1 bg-[#3B82F6]/20 text-[#3B82F6] hover:bg-[#3B82F6] hover:text-white transition-all"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>

                  {/* Date number centered near top */}
                  <div className="flex items-center justify-center w-full">
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${
                        cell.isToday ? 'bg-[#3B82F6] text-white' : ''
                      }`}
                      style={!cell.isToday ? { color: 'var(--tv-text)' } : undefined}
                    >
                      {cell.dayNumber}
                    </span>
                  </div>

                  {/* Daily Net P&L centered */}
                  <div className="flex-1 flex items-center justify-center my-1">
                    {isLoading ? (
                      <div className="h-4 w-14 rounded bg-white/5 animate-pulse" />
                    ) : hasClosed ? (
                      <span
                        className="text-sm sm:text-base font-bold font-mono-tabular tracking-tight text-center"
                        style={{ color: pnlColor }}
                      >
                        {formatCurrencyCents(net, { signed: true })}
                      </span>
                    ) : agg && agg.open_count > 0 ? (
                      <span className="text-xs font-semibold text-[#3B82F6]">
                        {agg.open_count} open
                      </span>
                    ) : null}
                  </div>

                  {/* Optional trade count at bottom */}
                  <div className="h-4 flex items-center justify-center">
                    {showTradeCount && hasClosed && agg && (
                      <span className="text-[11px] font-medium" style={{ color: 'var(--tv-muted)' }}>
                        {agg.closed_count} {agg.closed_count === 1 ? 'trade' : 'trades'}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Full-Year Overview Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {MONTH_NAMES.map((name, idx) => {
            const mNum = idx + 1;
            const ym = `${year}-${String(mNum).padStart(2, '0')}`;
            const mStat = yearData?.months?.find((m) => m.year_month === ym);
            const net = mStat?.net_pnl_cents ?? 0;
            const count = mStat?.closed_count ?? 0;
            const winRate = count > 0 && mStat ? Math.round((mStat.win_count / count) * 100) : 0;

            return (
              <motion.div
                key={ym}
                whileHover={{ y: -2 }}
                onClick={() => {
                  onChangeMonth(mNum);
                  setViewMode('monthly');
                }}
                className="rounded-xl border p-4 cursor-pointer transition-colors hover:border-[#3B82F6]/60"
                style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{name}</span>
                  <span className="text-xs" style={{ color: 'var(--tv-muted)' }}>
                    {count} {count === 1 ? 'trade' : 'trades'}
                  </span>
                </div>
                <div
                  className={`mt-3 text-xl font-bold font-mono-tabular ${
                    net > 0 ? 'text-[#22C55E]' : net < 0 ? 'text-[#F43F5E]' : ''
                  }`}
                >
                  {count > 0 ? formatCurrencyCents(net, { signed: true }) : '—'}
                </div>
                <div className="mt-2 text-xs" style={{ color: 'var(--tv-muted)' }}>
                  Win rate: {count > 0 ? `${winRate}%` : '—'}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
