import * as XLSX from 'xlsx';
import {
  BudgetStatusItem,
  Category,
  DepartmentSettings,
  StaffContribution,
  StaffMember,
  Transaction,
} from '../types/fund';
import { formatDateVN, formatPaymentMethod } from './format';

export interface ExcelReportPayload {
  settings: DepartmentSettings;
  periodLabel: string;
  periodMonths: string[];
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  transactions: Transaction[];
  categories: Category[];
  staff: StaffMember[];
  contributions: StaffContribution[];
  budgetItems: BudgetStatusItem[];
}

export function exportFundReportExcel(payload: ExcelReportPayload): string {
  const workbook = XLSX.utils.book_new();
  const categoryMap = new Map(payload.categories.map((c) => [c.id, c.name]));

  // Sheet 1: Tổng hợp
  const incomeByCat = new Map<string, number>();
  const expenseByCat = new Map<string, number>();

  for (const tx of payload.transactions) {
    const name = categoryMap.get(tx.categoryId) || 'Khác';
    if (tx.type === 'income') {
      incomeByCat.set(name, (incomeByCat.get(name) || 0) + tx.amount);
    } else {
      expenseByCat.set(name, (expenseByCat.get(name) || 0) + tx.amount);
    }
  }

  const summaryRows: (string | number)[][] = [
    [payload.settings.hospitalName ? payload.settings.hospitalName.toUpperCase() : 'BÁO CÁO QUỸ NỘI BỘ'],
    [`BÁO CÁO THU CHI QUỸ — ${payload.settings.departmentName.toUpperCase()}`],
    [`Kỳ báo cáo: ${payload.periodLabel}`],
    [],
    ['CHỈ TIÊU TỔNG HỢP', 'SỐ TIỀN (VNĐ)'],
    ['Tồn quỹ đầu kỳ', payload.openingBalance],
    ['Tổng thu trong kỳ', payload.totalIncome],
    ['Tổng chi trong kỳ', payload.totalExpense],
    ['Chênh lệch thu - chi trong kỳ', payload.totalIncome - payload.totalExpense],
    ['Tồn quỹ cuối kỳ', payload.closingBalance],
    [],
    ['CƠ CẤU KHOẢN THU THEO DANH MỤC', 'SỐ TIỀN (VNĐ)'],
    ...(incomeByCat.size > 0
      ? Array.from(incomeByCat.entries()).map(([name, val]) => [name, val])
      : [['Chưa có khoản thu trong kỳ', 0]]),
    [],
    ['CƠ CẤU KHOẢN CHI THEO DANH MỤC', 'SỐ TIỀN (VNĐ)'],
    ...(expenseByCat.size > 0
      ? Array.from(expenseByCat.entries()).map(([name, val]) => [name, val])
      : [['Chưa có khoản chi trong kỳ', 0]]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 42 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(workbook, wsSummary, 'Tổng hợp');

  // Sheet 2: Sổ thu chi
  const sortedTx = [...payload.transactions].sort((a, b) => a.date.localeCompare(b.date));
  const ledgerRows: (string | number)[][] = [
    ['STT', 'Ngày', 'Loại', 'Danh mục', 'Diễn giải', 'Người nộp / nhận', 'Hình thức', 'Số tiền thu (VNĐ)', 'Số tiền chi (VNĐ)'],
    ...sortedTx.map((tx, index) => [
      index + 1,
      formatDateVN(tx.date),
      tx.type === 'income' ? 'Thu' : 'Chi',
      tx.programName
        ? `${categoryMap.get(tx.categoryId) || 'Khác'} (CT: ${tx.programName})`
        : categoryMap.get(tx.categoryId) || 'Khác',
      tx.note,
      tx.person || '',
      formatPaymentMethod(tx.paymentMethod),
      tx.type === 'income' ? tx.amount : 0,
      tx.type === 'expense' ? tx.amount : 0,
    ]),
  ];

  const wsLedger = XLSX.utils.aoa_to_sheet(ledgerRows);
  wsLedger['!cols'] = [
    { wch: 6 },
    { wch: 13 },
    { wch: 8 },
    { wch: 28 },
    { wch: 38 },
    { wch: 22 },
    { wch: 15 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(workbook, wsLedger, 'Sổ thu chi');

  // Sheet 3: Đóng quỹ nhân sự
  const contributionLookup = new Map<string, StaffContribution>();
  for (const c of payload.contributions) {
    contributionLookup.set(`${c.staffId}_${c.monthKey}`, c);
  }

  const staffHeader = [
    'STT',
    'Họ và tên',
    'Chức danh',
    ...payload.periodMonths.map((mk) => {
      const [y, m] = mk.split('-');
      return `T${parseInt(m, 10)}/${y}`;
    }),
    'Tổng đã đóng (VNĐ)',
  ];

  const staffRows: (string | number)[][] = [
    staffHeader,
    ...payload.staff.map((member, idx) => {
      let rowTotal = 0;
      const monthCells = payload.periodMonths.map((mk) => {
        const record = contributionLookup.get(`${member.id}_${mk}`);
        if (record) {
          rowTotal += record.amount;
          return record.amount;
        }
        return 0;
      });
      return [idx + 1, member.name, member.role, ...monthCells, rowTotal];
    }),
  ];

  const wsStaff = XLSX.utils.aoa_to_sheet(staffRows);
  wsStaff['!cols'] = [
    { wch: 6 },
    { wch: 26 },
    { wch: 18 },
    ...payload.periodMonths.map(() => ({ wch: 13 })),
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(workbook, wsStaff, 'Đóng quỹ nhân sự');

  // Sheet 4: Định mức ngân sách
  const statusLabelMap: Record<BudgetStatusItem['status'], string> = {
    unset: 'Chưa đặt định mức',
    safe: 'An toàn',
    warning: 'Sắp chạm ngưỡng',
    exceeded: 'Vượt định mức',
  };

  const budgetRows: (string | number)[][] = [
    ['Danh mục chi', 'Định mức (VNĐ)', 'Đã chi (VNĐ)', 'Còn lại (VNĐ)', 'Tỷ lệ (%)', 'Trạng thái'],
    ...payload.budgetItems.map((item) => [
      item.category.name,
      item.limitAmount,
      item.spentAmount,
      item.limitAmount > 0 ? item.remainingAmount : 0,
      item.limitAmount > 0 ? Math.round(item.percentUsed) : 0,
      statusLabelMap[item.status],
    ]),
  ];

  const wsBudgets = XLSX.utils.aoa_to_sheet(budgetRows);
  wsBudgets['!cols'] = [
    { wch: 32 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(workbook, wsBudgets, 'Định mức ngân sách');

  const safeLabel = payload.periodLabel
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_|_$/g, '');
  const fileName = `Bao_cao_quy_KKB_${safeLabel}.xlsx`;

  XLSX.writeFile(workbook, fileName);
  return fileName;
}
