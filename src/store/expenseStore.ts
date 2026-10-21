import { ledgerDate } from '../utils/ledgerPeriod';
import { money, sumMoney, calendarDays } from '../utils/validation';
import { flushLocalWrites } from '../services/localStorage';
import { localStorage } from '../services/localStorage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { deleteTripRemote, deleteStandaloneRemote, fetchCloudSnapshot, syncFixedExpensesUp,
    syncProfileUp, syncTripUp, syncStandaloneUp, syncDriverInfoUp, SyncConflictError,
    type CloudVersions } from '../services/syncService';
import { cacheAccount, taskKey, DEVICE_BUDGET, type CachedAccount } from './ledgerCache';
import type {
    AppSettings,
    DayOfWeek,
    DriverPersonalInfo,
    DriverProfile,
    FixedExpenses,
    FlexibleExpense,
    Trip,
} from '../types';

// ─── Constants ────────────────────────────────────────────────────────────────

const WEEKS_PER_MONTH = 4.33;

// ─── Default values ───────────────────────────────────────────────────────────

const defaultFixed: FixedExpenses = {
    dispatchFeePercentage: 0,
    cargoInsurance: { frequency: 'weekly', amount: 0 },
    administrationFee: 0,
    ifta: 0,
    eld: 0,
    def: 0,
    trailerRent: { frequency: 'weekly', amount: 0 },
    truckLease: { fixedPaymentPerWeek: 0, perMilePayment: 0 },
};

const defaultSettings: AppSettings = {
    language: 'en',
    theme: 'light',
};

// ─── Weekly Breakdown type ────────────────────────────────────────────────────

export interface FixedDeductionItems {
    dispatchFee: number;
    cargoInsurance: number;
    administrationFee: number;
    ifta: number;
    eld: number;
    def: number;
    truckLease: number;
    trailerRent: number;
}

export interface WeeklyBreakdown {
    grossIncome: number;
    fixedDeductions: number;
    tripExpenseDeductions: number;
    flexibleDeductions: number;
    totalDeductions: number;
    netIncome: number;
    weeklyTripCount: number;
    fixedItems: FixedDeductionItems;
    /** Elapsed days in the current work week (1–7; <7 means week is still in progress). */
    days: number;
    /** Sum of totalMiles across this week's trips. */
    totalMiles: number;
}

export interface DetailedPeriodAnalysis {
    since: Date;
    until: Date;
    /** Exact number of days in the range (may be fractional). */
    days: number;
    tripCount: number;
    grossTotal: number;
    itemizedFixed: FixedDeductionItems;
    fixedTotal: number;
    variableTotal: number;
    totalDeductions: number;
    netTakeHome: number;
    /** Tax rate sourced from driver profile (0 if not configured). */
    taxEstimateRate: number;
    /** Amount to set aside for taxes. Zero when netTakeHome ≤ 0 or rate not set. */
    taxProvision: number;
    /** netTakeHome − taxProvision — money the driver actually keeps. */
    postTaxEstimate: number;
}

// ─── Sync queue ───────────────────────────────────────────────────────────────

/** A serialisable pending cloud operation stored in AsyncStorage between sessions. */
export type SyncTask = (
    | { type: 'upsert_profile'; payload: DriverProfile }
    | { type: 'upsert_fixed_expenses'; payload: FixedExpenses }
    | { type: 'upsert_driver_info'; payload: DriverPersonalInfo }
    | { type: 'upsert_trip'; payload: Trip }
    | { type: 'delete_trip'; payload: { id: string } }
    | { type: 'upsert_expense'; payload: FlexibleExpense }
    | { type: 'delete_expense'; payload: { id: string } }
) & { timestamp: number; mutationId?: string; baseRevision?: number };

// ─── Store interface ──────────────────────────────────────────────────────────

type AccountData = CachedAccount;

interface ExpenseStore {
    accounts: Record<string, AccountData>;
    syncError: string | null;
    cloudVersions: CloudVersions;
    standaloneMigrated: boolean;
    cloudLoaded: boolean;
    syncConflict: string | null;
    lastSyncedAt: number | null;
    importLocalData: () => void;
    resolveSyncConflict: (choice: 'device' | 'cloud') => Promise<void>;

    profile: DriverProfile | null;
    driverInfo: DriverPersonalInfo | null;
    fixedExpenses: FixedExpenses;
    flexibleExpenses: FlexibleExpense[];
    trips: Trip[];
    appSettings: AppSettings;
    /** Authenticated Supabase user ID. Set on sign-in, cleared on sign-out. */
    userId: string | null;
    /** Pending cloud operations that could not be dispatched due to network failure. */
    syncQueue: SyncTask[];
    /** True while processSyncQueue is actively flushing tasks. */
    isSyncing: boolean;
    /** Epoch ms of the work-week start at the time of the last auto-reset. Null on first launch. */
    lastWeekStartEpoch: number | null;

    // ── Auth ─────────────────────────────────────────────────────────────────
    setUserId: (id: string | null) => void;

    // ── Profile / info ───────────────────────────────────────────────────────
    setProfile: (profile: DriverProfile) => void;
    setDriverInfo: (info: DriverPersonalInfo) => void;

    // ── Fixed expenses ───────────────────────────────────────────────────────
    setFixedExpenses: (expenses: FixedExpenses) => void;

    // ── Global flexible expenses (dashboard) ─────────────────────────────────
    addFlexibleExpense: (expense: Omit<FlexibleExpense, 'id'>) => void;
    updateFlexibleExpense: (id: string, updates: Partial<Omit<FlexibleExpense, 'id'>>) => void;
    removeFlexibleExpense: (id: string) => void;
    clearFlexibleExpenses: () => void;

    // ── Trips (ride history) ─────────────────────────────────────────────────
    addTrip: (trip: Omit<Trip, 'id' | 'expenses'>) => string;
    removeTrip: (id: string) => void;
    updateTrip: (id: string, updates: Partial<Omit<Trip, 'id' | 'expenses'>>) => void;
    addExpenseToTrip: (tripId: string, expense: Omit<FlexibleExpense, 'id'>) => void;
    removeExpenseFromTrip: (tripId: string, expenseId: string) => void;
    updateExpenseInTrip: (tripId: string, expenseId: string, updates: Partial<Omit<FlexibleExpense, 'id'>>) => void;

    // ── Cloud sync ────────────────────────────────────────────────────────────
    loadFromCloud: (userId: string) => Promise<void>;
    /** Drain the syncQueue FIFO. Call when the app gains focus or connectivity. */
    processSyncQueue: () => Promise<void>;

    // ── App settings ──────────────────────────────────────────────────────────
    setAppSettings: (settings: Partial<AppSettings>) => void;

    // ── Week auto-reset ───────────────────────────────────────────────────────
    /** Records the new week without deleting expense history. */
    checkWeekRollover: () => void;
    /** Whole days remaining until the next work-week start (0 = resets today). */
    getDaysUntilReset: () => number;

    // ── Derived data ──────────────────────────────────────────────────────────
    getWeeklyBreakdown: (forDate?: Date) => WeeklyBreakdown;
    getPeriodAnalysis: (since: Date, until: Date) => DetailedPeriodAnalysis;
    getYearlyNet: () => number;
    /** Analyse a precise set of trips by ID — never bleeds in unselected trips or dashboard expenses. */
    getAnalysisForTrips: (tripIds: string[]) => DetailedPeriodAnalysis;
}

// ─── Calculation helpers ──────────────────────────────────────────────────────

export const DAY_MAP: Record<DayOfWeek, number> = { M: 1, T: 2, W: 3, Th: 4, F: 5, Sa: 6, Sun: 0 };

/**
 * Returns the start (00:00:00) of the work week containing `forDate` (defaults to today),
 * aligned to the driver's configured `workPeriodStart` day.
 */
export function computeWorkWeekStart(workPeriodStart: DayOfWeek, forDate?: Date): Date {
    const startDay = DAY_MAP[workPeriodStart];
    const ref = forDate ? new Date(forDate) : new Date();
    let diff = ref.getDay() - startDay;
    if (diff < 0) diff += 7;
    const weekStart = new Date(ref);
    weekStart.setDate(ref.getDate() - diff);
    weekStart.setHours(0, 0, 0, 0);
    return weekStart;
}

/**
 * Returns itemised fixed costs for a given number of days (default 7 = one full week).
 * Dispatch fee is always % of gross (revenue-based, not time-scaled).
 * Every other item is expressed as a daily rate then multiplied by `days`.
 */
function calcWeeklyFixedItemized(
    fixed: FixedExpenses,
    grossTotal: number,
    driverType?: string,
    days: number = 7,
    miles: number = 0,
): FixedDeductionItems {
    const scale = days / 7;
    const weeklyScaled = (v: number) => money(v * scale);

    const cargoWeekly = fixed.cargoInsurance.frequency === 'weekly'
        ? fixed.cargoInsurance.amount
        : fixed.cargoInsurance.amount / WEEKS_PER_MONTH;
    const trailerWeekly = fixed.trailerRent.frequency === 'weekly'
        ? fixed.trailerRent.amount
        : fixed.trailerRent.amount / WEEKS_PER_MONTH;

    return {
        // Dispatch fee is a percentage of gross income for the period
        dispatchFee: money(grossTotal * (fixed.dispatchFeePercentage ?? 0) / 100),
        cargoInsurance: weeklyScaled(cargoWeekly),
        administrationFee: weeklyScaled(fixed.administrationFee),
        ifta: weeklyScaled(fixed.ifta),
        eld: weeklyScaled(fixed.eld ?? 0),
        def: weeklyScaled(fixed.def),
        truckLease: driverType === 'Lease driver' ? 0 : money(weeklyScaled(fixed.truckLease.fixedPaymentPerWeek) + miles * fixed.truckLease.perMilePayment),
        trailerRent: weeklyScaled(trailerWeekly),
    };
}

/** Full Profit & Loss analysis for an arbitrary date range. */
export function calcDetailedPeriodAnalysis(
    trips: Trip[],
    profile: DriverProfile | null,
    fixed: FixedExpenses,
    flexibleExpenses: FlexibleExpense[],
    since: Date,
    until: Date,
): DetailedPeriodAnalysis {
    const periodTrips = trips.filter((t) => {
        const d = new Date(ledgerDate(t));
        return d >= since && d <= until;
    });

    const grossTotal = sumMoney(periodTrips.map(t => t.grossPay ?? 0));

    // Exact fractional days in the range drives proportional fixed-cost scaling
    const days = calendarDays(since, until);

    const itemizedFixed = calcWeeklyFixedItemized(fixed, grossTotal, profile?.driverType, days, periodTrips.reduce((sum, t) => sum + t.totalMiles, 0));
    const fixedTotal = sumMoney(Object.values(itemizedFixed));

    const tripVariableCosts = periodTrips.reduce(
        (sum, t) => sum + sumMoney(t.expenses.map(e => e.amount)),
        0,
    );
    const flexVariableCosts = flexibleExpenses
        .filter((e) => { const d = new Date(ledgerDate(e)); return d >= since && d <= until; })
        .reduce((sum, e) => sum + e.amount, 0);

    const variableTotal = sumMoney([tripVariableCosts, flexVariableCosts]);
    const totalDeductions = sumMoney([fixedTotal, variableTotal]);
    const netTakeHome = money(grossTotal - totalDeductions);

    const taxEstimateRate = profile?.taxEstimateRate ?? 0;
    const taxProvision = netTakeHome > 0 && taxEstimateRate > 0
        ? money((netTakeHome * taxEstimateRate) / 100)
        : 0;
    const postTaxEstimate = money(netTakeHome - taxProvision);

    return {
        since,
        until,
        days,
        tripCount: periodTrips.length,
        grossTotal,
        itemizedFixed,
        fixedTotal,
        variableTotal,
        totalDeductions,
        netTakeHome,
        taxEstimateRate,
        taxProvision,
        postTaxEstimate,
    };
}

/**
 * Adds a task to the sync queue, deduplicating by logical key so we never
 * accumulate stale entries for the same entity.
 */
function enqueueTask(queue: SyncTask[], task: SyncTask, userId: string): SyncTask[] {
    const key = taskKey(task, userId);
    const previous = queue.find(item => taskKey(item, userId) === key);
    return [...queue.filter(item => taskKey(item, userId) !== key),
        { ...task, baseRevision: previous?.baseRevision ?? task.baseRevision, mutationId: genId() }];
}
function genId(): string { return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`; }

function accountData(state: CachedAccount): CachedAccount {
    const { profile, driverInfo, fixedExpenses, trips, flexibleExpenses, syncQueue, cloudVersions, lastWeekStartEpoch, standaloneMigrated } = state;
    return { profile, driverInfo, fixedExpenses, trips, flexibleExpenses, syncQueue, cloudVersions: cloudVersions ?? {}, lastWeekStartEpoch, standaloneMigrated: standaloneMigrated ?? false };
}
function persistedState(state: ExpenseStore) {
    const active = state.userId ?? 'local';
    const accounts = Object.fromEntries(Object.entries(state.accounts).filter(([id]) => id !== active).map(([id, data]) => [id, cacheAccount(accountData(data), id, false)]));
    return { ...cacheAccount(accountData(state), active), accounts, userId: state.userId, appSettings: state.appSettings };
}

let accountGeneration = 0;
let cloudReadGeneration = 0;

// ─── Store ────────────────────────────────────────────────────────────────────

export const useExpenseStore = create<ExpenseStore>()(
    persist(
        (setRaw, get) => {
            const set = setRaw;
            const commit = (patch: Partial<ExpenseStore>, task?: SyncTask) => {
                const state = get();
                if (state.userId && task) {
                    task.baseRevision = state.cloudVersions[taskKey(task, state.userId)] ?? 0;
                    patch.syncQueue = enqueueTask(state.syncQueue, task, state.userId);
                }
                const size = JSON.stringify(persistedState({ ...state, ...patch })).length * 2;
                if (size > DEVICE_BUDGET && size > JSON.stringify(persistedState(state)).length * 2) throw new Error('Device storage budget reached. Sign in and sync before adding more records. Existing records are preserved.');
                set(patch);
            };
            const editTrip = (id: string, edit: (trip: Trip) => Trip) => {
                const trip = get().trips.find(item => item.id === id);
                if (!trip) return;
                const updated = edit(trip);
                commit({ trips: get().trips.map(item => item.id === id ? updated : item) }, { type: 'upsert_trip', payload: updated, timestamp: Date.now() });
            };
            return ({
            accounts: {},
            syncError: null,
            cloudVersions: {}, standaloneMigrated: false, cloudLoaded: false,
            syncConflict: null, lastSyncedAt: null,
            profile: null,
            driverInfo: null,
            fixedExpenses: defaultFixed,
            flexibleExpenses: [],
            trips: [],
            appSettings: defaultSettings,
            userId: null,
            syncQueue: [],
            isSyncing: false,
            lastWeekStartEpoch: null,

            setUserId: (id) => {
                const state = get();
                if (state.userId === id) return;
                accountGeneration++;
                const accounts = { ...state.accounts, [state.userId ?? 'local']: accountData(state) };
                const next = accounts[id ?? 'local'] ?? { profile: null, driverInfo: null, fixedExpenses: defaultFixed, flexibleExpenses: [], trips: [], syncQueue: [], cloudVersions: {}, standaloneMigrated: false, lastWeekStartEpoch: null };
                delete accounts[id ?? 'local'];
                set({ ...accountData(next), accounts, userId: id, isSyncing: false, cloudLoaded: false, syncError: null, syncConflict: null, lastSyncedAt: null });
            },
            setProfile: (profile) => {
                const dates = [...get().trips, ...get().flexibleExpenses].map(row => ledgerDate(row)).filter(date => Number.isFinite(new Date(date).getTime()));
                const workStartedAt = get().profile?.workStartedAt ?? profile.workStartedAt ?? (dates.sort()[0] || new Date(get().lastWeekStartEpoch ?? Date.now()).toISOString()).slice(0, 10);
                const saved = { ...profile, workStartedAt };
                commit({ profile: saved }, { type: 'upsert_profile', payload: saved, timestamp: Date.now() });
            },
            setDriverInfo: (info) => commit({ driverInfo: info }, { type: 'upsert_driver_info', payload: info, timestamp: Date.now() }),
            setFixedExpenses: (expenses) => commit({ fixedExpenses: expenses }, { type: 'upsert_fixed_expenses', payload: expenses, timestamp: Date.now() }),
            addFlexibleExpense: (expense) => {
                const saved = { ...expense, id: genId() };
                commit({ flexibleExpenses: [...get().flexibleExpenses, saved] }, { type: 'upsert_expense', payload: saved, timestamp: Date.now() });
            },
            updateFlexibleExpense: (id, updates) => {
                const existing = get().flexibleExpenses.find(item => item.id === id);
                if (!existing) return;
                const saved = { ...existing, ...updates };
                commit({ flexibleExpenses: get().flexibleExpenses.map(item => item.id === id ? saved : item) }, { type: 'upsert_expense', payload: saved, timestamp: Date.now() });
            },
            removeFlexibleExpense: (id) => commit({ flexibleExpenses: get().flexibleExpenses.filter(item => item.id !== id) }, { type: 'delete_expense', payload: { id }, timestamp: Date.now() }),
            clearFlexibleExpenses: () => { for (const item of [...get().flexibleExpenses]) get().removeFlexibleExpense(item.id); },
            addTrip: (trip) => {
                const saved = { ...trip, id: genId(), expenses: [] };
                commit({ trips: [saved, ...get().trips] }, { type: 'upsert_trip', payload: saved, timestamp: Date.now() });
                return saved.id;
            },
            removeTrip: (id) => commit({ trips: get().trips.filter(item => item.id !== id) }, { type: 'delete_trip', payload: { id }, timestamp: Date.now() }),
            updateTrip: (id, updates) => editTrip(id, trip => ({ ...trip, ...updates })),
            addExpenseToTrip: (id, expense) => editTrip(id, trip => ({ ...trip, expenses: [...trip.expenses, { ...expense, id: genId() }] })),
            removeExpenseFromTrip: (id, expenseId) => editTrip(id, trip => ({ ...trip, expenses: trip.expenses.filter(item => item.id !== expenseId) })),
            updateExpenseInTrip: (id, expenseId, updates) => editTrip(id, trip => ({ ...trip, expenses: trip.expenses.map(item => item.id === expenseId ? { ...item, ...updates } : item) })),

            processSyncQueue: async () => {
                if (get().isSyncing || !get().userId || !get().syncQueue.length || get().syncConflict) return;
                const userId = get().userId!;
                const generation = accountGeneration;
                set({ isSyncing: true, syncError: null });
                try {
                    while (get().syncQueue.length && get().userId === userId && generation === accountGeneration) {
                        let task = get().syncQueue[0];
                        // Upgrade legacy durable queue entries without losing them.
                        if (!task.mutationId) {
                            task = { ...task, mutationId: genId(), baseRevision: task.baseRevision ?? get().cloudVersions[taskKey(task, userId)] ?? 0 };
                            set({ syncQueue: [task, ...get().syncQueue.slice(1)] });
                        }
                        await flushLocalWrites();
                        if (get().userId !== userId || generation !== accountGeneration) return;
                        const key = taskKey(task, userId);
                        const write = { revision: task.baseRevision ?? 0, mutationId: task.mutationId! };
                        let revision: number;
                        try {
                            switch (task.type) {
                                case 'upsert_profile': revision = await syncProfileUp(userId, task.payload, write); break;
                                case 'upsert_fixed_expenses': revision = await syncFixedExpensesUp(userId, task.payload, write); break;
                                case 'upsert_driver_info': revision = await syncDriverInfoUp(userId, task.payload, write); break;
                                case 'upsert_trip': revision = await syncTripUp(userId, task.payload, write); break;
                                case 'delete_trip': revision = await deleteTripRemote(task.payload.id, userId, write); break;
                                case 'upsert_expense': revision = await syncStandaloneUp(userId, task.payload, write); break;
                                case 'delete_expense': revision = await deleteStandaloneRemote(task.payload.id, userId, write); break;
                            }
                        } catch (error) {
                            if (get().userId === userId && generation === accountGeneration) set({ syncConflict: error instanceof SyncConflictError ? key : null, syncError: error instanceof SyncConflictError ? error.message : 'Cloud sync failed. Your edits are retained on this device. Retry when online.' });
                            return;
                        }
                        if (get().userId !== userId || generation !== accountGeneration) return;
                        set(state => ({
                            cloudVersions: { ...state.cloudVersions, [key]: revision },
                            syncQueue: state.syncQueue.filter(item => item.mutationId !== task.mutationId).map(item => taskKey(item, userId) === key ? { ...item, baseRevision: revision } : item),
                            lastSyncedAt: Date.now(),
                        }));
                    }
                } finally {
                    if (get().userId === userId && generation === accountGeneration) set({ isSyncing: false });
                }
            },
            loadFromCloud: async (userId) => {
                if (get().userId !== userId) get().setUserId(userId);
                const generation = accountGeneration;
                const readGeneration = ++cloudReadGeneration;
                const before = get();
                // Migrate only this signed-in account's legacy standalone records.
                if (!before.standaloneMigrated) {
                    let queue = before.syncQueue;
                    for (const trip of before.trips) {
                        if (!before.cloudVersions[`trip:${trip.id}`] && !queue.some(task => taskKey(task, userId) === `trip:${trip.id}`)) queue = enqueueTask(queue, { type: 'upsert_trip', payload: trip, timestamp: Date.now(), baseRevision: 0 }, userId);
                    }
                    if (before.profile && !before.cloudVersions[`profile:${userId}`] && !queue.some(task => task.type === 'upsert_profile')) queue = enqueueTask(queue, { type: 'upsert_profile', payload: before.profile, timestamp: Date.now(), baseRevision: 0 }, userId);
                    if (before.profile && !before.cloudVersions[`fixed:${userId}`] && !queue.some(task => task.type === 'upsert_fixed_expenses')) queue = enqueueTask(queue, { type: 'upsert_fixed_expenses', payload: before.fixedExpenses, timestamp: Date.now(), baseRevision: 0 }, userId);
                    for (const expense of before.flexibleExpenses) {
                        if (!queue.some(task => taskKey(task, userId) === `expense:${expense.id}`)) queue = enqueueTask(queue, { type: 'upsert_expense', payload: expense, timestamp: Date.now(), baseRevision: 0 }, userId);
                    }
                    if (before.driverInfo && !queue.some(task => task.type === 'upsert_driver_info')) queue = enqueueTask(queue, { type: 'upsert_driver_info', payload: before.driverInfo, timestamp: Date.now(), baseRevision: 0 }, userId);
                    set({ standaloneMigrated: true, syncQueue: queue });
                }
                const snapshot = get();
                let cloud: Awaited<ReturnType<typeof fetchCloudSnapshot>>;
                try { cloud = await fetchCloudSnapshot(userId); }
                catch (error) {
                    if (get().userId === userId && generation === accountGeneration) set({ syncError: 'Unable to load cloud records. Cached records and pending edits are preserved.' });
                    throw error;
                }
                if (get().userId !== userId || generation !== accountGeneration || readGeneration !== cloudReadGeneration) return;
                const state = get();
                const merge = <T extends Trip | FlexibleExpense>(remote: T[], current: T[], original: T[], kind: 'trip' | 'expense') => {
                    const base = new Map(remote.map(row => [row.id, row]));
                    const pending = new Map(state.syncQueue.filter(task => taskKey(task, userId).startsWith(`${kind}:`)).map(task => [taskKey(task, userId).slice(kind.length + 1), task]));
                    const old = new Map(original.map(row => [row.id, row]));
                    for (const row of current) {
                        const task = pending.get(row.id);
                        if (task?.type.startsWith('delete_')) base.delete(row.id);
                        else if (task || old.get(row.id) !== row || !snapshot.cloudVersions[`${kind}:${row.id}`]) base.set(row.id, row);
                        old.delete(row.id);
                    }
                    for (const [id] of old) base.delete(id); // deleted while read was pending
                    for (const [id, task] of pending) if (task.type.startsWith('delete_')) base.delete(id);
                    return [...base.values()].sort((a, b) => b.date.localeCompare(a.date));
                };
                const pendingKeys = new Set(state.syncQueue.map(task => taskKey(task, userId)));
                const versions = { ...state.cloudVersions };
                for (const [key, version] of Object.entries(cloud.versions)) {
                    // A completed concurrent write wins over an older read snapshot.
                    if (!pendingKeys.has(key)) versions[key] = Math.max(versions[key] ?? 0, version);
                }
                const unchanged = (kind: string) => !pendingKeys.has(`${kind}:${userId}`);
                set({
                    profile: unchanged('profile') && state.profile === snapshot.profile ? cloud.profile ?? state.profile : state.profile,
                    fixedExpenses: unchanged('fixed') && state.fixedExpenses === snapshot.fixedExpenses ? cloud.fixedExpenses ?? state.fixedExpenses : state.fixedExpenses,
                    driverInfo: unchanged('driver') && state.driverInfo === snapshot.driverInfo ? cloud.driverInfo ? { ...cloud.driverInfo, profileImageUri: state.driverInfo?.profileImageUri } : state.driverInfo : state.driverInfo,
                    trips: merge(cloud.trips, state.trips, snapshot.trips, 'trip'),
                    flexibleExpenses: merge(cloud.flexibleExpenses, state.flexibleExpenses, snapshot.flexibleExpenses, 'expense'),
                    cloudVersions: versions, cloudLoaded: true, lastSyncedAt: Date.now(),
                    syncError: state.syncQueue.length ? state.syncError : null,
                });
                await get().processSyncQueue();
            },
            importLocalData: () => {
                const state = get();
                if (!state.userId || !state.cloudLoaded) throw new Error('Wait for this account to load before importing device records.');
                const local = state.accounts.local;
                if (!local) return;
                let queue = state.syncQueue;
                for (const trip of local.trips) if (!state.trips.some(row => row.id === trip.id)) queue = enqueueTask(queue, { type: 'upsert_trip', payload: trip, timestamp: Date.now(), baseRevision: 0 }, state.userId);
                for (const expense of local.flexibleExpenses) if (!state.flexibleExpenses.some(row => row.id === expense.id)) queue = enqueueTask(queue, { type: 'upsert_expense', payload: expense, timestamp: Date.now(), baseRevision: 0 }, state.userId);
                const profile = state.profile ?? local.profile;
                const driverInfo = state.driverInfo ?? local.driverInfo;
                const fixedExpenses = state.profile ? state.fixedExpenses : local.fixedExpenses;
                if (!state.profile && profile) queue = enqueueTask(queue, { type: 'upsert_profile', payload: profile, timestamp: Date.now(), baseRevision: 0 }, state.userId);
                if (!state.driverInfo && driverInfo) queue = enqueueTask(queue, { type: 'upsert_driver_info', payload: driverInfo, timestamp: Date.now(), baseRevision: 0 }, state.userId);
                if (!state.profile) queue = enqueueTask(queue, { type: 'upsert_fixed_expenses', payload: fixedExpenses, timestamp: Date.now(), baseRevision: 0 }, state.userId);
                set({ profile, driverInfo, fixedExpenses, trips: [...state.trips, ...local.trips.filter(row => !state.trips.some(existing => existing.id === row.id))], flexibleExpenses: [...state.flexibleExpenses, ...local.flexibleExpenses.filter(row => !state.flexibleExpenses.some(existing => existing.id === row.id))], syncQueue: queue });
                // The local source remains until the user chooses to remove it.
            },
            resolveSyncConflict: async (choice) => {
                const userId = get().userId;
                const key = get().syncConflict;
                if (!userId || !key || get().isSyncing) return;
                const generation = accountGeneration;
                const cloud = await fetchCloudSnapshot(userId);
                if (get().userId !== userId || generation !== accountGeneration) return;
                const task = get().syncQueue.find(item => taskKey(item, userId) === key);
                // Restoring a remotely deleted record is a new record, so a stale
                // device cannot undo deletion of the original identity.
                if (choice === 'device' && task && cloud.versions[key] &&
                    ((task.type === 'upsert_trip' && !cloud.trips.some(row => row.id === task.payload.id)) ||
                     (task.type === 'upsert_expense' && !cloud.flexibleExpenses.some(row => row.id === task.payload.id)))) {
                    const payload = { ...task.payload, id: genId() };
                    const restored = { ...task, payload, mutationId: genId(), baseRevision: 0 } as SyncTask;
                    set(state => ({ syncConflict: null, syncError: null,
                        syncQueue: [...state.syncQueue.filter(item => taskKey(item, userId) !== key), restored],
                        ...(task.type === 'upsert_trip' ? { trips: state.trips.map(row => row.id === task.payload.id ? payload as Trip : row) }
                            : { flexibleExpenses: state.flexibleExpenses.map(row => row.id === task.payload.id ? payload as FlexibleExpense : row) }),
                    }));
                    await get().processSyncQueue();
                    return;
                }
                set(state => ({ syncConflict: null, syncError: null,
                    cloudVersions: { ...state.cloudVersions, [key]: cloud.versions[key] ?? 0 },
                    syncQueue: choice === 'cloud' ? state.syncQueue.filter(task => taskKey(task, userId) !== key) : state.syncQueue.map(task => taskKey(task, userId) === key ? { ...task, baseRevision: cloud.versions[key] ?? 0, mutationId: genId() } : task),
                    ...(choice === 'cloud' ? key.startsWith('trip:') ? { trips: [...state.trips.filter(row => `trip:${row.id}` !== key), ...cloud.trips.filter(row => `trip:${row.id}` === key)] } : key.startsWith('expense:') ? { flexibleExpenses: [...state.flexibleExpenses.filter(row => `expense:${row.id}` !== key), ...cloud.flexibleExpenses.filter(row => `expense:${row.id}` === key)] } : key.startsWith('profile:') ? { profile: cloud.profile } : key.startsWith('driver:') ? { driverInfo: cloud.driverInfo } : { fixedExpenses: cloud.fixedExpenses ?? defaultFixed } : {}),
                }));
                await get().processSyncQueue();
            },

            setAppSettings: (settings) =>
                set((state) => ({
                    appSettings: { ...state.appSettings, ...settings },
                })),

            checkWeekRollover: () => {
                const { profile, lastWeekStartEpoch } = get();
                const workStart = profile?.workPeriodStart ?? 'M';
                const weekStart = computeWorkWeekStart(workStart);
                const weekStartEpoch = weekStart.getTime();
                if (lastWeekStartEpoch === null) {
                    // First launch — record the week without clearing anything
                    set({ lastWeekStartEpoch: weekStartEpoch });
                    return;
                }
                if (weekStartEpoch > lastWeekStartEpoch) {
                    // Work week rolled over — retain history and advance the period.
                    set({ lastWeekStartEpoch: weekStartEpoch });
                }
            },

            getDaysUntilReset: () => {
                const { profile } = get();
                const workStart = profile?.workPeriodStart ?? 'M';
                const weekStart = computeWorkWeekStart(workStart);
                const nextWeekStart = new Date(weekStart);
                nextWeekStart.setDate(weekStart.getDate() + 7);
                const msUntil = nextWeekStart.getTime() - Date.now();
                return Math.max(0, Math.floor(msUntil / (24 * 60 * 60 * 1000)));
            },

            getYearlyNet: () => {
                const { trips, profile, fixedExpenses, flexibleExpenses } = get();
                const now = new Date();
                const since = new Date(now.getFullYear(), 0, 1);
                return calcDetailedPeriodAnalysis(trips, profile, fixedExpenses, flexibleExpenses, since, now).netTakeHome;
            },

            getAnalysisForTrips: (tripIds) => {
                const { trips, profile, fixedExpenses } = get();
                const selected = trips.filter((t) => tripIds.includes(t.id));

                if (selected.length === 0) {
                    const zero: DetailedPeriodAnalysis = {
                        since: new Date(), until: new Date(), days: 0, tripCount: 0,
                        grossTotal: 0, itemizedFixed: { dispatchFee: 0, cargoInsurance: 0, administrationFee: 0, ifta: 0, eld: 0, def: 0, truckLease: 0, trailerRent: 0 },
                        fixedTotal: 0, variableTotal: 0, totalDeductions: 0, netTakeHome: 0,
                        taxEstimateRate: 0, taxProvision: 0, postTaxEstimate: 0,
                    };
                    return zero;
                }

                const timestamps = selected.map((t) => new Date(ledgerDate(t)).getTime());
                const since = new Date(Math.min(...timestamps));
                const until = new Date(Math.max(...timestamps));
                until.setHours(23, 59, 59, 999);
                since.setHours(0, 0, 0, 0);
                const days = calendarDays(since, until);

                const grossTotal = sumMoney(selected.map(t => t.grossPay ?? 0));
                const itemizedFixed = calcWeeklyFixedItemized(fixedExpenses, grossTotal, profile?.driverType, days, selected.reduce((sum, t) => sum + t.totalMiles, 0));
                const fixedTotal = sumMoney(Object.values(itemizedFixed));
                // Only expenses attached to the selected trips — no global dashboard expenses
                const variableTotal = money(selected.reduce(
                    (sum, t) => sum + sumMoney(t.expenses.map(e => e.amount)),
                    0,
                ));
                const totalDeductions = sumMoney([fixedTotal, variableTotal]);
                const netTakeHome = money(grossTotal - totalDeductions);
                const taxEstimateRate = profile?.taxEstimateRate ?? 0;
                const taxProvision = netTakeHome > 0 && taxEstimateRate > 0
                    ? money((netTakeHome * taxEstimateRate) / 100) : 0;

                return {
                    since, until, days, tripCount: selected.length,
                    grossTotal, itemizedFixed, fixedTotal, variableTotal,
                    totalDeductions, netTakeHome, taxEstimateRate,
                    taxProvision, postTaxEstimate: money(netTakeHome - taxProvision),
                };
            },

            getPeriodAnalysis: (since, until) => {
                const { trips, profile, fixedExpenses, flexibleExpenses } = get();
                return calcDetailedPeriodAnalysis(trips, profile, fixedExpenses, flexibleExpenses, since, until);
            },
            getWeeklyBreakdown: (forDate?: Date) => {
                const { trips, profile, fixedExpenses, flexibleExpenses } = get();
                const workStart = profile?.workPeriodStart ?? 'M';
                const weekStart = computeWorkWeekStart(workStart, forDate);
                const weekEnd = new Date(weekStart);
                weekEnd.setDate(weekStart.getDate() + 7);

                const weekTrips = trips.filter((t) => {
                    const d = new Date(ledgerDate(t));
                    return d >= weekStart && d < weekEnd;
                });

                // Gross income: actual trip gross for dispatch calc; fallback for display only
                const tripsGross = sumMoney(weekTrips.map(t => t.grossPay ?? 0));
                const grossIncome = tripsGross;

                // Dispatch fee is revenue-based — pass actual trips gross (no fallback)
                // so a zero-trip week gives $0 dispatch while fixed costs still accrue.
                const fixedItems = calcWeeklyFixedItemized(fixedExpenses, tripsGross, profile?.driverType, 7, weekTrips.reduce((sum, t) => sum + t.totalMiles, 0));
                const fixedDeductions = sumMoney(Object.values(fixedItems));

                // Trip-level expenses for this week's trips
                const tripExpenseDeductions = weekTrips.reduce(
                    (sum, t) => sum + sumMoney(t.expenses.map(e => e.amount)),
                    0,
                );

                // Global flexible (dashboard) expenses – all logged ones
                const flexibleDeductions = sumMoney(flexibleExpenses.filter(e => { const d = new Date(ledgerDate(e)); return d >= weekStart && d < weekEnd; }).map(e => e.amount));

                const totalDeductions = sumMoney([fixedDeductions, tripExpenseDeductions, flexibleDeductions]);
                const netIncome = money(grossIncome - totalDeductions);

                // Days elapsed so far in the current work week (capped to 7)
                const now = new Date();
                const elapsedMs = Math.min(now.getTime() - weekStart.getTime(), 7 * 24 * 60 * 60 * 1000);
                const days = Math.max(1, Math.ceil(elapsedMs / (24 * 60 * 60 * 1000)));

                const totalMiles = weekTrips.reduce((sum, t) => sum + (t.totalMiles ?? 0), 0);

                return {
                    grossIncome,
                    fixedDeductions,
                    tripExpenseDeductions,
                    flexibleDeductions,
                    totalDeductions,
                    netIncome,
                    weeklyTripCount: weekTrips.length,
                    fixedItems,
                    days,
                    totalMiles,
                };
            },
        });
        },
        {
            name: 'rigledger-expense-store',
            storage: createJSONStorage(() => localStorage),
            partialize: persistedState,
        },
    ),
);

useExpenseStore.subscribe((state, previous) => {
    if (state.syncQueue !== previous.syncQueue && !state.isSyncing && !previous.isSyncing && state.userId && !state.syncConflict) {
        void state.processSyncQueue();
    }
});
