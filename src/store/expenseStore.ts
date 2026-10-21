import { ledgerDate } from '../utils/ledgerPeriod';
import { money, sumMoney, calendarDays } from '../utils/validation';
import { localStorage } from '../services/localStorage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
    deleteTripRemote,
    fetchFixedExpenses,
    fetchProfile,
    fetchTrips,
    syncFixedExpensesUp,
    syncProfileUp,
    syncTripUp,
} from '../services/syncService';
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
export type SyncTask =
    | { type: 'upsert_profile'; payload: DriverProfile; timestamp: number; }
    | { type: 'upsert_fixed_expenses'; payload: FixedExpenses; timestamp: number; }
    | { type: 'upsert_trip'; payload: Trip; timestamp: number; }
    | { type: 'delete_trip'; payload: { id: string; }; timestamp: number; };

// ─── Store interface ──────────────────────────────────────────────────────────

type AccountData = Pick<ExpenseStore, 'profile' | 'driverInfo' | 'fixedExpenses' | 'flexibleExpenses' | 'trips' | 'syncQueue' | 'lastWeekStartEpoch'>;

interface ExpenseStore {
    accounts: Record<string, AccountData>;
    syncError: string | null;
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
function enqueueTask(queue: SyncTask[], task: SyncTask): SyncTask[] {
    switch (task.type) {
        case 'upsert_profile':
        case 'upsert_fixed_expenses':
            // Only one pending entry per type needed — keep the latest
            return [...queue.filter((t) => t.type !== task.type), task];
        case 'upsert_trip':
            // Replace any existing pending upsert for this trip
            return [
                ...queue.filter((t) => !(t.type === 'upsert_trip' && t.payload.id === task.payload.id)),
                task,
            ];
        case 'delete_trip':
            // Cancel any pending upsert for this trip (it's being deleted)
            return [
                ...queue.filter((t) => !((t.type === 'upsert_trip' || t.type === 'delete_trip') && t.payload.id === task.payload.id)),
                task,
            ];
        default:
            return [...queue, task];
    }
}

function genId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Fire-and-forget cloud sync with automatic queue fallback.
 * Does nothing when the user is not authenticated.
 */
function syncOrQueue(
    set: (updater: (s: ExpenseStore) => Partial<ExpenseStore>) => void,
    userId: string | null,
    task: SyncTask,
    syncFn: () => Promise<void>,
): void {
    if (!userId) return;
    set((s) => ({ syncQueue: enqueueTask(s.syncQueue, task) }));
    // The queue is drained on focus and after changes; never send parallel writes.
    void syncFn;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useExpenseStore = create<ExpenseStore>()(
    persist(
        (set, get) => ({
            accounts: {},
            syncError: null,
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
                const { profile, driverInfo, fixedExpenses, flexibleExpenses, trips, syncQueue, lastWeekStartEpoch } = state;
                const accounts = { ...state.accounts, [state.userId ?? 'local']: { profile, driverInfo, fixedExpenses, flexibleExpenses, trips, syncQueue, lastWeekStartEpoch } };
                const next = accounts[id ?? 'local'] ?? { profile: null, driverInfo: null, fixedExpenses: defaultFixed, flexibleExpenses: [], trips: [], syncQueue: [], lastWeekStartEpoch: null };
                set({ ...next, accounts, userId: id, isSyncing: false, syncError: null });
            },

            setProfile: (profile) => {
                set({ profile });
                syncOrQueue(set, get().userId,
                    { type: 'upsert_profile', payload: profile, timestamp: Date.now() },
                    () => syncProfileUp(get().userId!, profile),
                );
            },

            setDriverInfo: (info) => set({ driverInfo: info }),

            setFixedExpenses: (expenses) => {
                set({ fixedExpenses: expenses });
                syncOrQueue(set, get().userId,
                    { type: 'upsert_fixed_expenses', payload: expenses, timestamp: Date.now() },
                    () => syncFixedExpensesUp(get().userId!, expenses),
                );
            },

            addFlexibleExpense: (expense) =>
                set((state) => ({
                    flexibleExpenses: [
                        ...state.flexibleExpenses,
                        { ...expense, id: genId() },
                    ],
                })),

            updateFlexibleExpense: (id, updates) => set(state => ({ flexibleExpenses: state.flexibleExpenses.map(e => e.id === id ? { ...e, ...updates } : e) })),

            removeFlexibleExpense: (id) =>
                set((state) => ({
                    flexibleExpenses: state.flexibleExpenses.filter((e) => e.id !== id),
                })),

            clearFlexibleExpenses: () => set({ flexibleExpenses: [] }),

            addTrip: (trip) => {
                const id = genId();
                const newTrip = { ...trip, id, expenses: [] };
                set((state) => ({ trips: [newTrip, ...state.trips] }));
                syncOrQueue(set, get().userId,
                    { type: 'upsert_trip', payload: newTrip, timestamp: Date.now() },
                    () => syncTripUp(get().userId!, newTrip),
                );
                return id;
            },

            removeTrip: (id) => {
                set((state) => ({ trips: state.trips.filter((t) => t.id !== id) }));
                syncOrQueue(set, get().userId,
                    { type: 'delete_trip', payload: { id }, timestamp: Date.now() },
                    () => deleteTripRemote(id, get().userId!),
                );
            },

            addExpenseToTrip: (tripId, expense) => {
                set((state) => ({
                    trips: state.trips.map((t) =>
                        t.id === tripId
                            ? { ...t, expenses: [...t.expenses, { ...expense, id: genId() }] }
                            : t,
                    ),
                }));
                const updatedTrip = get().trips.find((t) => t.id === tripId);
                if (updatedTrip) {
                    syncOrQueue(set, get().userId,
                        { type: 'upsert_trip', payload: updatedTrip, timestamp: Date.now() },
                        () => syncTripUp(get().userId!, updatedTrip),
                    );
                }
            },

            updateTrip: (id, updates) => {
                set((state) => ({
                    trips: state.trips.map((t) => t.id === id ? { ...t, ...updates } : t),
                }));
                const updatedTrip = get().trips.find((t) => t.id === id);
                if (updatedTrip) {
                    syncOrQueue(set, get().userId,
                        { type: 'upsert_trip', payload: updatedTrip, timestamp: Date.now() },
                        () => syncTripUp(get().userId!, updatedTrip),
                    );
                }
            },

            removeExpenseFromTrip: (tripId, expenseId) => {
                set((state) => ({
                    trips: state.trips.map((t) =>
                        t.id === tripId
                            ? { ...t, expenses: t.expenses.filter((e) => e.id !== expenseId) }
                            : t,
                    ),
                }));
                const updatedTrip = get().trips.find((t) => t.id === tripId);
                if (updatedTrip) {
                    syncOrQueue(set, get().userId,
                        { type: 'upsert_trip', payload: updatedTrip, timestamp: Date.now() },
                        () => syncTripUp(get().userId!, updatedTrip),
                    );
                }
            },

            updateExpenseInTrip: (tripId, expenseId, updates) => {
                set((state) => ({
                    trips: state.trips.map((t) =>
                        t.id === tripId
                            ? {
                                ...t,
                                expenses: t.expenses.map((e) =>
                                    e.id === expenseId ? { ...e, ...updates } : e,
                                ),
                            }
                            : t,
                    ),
                }));
                const updatedTrip = get().trips.find((t) => t.id === tripId);
                if (updatedTrip) {
                    syncOrQueue(set, get().userId,
                        { type: 'upsert_trip', payload: updatedTrip, timestamp: Date.now() },
                        () => syncTripUp(get().userId!, updatedTrip),
                    );
                }
            },

            processSyncQueue: async () => {
                const { isSyncing, syncQueue, userId } = get();
                if (isSyncing || syncQueue.length === 0 || !userId) return;

                set({ isSyncing: true, syncError: null });
                const snapshot = [...syncQueue];
                const failed: SyncTask[] = [];

                for (const task of snapshot) {
                    try {
                        switch (task.type) {
                            case 'upsert_profile': await syncProfileUp(userId, task.payload); break;
                            case 'upsert_fixed_expenses': await syncFixedExpensesUp(userId, task.payload); break;
                            case 'upsert_trip': await syncTripUp(userId, task.payload); break;
                            case 'delete_trip': await deleteTripRemote(task.payload.id, userId); break;
                        }
                    } catch {
                        // Stop at first failure to preserve FIFO ordering for retry
                        failed.push(...snapshot.slice(snapshot.indexOf(task)));
                        break;
                    }
                }

                if (get().userId === userId) {
                    const completed = snapshot.filter(task => !failed.includes(task));
                    set(state => ({ syncQueue: state.syncQueue.filter(task => !completed.includes(task)), isSyncing: false, syncError: failed.length ? 'Cloud sync failed. Changes are saved on this device; retry when online.' : null }));
                    if (failed.length === 0 && get().syncQueue.length > 0) void get().processSyncQueue();
                }
            },

            loadFromCloud: async (userId) => {
                get().setUserId(userId);
                const loadSnapshot = get();
                let results;
                try { results = await Promise.all([
                    fetchProfile(userId),
                    fetchFixedExpenses(userId),
                    fetchTrips(userId),
                ]); } catch (error) {
                    if (get().userId === userId) set({ syncError: 'Cloud unavailable. Changes remain on this device.' });
                    throw error;
                }
                const [cloudProfile, cloudFixed, cloudTrips] = results;

                if (get().userId !== userId) return;
                set((state) => {
                    const queue = [...loadSnapshot.syncQueue, ...state.syncQueue];
                    // Reads can finish after an edit has already synced. Preserve edits
                    // and deletes made during the fetch, even when their queue drained.
                    const original = new Map(loadSnapshot.trips.map(trip => [trip.id, trip]));
                    state.trips.forEach(trip => {
                        if (original.get(trip.id) !== trip) queue.push({ type: 'upsert_trip', payload: trip, timestamp: Date.now() });
                        original.delete(trip.id);
                    });
                    original.forEach((_trip, id) => queue.push({ type: 'delete_trip', payload: { id }, timestamp: Date.now() }));
                    const pendingTypes = new Set(queue.map((t) => t.type));

                    // Trips: start from cloud base, overlay local pending-upsert versions,
                    // and honour pending-delete ops so we don't resurrect deleted trips.
                    let mergedTrips = cloudTrips;
                    {
                        const pendingUpserts = new Map(
                            queue
                                .filter((t): t is Extract<SyncTask, { type: 'upsert_trip'; }> => t.type === 'upsert_trip')
                                .map((t) => [t.payload.id, t.payload]),
                        );
                        const pendingDeleteIds = new Set(
                            queue
                                .filter((t): t is Extract<SyncTask, { type: 'delete_trip'; }> => t.type === 'delete_trip')
                                .map((t) => t.payload.id),
                        );

                        const base = new Map(cloudTrips.map((t) => [t.id, t]));
                        // Overlay local-pending trips (local version is newer)
                        pendingUpserts.forEach((trip, id) => base.set(id, trip));
                        // Add any local-only trips not yet on cloud
                        state.trips.forEach((t) => { if (!base.has(t.id) && pendingUpserts.has(t.id)) base.set(t.id, t); });
                        // Remove trips the user deleted offline
                        pendingDeleteIds.forEach((id) => base.delete(id));

                        mergedTrips = Array.from(base.values()).sort(
                            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
                        );
                    }

                    return {
                        // Skip cloud data for types that have pending local mutations
                        profile: pendingTypes.has('upsert_profile') || state.profile !== loadSnapshot.profile ? state.profile : (cloudProfile ?? state.profile),
                        fixedExpenses: pendingTypes.has('upsert_fixed_expenses') || state.fixedExpenses !== loadSnapshot.fixedExpenses ? state.fixedExpenses : (cloudFixed ?? state.fixedExpenses),
                        trips: mergedTrips,
                    };
                });

                // Connectivity is available — try to flush the queue now
                void get().processSyncQueue();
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
        }),
        {
            name: 'rigledger-expense-store',
            storage: createJSONStorage(() => localStorage),
            partialize: ({ isSyncing: _isSyncing, ...state }) => state,
        },
    ),
);

useExpenseStore.subscribe((state, previous) => {
    if (state.syncQueue !== previous.syncQueue && !state.isSyncing && !previous.isSyncing && state.userId) {
        void state.processSyncQueue();
    }
});
