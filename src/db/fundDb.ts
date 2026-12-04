import Dexie, { type EntityTable } from 'dexie';
import {
  BudgetLimit,
  Category,
  DepartmentSettings,
  FundData,
  StaffContribution,
  StaffMember,
  Transaction,
} from '../types/fund';

export const LEGACY_STORAGE_KEY = 'kkb_fund_manager_v1';
export const SYSTEM_STAFF_DUES_CATEGORY_ID = 'inc-staff-dues';
export const HEALTH_PROGRAM_CATEGORY_ID = 'inc-health-programs';

export interface SettingsRecord extends DepartmentSettings {
  id: string;
}

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: HEALTH_PROGRAM_CATEGORY_ID,
    name: 'Tiền hoạt động các chương trình y tế',
    type: 'income',
    description: 'Nguồn thu từ các chương trình y tế (có ghi chú tên chương trình cụ thể)',
  },
  {
    id: SYSTEM_STAFF_DUES_CATEGORY_ID,
    name: 'Thành viên đóng quỹ',
    type: 'income',
    description: 'Tự động liên kết khi xác nhận thành viên khoa đóng quỹ định kỳ',
    isSystem: true,
  },
  {
    id: 'inc-bonus',
    name: 'Khen thưởng',
    type: 'income',
    description: 'Tiền khen thưởng thi đua, thành tích tập thể khoa',
  },
  {
    id: 'inc-other',
    name: 'Nguồn khác',
    type: 'income',
    description: 'Các nguồn thu nội bộ phát sinh khác',
  },
  {
    id: 'exp-stationery',
    name: 'Văn phòng phẩm',
    type: 'expense',
    description: 'Giấy in, bút, sổ sách, dụng cụ hành chính phòng khám',
  },
  {
    id: 'exp-medical-supplies',
    name: 'Vật tư y tế',
    type: 'expense',
    description: 'Vật tư tiêu hao và trang bị phục vụ hoạt động khám chữa bệnh',
  },
  {
    id: 'exp-welfare',
    name: 'Thăm hỏi/Hiếu hỉ',
    type: 'expense',
    description: 'Thăm hỏi ốm đau, hiếu hỉ, chúc mừng thành viên trong khoa',
  },
  {
    id: 'exp-events',
    name: 'Liên hoan',
    type: 'expense',
    description: 'Liên hoan khoa, tổng kết, kỷ niệm ngày Thầy thuốc Việt Nam',
  },
  {
    id: 'exp-other',
    name: 'Khoản chi khác',
    type: 'expense',
    description: 'Các khoản chi nội bộ phát sinh ngoài danh mục chính',
  },
];

export const DEFAULT_SETTINGS: DepartmentSettings = {
  departmentName: 'Khoa Khám Bệnh',
  hospitalName: '',
  treasurerName: '',
  headName: '',
  defaultMonthlyContribution: 100000,
};

const LEGACY_DEFAULT_IDS = new Set([
  'inc-opening',
  'inc-staff-dues',
  'inc-bonus',
  'inc-other',
  'exp-supplies',
  'exp-welfare',
  'exp-events',
  'exp-maintenance',
  'exp-other',
]);

export class KKBFundDatabase extends Dexie {
  settings!: EntityTable<SettingsRecord, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  staff!: EntityTable<StaffMember, 'id'>;
  contributions!: EntityTable<StaffContribution, 'id'>;
  budgets!: EntityTable<BudgetLimit, 'id'>;

  constructor() {
    super('KKBFundDatabase');
    this.version(1).stores({
      settings: 'id',
      categories: 'id, type',
      transactions: 'id, date, type, categoryId, staffContributionKey',
      staff: 'id, active',
      contributions: 'id, staffId, monthKey, [staffId+monthKey], transactionId',
      budgets: 'id, categoryId, monthKey, [categoryId+monthKey]',
    });

    this.version(2)
      .stores({
        settings: 'id',
        categories: 'id, type',
        transactions: 'id, date, type, categoryId, staffContributionKey',
        staff: 'id, active',
        contributions: 'id, staffId, monthKey, [staffId+monthKey], transactionId',
        budgets: 'id, categoryId, monthKey, [categoryId+monthKey]',
      })
      .upgrade(async (tx) => {
        const categoriesTable = tx.table<Category, string>('categories');
        const txTable = tx.table<Transaction, string>('transactions');
        const budgetsTable = tx.table<BudgetLimit, string>('budgets');

        const existingCats = await categoriesTable.toArray();
        const existingTx = await txTable.toArray();
        const usedCatIds = new Set(existingTx.map((item) => item.categoryId));

        // Remove legacy default categories that are not referenced by existing transactions
        for (const cat of existingCats) {
          if (LEGACY_DEFAULT_IDS.has(cat.id) && !usedCatIds.has(cat.id)) {
            await categoriesTable.delete(cat.id);
            await budgetsTable.where('categoryId').equals(cat.id).delete();
          }
        }

        // Upsert the updated official department categories
        await categoriesTable.bulkPut(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
      });
  }
}

export const fundDb = new KKBFundDatabase();

let initPromise: Promise<void> | null = null;

export function ensureDatabaseInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const existingSettings = await fundDb.settings.get('main');
      const systemDuesCategory = DEFAULT_CATEGORIES.find(
        (c) => c.id === SYSTEM_STAFF_DUES_CATEGORY_ID
      )!;
      if (existingSettings) {
        const sysCat = await fundDb.categories.get(SYSTEM_STAFF_DUES_CATEGORY_ID);
        if (!sysCat) {
          await fundDb.categories.put({ ...systemDuesCategory });
        }
        return;
      }

      // Check for legacy localStorage data to migrate seamlessly
      let legacy: Partial<FundData> | null = null;
      try {
        const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<FundData>;
          if (parsed && typeof parsed === 'object') {
            legacy = parsed;
          }
        }
      } catch {
        legacy = null;
      }

      await fundDb.transaction(
        'rw',
        [
          fundDb.settings,
          fundDb.categories,
          fundDb.transactions,
          fundDb.staff,
          fundDb.contributions,
          fundDb.budgets,
        ],
        async () => {
          const settings: SettingsRecord = {
            id: 'main',
            ...DEFAULT_SETTINGS,
            ...(legacy?.settings || {}),
          };
          await fundDb.settings.put(settings);

          const categories =
            Array.isArray(legacy?.categories) && legacy.categories.length > 0
              ? legacy.categories
              : DEFAULT_CATEGORIES.map((c) => ({ ...c }));

          if (!categories.some((c) => c.id === SYSTEM_STAFF_DUES_CATEGORY_ID)) {
            categories.unshift({ ...systemDuesCategory });
          }

          await fundDb.categories.bulkPut(categories);

          if (Array.isArray(legacy?.transactions) && legacy.transactions.length > 0) {
            await fundDb.transactions.bulkPut(legacy.transactions);
          }
          if (Array.isArray(legacy?.staff) && legacy.staff.length > 0) {
            await fundDb.staff.bulkPut(legacy.staff);
          }
          if (Array.isArray(legacy?.contributions) && legacy.contributions.length > 0) {
            await fundDb.contributions.bulkPut(legacy.contributions);
          }
          if (Array.isArray(legacy?.budgets) && legacy.budgets.length > 0) {
            await fundDb.budgets.bulkPut(legacy.budgets);
          }
        }
      );

      // Clean legacy localStorage key after verified migration
      if (legacy) {
        try {
          localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
    })();
  }
  return initPromise;
}
