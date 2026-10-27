import type { FlexibleExpense, Trip } from '../types';
import { parseDate } from './validation';

/** Work-week assignment is independent of the actual receipt/trip date. */
export function ledgerDate(row: { date: string; workWeekStart?: string; calendarDate?: string }): string {
    return (row.workWeekStart ? parseDate(row.workWeekStart)?.toISOString() : undefined) ?? (row.calendarDate ? parseDate(row.calendarDate)?.toISOString() : undefined) ?? row.date;
}

export type LedgerPeriod = { since: Date; until: Date };
export function inPeriod(date: string, period: LedgerPeriod) {
    const time = new Date(date).getTime();
    return time >= period.since.getTime() && time <= period.until.getTime();
}
export function allRecordsPeriod(trips: Trip[], expenses: FlexibleExpense[]): LedgerPeriod {
    const now = new Date();
    const bounds = [...trips, ...expenses].reduce((range, row) => {
        const time = new Date(ledgerDate(row)).getTime();
        if (Number.isFinite(time)) { range.min = Math.min(range.min, time); range.max = Math.max(range.max, time); }
        return range;
    }, { min: now.getTime(), max: now.getTime() });
    const since = new Date(bounds.min); since.setHours(0, 0, 0, 0);
    const until = new Date(bounds.max);
    until.setHours(23, 59, 59, 999);
    return { since, until };
}

/** New records preserve a calendar date across timezone changes; legacy ISO dates
 * retain their original interpretation rather than inventing a date migration. */
export function actualDate(row: { date: string; calendarDate?: string }) {
    return (row.calendarDate ? parseDate(row.calendarDate) : null) ?? new Date(row.date);
}
