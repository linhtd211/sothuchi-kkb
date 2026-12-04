export type TransactionType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'transfer';
export type NavigationTab = 'dashboard' | 'ledger' | 'staff' | 'budgets' | 'reports';
export type ReportScope = 'month' | 'quarter' | 'year';

export interface DepartmentSettings {
  departmentName: string;
  hospitalName: string;
  treasurerName: string;
  headName: string;
  defaultMonthlyContribution: number;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  description?: string;
  isSystem?: boolean;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  amount: number; // VND positive integer
  categoryId: string;
  programName?: string; // Ghi chú tên chương trình y tế khi chọn Tiền hoạt động các chương trình y tế
  paymentMethod: PaymentMethod;
  person: string;
  note: string;
  staffContributionKey?: string; // `${staffId}_${YYYY-MM}` when auto-synced
  createdAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  customMonthlyAmount?: number;
  active: boolean;
}

export interface StaffContribution {
  id: string;
  staffId: string;
  monthKey: string; // YYYY-MM
  amount: number;
  paidDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  transactionId: string;
}

export interface BudgetLimit {
  id: string;
  categoryId: string;
  monthKey: string; // 'default' or 'YYYY-MM'
  amount: number;
  warningPercent: number; // e.g., 80
}

export interface FundData {
  version: number;
  settings: DepartmentSettings;
  categories: Category[];
  transactions: Transaction[];
  staff: StaffMember[];
  contributions: StaffContribution[];
  budgets: BudgetLimit[];
}

export interface BudgetStatusItem {
  category: Category;
  limitAmount: number;
  warningPercent: number;
  isMonthOverride: boolean;
  spentAmount: number;
  remainingAmount: number;
  percentUsed: number;
  status: 'unset' | 'safe' | 'warning' | 'exceeded';
}

export interface ToastMessage {
  id: string;
  text: string;
  variant: 'success' | 'warning' | 'error';
}
