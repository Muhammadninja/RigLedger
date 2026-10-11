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
    { type: 'other',     ...EXPENSE_TYPE_META.other },
];
