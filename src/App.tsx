import { useCallback, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  LayoutDashboard,
  Plus,
  ReceiptText,
  SlidersHorizontal,
  Users,
  WifiOff,
} from 'lucide-react';
import { BudgetsView } from './components/BudgetsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DashboardView } from './components/DashboardView';
import { PrintReport } from './components/PrintReport';
import { PWAInstallButton } from './components/PWAInstallButton';
import { computeReportMetrics, ReportsView } from './components/ReportsView';
import { StaffContributionsView } from './components/StaffContributionsView';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { computeBudgetStatuses, useFundStore } from './store/useFundStore';
import {
  FundData,
  NavigationTab,
  ReportScope,
  StaffMember,
  ToastMessage,
  Transaction,
  TransactionType,
} from './types/fund';
import {
  createId,
  formatMonthLabel,
  getCurrentMonthKey,
  getMonthKeyFromDate,
  shiftMonthKey,
} from './utils/format';

const NAV_ITEMS: {
  id: NavigationTab;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Tổng quan', mobileLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'ledger', label: 'Sổ thu chi', mobileLabel: 'Thu chi', icon: ReceiptText },
  { id: 'staff', label: 'Đóng quỹ nhân sự', mobileLabel: 'Nhân sự', icon: Users },
  { id: 'budgets', label: 'Định mức ngân sách', mobileLabel: 'Định mức', icon: SlidersHorizontal },
  { id: 'reports', label: 'Báo cáo & Sao lưu', mobileLabel: 'Báo cáo', icon: FileSpreadsheet },
];

export default function App() {
  const {
    data,
    isReady,
    updateSettings,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addStaff,
    updateStaff,
    deleteStaff,
    markStaffPaid,
    unmarkStaffPaid,
    markAllStaffPaidForMonth,
    upsertBudget,
    removeBudget,
    addCategory,
    updateCategory,
    deleteCategory,
    restoreFundData,
    resetAllData,
  } = useFundStore();

  const isOnline = useOnlineStatus();
  const currentMonthKey = getCurrentMonthKey();
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [activeMonthKey, setActiveMonthKey] = useState<string>(currentMonthKey);

  // Report period state (lifted so PrintReport always prints exact selected report period)
  const [reportScope, setReportScope] = useState<ReportScope>('month');
  const [reportMonthKey, setReportMonthKey] = useState<string>(currentMonthKey);
  const [reportQuarter, setReportQuarter] = useState<number>(
    Math.floor(new Date().getMonth() / 3) + 1
  );
  const [reportYear, setReportYear] = useState<number>(new Date().getFullYear());

  // Transaction Modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txDefaultType, setTxDefaultType] = useState<TransactionType>('expense');
  const [txDefaultCategoryId, setTxDefaultCategoryId] = useState<string | undefined>(undefined);

  // Confirmation Dialog state
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    destructive: boolean;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Xác nhận',
    destructive: false,
    onConfirm: () => {},
  });

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, variant: ToastMessage['variant'] = 'success') => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-2), { id, text, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const budgetStatuses = useMemo(
    () =>
      computeBudgetStatuses(
        data.categories,
        data.budgets,
        data.transactions,
        activeMonthKey
      ),
    [data.categories, data.budgets, data.transactions, activeMonthKey]
  );

  const reportBudgetStatuses = useMemo(
    () =>
      computeBudgetStatuses(
        data.categories,
        data.budgets,
        data.transactions,
        reportScope === 'month' ? reportMonthKey : activeMonthKey
      ),
    [data.categories, data.budgets, data.transactions, reportScope, reportMonthKey, activeMonthKey]
  );

  const printMetrics = useMemo(
    () =>
      computeReportMetrics(
        data.transactions,
        data.categories,
        reportScope,
        reportMonthKey,
        reportQuarter,
        reportYear
      ),
    [data.transactions, data.categories, reportScope, reportMonthKey, reportQuarter, reportYear]
  );

  const alertCount = useMemo(
    () => budgetStatuses.filter((b) => b.status === 'warning' || b.status === 'exceeded').length,
    [budgetStatuses]
  );

  const handleOpenNewTransaction = (type: TransactionType = 'expense', categoryId?: string) => {
    setEditingTx(null);
    setTxDefaultType(type);
    setTxDefaultCategoryId(categoryId);
    setTxModalOpen(true);
  };

  const handleEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setTxDefaultType(tx.type);
    setTxDefaultCategoryId(tx.categoryId);
    setTxModalOpen(true);
  };

  const handleSaveTransaction = async (
    payload: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    try {
      if (editingId) {
        await updateTransaction(editingId, payload);
        notify('Đã cập nhật giao dịch thành công.');
      } else {
        await addTransaction(payload);
        const txMonth = getMonthKeyFromDate(payload.date);
        if (txMonth && txMonth !== activeMonthKey) {
          setActiveMonthKey(txMonth);
        }
        notify(
          payload.type === 'income' ? 'Đã ghi nhận khoản thu mới.' : 'Đã ghi nhận khoản chi mới.'
        );
      }
      setTxModalOpen(false);
    } catch {
      notify('Không thể lưu giao dịch vào bộ nhớ thiết bị. Vui lòng thử lại.', 'error');
    }
  };

  const handleRequestDeleteTransaction = (tx: Transaction) => {
    setConfirmState({
      open: true,
      title: 'Xóa giao dịch khỏi sổ quỹ?',
      description: tx.staffContributionKey
        ? `Giao dịch "${tx.note}" được liên kết với danh sách đóng quỹ nhân sự. Xóa giao dịch này cũng sẽ chuyển trạng thái nhân sự tương ứng về "Chưa đóng".`
        : `Bạn có chắc muốn xóa giao dịch "${tx.note}"? Thao tác này sẽ cập nhật lại số dư quỹ ngay lập tức.`,
      confirmLabel: 'Xóa giao dịch',
      destructive: true,
      onConfirm: async () => {
        await deleteTransaction(tx.id);
        setConfirmState((prev) => ({ ...prev, open: false }));
        notify('Đã xóa giao dịch khỏi sổ thu chi.', 'warning');
      },
    });
  };

  const handleRequestDeleteStaff = (member: StaffMember) => {
    setConfirmState({
      open: true,
      title: `Xóa nhân sự ${member.name}?`,
      description:
        'Nhân sự sẽ bị gỡ khỏi bảng theo dõi đóng quỹ định kỳ. Các phiếu thu đã ghi nhận trước đây trong Sổ thu chi vẫn được giữ nguyên để đảm bảo khớp số dư.',
      confirmLabel: 'Xóa nhân sự',
      destructive: true,
      onConfirm: async () => {
        await deleteStaff(member.id);
        setConfirmState((prev) => ({ ...prev, open: false }));
        notify(`Đã xóa nhân sự ${member.name}.`, 'warning');
      },
    });
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await deleteCategory(id);
    if (!res.ok) {
      notify(res.reason || 'Không thể xóa danh mục.', 'error');
    } else {
      notify('Đã xóa danh mục.', 'warning');
    }
  };

  const handleRestoreData = async (restored: FundData) => {
    const res = await restoreFundData(restored);
    notify(res.message, res.ok ? 'success' : 'error');
  };

  const handleRequestResetAll = () => {
    setConfirmState({
      open: true,
      title: 'Đặt lại toàn bộ sổ quỹ về trống?',
      description:
        'Tất cả giao dịch thu chi, danh sách nhân sự, lịch sử đóng quỹ và định mức ngân sách sẽ bị xóa vĩnh viễn khỏi IndexedDB trên thiết bị này.',
      confirmLabel: 'Xóa toàn bộ dữ liệu',
      destructive: true,
      onConfirm: async () => {
        await resetAllData();
        setConfirmState((prev) => ({ ...prev, open: false }));
        notify('Đã đặt lại sổ quỹ trống ban đầu.', 'warning');
      },
    });
  };

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];

  const handleSwitchMonth = (nextMonthKey: string) => {
    setActiveMonthKey(nextMonthKey);
    if (reportScope === 'month') {
      setReportMonthKey(nextMonthKey);
    }
  };

  return (
    <>
      <div className="no-print flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        {/* Desktop Fixed Left Sidebar (256px, hidden on mobile where Bottom Tab Bar anchors thumb navigation) */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          {/* Brand Wordmark */}
          <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
            <img
              src="/icon.svg"
              alt="Quỹ Khoa Khám Bệnh"
              className="h-7 w-7 shrink-0 rounded-md"
            />
            <span className="truncate font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              {data.settings.departmentName}
            </span>
          </div>

          {/* Primary Navigation */}
          <nav className="flex-1 space-y-1 p-3" aria-label="Điều hướng chính">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex min-h-[42px] w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-teal-700' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'budgets' && alertCount > 0 && (
                    <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                      {alertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Local IndexedDB Storage & PWA Install */}
          <div className="space-y-3 border-t border-slate-200 px-4 py-4">
            <PWAInstallButton />
            <div className="px-1 text-xs text-slate-500">
              <p className="font-medium text-slate-700">Lưu trữ IndexedDB ngoại tuyến</p>
              <p className="mt-0.5 leading-relaxed">
                Hoạt động ổn định không cần kết nối mạng.
              </p>
            </div>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Compact Top App Bar (48px on mobile to keep sticky chrome ≤ 15%, 64px on desktop) */}
          <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/icon.svg"
                alt=""
                aria-hidden="true"
                className="h-6 w-6 shrink-0 rounded-md lg:hidden"
              />
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="hidden truncate text-slate-400 lg:inline">
                  {data.settings.departmentName}
                </span>
                <span className="hidden text-slate-300 lg:inline" aria-hidden="true">
                  /
                </span>
                <h1 className="truncate font-display text-sm font-semibold text-slate-900 whitespace-nowrap sm:text-base">
                  {activeNavMeta.label}
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleOpenNewTransaction('expense')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 sm:min-h-[40px] sm:px-4 sm:py-2 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Ghi thu / chi</span>
            </button>
          </header>

          {/* Non-intrusive Offline Banner when disconnected */}
          {!isOnline && (
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-6xl items-center gap-2">
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  Chế độ ngoại tuyến — Mọi thao tác đang được lưu trực tiếp vào IndexedDB trên thiết bị.
                </span>
              </div>
            </div>
          )}

          {/* Workspace Period Bar (Non-sticky on mobile to preserve ≥85% scrollable viewport) */}
          {activeTab !== 'reports' && (
            <div className="border-b border-slate-200 bg-white/80 px-4 py-2.5 sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="hidden text-xs font-medium text-slate-500 sm:inline">
                    Kỳ theo dõi:
                  </span>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => handleSwitchMonth(shiftMonthKey(activeMonthKey, -1))}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-l-lg text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
                      aria-label="Tháng trước"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="min-w-[106px] px-2 text-center font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatMonthLabel(activeMonthKey)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSwitchMonth(shiftMonthKey(activeMonthKey, 1))}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-r-lg text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
                      aria-label="Tháng sau"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  {activeMonthKey !== currentMonthKey && (
                    <button
                      type="button"
                      onClick={() => handleSwitchMonth(currentMonthKey)}
                      className="min-h-[36px] px-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
                    >
                      Tháng này
                    </button>
                  )}
                </div>

                <div className="text-xs text-slate-500">
                  Đơn vị: <span className="font-mono font-medium text-slate-700">VNĐ</span>
                </div>
              </div>
            </div>
          )}

          {/* Main Workspace Viewport (extra bottom padding on mobile for Fixed Bottom Tab Bar) */}
          <main className="flex-1 px-3.5 pt-4 pb-24 sm:px-6 sm:pt-6 lg:px-8 lg:pb-8">
            <div className="mx-auto max-w-6xl">
              {!isReady ? (
                <div className="space-y-4">
                  <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
                  <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
                </div>
              ) : (
                <>
                  {activeTab === 'dashboard' && (
                    <DashboardView
                      activeMonthKey={activeMonthKey}
                      transactions={data.transactions}
                      categories={data.categories}
                      staff={data.staff}
                      contributions={data.contributions}
                      budgetStatuses={budgetStatuses}
                      onOpenNewTransaction={handleOpenNewTransaction}
                      onNavigate={setActiveTab}
                    />
                  )}

                  {activeTab === 'ledger' && (
                    <TransactionsView
                      activeMonthKey={activeMonthKey}
                      transactions={data.transactions}
                      categories={data.categories}
                      onOpenNew={handleOpenNewTransaction}
                      onEdit={handleEditTransaction}
                      onRequestDelete={handleRequestDeleteTransaction}
                    />
                  )}

                  {activeTab === 'staff' && (
                    <StaffContributionsView
                      activeMonthKey={activeMonthKey}
                      settings={data.settings}
                      staff={data.staff}
                      contributions={data.contributions}
                      onAddStaff={async (m) => {
                        await addStaff(m);
                        notify(`Đã thêm nhân sự ${m.name}.`);
                      }}
                      onUpdateStaff={async (id, patch) => {
                        await updateStaff(id, patch);
                        notify('Đã cập nhật thông tin nhân sự.');
                      }}
                      onRequestDeleteStaff={handleRequestDeleteStaff}
                      onMarkPaid={async (staffId, mk, opts) => {
                        await markStaffPaid(staffId, mk, opts);
                        notify('Đã ghi nhận đóng quỹ và tự động tạo phiếu thu.');
                      }}
                      onUnmarkPaid={async (staffId, mk) => {
                        await unmarkStaffPaid(staffId, mk);
                        notify('Đã hủy xác nhận đóng quỹ và gỡ phiếu thu liên kết.', 'warning');
                      }}
                      onMarkAllPaid={async (mk, method) => {
                        await markAllStaffPaidForMonth(mk, method);
                        notify(`Đã ghi nhận hoàn thành đóng quỹ cho tất cả nhân sự (${formatMonthLabel(mk)}).`);
                      }}
                      onUpdateDefaultAmount={async (amount) => {
                        await updateSettings({ defaultMonthlyContribution: amount });
                        notify('Đã cập nhật mức đóng quỹ chung hàng tháng.');
                      }}
                    />
                  )}

                  {activeTab === 'budgets' && (
                    <BudgetsView
                      activeMonthKey={activeMonthKey}
                      categories={data.categories}
                      budgetStatuses={budgetStatuses}
                      onSaveBudget={async (catId, mk, amount, warnPct) => {
                        await upsertBudget(catId, mk, amount, warnPct);
                        notify(amount > 0 ? 'Đã lưu định mức ngân sách.' : 'Đã gỡ định mức ngân sách.');
                      }}
                      onRemoveBudget={async (catId, mk) => {
                        await removeBudget(catId, mk);
                        notify('Đã gỡ định mức danh mục.', 'warning');
                      }}
                      onAddCategory={async (name, type, desc) => {
                        await addCategory(name, type, desc);
                        notify(`Đã thêm danh mục "${name}".`);
                      }}
                      onUpdateCategory={async (id, patch) => {
                        await updateCategory(id, patch);
                        notify('Đã cập nhật danh mục.');
                      }}
                      onDeleteCategory={handleDeleteCategory}
                    />
                  )}

                  {activeTab === 'reports' && (
                    <ReportsView
                      data={data}
                      reportScope={reportScope}
                      reportMonthKey={reportMonthKey}
                      reportQuarter={reportQuarter}
                      reportYear={reportYear}
                      onChangeReportScope={setReportScope}
                      onChangeReportMonthKey={setReportMonthKey}
                      onChangeReportQuarter={setReportQuarter}
                      onChangeReportYear={setReportYear}
                      budgetStatuses={reportBudgetStatuses}
                      onUpdateSettings={updateSettings}
                      onRestoreFundData={handleRestoreData}
                      onRequestResetAll={handleRequestResetAll}
                      onNotify={notify}
                    />
                  )}
                </>
              )}
            </div>
          </main>
        </div>

        {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Ergonomics, 56px height + safe-area) */}
        <nav
          aria-label="Thanh điều hướng di động"
          className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden"
        >
          <div className="grid h-14 grid-cols-5 items-stretch">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                    isActive ? 'text-teal-700' : 'text-slate-500 active:text-slate-900'
                  }`}
                >
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.8} />
                    {item.id === 'budgets' && alertCount > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 font-mono text-[10px] font-bold text-amber-700 tabular-nums">
                        {alertCount}
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate text-[10px] font-medium tracking-tight whitespace-nowrap">
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Modals */}
        <TransactionModal
          open={txModalOpen}
          editingTransaction={editingTx}
          defaultType={txDefaultType}
          defaultCategoryId={txDefaultCategoryId}
          activeMonthKey={activeMonthKey}
          categories={data.categories}
          transactions={data.transactions}
          budgets={data.budgets}
          onSave={handleSaveTransaction}
          onClose={() => setTxModalOpen(false)}
        />

        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
        />

        {/* Toast Stack (positioned above mobile bottom nav bar) */}
        {toasts.length > 0 && (
          <div
            className="fixed right-3 bottom-18 left-3 z-50 flex flex-col gap-2 sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-sm"
            role="status"
            aria-live="polite"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`rounded-lg border px-4 py-2.5 text-xs font-medium shadow-md ${
                  toast.variant === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : toast.variant === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-teal-200 bg-white text-slate-900'
                }`}
              >
                {toast.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Print-Only A4 Financial Statement */}
      <PrintReport
        settings={data.settings}
        periodLabel={printMetrics.bounds.label}
        openingBalance={printMetrics.openingBalance}
        totalIncome={printMetrics.totalIncome}
        totalExpense={printMetrics.totalExpense}
        closingBalance={printMetrics.closingBalance}
        transactions={printMetrics.periodTransactions}
        categories={data.categories}
      />
    </>
  );
}
