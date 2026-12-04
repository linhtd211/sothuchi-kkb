import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { HEALTH_PROGRAM_CATEGORY_ID } from '../db/fundDb';
import {
  BudgetLimit,
  Category,
  PaymentMethod,
  Transaction,
  TransactionType,
} from '../types/fund';
import {
  formatInputDigits,
  formatMonthLabel,
  formatVND,
  getMonthKeyFromDate,
  getTodayISO,
  parseVNDInput,
} from '../utils/format';

interface TransactionModalProps {
  open: boolean;
  editingTransaction?: Transaction | null;
  defaultType?: TransactionType;
  defaultCategoryId?: string;
  activeMonthKey: string;
  categories: Category[];
  transactions: Transaction[];
  budgets: BudgetLimit[];
  onSave: (payload: Omit<Transaction, 'id' | 'createdAt'>, editingId?: string) => void;
  onClose: () => void;
}

export function TransactionModal({
  open,
  editingTransaction,
  defaultType = 'expense',
  defaultCategoryId,
  activeMonthKey,
  categories,
  transactions,
  budgets,
  onSave,
  onClose,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>(defaultType);
  const [amountStr, setAmountStr] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [categoryId, setCategoryId] = useState('');
  const [programName, setProgramName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [person, setPerson] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const isHealthProgramCategory = categoryId === HEALTH_PROGRAM_CATEGORY_ID;

  useEffect(() => {
    if (!open) return;
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountStr(formatInputDigits(String(editingTransaction.amount)));
      setDate(editingTransaction.date);
      setCategoryId(editingTransaction.categoryId);
      setProgramName(editingTransaction.programName || '');
      setPaymentMethod(editingTransaction.paymentMethod);
      setPerson(editingTransaction.person);
      setNote(editingTransaction.note);
      setError('');
      return;
    }

    setType(defaultType);
    setAmountStr('');
    const today = getTodayISO();
    setDate(today.startsWith(activeMonthKey) ? today : `${activeMonthKey}-01`);
    const typeCats = categories.filter((c) => c.type === defaultType);
    const initialCat =
      defaultCategoryId && typeCats.some((c) => c.id === defaultCategoryId)
        ? defaultCategoryId
        : typeCats[0]?.id || '';
    setCategoryId(initialCat);
    setProgramName('');
    setPaymentMethod('cash');
    setPerson('');
    setNote('');
    setError('');
  }, [open, editingTransaction, defaultType, defaultCategoryId, activeMonthKey, categories]);

  // Keep categoryId valid when switching type
  useEffect(() => {
    if (!open) return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id || '');
    }
  }, [filteredCategories, categoryId, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const numericAmount = parseVNDInput(amountStr);

  // Real-time budget impact preview for expense entries
  const budgetWarning = useMemo(() => {
    if (type !== 'expense' || !categoryId || numericAmount <= 0 || !date) return null;
    const txMonth = getMonthKeyFromDate(date);
    const monthBudget = budgets.find(
      (b) => b.categoryId === categoryId && b.monthKey === txMonth
    );
    const defaultBudget = budgets.find(
      (b) => b.categoryId === categoryId && b.monthKey === 'default'
    );
    const limit = monthBudget || defaultBudget;
    if (!limit || limit.amount <= 0) return null;

    const currentSpent = transactions
      .filter(
        (t) =>
          t.type === 'expense' &&
          t.categoryId === categoryId &&
          getMonthKeyFromDate(t.date) === txMonth &&
          t.id !== editingTransaction?.id
      )
      .reduce((sum, t) => sum + t.amount, 0);

    const projected = currentSpent + numericAmount;
    const pct = (projected / limit.amount) * 100;

    if (pct >= 100) {
      return {
        level: 'exceeded' as const,
        message: `Khoản chi này sẽ nâng tổng chi ${formatMonthLabel(txMonth)} lên ${formatVND(projected)} (${Math.round(pct)}% định mức ${formatVND(limit.amount)}), vượt ${formatVND(projected - limit.amount)}.`,
      };
    }
    if (pct >= limit.warningPercent) {
      return {
        level: 'warning' as const,
        message: `Khoản chi này nâng tổng chi ${formatMonthLabel(txMonth)} lên ${formatVND(projected)} (${Math.round(pct)}% định mức ${formatVND(limit.amount)}).`,
      };
    }
    return null;
  }, [type, categoryId, numericAmount, date, budgets, transactions, editingTransaction?.id]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0) {
      setError('Vui lòng nhập số tiền lớn hơn 0.');
      return;
    }
    if (!date) {
      setError('Vui lòng chọn ngày chứng từ.');
      return;
    }
    if (!categoryId) {
      setError('Vui lòng chọn danh mục.');
      return;
    }
    if (isHealthProgramCategory && !programName.trim()) {
      setError('Vui lòng ghi chú cụ thể tên chương trình y tế.');
      return;
    }
    const finalNote =
      note.trim() ||
      (isHealthProgramCategory ? `Hoạt động chương trình: ${programName.trim()}` : '');
    if (!finalNote) {
      setError('Vui lòng nhập diễn giải nội dung khoản thu/chi.');
      return;
    }

    onSave(
      {
        type,
        amount: numericAmount,
        date,
        categoryId,
        programName: isHealthProgramCategory ? programName.trim() : undefined,
        paymentMethod,
        person: person.trim(),
        note: finalNote,
        staffContributionKey: editingTransaction?.staffContributionKey,
      },
      editingTransaction?.id
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5 sm:px-6 sm:py-4">
          <h2 id="tx-modal-title" className="font-display text-base font-semibold text-slate-900 sm:text-lg">
            {editingTransaction ? 'Chỉnh sửa giao dịch' : 'Ghi nhận thu / chi mới'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng biểu mẫu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5 pb-safe sm:p-6">
          {/* Segmented type selector */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Loại giao dịch
            </label>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                disabled={Boolean(editingTransaction?.staffContributionKey)}
                onClick={() => setType('expense')}
                className={`rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  type === 'expense'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                } disabled:opacity-50`}
              >
                Khoản chi (-)
              </button>
              <button
                type="button"
                disabled={Boolean(editingTransaction?.staffContributionKey)}
                onClick={() => setType('income')}
                className={`rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  type === 'income'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                } disabled:opacity-50`}
              >
                Khoản thu (+)
              </button>
            </div>
          </div>

          {/* Amount & Date */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-amount" className="mb-1.5 block text-xs font-medium text-slate-600">
                Số tiền (VNĐ)
              </label>
              <div className="relative">
                <input
                  id="tx-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountStr}
                  onChange={(e) => {
                    setAmountStr(formatInputDigits(e.target.value));
                    if (error) setError('');
                  }}
                  placeholder="0"
                  autoFocus
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-10 pl-3 font-mono text-sm font-semibold text-slate-900 tabular-nums transition-colors focus:border-teal-600 focus:outline-none"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs text-slate-400">
                  ₫
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="tx-date" className="mb-1.5 block text-xs font-medium text-slate-600">
                Ngày phát sinh
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Category & Payment Method */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-category" className="mb-1.5 block text-xs font-medium text-slate-600">
                Danh mục
              </label>
              <select
                id="tx-category"
                value={categoryId}
                disabled={Boolean(editingTransaction?.staffContributionKey)}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 transition-colors focus:border-teal-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
              >
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tx-method" className="mb-1.5 block text-xs font-medium text-slate-600">
                Hình thức thanh toán
              </label>
              <select
                id="tx-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 transition-colors focus:border-teal-600 focus:outline-none"
              >
                <option value="cash">Tiền mặt</option>
                <option value="transfer">Chuyển khoản</option>
              </select>
            </div>
          </div>

          {/* Dedicated Program Note Input for Health Programs Category */}
          {isHealthProgramCategory && (
            <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-3.5">
              <label
                htmlFor="tx-program-name"
                className="mb-1.5 block text-xs font-semibold text-teal-900"
              >
                Ghi chú tên chương trình y tế *
              </label>
              <input
                id="tx-program-name"
                type="text"
                value={programName}
                onChange={(e) => {
                  setProgramName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="VD: Khám sức khỏe định kỳ, Tiêm chủng mở rộng, Chương trình tăng huyết áp..."
                className="min-h-[42px] w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-600 focus:outline-none"
              />
            </div>
          )}

          {/* Person */}
          <div>
            <label htmlFor="tx-person" className="mb-1.5 block text-xs font-medium text-slate-600">
              {type === 'income' ? 'Người nộp / Nguồn thu' : 'Người nhận / Đơn vị chi trả'}
            </label>
            <input
              id="tx-person"
              type="text"
              value={person}
              onChange={(e) => setPerson(e.target.value)}
              placeholder={
                type === 'income'
                  ? 'VD: Tập thể Khoa Khám Bệnh, BS. Nguyễn Văn A...'
                  : 'VD: Văn phòng phẩm Hồng Hà, Điều dưỡng Trần Thị B...'
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-600 focus:outline-none"
            />
          </div>

          {/* Note */}
          <div>
            <label htmlFor="tx-note" className="mb-1.5 block text-xs font-medium text-slate-600">
              {isHealthProgramCategory ? 'Diễn giải chi tiết (tùy chọn)' : 'Diễn giải nội dung'}
            </label>
            <textarea
              id="tx-note"
              rows={2}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (error) setError('');
              }}
              placeholder={
                type === 'income'
                  ? 'VD: Bàn giao tồn quỹ đầu kỳ tháng 12, thưởng thi đua...'
                  : 'VD: Mua 5 ram giấy A4 và bút bi cho các phòng khám...'
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-600 focus:outline-none"
            />
          </div>

          {/* Real-time Budget Alert Preview */}
          {budgetWarning && (
            <div
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs leading-relaxed ${
                budgetWarning.level === 'exceeded'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-semibold">
                  {budgetWarning.level === 'exceeded'
                    ? 'Cảnh báo vượt định mức: '
                    : 'Lưu ý sắp chạm định mức: '}
                </span>
                {budgetWarning.message}
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              {editingTransaction ? 'Lưu thay đổi' : 'Lưu giao dịch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
