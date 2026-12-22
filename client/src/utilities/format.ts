export function formatCurrencyCents(
  cents: number | null | undefined,
  options?: { signed?: boolean; currency?: string }
): string {
  const val = (cents ?? 0) / 100;
  const absFormatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: options?.currency || 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(val));

  if (val === 0) {
    return absFormatted; // "$0.00"
  }
  if (val < 0) {
    return `-${absFormatted}`;
  }
  return options?.signed ? `+${absFormatted}` : absFormatted;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalNowDateTimeInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export interface CalendarCell {
  date: string; // YYYY-MM-DD
  dayNumber: number;
  inCurrentMonth: boolean;
  isWeekend: boolean;
  isToday: boolean;
}

/**
 * Builds a 6-row (or 5-row) 7-column calendar grid for any year/month,
 * correctly handling leap years and Monday or Sunday week start.
 */
export function buildCalendarGrid(
  year: number,
  month: number,
  weekStart: 'monday' | 'sunday' = 'monday'
): CalendarCell[] {
  const firstOfMonth = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const todayIso = getLocalTodayIso();

  // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat
  const firstDow = firstOfMonth.getDay();
  const offset = weekStart === 'monday' ? (firstDow === 0 ? 6 : firstDow - 1) : firstDow;

  const cells: CalendarCell[] = [];
  const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const cellDate = new Date(year, month - 1, 1 - offset + i);
    const y = cellDate.getFullYear();
    const m = String(cellDate.getMonth() + 1).padStart(2, '0');
    const d = String(cellDate.getDate()).padStart(2, '0');
    const iso = `${y}-${m}-${d}`;
    const dow = cellDate.getDay();

    cells.push({
      date: iso,
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() + 1 === month && cellDate.getFullYear() === year,
      isWeekend: dow === 0 || dow === 6,
      isToday: iso === todayIso,
    });
  }

  return cells;
}

export function formatDisplayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatTimeFromDatetime(dt: string): string {
  if (!dt) return '';
  const match = dt.match(/T(\d{2}):(\d{2})/);
  if (!match) return '';
  const h = Number(match[1]);
  const m = match[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${m} ${ampm}`;
}
