import { PaymentMethod, ReportScope } from '../types/fund';

const vndFormatter = new Intl.NumberFormat('vi-VN');

export function formatVND(amount: number, includeUnit = true): string {
  const rounded = Math.round(amount);
  const formatted = vndFormatter.format(rounded);
  return includeUnit ? `${formatted} ₫` : formatted;
}

export function formatCompactVND(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`;
  }
  return `${sign}${abs}`;
}

export function parseVNDInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return parseInt(digits, 10);
}

export function formatInputDigits(raw: string): string {
  const num = parseVNDInput(raw);
  if (num === 0 && !raw.trim()) return '';
  return vndFormatter.format(num);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatDateVN(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  if (!y || !m) return monthKey;
  return `Tháng ${parseInt(m, 10)}/${y}`;
}

export function getMonthKeyFromDate(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1 + delta, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getQuarterRange(year: number, quarter: number): { start: string; end: string; label: string; months: string[] } {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const lastDay = new Date(year, endMonth, 0).getDate();
  const months = [0, 1, 2].map((offset) => `${year}-${String(startMonth + offset).padStart(2, '0')}`);
  return {
    start: `${year}-${String(startMonth).padStart(2, '0')}-01`,
    end: `${year}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    label: `Quý ${quarter}/${year}`,
    months,
  };
}

export function getPeriodBounds(
  scope: ReportScope,
  monthKey: string,
  quarter: number,
  year: number
): { start: string; end: string; label: string; months: string[] } {
  if (scope === 'month') {
    const [yStr, mStr] = monthKey.split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      start: `${monthKey}-01`,
      end: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
      label: formatMonthLabel(monthKey),
      months: [monthKey],
    };
  }
  if (scope === 'quarter') {
    return getQuarterRange(year, quarter);
  }
  const months = Array.from({ length: 12 }, (_, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`);
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
    label: `Năm ${year}`,
    months,
  };
}

export function formatPaymentMethod(method: PaymentMethod): string {
  return method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt';
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
