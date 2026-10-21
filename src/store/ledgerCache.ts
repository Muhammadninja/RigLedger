import type { DriverPersonalInfo, DriverProfile, FixedExpenses, FlexibleExpense, Trip } from '../types';
import type { SyncTask } from './expenseStore';
import type { CloudVersions } from '../services/syncService';

export interface CachedAccount {
    profile: DriverProfile | null;
    driverInfo: DriverPersonalInfo | null;
    fixedExpenses: FixedExpenses;
    trips: Trip[];
    flexibleExpenses: FlexibleExpense[];
    syncQueue: SyncTask[];
    cloudVersions: CloudVersions;
    lastWeekStartEpoch: number | null;
    standaloneMigrated: boolean;
}

export function taskKey(task: SyncTask, userId: string): string {
    switch (task.type) {
        case 'upsert_profile': return `profile:${userId}`;
        case 'upsert_fixed_expenses': return `fixed:${userId}`;
        case 'upsert_driver_info': return `driver:${userId}`;
        case 'upsert_trip': case 'delete_trip': return `trip:${task.payload.id}`;
        case 'upsert_expense': case 'delete_expense': return `expense:${task.payload.id}`;
    }
}

// This bounds only confirmed cloud copies. Unknown/legacy records and pending
// writes are never evicted. The caller blocks new edits if unsynced data is full.
export function cacheAccount(account: CachedAccount, userId: string, active = true): CachedAccount {
    if (userId === 'local') return account;
    const pending = new Set(account.syncQueue.map(task => taskKey(task, userId)));
    const versions = account.cloudVersions ?? {};
    let budget = active ? 256 * 1024 : 0;
    const keep = <T extends Trip | FlexibleExpense>(rows: T[], kind: string): T[] => {
        let count = 0;
        return [...rows].sort((a, b) => b.date.localeCompare(a.date)).filter(row => {
            if (!versions[`${kind}:${row.id}`] || pending.has(`${kind}:${row.id}`)) return true;
            const bytes = JSON.stringify(row).length * 2;
            if (++count > 100 || bytes > budget) return false;
            budget -= bytes;
            return true;
        });
    };
    const trips = keep(account.trips, 'trip');
    const flexibleExpenses = keep(account.flexibleExpenses, 'expense');
    const retained = new Set([...pending, ...trips.map(row => `trip:${row.id}`), ...flexibleExpenses.map(row => `expense:${row.id}`), `profile:${userId}`, `fixed:${userId}`, `driver:${userId}`]);
    return { ...account, trips, flexibleExpenses, cloudVersions: Object.fromEntries(Object.entries(versions).filter(([key]) => retained.has(key))) };
}

export const DEVICE_BUDGET = 2 * 1024 * 1024;
