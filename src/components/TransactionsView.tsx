import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Category, PaymentMethod, Transaction, TransactionType } from '../types/fund';
import {
  formatDateVN,
  formatMonthLabel,
  formatPaymentMethod,
  formatVND,
  getMonthKeyFromDate,
} from '../utils/format';

interface TransactionsViewProps {
  activeMonthKey: string;
  transactions: Transaction[];
  categories: Category[];
  onOpenNew: (type?: TransactionType) => void;
  onEdit: (tx: Transaction) => void;
  onRequestDelete: (tx: Transaction) => void;
}

export function TransactionsView({
  activeMonthKey,
  transactions,
  categories,
  onOpenNew,
  onEdit,
  onRequestDelete,
}: TransactionsViewProps) {
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (scope === 'month' && getMonthKeyFromDate(tx.date) !== activeMonthKey) {
          return false;
        }
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
        if (methodFilter !== 'all' && tx.paymentMethod !== methodFilter) return false;
        if (q) {
          const catName = (categoryMap.get(tx.categoryId)?.name || '').toLowerCase();
          const haystack = `${tx.note} ${tx.person} ${catName} ${tx.programName || ''}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [
    transactions,
    scope,
    activeMonthKey,
    typeFilter,
    categoryFilter,
    methodFilter,
    searchQuery,
    categoryMap,
  ]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filteredTransactions]);

  const availableCategories = useMemo(() => {
    if (typeFilter === 'all') return categories;
    return categories.filter((c) => c.type === typeFilter);
  }, [categories, typeFilter]);

  return (
    <div className="space-y-5">
      {/* Toolbar: Filters & Search */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Period Scope Segmented Control */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setScope('month')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  scope === 'month'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {formatMonthLabel(activeMonthKey)}
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Toàn bộ sổ
              </button>
            </div>

            {/* Type Segmented Control */}
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setCategoryFilter('all');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('income');
                  setCategoryFilter('all');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === 'income'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Khoản thu
              </button>
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('expense');
                  setCategoryFilter('all');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === 'expense'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Khoản chi
              </button>
            </div>
          </div>

          {/* Search & Dropdowns */}
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm diễn giải, người nộp/nhận..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <select
              aria-label="Lọc theo danh mục"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
            >
              <option value="all">Mọi danh mục</option>
              {availableCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo hình thức thanh toán"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
            >
              <option value="all">Mọi hình thức</option>
              <option value="cash">Tiền mặt</option>
              <option value="transfer">Chuyển khoản</option>
            </select>
          </div>
        </div>

        {/* Summary Strip for Current Filter */}
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span>
            Hiển thị <strong className="font-mono text-slate-900 tabular-nums">{filteredTransactions.length}</strong>{' '}
            chứng từ
          </span>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <span>
            Tổng thu:{' '}
            <strong className="font-mono text-emerald-700 tabular-nums">
              +{formatVND(totals.income)}
            </strong>
          </span>
          <span>
            Tổng chi:{' '}
            <strong className="font-mono text-red-600 tabular-nums">
              -{formatVND(totals.expense)}
            </strong>
          </span>
          <span>
            Chênh lệch:{' '}
            <strong
              className={`font-mono tabular-nums ${
                totals.net >= 0 ? 'text-slate-900' : 'text-red-600'
              }`}
            >
              {totals.net >= 0 ? '+' : ''}
              {formatVND(totals.net)}
            </strong>
          </span>
        </div>
      </section>

      {/* High-Density Ledger Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filteredTransactions.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-display text-base font-semibold text-slate-800">
              {transactions.length === 0
                ? 'Sổ thu chi đang trống'
                : 'Không tìm thấy giao dịch phù hợp bộ lọc'}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
              {transactions.length === 0
                ? 'Ghi nhận số dư tồn đầu kỳ hoặc khoản thu/chi đầu tiên để bắt đầu theo dõi quỹ Khoa Khám Bệnh.'
                : 'Thử chuyển sang "Toàn bộ sổ" hoặc xóa từ khóa tìm kiếm để xem các giao dịch khác.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {transactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setScope('all');
                    setTypeFilter('all');
                    setCategoryFilter('all');
                    setMethodFilter('all');
                    setSearchQuery('');
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Xóa bộ lọc
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenNew('expense')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Ghi thu / chi mới
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Touch-Friendly Stacked List (< md) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredTransactions.map((tx) => {
                const cat = categoryMap.get(tx.categoryId);
                return (
                  <div key={tx.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900">{tx.note}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{formatDateVN(tx.date)}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{cat?.name || 'Khác'}</span>
                          {tx.programName && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="font-medium text-teal-800">CT: {tx.programName}</span>
                            </>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatPaymentMethod(tx.paymentMethod)}
                          {tx.person ? ` · ${tx.person}` : ''}
                          {tx.staffContributionKey ? ' · Tự động từ quỹ nhân sự' : ''}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                            tx.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </p>
                        <div className="mt-1.5 inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(tx)}
                            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                            aria-label={`Chỉnh sửa giao dịch ${tx.note}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDelete(tx)}
                            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Xóa giao dịch ${tx.note}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop & Tablet High-Density Table (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3 font-medium whitespace-nowrap">Ngày</th>
                    <th className="px-4 py-3 font-medium">Loại</th>
                    <th className="px-4 py-3 font-medium">Danh mục &amp; Diễn giải</th>
                    <th className="px-4 py-3 font-medium">Người nộp / nhận</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Hình thức</th>
                    <th className="px-4 py-3 text-right font-medium whitespace-nowrap">Số tiền</th>
                    <th className="px-5 py-3 text-right font-medium whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.map((tx) => {
                    const cat = categoryMap.get(tx.categoryId);
                    return (
                      <tr key={tx.id} className="transition-colors hover:bg-slate-50/80">
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateVN(tx.date)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              tx.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                            }
                          >
                            {tx.type === 'income' ? 'Thu' : 'Chi'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{tx.note}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {cat?.name || 'Khác'}
                            {tx.programName && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-medium text-teal-800">
                                  Chương trình: {tx.programName}
                                </span>
                              </>
                            )}
                            {tx.staffContributionKey && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-teal-700">Liên kết đóng quỹ nhân sự</span>
                              </>
                            )}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {tx.person || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {formatPaymentMethod(tx.paymentMethod)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                            tx.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEdit(tx)}
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                              title="Chỉnh sửa giao dịch"
                              aria-label={`Chỉnh sửa giao dịch ${tx.note}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDelete(tx)}
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                              title="Xóa giao dịch"
                              aria-label={`Xóa giao dịch ${tx.note}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
