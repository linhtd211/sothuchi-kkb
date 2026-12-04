import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { BudgetStatusItem, Category, TransactionType } from '../types/fund';
import {
  formatInputDigits,
  formatMonthLabel,
  formatVND,
  parseVNDInput,
} from '../utils/format';

interface BudgetsViewProps {
  activeMonthKey: string;
  categories: Category[];
  budgetStatuses: BudgetStatusItem[];
  onSaveBudget: (
    categoryId: string,
    monthKey: string,
    amount: number,
    warningPercent: number
  ) => void;
  onRemoveBudget: (categoryId: string, monthKey: string) => void;
  onAddCategory: (name: string, type: TransactionType, description?: string) => void;
  onUpdateCategory: (id: string, patch: { name?: string; description?: string }) => void;
  onDeleteCategory: (id: string) => void;
}

export function BudgetsView({
  activeMonthKey,
  categories,
  budgetStatuses,
  onSaveBudget,
  onRemoveBudget,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
}: BudgetsViewProps) {
  const [subTab, setSubTab] = useState<'budgets' | 'categories'>('budgets');

  // Budget editor modal
  const [editingBudgetItem, setEditingBudgetItem] = useState<BudgetStatusItem | null>(null);
  const [limitStr, setLimitStr] = useState('');
  const [warningPercent, setWarningPercent] = useState(80);
  const [applyScope, setApplyScope] = useState<'default' | 'month'>('default');

  // Category creation / edit
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<TransactionType>('expense');
  const [catDesc, setCatDesc] = useState('');
  const [catError, setCatError] = useState('');

  const summary = useMemo(() => {
    let totalBudget = 0;
    let totalSpentInBudgeted = 0;
    let warningCount = 0;
    let exceededCount = 0;

    for (const item of budgetStatuses) {
      if (item.limitAmount > 0) {
        totalBudget += item.limitAmount;
        totalSpentInBudgeted += item.spentAmount;
      }
      if (item.status === 'warning') warningCount += 1;
      if (item.status === 'exceeded') exceededCount += 1;
    }

    return { totalBudget, totalSpentInBudgeted, warningCount, exceededCount };
  }, [budgetStatuses]);

  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === 'income'),
    [categories]
  );
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const openBudgetEditor = (item: BudgetStatusItem) => {
    setEditingBudgetItem(item);
    setLimitStr(item.limitAmount > 0 ? formatInputDigits(String(item.limitAmount)) : '');
    setWarningPercent(item.warningPercent || 80);
    setApplyScope(item.isMonthOverride ? 'month' : 'default');
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBudgetItem) return;
    const amount = parseVNDInput(limitStr);
    const targetMonthKey = applyScope === 'default' ? 'default' : activeMonthKey;
    onSaveBudget(editingBudgetItem.category.id, targetMonthKey, amount, warningPercent);
    setEditingBudgetItem(null);
  };

  const openAddCategoryModal = (type: TransactionType) => {
    setEditingCat(null);
    setCatType(type);
    setCatName('');
    setCatDesc('');
    setCatError('');
    setCatModalOpen(true);
  };

  const openEditCategoryModal = (cat: Category) => {
    setEditingCat(cat);
    setCatType(cat.type);
    setCatName(cat.name);
    setCatDesc(cat.description || '');
    setCatError('');
    setCatModalOpen(true);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      setCatError('Vui lòng nhập tên danh mục.');
      return;
    }
    if (editingCat) {
      onUpdateCategory(editingCat.id, { name: catName, description: catDesc });
    } else {
      onAddCategory(catName, catType, catDesc);
    }
    setCatModalOpen(false);
  };

  const renderStatusText = (item: BudgetStatusItem) => {
    if (item.status === 'exceeded') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          Vượt định mức ({Math.round(item.percentUsed)}%)
        </span>
      );
    }
    if (item.status === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          Sắp chạm ngưỡng ({Math.round(item.percentUsed)}%)
        </span>
      );
    }
    if (item.status === 'safe') {
      return (
        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          An toàn ({Math.round(item.percentUsed)}%)
        </span>
      );
    }
    return <span className="text-slate-400">Chưa đặt định mức</span>;
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('budgets')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'budgets'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Định mức ngân sách ({formatMonthLabel(activeMonthKey)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'categories'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Quản lý danh mục thu chi ({categories.length})
          </button>
        </div>

        {subTab === 'categories' && (
          <button
            type="button"
            onClick={() => openAddCategoryModal('expense')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm danh mục mới
          </button>
        )}
      </section>

      {subTab === 'budgets' ? (
        <>
          {/* Summary Strip */}
          <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Tổng định mức tháng ({formatMonthLabel(activeMonthKey)})
              </p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatVND(summary.totalBudget)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Đã chi trong nhóm có định mức</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatVND(summary.totalSpentInBudgeted)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Tình trạng kiểm soát</p>
              <p className="mt-1.5 text-sm font-semibold">
                {summary.exceededCount > 0 ? (
                  <span className="text-red-700">{summary.exceededCount} danh mục vượt định mức</span>
                ) : summary.warningCount > 0 ? (
                  <span className="text-amber-700">{summary.warningCount} danh mục sắp chạm ngưỡng</span>
                ) : summary.totalBudget > 0 ? (
                  <span className="text-emerald-700">Tất cả trong giới hạn an toàn</span>
                ) : (
                  <span className="font-normal text-slate-500">Chưa thiết lập hạn mức</span>
                )}
              </p>
            </div>
          </section>

          {/* Budget Progress List */}
          <section className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {budgetStatuses.map((item) => {
              const barColor =
                item.status === 'exceeded'
                  ? 'bg-red-600'
                  : item.status === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-teal-600';
              const clampedWidth = item.limitAmount > 0 ? Math.min(100, item.percentUsed) : 0;

              return (
                <div key={item.category.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        {item.category.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.category.description || 'Danh mục chi nội bộ'}
                        {item.limitAmount > 0 && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>
                              {item.isMonthOverride
                                ? `Áp dụng riêng ${formatMonthLabel(activeMonthKey)}`
                                : 'Áp dụng mặc định hàng tháng'}
                            </span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>Cảnh báo từ {item.warningPercent}%</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openBudgetEditor(item)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {item.limitAmount > 0 ? 'Điều chỉnh' : 'Đặt định mức'}
                      </button>
                      {item.limitAmount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onRemoveBudget(
                              item.category.id,
                              item.isMonthOverride ? activeMonthKey : 'default'
                            )
                          }
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          title="Gỡ định mức"
                          aria-label={`Gỡ định mức cho ${item.category.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress & Numbers */}
                  <div className="mt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div>{renderStatusText(item)}</div>
                      <div className="font-mono text-slate-700 tabular-nums">
                        Đã chi:{' '}
                        <strong className="text-slate-900">{formatVND(item.spentAmount)}</strong>
                        {item.limitAmount > 0 && (
                          <>
                            {' / '}
                            <span>{formatVND(item.limitAmount)}</span>
                            <span className="mx-2 text-slate-300">|</span>
                            <span
                              className={
                                item.remainingAmount < 0
                                  ? 'font-semibold text-red-700'
                                  : 'text-slate-600'
                              }
                            >
                              {item.remainingAmount < 0
                                ? `Vượt ${formatVND(Math.abs(item.remainingAmount))}`
                                : `Còn lại ${formatVND(item.remainingAmount)}`}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                        style={{ width: `${clampedWidth}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        </>
      ) : (
        /* Category Management Split */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Expense Categories */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Danh mục Khoản chi ({expenseCategories.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Phân loại khoa học các hoạt động chi tiêu của khoa
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAddCategoryModal('expense')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                + Thêm mục chi
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {expenseCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-start justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{cat.name}</p>
                    {cat.description && (
                      <p className="mt-0.5 text-xs text-slate-500">{cat.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditCategoryModal(cat)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Sửa danh mục ${cat.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Xóa danh mục ${cat.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Income Categories */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Danh mục Khoản thu ({incomeCategories.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Các nguồn thu quỹ nội bộ Khoa Khám Bệnh
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAddCategoryModal('income')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                + Thêm mục thu
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {incomeCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-start justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {cat.name}
                      {cat.isSystem && (
                        <span className="ml-2 text-xs font-normal text-teal-700">
                          · Liên kết hệ thống
                        </span>
                      )}
                    </p>
                    {cat.description && (
                      <p className="mt-0.5 text-xs text-slate-500">{cat.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditCategoryModal(cat)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Sửa danh mục ${cat.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {!cat.isSystem && (
                      <button
                        type="button"
                        onClick={() => onDeleteCategory(cat.id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Xóa danh mục ${cat.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Budget Limit Modal */}
      {editingBudgetItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingBudgetItem(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Định mức — {editingBudgetItem.category.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBudgetItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBudget} className="space-y-4 p-6">
              <div>
                <label htmlFor="budget-limit-amount" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Hạn mức chi tối đa (VNĐ)
                </label>
                <input
                  id="budget-limit-amount"
                  type="text"
                  inputMode="numeric"
                  value={limitStr}
                  onChange={(e) => setLimitStr(formatInputDigits(e.target.value))}
                  placeholder="VD: 2.000.000"
                  autoFocus
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Nhập 0 hoặc để trống nếu muốn bỏ giới hạn cho danh mục này.
                </p>
              </div>

              <div>
                <label htmlFor="budget-warn-pct" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Ngưỡng cảnh báo sớm (%)
                </label>
                <select
                  id="budget-warn-pct"
                  value={warningPercent}
                  onChange={(e) => setWarningPercent(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value={70}>Cảnh báo từ 70% định mức</option>
                  <option value={80}>Cảnh báo từ 80% định mức (Tiêu chuẩn)</option>
                  <option value={90}>Cảnh báo từ 90% định mức</option>
                </select>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-600">
                  Phạm vi áp dụng
                </span>
                <div className="space-y-2 text-xs text-slate-700">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="budget-scope"
                      checked={applyScope === 'default'}
                      onChange={() => setApplyScope('default')}
                      className="text-teal-700 focus:ring-teal-600"
                    />
                    Áp dụng mặc định cho mọi tháng
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="budget-scope"
                      checked={applyScope === 'month'}
                      onChange={() => setApplyScope('month')}
                      className="text-teal-700 focus:ring-teal-600"
                    />
                    Chỉ áp dụng riêng cho {formatMonthLabel(activeMonthKey)}
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingBudgetItem(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Lưu định mức
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Modal */}
      {catModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setCatModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingCat ? 'Chỉnh sửa danh mục' : 'Thêm danh mục thu / chi'}
              </h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4 p-6">
              {!editingCat && (
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-600">
                    Nhóm danh mục
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setCatType('expense')}
                      className={`rounded-md py-1.5 text-xs font-medium ${
                        catType === 'expense'
                          ? 'bg-white text-red-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Danh mục Chi
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatType('income')}
                      className={`rounded-md py-1.5 text-xs font-medium ${
                        catType === 'income'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Danh mục Thu
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="cat-name-input" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Tên danh mục
                </label>
                <input
                  id="cat-name-input"
                  type="text"
                  value={catName}
                  onChange={(e) => {
                    setCatName(e.target.value);
                    if (catError) setCatError('');
                  }}
                  placeholder="VD: Đào tạo & Tập huấn chuyên môn"
                  autoFocus
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cat-desc-input" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Mô tả ngắn (tùy chọn)
                </label>
                <input
                  id="cat-desc-input"
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Ghi chú phạm vi sử dụng danh mục..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              {catError && <p className="text-xs font-medium text-red-600">{catError}</p>}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  {editingCat ? 'Lưu thay đổi' : 'Tạo danh mục'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
