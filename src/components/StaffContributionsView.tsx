import React, { useMemo, useState } from 'react';
import { Check, CheckCheck, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react';
import {
  DepartmentSettings,
  PaymentMethod,
  StaffContribution,
  StaffMember,
} from '../types/fund';
import {
  formatDateVN,
  formatInputDigits,
  formatMonthLabel,
  formatPaymentMethod,
  formatVND,
  parseVNDInput,
} from '../utils/format';

interface StaffContributionsViewProps {
  activeMonthKey: string;
  settings: DepartmentSettings;
  staff: StaffMember[];
  contributions: StaffContribution[];
  onAddStaff: (member: Omit<StaffMember, 'id'>) => void;
  onUpdateStaff: (id: string, patch: Partial<Omit<StaffMember, 'id'>>) => void;
  onRequestDeleteStaff: (member: StaffMember) => void;
  onMarkPaid: (
    staffId: string,
    monthKey: string,
    options?: { paymentMethod?: PaymentMethod }
  ) => void;
  onUnmarkPaid: (staffId: string, monthKey: string) => void;
  onMarkAllPaid: (monthKey: string, paymentMethod: PaymentMethod) => void;
  onUpdateDefaultAmount: (amount: number) => void;
}

const ROLE_PRESETS = [
  'Bác sĩ',
  'Điều dưỡng trưởng',
  'Điều dưỡng',
  'Kỹ thuật viên',
  'Hộ lý',
  'Hành chính / Tiếp đón',
];

export function StaffContributionsView({
  activeMonthKey,
  settings,
  staff,
  contributions,
  onAddStaff,
  onUpdateStaff,
  onRequestDeleteStaff,
  onMarkPaid,
  onUnmarkPaid,
  onMarkAllPaid,
  onUpdateDefaultAmount,
}: StaffContributionsViewProps) {
  const [viewMode, setViewMode] = useState<'monthly' | 'annual'>('monthly');
  const [defaultPayMethod, setDefaultPayMethod] = useState<PaymentMethod>('transfer');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);

  // Staff modal form state
  const [name, setName] = useState('');
  const [role, setRole] = useState('Điều dưỡng');
  const [customAmountStr, setCustomAmountStr] = useState('');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState('');

  // Quick default contribution inline edit
  const [editingDefaultRate, setEditingDefaultRate] = useState(false);
  const [defaultRateStr, setDefaultRateStr] = useState('');

  const activeYear = parseInt(activeMonthKey.split('-')[0], 10);
  const yearMonths = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => `${activeYear}-${String(idx + 1).padStart(2, '0')}`),
    [activeYear]
  );

  const contributionMap = useMemo(() => {
    const map = new Map<string, StaffContribution>();
    for (const c of contributions) {
      map.set(`${c.staffId}_${c.monthKey}`, c);
    }
    return map;
  }, [contributions]);

  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff]);

  const monthlyStats = useMemo(() => {
    let expectedTotal = 0;
    let collectedTotal = 0;
    let paidCount = 0;

    for (const member of activeStaff) {
      const rate = member.customMonthlyAmount ?? settings.defaultMonthlyContribution;
      expectedTotal += rate;
      const rec = contributionMap.get(`${member.id}_${activeMonthKey}`);
      if (rec) {
        paidCount += 1;
        collectedTotal += rec.amount;
      }
    }

    return {
      expectedTotal,
      collectedTotal,
      paidCount,
      unpaidCount: activeStaff.length - paidCount,
    };
  }, [activeStaff, settings.defaultMonthlyContribution, contributionMap, activeMonthKey]);

  const openAddModal = () => {
    setEditingMember(null);
    setName('');
    setRole('Điều dưỡng');
    setCustomAmountStr('');
    setActive(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (member: StaffMember) => {
    setEditingMember(member);
    setName(member.name);
    setRole(member.role);
    setCustomAmountStr(
      member.customMonthlyAmount ? formatInputDigits(String(member.customMonthlyAmount)) : ''
    );
    setActive(member.active);
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Vui lòng nhập họ và tên nhân sự.');
      return;
    }
    if (!role.trim()) {
      setFormError('Vui lòng nhập chức danh.');
      return;
    }
    const parsedCustom = parseVNDInput(customAmountStr);
    const payload = {
      name: name.trim(),
      role: role.trim(),
      customMonthlyAmount: parsedCustom > 0 ? parsedCustom : undefined,
      active,
    };
    if (editingMember) {
      onUpdateStaff(editingMember.id, payload);
    } else {
      onAddStaff(payload);
    }
    setModalOpen(false);
  };

  const handleSaveDefaultRate = () => {
    const val = parseVNDInput(defaultRateStr);
    if (val > 0) {
      onUpdateDefaultAmount(val);
    }
    setEditingDefaultRate(false);
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Summary Bar */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-4 sm:border-b sm:border-r sm:border-slate-200 lg:border-b-0 lg:border-r-0">
          <p className="text-xs font-medium text-slate-500">Nhân sự đang công tác</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {activeStaff.length}{' '}
            <span className="font-sans text-xs font-normal text-slate-500">người</span>
          </p>
        </div>

        <div className="p-4 sm:border-b sm:border-slate-200 lg:border-b-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Mức đóng chung / tháng</p>
            {!editingDefaultRate && (
              <button
                type="button"
                onClick={() => {
                  setDefaultRateStr(formatInputDigits(String(settings.defaultMonthlyContribution)));
                  setEditingDefaultRate(true);
                }}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                Thay đổi
              </button>
            )}
          </div>
          {editingDefaultRate ? (
            <div className="mt-1.5 flex items-center gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                value={defaultRateStr}
                onChange={(e) => setDefaultRateStr(formatInputDigits(e.target.value))}
                className="w-28 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                autoFocus
              />
              <button
                type="button"
                onClick={handleSaveDefaultRate}
                className="rounded-md bg-teal-700 px-2 py-1 text-xs font-medium text-white hover:bg-teal-800"
              >
                Lưu
              </button>
              <button
                type="button"
                onClick={() => setEditingDefaultRate(false)}
                className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
              >
                Hủy
              </button>
            </div>
          ) : (
            <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatVND(settings.defaultMonthlyContribution)}
            </p>
          )}
        </div>

        <div className="p-4 sm:border-r sm:border-slate-200 lg:border-r-0">
          <p className="text-xs font-medium text-slate-500">
            Tiến độ {formatMonthLabel(activeMonthKey)}
          </p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-teal-700 tabular-nums">
            {monthlyStats.paidCount}/{activeStaff.length}
            <span className="ml-2 font-sans text-xs font-normal text-slate-500">
              {monthlyStats.unpaidCount > 0
                ? `Còn ${monthlyStats.unpaidCount} chưa đóng`
                : activeStaff.length > 0
                ? 'Đã hoàn thành 100%'
                : ''}
            </span>
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">
            Thực thu / Dự kiến ({formatMonthLabel(activeMonthKey)})
          </p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
            {formatVND(monthlyStats.collectedTotal)}
          </p>
          <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
            Dự kiến: {formatVND(monthlyStats.expectedTotal)}
          </p>
        </div>
      </section>

      {/* Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setViewMode('monthly')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'monthly'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Thu quỹ {formatMonthLabel(activeMonthKey)}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('annual')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'annual'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bảng theo năm {activeYear}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span>Hình thức mặc định:</span>
            <select
              aria-label="Hình thức thanh toán khi đánh dấu đã đóng quỹ"
              value={defaultPayMethod}
              onChange={(e) => setDefaultPayMethod(e.target.value as PaymentMethod)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
            >
              <option value="transfer">Chuyển khoản</option>
              <option value="cash">Tiền mặt</option>
            </select>
          </div>

          {viewMode === 'monthly' && monthlyStats.unpaidCount > 0 && (
            <button
              type="button"
              onClick={() => onMarkAllPaid(activeMonthKey, defaultPayMethod)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 whitespace-nowrap shrink-0"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Đánh dấu tất cả đã đóng
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Thêm nhân sự
          </button>
        </div>
      </section>

      {/* Main Content: Empty State or Monthly Table or Annual Matrix */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {staff.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-display text-base font-semibold text-slate-800">
              Chưa có danh sách nhân sự Khoa Khám Bệnh
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
              Thêm cán bộ, bác sĩ, điều dưỡng để quản lý đóng quỹ hàng tháng. Khi xác nhận đã đóng,
              phiếu thu sẽ tự động được ghi vào Sổ thu chi.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm nhân sự đầu tiên
            </button>
          </div>
        ) : viewMode === 'monthly' ? (
          <>
            {/* Mobile Touch List (< md) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {staff.map((member) => {
                const record = contributionMap.get(`${member.id}_${activeMonthKey}`);
                const rate = member.customMonthlyAmount ?? settings.defaultMonthlyContribution;
                return (
                  <div
                    key={member.id}
                    className={`p-4 ${!member.active ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{member.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {member.role}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono font-medium text-slate-700 tabular-nums">
                            {formatVND(record ? record.amount : rate)}
                          </span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(member)}
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                          aria-label={`Sửa thông tin ${member.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteStaff(member)}
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Xóa ${member.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="text-xs">
                        {record ? (
                          <span className="font-medium text-emerald-700">
                            Đã đóng · {formatDateVN(record.paidDate)}
                          </span>
                        ) : (
                          <span className="font-medium text-amber-700">Chưa đóng</span>
                        )}
                      </div>
                      {record ? (
                        <button
                          type="button"
                          onClick={() => onUnmarkPaid(member.id, activeMonthKey)}
                          className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap"
                        >
                          Hủy xác nhận
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!member.active}
                          onClick={() =>
                            onMarkPaid(member.id, activeMonthKey, {
                              paymentMethod: defaultPayMethod,
                            })
                          }
                          className="min-h-[40px] rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
                        >
                          Ghi nhận đã đóng
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="w-12 px-5 py-3 font-medium">STT</th>
                    <th className="px-4 py-3 font-medium">Họ và tên · Chức danh</th>
                    <th className="px-4 py-3 text-right font-medium whitespace-nowrap">Mức đóng</th>
                    <th className="px-4 py-3 font-medium">Trạng thái {formatMonthLabel(activeMonthKey)}</th>
                    <th className="px-5 py-3 text-right font-medium whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staff.map((member, index) => {
                    const record = contributionMap.get(`${member.id}_${activeMonthKey}`);
                    const rate = member.customMonthlyAmount ?? settings.defaultMonthlyContribution;
                    return (
                      <tr
                        key={member.id}
                        className={`transition-colors hover:bg-slate-50/80 ${
                          !member.active ? 'opacity-60' : ''
                        }`}
                      >
                        <td className="px-5 py-3 font-mono text-xs text-slate-400 tabular-nums">
                          {index + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{member.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {member.role}
                            {!member.active && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">
                                  ·
                                </span>
                                <span>Tạm nghỉ công tác</span>
                              </>
                            )}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                          {formatVND(record ? record.amount : rate)}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {record ? (
                            <div>
                              <span className="font-semibold text-emerald-700">Đã đóng</span>
                              <span className="mx-1.5 text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono text-slate-500 tabular-nums">
                                {formatDateVN(record.paidDate)}
                              </span>
                              <span className="mx-1.5 text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-500">
                                {formatPaymentMethod(record.paymentMethod)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-medium text-amber-700">Chưa đóng</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {record ? (
                              <button
                                type="button"
                                onClick={() => onUnmarkPaid(member.id, activeMonthKey)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap"
                              >
                                Hủy xác nhận
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!member.active}
                                onClick={() =>
                                  onMarkPaid(member.id, activeMonthKey, {
                                    paymentMethod: defaultPayMethod,
                                  })
                                }
                                className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
                              >
                                Ghi nhận đã đóng
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(member)}
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                              title="Sửa thông tin nhân sự"
                              aria-label={`Sửa thông tin ${member.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDeleteStaff(member)}
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                              title="Xóa nhân sự"
                              aria-label={`Xóa ${member.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          /* Annual 12-Month Matrix */
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 font-medium whitespace-nowrap">
                    Nhân sự
                  </th>
                  {yearMonths.map((mk, idx) => (
                    <th
                      key={mk}
                      className={`px-2 py-3 text-center font-mono font-medium whitespace-nowrap ${
                        mk === activeMonthKey ? 'text-teal-800' : ''
                      }`}
                    >
                      T{idx + 1}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right font-medium whitespace-nowrap">
                    Tổng năm {activeYear}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((member) => {
                  let yearSum = 0;
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 bg-white px-4 py-2.5 whitespace-nowrap">
                        <p className="font-medium text-slate-900">{member.name}</p>
                        <p className="text-[11px] text-slate-500">{member.role}</p>
                      </td>
                      {yearMonths.map((mk) => {
                        const rec = contributionMap.get(`${member.id}_${mk}`);
                        if (rec) yearSum += rec.amount;
                        return (
                          <td key={mk} className="px-1.5 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                if (rec) {
                                  onUnmarkPaid(member.id, mk);
                                } else {
                                  onMarkPaid(member.id, mk, { paymentMethod: defaultPayMethod });
                                }
                              }}
                              title={
                                rec
                                  ? `${member.name} đã đóng ${formatVND(rec.amount)} (${formatMonthLabel(mk)}). Nhấn để hủy.`
                                  : `Đánh dấu ${member.name} đã đóng quỹ ${formatMonthLabel(mk)}`
                              }
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                                rec
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-slate-200 bg-white text-slate-300 hover:border-teal-400 hover:text-teal-700'
                              }`}
                            >
                              {rec ? <Check className="h-3.5 w-3.5" /> : '—'}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatVND(yearSum)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/80 font-mono text-xs font-semibold text-slate-800">
                  <td className="sticky left-0 bg-slate-50 px-4 py-3 font-sans">Tổng thu theo tháng</td>
                  {yearMonths.map((mk) => {
                    const monthCount = staff.filter((m) =>
                      contributionMap.has(`${m.id}_${mk}`)
                    ).length;
                    return (
                      <td key={mk} className="px-1.5 py-3 text-center tabular-nums text-slate-600">
                        {monthCount}/{activeStaff.length}
                      </td>
                    );
                  })}
                  <td className="px-4 py-3 text-right text-emerald-700 tabular-nums whitespace-nowrap">
                    {formatVND(
                      contributions
                        .filter((c) => c.monthKey.startsWith(`${activeYear}-`))
                        .reduce((sum, c) => sum + c.amount, 0)
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Staff Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-modal-title"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 id="staff-modal-title" className="font-display text-base font-semibold text-slate-900">
                {editingMember ? 'Cập nhật thông tin nhân sự' : 'Thêm nhân sự Khoa Khám Bệnh'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="space-y-4 p-6">
              <div>
                <label htmlFor="staff-name" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Họ và tên
                </label>
                <input
                  id="staff-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="VD: BS. Nguyễn Minh Tuấn"
                  autoFocus
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="staff-role" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Chức danh / Vị trí
                </label>
                <input
                  id="staff-role"
                  type="text"
                  list="role-presets-list"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="VD: Điều dưỡng, Bác sĩ..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
                <datalist id="role-presets-list">
                  {ROLE_PRESETS.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>

              <div>
                <label htmlFor="staff-custom-amount" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Mức đóng riêng / tháng (để trống để dùng mức chung{' '}
                  {formatVND(settings.defaultMonthlyContribution)})
                </label>
                <input
                  id="staff-custom-amount"
                  type="text"
                  inputMode="numeric"
                  value={customAmountStr}
                  onChange={(e) => setCustomAmountStr(formatInputDigits(e.target.value))}
                  placeholder={formatVND(settings.defaultMonthlyContribution, false)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Đang công tác (tính vào chỉ tiêu đóng quỹ hàng tháng)
              </label>

              {formError && <p className="text-xs font-medium text-red-600">{formError}</p>}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  {editingMember ? 'Cập nhật' : 'Thêm nhân sự'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
