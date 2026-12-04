import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  FileDown,
  FileSpreadsheet,
  Lock,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  BudgetStatusItem,
  Category,
  DepartmentSettings,
  FundData,
  ReportScope,
  StaffContribution,
  StaffMember,
  Transaction,
} from '../types/fund';
import {
  BackupManifest,
  decryptBackupZip,
  exportBackupZip,
  inspectBackupFile,
} from '../utils/backupZipCrypto';
import { exportFundReportExcel } from '../utils/exportExcel';
import { exportFundReportPdf } from '../utils/exportPdf';
import {
  formatInputDigits,
  formatVND,
  getPeriodBounds,
  parseVNDInput,
} from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';

interface ReportsViewProps {
  data: FundData;
  reportScope: ReportScope;
  reportMonthKey: string;
  reportQuarter: number;
  reportYear: number;
  onChangeReportScope: (scope: ReportScope) => void;
  onChangeReportMonthKey: (mk: string) => void;
  onChangeReportQuarter: (q: number) => void;
  onChangeReportYear: (y: number) => void;
  budgetStatuses: BudgetStatusItem[];
  onUpdateSettings: (patch: Partial<DepartmentSettings>) => void;
  onRestoreFundData: (restored: FundData) => Promise<void>;
  onRequestResetAll: () => void;
  onNotify: (text: string, variant?: 'success' | 'warning' | 'error') => void;
}

export function computeReportMetrics(
  transactions: Transaction[],
  categories: Category[],
  scope: ReportScope,
  monthKey: string,
  quarter: number,
  year: number
) {
  const bounds = getPeriodBounds(scope, monthKey, quarter, year);
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  let openingBalance = 0;
  let totalIncome = 0;
  let totalExpense = 0;
  const periodTransactions: Transaction[] = [];
  const incomeByCat = new Map<string, number>();
  const expenseByCat = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.date < bounds.start) {
      openingBalance += tx.type === 'income' ? tx.amount : -tx.amount;
    } else if (tx.date >= bounds.start && tx.date <= bounds.end) {
      periodTransactions.push(tx);
      const catName = categoryMap.get(tx.categoryId) || 'Khác';
      if (tx.type === 'income') {
        totalIncome += tx.amount;
        incomeByCat.set(catName, (incomeByCat.get(catName) || 0) + tx.amount);
      } else {
        totalExpense += tx.amount;
        expenseByCat.set(catName, (expenseByCat.get(catName) || 0) + tx.amount);
      }
    }
  }

  return {
    bounds,
    openingBalance,
    totalIncome,
    totalExpense,
    closingBalance: openingBalance + totalIncome - totalExpense,
    periodTransactions,
    incomeBreakdown: Array.from(incomeByCat.entries()).sort((a, b) => b[1] - a[1]),
    expenseBreakdown: Array.from(expenseByCat.entries()).sort((a, b) => b[1] - a[1]),
  };
}

export function ReportsView({
  data,
  reportScope,
  reportMonthKey,
  reportQuarter,
  reportYear,
  onChangeReportScope,
  onChangeReportMonthKey,
  onChangeReportQuarter,
  onChangeReportYear,
  budgetStatuses,
  onUpdateSettings,
  onRestoreFundData,
  onRequestResetAll,
  onNotify,
}: ReportsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Settings form state
  const [departmentName, setDepartmentName] = useState(data.settings.departmentName);
  const [hospitalName, setHospitalName] = useState(data.settings.hospitalName);
  const [treasurerName, setTreasurerName] = useState(data.settings.treasurerName);
  const [headName, setHeadName] = useState(data.settings.headName);
  const [defaultContributionStr, setDefaultContributionStr] = useState(
    formatInputDigits(String(data.settings.defaultMonthlyContribution))
  );

  // Export & Backup states
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [encryptBackup, setEncryptBackup] = useState(true);
  const [backupPassword, setBackupPassword] = useState('');
  const [backupPasswordConfirm, setBackupPasswordConfirm] = useState('');
  const [backupError, setBackupError] = useState('');

  // Encrypted ZIP decryption modal state
  const [pendingEncryptedFile, setPendingEncryptedFile] = useState<{
    file: File;
    manifest?: BackupManifest;
  } | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [decryptError, setDecryptError] = useState('');
  const [isDecrypting, setIsDecrypting] = useState(false);

  useEffect(() => {
    setDepartmentName(data.settings.departmentName);
    setHospitalName(data.settings.hospitalName);
    setTreasurerName(data.settings.treasurerName);
    setHeadName(data.settings.headName);
    setDefaultContributionStr(
      formatInputDigits(String(data.settings.defaultMonthlyContribution))
    );
  }, [data.settings]);

  const metrics = useMemo(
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

  const handleExportExcel = () => {
    const fileName = exportFundReportExcel({
      settings: data.settings,
      periodLabel: metrics.bounds.label,
      periodMonths: metrics.bounds.months,
      openingBalance: metrics.openingBalance,
      totalIncome: metrics.totalIncome,
      totalExpense: metrics.totalExpense,
      closingBalance: metrics.closingBalance,
      transactions: metrics.periodTransactions,
      categories: data.categories,
      staff: data.staff as StaffMember[],
      contributions: data.contributions as StaffContribution[],
      budgetItems: budgetStatuses,
    });
    onNotify(`Đã xuất báo cáo Excel: ${fileName}`, 'success');
  };

  const handleExportPdf = async () => {
    try {
      setIsExportingPdf(true);
      const fileName = await exportFundReportPdf({
        settings: data.settings,
        periodLabel: metrics.bounds.label,
        openingBalance: metrics.openingBalance,
        totalIncome: metrics.totalIncome,
        totalExpense: metrics.totalExpense,
        closingBalance: metrics.closingBalance,
        transactions: metrics.periodTransactions,
        categories: data.categories,
      });
      onNotify(`Đã tạo báo cáo PDF tiếng Việt: ${fileName}`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể xuất file PDF.',
        'error'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrintA4 = () => {
    window.print();
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRate = parseVNDInput(defaultContributionStr);
    onUpdateSettings({
      departmentName: departmentName.trim() || 'Khoa Khám Bệnh',
      hospitalName: hospitalName.trim(),
      treasurerName: treasurerName.trim(),
      headName: headName.trim(),
      defaultMonthlyContribution: parsedRate > 0 ? parsedRate : 100000,
    });
    onNotify('Đã lưu thông tin khoa vào IndexedDB.', 'success');
  };

  const handleCreateZipBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupError('');

    if (encryptBackup) {
      if (backupPassword.trim().length < 6) {
        setBackupError('Mật khẩu mã hóa cần tối thiểu 6 ký tự.');
        return;
      }
      if (backupPassword !== backupPasswordConfirm) {
        setBackupError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }

    try {
      setIsExportingZip(true);
      const fileName = await exportBackupZip(
        data,
        encryptBackup ? backupPassword : undefined
      );
      setBackupPassword('');
      setBackupPasswordConfirm('');
      onNotify(
        encryptBackup
          ? `Đã tạo bản sao lưu ZIP mã hóa AES-256-GCM: ${fileName}`
          : `Đã tạo tệp sao lưu ZIP: ${fileName}`,
        'success'
      );
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : 'Không thể tạo tệp sao lưu ZIP.'
      );
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const inspected = await inspectBackupFile(file);
    if (inspected.status === 'error') {
      onNotify(inspected.message, 'error');
      return;
    }

    if (inspected.status === 'needs-passphrase') {
      setPendingEncryptedFile({ file: inspected.file, manifest: inspected.manifest });
      setDecryptPassword('');
      setDecryptError('');
      return;
    }

    await onRestoreFundData(inspected.data);
  };

  const handleDecryptAndRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedFile) return;
    if (!decryptPassword.trim()) {
      setDecryptError('Vui lòng nhập mật khẩu giải mã.');
      return;
    }

    try {
      setIsDecrypting(true);
      setDecryptError('');
      const result = await decryptBackupZip(pendingEncryptedFile.file, decryptPassword);
      if (!result.ok) {
        setDecryptError(result.message);
        return;
      }
      await onRestoreFundData(result.data);
      setPendingEncryptedFile(null);
      setDecryptPassword('');
    } finally {
      setIsDecrypting(false);
    }
  };

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];

  return (
    <div className="space-y-5">
      {/* Report Controls & Export Actions */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Xuất báo cáo tổng hợp PDF &amp; Excel
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tạo tệp PDF tiếng Việt cục bộ, xuất sổ tính Excel nhiều trang hoặc in khổ A4 ngoại tuyến.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={handleExportPdf}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-4 w-4" />
              {isExportingPdf ? 'Đang tạo PDF...' : 'Tải báo cáo PDF (.pdf)'}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Xuất Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handlePrintA4}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" />
              In trực tiếp
            </button>
          </div>
        </div>

        {/* Period Selection Row */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4">
          <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
            {(['month', 'quarter', 'year'] as ReportScope[]).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => onChangeReportScope(sc)}
                className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  reportScope === sc
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sc === 'month' ? 'Theo tháng' : sc === 'quarter' ? 'Theo quý' : 'Cả năm'}
              </button>
            ))}
          </div>

          {reportScope === 'month' && (
            <input
              type="month"
              aria-label="Chọn tháng báo cáo"
              value={reportMonthKey}
              onChange={(e) => {
                if (e.target.value) onChangeReportMonthKey(e.target.value);
              }}
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          )}

          {reportScope === 'quarter' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Chọn quý"
                value={reportQuarter}
                onChange={(e) => onChangeReportQuarter(Number(e.target.value))}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value={1}>Quý 1 (T1 - T3)</option>
                <option value={2}>Quý 2 (T4 - T6)</option>
                <option value={3}>Quý 3 (T7 - T9)</option>
                <option value={4}>Quý 4 (T10 - T12)</option>
              </select>
              <select
                aria-label="Chọn năm"
                value={reportYear}
                onChange={(e) => onChangeReportYear(Number(e.target.value))}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {reportScope === 'year' && (
            <select
              aria-label="Chọn năm báo cáo"
              value={reportYear}
              onChange={(e) => onChangeReportYear(Number(e.target.value))}
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Live Report Financial Preview */}
        <div className="mt-5 border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Xem trước số liệu: {metrics.bounds.label}
            </h3>
            <span className="text-xs text-slate-500">
              {metrics.periodTransactions.length} chứng từ phát sinh trong kỳ
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="border-r border-slate-200 p-3.5 sm:border-r-0">
              <p className="text-xs text-slate-500">Tồn đầu kỳ</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatVND(metrics.openingBalance)}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-xs text-slate-500">Tổng thu kỳ</p>
              <p className="mt-1 font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                +{formatVND(metrics.totalIncome)}
              </p>
            </div>
            <div className="border-r border-slate-200 p-3.5 sm:border-r-0">
              <p className="text-xs text-slate-500">Tổng chi kỳ</p>
              <p className="mt-1 font-mono text-sm font-semibold text-red-600 tabular-nums">
                -{formatVND(metrics.totalExpense)}
              </p>
            </div>
            <div className="bg-slate-50/70 p-3.5">
              <p className="text-xs font-medium text-slate-600">Tồn cuối kỳ</p>
              <p className="mt-1 font-mono text-sm font-semibold text-teal-800 tabular-nums">
                {formatVND(metrics.closingBalance)}
              </p>
            </div>
          </div>

          {/* Category Summaries */}
          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-700">Tổng hợp thu theo danh mục</h4>
              {metrics.incomeBreakdown.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">Chưa có khoản thu trong kỳ này.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100 text-xs">
                  {metrics.incomeBreakdown.map(([name, val]) => (
                    <li key={name} className="flex items-center justify-between py-2">
                      <span className="text-slate-700">{name}</span>
                      <span className="font-mono font-medium text-emerald-700 tabular-nums">
                        {formatVND(val)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700">Tổng hợp chi theo danh mục</h4>
              {metrics.expenseBreakdown.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">Chưa có khoản chi trong kỳ này.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100 text-xs">
                  {metrics.expenseBreakdown.map(([name, val]) => (
                    <li key={name} className="flex items-center justify-between py-2">
                      <span className="text-slate-700">{name}</span>
                      <span className="font-mono font-medium text-red-600 tabular-nums">
                        {formatVND(val)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Section: Encrypted ZIP Backup + Department Settings */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Encrypted ZIP Backup & Restore (Web Crypto API + JSZip) */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Sao lưu ZIP &amp; Mã hóa bảo mật
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                Đóng gói toàn bộ cơ sở dữ liệu IndexedDB thành tệp ZIP, tùy chọn mã hóa AES-256-GCM
                (Web Crypto API) ngay trên thiết bị.
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 shrink-0 text-teal-700" />
          </div>

          <form onSubmit={handleCreateZipBackup} className="mt-4 space-y-3.5">
            <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={encryptBackup}
                onChange={(e) => {
                  setEncryptBackup(e.target.checked);
                  setBackupError('');
                }}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <Lock className="h-3.5 w-3.5 shrink-0 text-teal-700" />
              <span>Mã hóa tệp sao lưu ZIP bằng mật khẩu (AES-256-GCM)</span>
            </label>

            {encryptBackup && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="zip-pass" className="mb-1 block text-xs font-medium text-slate-600">
                    Mật khẩu mã hóa
                  </label>
                  <input
                    id="zip-pass"
                    type="password"
                    value={backupPassword}
                    onChange={(e) => {
                      setBackupPassword(e.target.value);
                      if (backupError) setBackupError('');
                    }}
                    placeholder="Tối thiểu 6 ký tự"
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="zip-pass-confirm" className="mb-1 block text-xs font-medium text-slate-600">
                    Nhập lại mật khẩu
                  </label>
                  <input
                    id="zip-pass-confirm"
                    type="password"
                    value={backupPasswordConfirm}
                    onChange={(e) => {
                      setBackupPasswordConfirm(e.target.value);
                      if (backupError) setBackupError('');
                    }}
                    placeholder="Xác nhận mật khẩu"
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {backupError && (
              <p className="text-xs font-medium text-red-600" role="alert">
                {backupError}
              </p>
            )}

            <button
              type="submit"
              disabled={isExportingZip}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              <Archive className="h-4 w-4" />
              {isExportingZip
                ? 'Đang đóng gói...'
                : encryptBackup
                ? 'Tạo tệp sao lưu ZIP đã mã hóa (.zip)'
                : 'Tạo tệp sao lưu ZIP tiêu chuẩn (.zip)'}
            </button>
          </form>

          <div className="mt-4 border-t border-slate-200 pt-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,application/zip,application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50"
            >
              <Upload className="h-4 w-4 text-slate-600" />
              Khôi phục dữ liệu từ tệp ZIP / JSON
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onRequestResetAll}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Đặt lại sổ quỹ trống
            </button>
          </div>
        </section>

        {/* Department Settings */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Thông tin Khoa &amp; Chữ ký Báo cáo
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Hiển thị trên tiêu đề báo cáo PDF, bảng tính Excel và bản in A4.
          </p>

          <form onSubmit={handleSaveSettings} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="set-dept" className="mb-1 block text-xs font-medium text-slate-600">
                  Tên Khoa / Phòng
                </label>
                <input
                  id="set-dept"
                  type="text"
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="Khoa Khám Bệnh"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="set-hospital" className="mb-1 block text-xs font-medium text-slate-600">
                  Tên Bệnh viện / Đơn vị
                </label>
                <input
                  id="set-hospital"
                  type="text"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  placeholder="VD: Bệnh viện Đa khoa..."
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="set-treasurer" className="mb-1 block text-xs font-medium text-slate-600">
                  Họ tên Thủ quỹ
                </label>
                <input
                  id="set-treasurer"
                  type="text"
                  value={treasurerName}
                  onChange={(e) => setTreasurerName(e.target.value)}
                  placeholder="VD: ĐD. Nguyễn Thị Lan"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="set-head" className="mb-1 block text-xs font-medium text-slate-600">
                  Họ tên Trưởng khoa
                </label>
                <input
                  id="set-head"
                  type="text"
                  value={headName}
                  onChange={(e) => setHeadName(e.target.value)}
                  placeholder="VD: BS.CKII Trần Văn Minh"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-rate" className="mb-1 block text-xs font-medium text-slate-600">
                Mức đóng quỹ mặc định / nhân sự / tháng (VNĐ)
              </label>
              <input
                id="set-rate"
                type="text"
                inputMode="numeric"
                value={defaultContributionStr}
                onChange={(e) => setDefaultContributionStr(formatInputDigits(e.target.value))}
                className="min-h-[42px] w-full max-w-xs rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="pt-1">
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800"
              >
                <Save className="h-3.5 w-3.5" />
                Lưu cấu hình
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Decryption Passphrase Modal for Encrypted ZIP Backup */}
      {pendingEncryptedFile && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingEncryptedFile(null)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-6 shadow-xl sm:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Giải mã tệp sao lưu ZIP
                </h3>
                {pendingEncryptedFile.manifest && (
                  <p className="mt-1 text-xs text-slate-500">
                    {pendingEncryptedFile.manifest.departmentName} ·{' '}
                    {pendingEncryptedFile.manifest.counts.transactions} giao dịch ·{' '}
                    {pendingEncryptedFile.manifest.counts.staff} nhân sự
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPendingEncryptedFile(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleDecryptAndRestore} className="mt-4 space-y-4">
              <div>
                <label htmlFor="decrypt-pass" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Nhập mật khẩu đã dùng khi mã hóa bản sao lưu
                </label>
                <input
                  id="decrypt-pass"
                  type="password"
                  value={decryptPassword}
                  onChange={(e) => {
                    setDecryptPassword(e.target.value);
                    if (decryptError) setDecryptError('');
                  }}
                  autoFocus
                  placeholder="Nhập mật khẩu giải mã..."
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              {decryptError && (
                <p className="text-xs font-medium text-red-600" role="alert">
                  {decryptError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setPendingEncryptedFile(null)}
                  className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isDecrypting}
                  className="min-h-[42px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {isDecrypting ? 'Đang giải mã...' : 'Giải mã & Khôi phục'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
