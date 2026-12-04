import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Plus,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BudgetStatusItem,
  Category,
  NavigationTab,
  StaffContribution,
  StaffMember,
  Transaction,
  TransactionType,
} from '../types/fund';
import {
  formatCompactVND,
  formatDateVN,
  formatMonthLabel,
  formatPaymentMethod,
  formatVND,
  getMonthKeyFromDate,
  shiftMonthKey,
} from '../utils/format';

interface DashboardViewProps {
  activeMonthKey: string;
  transactions: Transaction[];
  categories: Category[];
  staff: StaffMember[];
  contributions: StaffContribution[];
  budgetStatuses: BudgetStatusItem[];
  onOpenNewTransaction: (type?: TransactionType, categoryId?: string) => void;
  onNavigate: (tab: NavigationTab) => void;
}

export function DashboardView({
  activeMonthKey,
  transactions,
  categories,
  staff,
  contributions,
  budgetStatuses,
  onOpenNewTransaction,
  onNavigate,
}: DashboardViewProps) {
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  // Financial aggregates
  const stats = useMemo(() => {
    let totalAllIncome = 0;
    let totalAllExpense = 0;
    let monthIncome = 0;
    let monthExpense = 0;
    const monthExpenseByCat = new Map<string, number>();

    for (const tx of transactions) {
      if (tx.type === 'income') {
        totalAllIncome += tx.amount;
      } else {
        totalAllExpense += tx.amount;
      }

      if (getMonthKeyFromDate(tx.date) === activeMonthKey) {
        if (tx.type === 'income') {
          monthIncome += tx.amount;
        } else {
          monthExpense += tx.amount;
          monthExpenseByCat.set(
            tx.categoryId,
            (monthExpenseByCat.get(tx.categoryId) || 0) + tx.amount
          );
        }
      }
    }

    const activeStaff = staff.filter((s) => s.active);
    const paidCount = activeStaff.filter((m) =>
      contributions.some((c) => c.staffId === m.id && c.monthKey === activeMonthKey)
    ).length;

    const expenseBreakdown = Array.from(monthExpenseByCat.entries())
      .map(([catId, amount]) => ({
        categoryId: catId,
        name: categoryMap.get(catId) || 'Khác',
        amount,
        share: monthExpense > 0 ? (amount / monthExpense) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      currentBalance: totalAllIncome - totalAllExpense,
      monthIncome,
      monthExpense,
      monthNet: monthIncome - monthExpense,
      activeStaffCount: activeStaff.length,
      paidCount,
      expenseBreakdown,
    };
  }, [transactions, activeMonthKey, staff, contributions, categoryMap]);

  // 6-month trend ending at activeMonthKey
  const sixMonthData = useMemo(() => {
    const keys = [-5, -4, -3, -2, -1, 0].map((offset) => shiftMonthKey(activeMonthKey, offset));
    return keys.map((mk) => {
      let thu = 0;
      let chi = 0;
      for (const tx of transactions) {
        if (getMonthKeyFromDate(tx.date) === mk) {
          if (tx.type === 'income') thu += tx.amount;
          else chi += tx.amount;
        }
      }
      const [y, m] = mk.split('-');
      return {
        monthKey: mk,
        label: `T${parseInt(m, 10)}/${y.slice(2)}`,
        thu,
        chi,
      };
    });
  }, [transactions, activeMonthKey]);

  const recentTransactions = useMemo(() => {
    return transactions
      .filter((tx) => getMonthKeyFromDate(tx.date) === activeMonthKey)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);
  }, [transactions, activeMonthKey]);

  const alertBudgets = useMemo(
    () =>
      budgetStatuses.filter((b) => b.status === 'exceeded' || b.status === 'warning'),
    [budgetStatuses]
  );

  const isCompletelyEmpty =
    transactions.length === 0 &&
    staff.length === 0 &&
    budgetStatuses.every((b) => b.limitAmount === 0);

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Summary Strip — 2x2 compact grid on mobile, 4-column bar on desktop */}
      <section
        aria-label="Chỉ số quỹ tổng quan"
        className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x lg:divide-slate-200"
      >
        <div className="border-r border-b border-slate-200 p-3.5 sm:p-5 lg:border-r-0 lg:border-b-0">
          <p className="text-[11px] font-medium text-slate-500 sm:text-xs">Tồn quỹ hiện tại</p>
          <p
            className={`mt-1.5 font-mono text-lg font-semibold tracking-tight tabular-nums sm:mt-2 sm:text-2xl ${
              stats.currentBalance < 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatVND(stats.currentBalance)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 sm:mt-1.5 sm:text-xs">
            Lũy kế · {transactions.length} giao dịch
          </p>
        </div>

        <div className="border-b border-slate-200 p-3.5 sm:p-5 lg:border-b-0">
          <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
            Thu {formatMonthLabel(activeMonthKey)}
          </p>
          <p className="mt-1.5 font-mono text-lg font-semibold tracking-tight text-emerald-700 tabular-nums sm:mt-2 sm:text-2xl">
            {formatVND(stats.monthIncome)}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-500 sm:mt-1.5 sm:text-xs">
            Lệch:{' '}
            <span
              className={`font-mono font-medium tabular-nums ${
                stats.monthNet >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {stats.monthNet >= 0 ? '+' : ''}
              {formatVND(stats.monthNet)}
            </span>
          </p>
        </div>

        <div className="border-r border-slate-200 p-3.5 sm:p-5 lg:border-r-0">
          <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
            Chi {formatMonthLabel(activeMonthKey)}
          </p>
          <p className="mt-1.5 font-mono text-lg font-semibold tracking-tight text-red-600 tabular-nums sm:mt-2 sm:text-2xl">
            {formatVND(stats.monthExpense)}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-500 sm:mt-1.5 sm:text-xs">
            {alertBudgets.length > 0
              ? `${alertBudgets.length} mục cảnh báo`
              : 'Trong định mức'}
          </p>
        </div>

        <div className="p-3.5 sm:p-5">
          <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
            Đóng quỹ nhân sự
          </p>
          <p className="mt-1.5 font-mono text-lg font-semibold tracking-tight text-teal-700 tabular-nums sm:mt-2 sm:text-2xl">
            {stats.paidCount}/{stats.activeStaffCount}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-500 sm:mt-1.5 sm:text-xs">
            {stats.activeStaffCount === 0
              ? 'Chưa có nhân sự'
              : `Đạt ${Math.round((stats.paidCount / stats.activeStaffCount) * 100)}%`}
          </p>
        </div>
      </section>

      {/* Budget Alert Banner (Only rendered when warnings/exceeded exist) */}
      {alertBudgets.length > 0 && (
        <section
          aria-label="Cảnh báo định mức ngân sách"
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-amber-950">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <h2 className="font-display text-sm font-semibold">
                Cảnh báo định mức chi tiêu ({formatMonthLabel(activeMonthKey)})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:text-teal-900 whitespace-nowrap shrink-0"
            >
              Xem định mức
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 divide-y divide-amber-200/70 border-t border-amber-200/70">
            {alertBudgets.map((item) => (
              <div
                key={item.category.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`font-semibold ${
                      item.status === 'exceeded' ? 'text-red-700' : 'text-amber-800'
                    }`}
                  >
                    {item.status === 'exceeded' ? 'Vượt định mức' : 'Sắp chạm ngưỡng'}
                  </span>
                  <span className="text-amber-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-slate-900">{item.category.name}</span>
                </div>
                <div className="font-mono text-slate-700 tabular-nums">
                  Đã chi <span className="font-semibold text-slate-900">{formatVND(item.spentAmount)}</span> /{' '}
                  {formatVND(item.limitAmount)} ({Math.round(item.percentUsed)}%)
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Zero-State Quick Onboarding Panel when ledger is brand new */}
      {isCompletelyEmpty && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Sổ quỹ Khoa Khám Bệnh đã sẵn sàng để khởi tạo
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Dữ liệu được lưu tự động trực tiếp trên thiết bị này. Bạn có thể bắt đầu theo 3 bước
              khoa học dưới đây để thiết lập sổ quỹ thực tế cho khoa.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
            <div className="pt-5 pb-4 md:pt-5 md:pr-6 md:pb-1">
              <p className="font-mono text-xs font-medium text-teal-700">01</p>
              <h3 className="mt-1 font-display text-sm font-semibold text-slate-900">
                Nhập tồn quỹ đầu kỳ hoặc giao dịch đầu tiên
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Ghi nhận số tiền bàn giao đầu kỳ (nếu có) hoặc khoản thu chi phát sinh hôm nay.
              </p>
              <button
                type="button"
                onClick={() => onOpenNewTransaction('income')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Ghi khoản thu đầu tiên
              </button>
            </div>

            <div className="py-4 md:px-6 md:pt-5 md:pb-1">
              <p className="font-mono text-xs font-medium text-teal-700">02</p>
              <h3 className="mt-1 font-display text-sm font-semibold text-slate-900">
                Tạo danh sách nhân sự đóng quỹ
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Thêm bác sĩ, điều dưỡng, hộ lý để theo dõi đóng quỹ từng tháng và tự động ghi phiếu thu.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('staff')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Users className="h-3.5 w-3.5" />
                Thêm nhân sự khoa
              </button>
            </div>

            <div className="pt-4 pb-1 md:pt-5 md:pl-6">
              <p className="font-mono text-xs font-medium text-teal-700">03</p>
              <h3 className="mt-1 font-display text-sm font-semibold text-slate-900">
                Đặt định mức ngân sách chi tiêu
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Cài đặt hạn mức theo danh mục chi để hệ thống tự động cảnh báo khi đạt 80% hoặc vượt mức.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Thiết lập định mức
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Analytics Row: 6-Month Cashflow Chart + Category Expense Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 6-Month Cashflow Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Biến động thu chi 6 tháng gần nhất
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                So sánh tổng thu và tổng chi theo từng tháng (Đơn vị: VNĐ)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-teal-600" aria-hidden="true" />
                Khoản thu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-400" aria-hidden="true" />
                Khoản chi
              </span>
            </div>
          </div>

          <div className="mt-5 h-64 w-full">
            {sixMonthData.every((d) => d.thu === 0 && d.chi === 0) ? (
              <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center">
                <p className="text-sm font-medium text-slate-600">
                  Chưa có dữ liệu dòng tiền trong 6 tháng này
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Biểu đồ cột thu chi sẽ tự động hiển thị ngay khi bạn ghi giao dịch đầu tiên.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sixMonthData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748B', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => formatCompactVND(Number(v))}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    width={56}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatVND(Number(value)),
                      name === 'thu' ? 'Tổng thu' : 'Tổng chi',
                    ]}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="thu" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="chi" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Expense Breakdown by Category */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Cơ cấu chi tiêu {formatMonthLabel(activeMonthKey)}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Phân bổ tỷ trọng theo danh mục chi
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Định mức
            </button>
          </div>

          <div className="mt-5">
            {stats.expenseBreakdown.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center">
                <p className="text-sm font-medium text-slate-600">
                  Chưa phát sinh khoản chi trong {formatMonthLabel(activeMonthKey)}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenNewTransaction('expense')}
                  className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  + Ghi khoản chi
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {stats.expenseBreakdown.map((item) => (
                  <div key={item.categoryId}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-800">{item.name}</span>
                      <span className="shrink-0 font-mono text-slate-700 tabular-nums">
                        {formatVND(item.amount)}{' '}
                        <span className="text-slate-400">({Math.round(item.share)}%)</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-600 transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(2, item.share))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Transactions Table for Selected Month */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Giao dịch gần đây ({formatMonthLabel(activeMonthKey)})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
          >
            Xem toàn bộ sổ thu chi
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm text-slate-600">
              Chưa có giao dịch nào trong {formatMonthLabel(activeMonthKey)}.
            </p>
            <button
              type="button"
              onClick={() => onOpenNewTransaction('expense')}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Ghi giao dịch đầu tiên
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Ngày</th>
                  <th className="px-4 py-2.5 font-medium">Diễn giải &amp; Danh mục</th>
                  <th className="px-4 py-2.5 font-medium">Người nộp / nhận</th>
                  <th className="px-5 py-2.5 text-right font-medium">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTransactions.map((tx) => (
                  <tr key={tx.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateVN(tx.date)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{tx.note}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {categoryMap.get(tx.categoryId) || 'Khác'}
                        {tx.programName && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-medium text-teal-800">CT: {tx.programName}</span>
                          </>
                        )}
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        {formatPaymentMethod(tx.paymentMethod)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {tx.person || '—'}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                        tx.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatVND(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
