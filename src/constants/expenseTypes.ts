import { palette } from './theme';
import type { FlexibleExpenseType } from '../types';

export interface ExpenseTypeMeta {
    label: string;
    icon: string;
    color: string;
    bg: string;
}

/**
 * Canonical metadata for every flexible expense type.
 * Single source of truth — used by the expense picker, dashboard, and history.
 */
export const EXPENSE_TYPE_META: Record<FlexibleExpenseType, ExpenseTypeMeta> = {
    repair: { label: 'Repair', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    maintenance: { label: 'Maintenance', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    parking: { label: 'Parking', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    wash: { label: 'Truck wash', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    scales: { label: 'Scales', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    meals: { label: 'Meals', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    lodging: { label: 'Lodging', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    lease: { label: 'Lease payment', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    insurance: { label: 'Insurance', icon: 'receipt-outline', color: palette.orange500, bg: palette.orange50 },
    fuel:      { label: 'Fuel',          icon: 'water',                     color: palette.orange500, bg: palette.orange50 },
    toll:      { label: 'Toll Road',     icon: 'shield-checkmark',           color: palette.orange500, bg: palette.orange50 },
    violation: { label: 'Violation Fee', icon: 'warning',                    color: palette.orange500, bg: palette.orange50 },
    late_fee:  { label: 'Late Fee',      icon: 'time',                       color: palette.orange500, bg: palette.orange50 },
    other:     { label: 'Other',         icon: 'ellipsis-horizontal-circle', color: palette.orange500, bg: palette.orange50 },
};

/** Ordered list used by the expense-type picker UI. */
export const EXPENSE_TYPES_LIST: (ExpenseTypeMeta & { type: FlexibleExpenseType })[] = [
    { type: 'fuel',      ...EXPENSE_TYPE_META.fuel },
    { type: 'toll',      ...EXPENSE_TYPE_META.toll },
    { type: 'violation', ...EXPENSE_TYPE_META.violation },
    { type: 'late_fee',  ...EXPENSE_TYPE_META.late_fee },
    { type: 'repair', ...EXPENSE_TYPE_META.repair },
    { type: 'maintenance', ...EXPENSE_TYPE_META.maintenance },
    { type: 'parking', ...EXPENSE_TYPE_META.parking },
    { type: 'wash', ...EXPENSE_TYPE_META.wash },
    { type: 'scales', ...EXPENSE_TYPE_META.scales },
    { type: 'meals', ...EXPENSE_TYPE_META.meals },
    { type: 'lodging', ...EXPENSE_TYPE_META.lodging },
    { type: 'lease', ...EXPENSE_TYPE_META.lease },
    { type: 'insurance', ...EXPENSE_TYPE_META.insurance },
    { type: 'other',     ...EXPENSE_TYPE_META.other },
];
