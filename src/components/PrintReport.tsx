import { Category, DepartmentSettings, Transaction } from '../types/fund';
import { formatDateVN, formatPaymentMethod, formatVND, getTodayISO } from '../utils/format';

export interface PrintReportProps {
  settings: DepartmentSettings;
  periodLabel: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  transactions: Transaction[];
  categories: Category[];
}

export function PrintReport({
  settings,
  periodLabel,
  openingBalance,
  totalIncome,
  totalExpense,
  closingBalance,
  transactions,
  categories,
}: PrintReportProps) {
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const incomeByCat = new Map<string, number>();
  const expenseByCat = new Map<string, number>();

  for (const tx of transactions) {
    const name = categoryMap.get(tx.categoryId) || 'Khác';
    if (tx.type === 'income') {
      incomeByCat.set(name, (incomeByCat.get(name) || 0) + tx.amount);
    } else {
      expenseByCat.set(name, (expenseByCat.get(name) || 0) + tx.amount);
    }
  }

  const sortedTx = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="print-only bg-white text-slate-900">
      {/* Header */}
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
        <div>
          {settings.hospitalName && (
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {settings.hospitalName}
            </p>
          )}
          <p className="font-display text-base font-bold uppercase text-slate-900">
            {settings.departmentName}
          </p>
        </div>
        <div className="text-right text-xs text-slate-600">
          <p>Ngày lập biểu: {formatDateVN(getTodayISO())}</p>
          <p>Đơn vị tính: Việt Nam Đồng (VNĐ)</p>
        </div>
      </div>

      {/* Report Title */}
      <div className="my-6 text-center">
        <h1 className="font-display text-xl font-bold uppercase text-slate-900">
          Báo Cáo Tổng Hợp Thu Chi Quỹ Nội Bộ
        </h1>
        <p className="mt-1 text-sm font-medium text-slate-700">Kỳ báo cáo: {periodLabel}</p>
      </div>

      {/* Summary Balance Table */}
      <table className="mb-6 w-full border-collapse border border-slate-300 text-xs">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-3 py-2 text-left font-semibold">
              Chỉ tiêu tài chính
            </th>
            <th className="border border-slate-300 px-3 py-2 text-right font-semibold">
              Số tiền (VNĐ)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-slate-300 px-3 py-2">1. Tồn quỹ đầu kỳ</td>
            <td className="border border-slate-300 px-3 py-2 text-right font-mono tabular-nums">
              {formatVND(openingBalance)}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 px-3 py-2">2. Tổng thu trong kỳ</td>
            <td className="border border-slate-300 px-3 py-2 text-right font-mono tabular-nums">
              {formatVND(totalIncome)}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 px-3 py-2">3. Tổng chi trong kỳ</td>
            <td className="border border-slate-300 px-3 py-2 text-right font-mono tabular-nums">
              {formatVND(totalExpense)}
            </td>
          </tr>
          <tr className="bg-slate-50 font-semibold">
            <td className="border border-slate-300 px-3 py-2">
              4. Tồn quỹ cuối kỳ (1 + 2 - 3)
            </td>
            <td className="border border-slate-300 px-3 py-2 text-right font-mono tabular-nums">
              {formatVND(closingBalance)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Category Breakdown */}
      <div className="mb-6 grid grid-cols-2 gap-4">
        <div>
          <h2 className="mb-2 font-display text-xs font-bold uppercase text-slate-800">
            Tổng hợp khoản thu theo danh mục
          </h2>
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <tbody>
              {incomeByCat.size === 0 ? (
                <tr>
                  <td className="border border-slate-300 px-2.5 py-2 text-slate-500">
                    Không có khoản thu trong kỳ
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2 text-right font-mono">0 ₫</td>
                </tr>
              ) : (
                Array.from(incomeByCat.entries()).map(([name, val]) => (
                  <tr key={name}>
                    <td className="border border-slate-300 px-2.5 py-1.5">{name}</td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                      {formatVND(val)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div>
          <h2 className="mb-2 font-display text-xs font-bold uppercase text-slate-800">
            Tổng hợp khoản chi theo danh mục
          </h2>
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <tbody>
              {expenseByCat.size === 0 ? (
                <tr>
                  <td className="border border-slate-300 px-2.5 py-2 text-slate-500">
                    Không có khoản chi trong kỳ
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2 text-right font-mono">0 ₫</td>
                </tr>
              ) : (
                Array.from(expenseByCat.entries()).map(([name, val]) => (
                  <tr key={name}>
                    <td className="border border-slate-300 px-2.5 py-1.5">{name}</td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono tabular-nums">
                      {formatVND(val)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Ledger */}
      <h2 className="mb-2 font-display text-xs font-bold uppercase text-slate-800">
        Bảng kê chi tiết thu chi ({sortedTx.length} chứng từ)
      </h2>
      <table className="mb-10 w-full border-collapse border border-slate-300 text-[11px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-2 py-1.5 text-center">STT</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left">Ngày</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left">Danh mục &amp; Diễn giải</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left">Người nộp/nhận</th>
            <th className="border border-slate-300 px-2 py-1.5 text-right">Thu (VNĐ)</th>
            <th className="border border-slate-300 px-2 py-1.5 text-right">Chi (VNĐ)</th>
          </tr>
        </thead>
        <tbody>
          {sortedTx.length === 0 ? (
            <tr>
              <td colSpan={6} className="border border-slate-300 px-3 py-4 text-center text-slate-500">
                Không phát sinh giao dịch nào trong kỳ báo cáo.
              </td>
            </tr>
          ) : (
            sortedTx.map((tx, idx) => (
              <tr key={tx.id}>
                <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                  {idx + 1}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 font-mono whitespace-nowrap">
                  {formatDateVN(tx.date)}
                </td>
                <td className="border border-slate-300 px-2 py-1.5">
                  <div className="font-medium">{tx.note}</div>
                  <div className="text-[10px] text-slate-500">
                    {categoryMap.get(tx.categoryId) || 'Khác'}
                    {tx.programName ? ` · CT: ${tx.programName}` : ''} ·{' '}
                    {formatPaymentMethod(tx.paymentMethod)}
                  </div>
                </td>
                <td className="border border-slate-300 px-2 py-1.5">{tx.person || '—'}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums">
                  {tx.type === 'income' ? formatVND(tx.amount, false) : ''}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums">
                  {tx.type === 'expense' ? formatVND(tx.amount, false) : ''}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Official Signature Blocks */}
      <div className="mt-10 grid grid-cols-2 gap-8 text-center text-xs">
        <div>
          <p className="font-bold uppercase">Người lập biểu / Thủ quỹ</p>
          <p className="mt-0.5 italic text-slate-500">(Ký và ghi rõ họ tên)</p>
          <div className="h-16" />
          <p className="font-semibold text-slate-900">
            {settings.treasurerName || '........................................'}
          </p>
        </div>
        <div>
          <p className="font-bold uppercase">Trưởng {settings.departmentName}</p>
          <p className="mt-0.5 italic text-slate-500">(Ký duyệt và ghi rõ họ tên)</p>
          <div className="h-16" />
          <p className="font-semibold text-slate-900">
            {settings.headName || '........................................'}
          </p>
        </div>
      </div>
    </div>
  );
}
