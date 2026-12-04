import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  ensureDatabaseInitialized,
  fundDb,
  SYSTEM_STAFF_DUES_CATEGORY_ID,
} from '../db/fundDb';
import {
  BudgetLimit,
  BudgetStatusItem,
  Category,
  DepartmentSettings,
  FundData,
  PaymentMethod,
  StaffMember,
  Transaction,
  TransactionType,
} from '../types/fund';
import { createId, formatMonthLabel, getMonthKeyFromDate, getTodayISO } from '../utils/format';

export { SYSTEM_STAFF_DUES_CATEGORY_ID };

export function computeBudgetStatuses(
  categories: Category[],
  budgets: BudgetLimit[],
  transactions: Transaction[],
  monthKey: string
): BudgetStatusItem[] {
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const spentByCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type === 'expense' && getMonthKeyFromDate(tx.date) === monthKey) {
      spentByCategory.set(tx.categoryId, (spentByCategory.get(tx.categoryId) || 0) + tx.amount);
    }
  }

  return expenseCategories.map((category) => {
    const monthLimit = budgets.find(
      (b) => b.categoryId === category.id && b.monthKey === monthKey
    );
    const defaultLimit = budgets.find(
      (b) => b.categoryId === category.id && b.monthKey === 'default'
    );
    const activeLimit = monthLimit || defaultLimit;
    const limitAmount = activeLimit ? activeLimit.amount : 0;
    const warningPercent = activeLimit ? activeLimit.warningPercent : 80;
    const spentAmount = spentByCategory.get(category.id) || 0;
    const remainingAmount = limitAmount - spentAmount;
    const percentUsed = limitAmount > 0 ? (spentAmount / limitAmount) * 100 : 0;

    let status: BudgetStatusItem['status'] = 'unset';
    if (limitAmount > 0) {
      if (percentUsed >= 100) {
        status = 'exceeded';
      } else if (percentUsed >= warningPercent) {
        status = 'warning';
      } else {
        status = 'safe';
      }
    }

    return {
      category,
      limitAmount,
      warningPercent,
      isMonthOverride: Boolean(monthLimit),
      spentAmount,
      remainingAmount,
      percentUsed,
      status,
    };
  });
}

const EMPTY_FUND_DATA: FundData = {
  version: 2,
  settings: { ...DEFAULT_SETTINGS },
  categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
  transactions: [],
  staff: [],
  contributions: [],
  budgets: [],
};

export function useFundStore() {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let active = true;
    ensureDatabaseInitialized().then(() => {
      if (active) setIsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const liveData = useLiveQuery(async (): Promise<FundData> => {
    await ensureDatabaseInitialized();
    const [settingsRow, categories, transactions, staff, contributions, budgets] =
      await Promise.all([
        fundDb.settings.get('main'),
        fundDb.categories.toArray(),
        fundDb.transactions.toArray(),
        fundDb.staff.toArray(),
        fundDb.contributions.toArray(),
        fundDb.budgets.toArray(),
      ]);

    const settings: DepartmentSettings = settingsRow
      ? {
          departmentName: settingsRow.departmentName,
          hospitalName: settingsRow.hospitalName,
          treasurerName: settingsRow.treasurerName,
          headName: settingsRow.headName,
          defaultMonthlyContribution: settingsRow.defaultMonthlyContribution,
        }
      : { ...DEFAULT_SETTINGS };

    return {
      version: 2,
      settings,
      categories: categories.length > 0 ? categories : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
      transactions,
      staff,
      contributions,
      budgets,
    };
  }, []);

  const data = liveData ?? EMPTY_FUND_DATA;

  const updateSettings = useCallback(async (patch: Partial<DepartmentSettings>) => {
    await fundDb.transaction('rw', fundDb.settings, async () => {
      const current = (await fundDb.settings.get('main')) ?? {
        id: 'main',
        ...DEFAULT_SETTINGS,
      };
      await fundDb.settings.put({ ...current, ...patch, id: 'main' });
    });
  }, []);

  const addTransaction = useCallback(
    async (input: Omit<Transaction, 'id' | 'createdAt'>): Promise<Transaction> => {
      const created: Transaction = {
        ...input,
        id: createId('tx'),
        createdAt: new Date().toISOString(),
      };
      await fundDb.transactions.add(created);
      return created;
    },
    []
  );

  const updateTransaction = useCallback(
    async (id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      await fundDb.transaction('rw', [fundDb.transactions, fundDb.contributions], async () => {
        await fundDb.transactions.update(id, patch);
        const linked = await fundDb.contributions.where('transactionId').equals(id).first();
        if (linked) {
          await fundDb.contributions.update(linked.id, {
            amount: patch.amount ?? linked.amount,
            paidDate: patch.date ?? linked.paidDate,
            paymentMethod: patch.paymentMethod ?? linked.paymentMethod,
          });
        }
      });
    },
    []
  );

  const deleteTransaction = useCallback(async (id: string) => {
    await fundDb.transaction('rw', [fundDb.transactions, fundDb.contributions], async () => {
      await fundDb.transactions.delete(id);
      await fundDb.contributions.where('transactionId').equals(id).delete();
    });
  }, []);

  // Staff CRUD
  const addStaff = useCallback(async (input: Omit<StaffMember, 'id'>) => {
    const created: StaffMember = {
      ...input,
      id: createId('staff'),
    };
    await fundDb.staff.add(created);
    return created;
  }, []);

  const updateStaff = useCallback(async (id: string, patch: Partial<Omit<StaffMember, 'id'>>) => {
    await fundDb.staff.update(id, patch);
  }, []);

  const deleteStaff = useCallback(async (id: string) => {
    await fundDb.transaction('rw', [fundDb.staff, fundDb.contributions], async () => {
      await fundDb.staff.delete(id);
      await fundDb.contributions.where('staffId').equals(id).delete();
    });
  }, []);

  // 1-Click Toggle Staff Contribution with Atomic Auto-Sync to Income Ledger
  const markStaffPaid = useCallback(
    async (
      staffId: string,
      monthKey: string,
      options?: { amount?: number; paymentMethod?: PaymentMethod; paidDate?: string }
    ) => {
      await fundDb.transaction(
        'rw',
        [fundDb.staff, fundDb.settings, fundDb.contributions, fundDb.transactions],
        async () => {
          const exists = await fundDb.contributions
            .where('[staffId+monthKey]')
            .equals([staffId, monthKey])
            .first();
          if (exists) return;

          const member = await fundDb.staff.get(staffId);
          if (!member) return;

          const settings = (await fundDb.settings.get('main')) ?? {
            id: 'main',
            ...DEFAULT_SETTINGS,
          };

          const amount =
            options?.amount ?? member.customMonthlyAmount ?? settings.defaultMonthlyContribution;
          const paymentMethod: PaymentMethod = options?.paymentMethod ?? 'transfer';
          const today = getTodayISO();
          const defaultDate = today.startsWith(monthKey) ? today : `${monthKey}-05`;
          const paidDate = options?.paidDate ?? defaultDate;

          const txId = createId('tx');
          const contributionKey = `${staffId}_${monthKey}`;

          const linkedTransaction: Transaction = {
            id: txId,
            date: paidDate,
            type: 'income',
            amount,
            categoryId: SYSTEM_STAFF_DUES_CATEGORY_ID,
            paymentMethod,
            person: member.name,
            note: `Đóng quỹ ${formatMonthLabel(monthKey)} — ${member.name} (${member.role})`,
            staffContributionKey: contributionKey,
            createdAt: new Date().toISOString(),
          };

          await fundDb.transactions.add(linkedTransaction);
          await fundDb.contributions.add({
            id: createId('contrib'),
            staffId,
            monthKey,
            amount,
            paidDate,
            paymentMethod,
            transactionId: txId,
          });
        }
      );
    },
    []
  );

  const unmarkStaffPaid = useCallback(async (staffId: string, monthKey: string) => {
    await fundDb.transaction('rw', [fundDb.contributions, fundDb.transactions], async () => {
      const target = await fundDb.contributions
        .where('[staffId+monthKey]')
        .equals([staffId, monthKey])
        .first();
      if (!target) return;
      await fundDb.contributions.delete(target.id);
      await fundDb.transactions.delete(target.transactionId);
    });
  }, []);

  const markAllStaffPaidForMonth = useCallback(
    async (monthKey: string, paymentMethod: PaymentMethod = 'transfer') => {
      await fundDb.transaction(
        'rw',
        [fundDb.staff, fundDb.settings, fundDb.contributions, fundDb.transactions],
        async () => {
          const allStaff = await fundDb.staff.toArray();
          const activeStaff = allStaff.filter((s) => s.active);
          const existing = await fundDb.contributions.where('monthKey').equals(monthKey).toArray();
          const existingSet = new Set(existing.map((c) => c.staffId));
          const settings = (await fundDb.settings.get('main')) ?? {
            id: 'main',
            ...DEFAULT_SETTINGS,
          };

          const today = getTodayISO();
          const paidDate = today.startsWith(monthKey) ? today : `${monthKey}-05`;

          for (const member of activeStaff) {
            if (existingSet.has(member.id)) continue;
            const amount = member.customMonthlyAmount ?? settings.defaultMonthlyContribution;
            const txId = createId('tx');
            await fundDb.transactions.add({
              id: txId,
              date: paidDate,
              type: 'income',
              amount,
              categoryId: SYSTEM_STAFF_DUES_CATEGORY_ID,
              paymentMethod,
              person: member.name,
              note: `Đóng quỹ ${formatMonthLabel(monthKey)} — ${member.name} (${member.role})`,
              staffContributionKey: `${member.id}_${monthKey}`,
              createdAt: new Date().toISOString(),
            });
            await fundDb.contributions.add({
              id: createId('contrib'),
              staffId: member.id,
              monthKey,
              amount,
              paidDate,
              paymentMethod,
              transactionId: txId,
            });
          }
        }
      );
    },
    []
  );

  // Budget CRUD
  const upsertBudget = useCallback(
    async (categoryId: string, monthKey: string, amount: number, warningPercent = 80) => {
      await fundDb.transaction('rw', fundDb.budgets, async () => {
        await fundDb.budgets
          .where('[categoryId+monthKey]')
          .equals([categoryId, monthKey])
          .delete();
        if (amount > 0) {
          await fundDb.budgets.add({
            id: createId('bdg'),
            categoryId,
            monthKey,
            amount,
            warningPercent,
          });
        }
      });
    },
    []
  );

  const removeBudget = useCallback(async (categoryId: string, monthKey: string) => {
    await fundDb.budgets
      .where('[categoryId+monthKey]')
      .equals([categoryId, monthKey])
      .delete();
  }, []);

  // Category CRUD
  const addCategory = useCallback(
    async (name: string, type: TransactionType, description?: string) => {
      const created: Category = {
        id: createId(type === 'income' ? 'inc' : 'exp'),
        name: name.trim(),
        type,
        description: description?.trim(),
      };
      await fundDb.categories.add(created);
      return created;
    },
    []
  );

  const updateCategory = useCallback(
    async (id: string, patch: { name?: string; description?: string }) => {
      await fundDb.categories.update(id, {
        ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
        ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
      });
    },
    []
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<{ ok: boolean; reason?: string }> => {
      const target = await fundDb.categories.get(id);
      if (!target) {
        return { ok: false, reason: 'Không tìm thấy danh mục.' };
      }
      if (target.isSystem) {
        return { ok: false, reason: 'Không thể xóa danh mục hệ thống liên kết đóng quỹ.' };
      }
      const txCount = await fundDb.transactions.where('categoryId').equals(id).count();
      if (txCount > 0) {
        return {
          ok: false,
          reason: 'Danh mục đang có giao dịch phát sinh. Hãy chuyển hoặc xóa giao dịch trước.',
        };
      }
      await fundDb.transaction('rw', [fundDb.categories, fundDb.budgets], async () => {
        await fundDb.categories.delete(id);
        await fundDb.budgets.where('categoryId').equals(id).delete();
      });
      return { ok: true };
    },
    []
  );

  // Replace entire IndexedDB state from validated FundData (used by ZIP / Encrypted ZIP / JSON restore)
  const restoreFundData = useCallback(
    async (restored: FundData): Promise<{ ok: boolean; message: string }> => {
      const hasStaffDuesCat = restored.categories.some(
        (c) => c.id === SYSTEM_STAFF_DUES_CATEGORY_ID
      );
      const systemDuesCat = DEFAULT_CATEGORIES.find(
        (c) => c.id === SYSTEM_STAFF_DUES_CATEGORY_ID
      )!;
      const normalizedCategories = hasStaffDuesCat
        ? restored.categories
        : [{ ...systemDuesCat }, ...restored.categories];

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
          await Promise.all([
            fundDb.settings.clear(),
            fundDb.categories.clear(),
            fundDb.transactions.clear(),
            fundDb.staff.clear(),
            fundDb.contributions.clear(),
            fundDb.budgets.clear(),
          ]);

          await fundDb.settings.put({
            id: 'main',
            ...DEFAULT_SETTINGS,
            ...(restored.settings || {}),
          });
          await fundDb.categories.bulkPut(normalizedCategories);
          if (restored.transactions.length > 0) {
            await fundDb.transactions.bulkPut(restored.transactions);
          }
          if (restored.staff.length > 0) {
            await fundDb.staff.bulkPut(restored.staff);
          }
          if (restored.contributions.length > 0) {
            await fundDb.contributions.bulkPut(restored.contributions);
          }
          if (restored.budgets.length > 0) {
            await fundDb.budgets.bulkPut(restored.budgets);
          }
        }
      );

      return {
        ok: true,
        message: `Đã khôi phục thành công ${restored.transactions.length} giao dịch và ${restored.staff.length} nhân sự vào IndexedDB.`,
      };
    },
    []
  );

  const resetAllData = useCallback(async () => {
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
        await Promise.all([
          fundDb.settings.clear(),
          fundDb.categories.clear(),
          fundDb.transactions.clear(),
          fundDb.staff.clear(),
          fundDb.contributions.clear(),
          fundDb.budgets.clear(),
        ]);
        await fundDb.settings.put({ id: 'main', ...DEFAULT_SETTINGS });
        await fundDb.categories.bulkPut(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
      }
    );
  }, []);

  return {
    data,
    isReady: isReady && liveData !== undefined,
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
  };
}
