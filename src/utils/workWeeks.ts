import { computeWorkWeekStart } from '../store/expenseStore';
import type { DayOfWeek, FlexibleExpense, Trip } from '../types';
import { ledgerDate } from './ledgerPeriod';

export function workWeeks(trips: Trip[], expenses: FlexibleExpense[], workStart: DayOfWeek, starts: (string | number | null | undefined)[]) {
    const current = computeWorkWeekStart(workStart).getTime();
    const records = [...trips, ...expenses].map(ledgerDate);
    const epochs = [...starts, ...records].filter(value => value != null && Number.isFinite(new Date(value).getTime()))
        .map(value => computeWorkWeekStart(workStart, new Date(value!)).getTime());
    const first = epochs.reduce((earliest, value) => Math.min(earliest, value), current);
    const weeks = Array.from(new Set([current, ...records.filter(date => Number.isFinite(new Date(date).getTime())).map(date => computeWorkWeekStart(workStart, new Date(date)).getTime())])).sort((a, b) => b - a);
    const range = (epoch: number) => {
        const since = new Date(epoch);
        const until = new Date(since); until.setDate(until.getDate() + 7); until.setMilliseconds(until.getMilliseconds() - 1);
        return { since, until };
    };
    const label = (epoch: number) => {
        const { since, until } = range(epoch);
        const number = Math.round((epoch - first) / 604800000) + 1;
        const date = (value: Date) => value.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return `${number > 0 ? `Week ${number}` : 'Previous Week'} · ${date(since)} – ${date(until)}, ${until.getFullYear()}`;
    };
    return { current, weeks, range, label };
}
