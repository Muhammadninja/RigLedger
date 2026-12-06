import { accountLocked } from './accountLocks';
import { incomeSummary, uniqueExpenses, applicableExpense } from '../utils/financial';
import { localDate } from '../utils/validation';
import { ledgerDate } from '../utils/ledgerPeriod';
import { money, sumMoney, calendarDays, parseDate } from '../utils/validation';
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
    payableMiles: number | null;
    incomeComplete: boolean;
    warnings: string[];
    grossIncome: number;
    fixedDeductions: number;
    tripExpenseDeductions: number;
    flexibleDeductions: number;
    carriedForwardTotal: number;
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
    payableMiles: number | null;
    incomeComplete: boolean;
    warnings: string[];
    carrierRevenue: number;
    since: Date;
    until: Date;
    /** Inclusive calendar days in the range. */
    days: number;
    tripCount: number;
    grossTotal: number;
    itemizedFixed: FixedDeductionItems;
    fixedTotal: number;
    variableTotal: number;
    carriedForwardTotal: number;
    totalDeductions: number;
    netTakeHome: number;
    /** Tax rate sourced from driver profile (0 if not configured). */
    taxEstimateRate: number;
    /** Amount to set aside for taxes. Zero when netTakeHome ≤ 0 or rate not set. */
    taxProvision: number;
    /** Calculated result after a user-estimated reserve, not bank receipts. */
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
    setFixedExpenses: (expenses: FixedExpenses, effectiveFrom?: string) => void;
    setWorkDaysWorked: (weekStart: string, days: number) => void;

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
    monthDays = 365.2425 / 12,
): FixedDeductionItems {
    if (driverType === 'Company driver') return { dispatchFee: 0, cargoInsurance: 0, administrationFee: 0, ifta: 0, eld: 0, def: 0, truckLease: 0, trailerRent: 0 };
    const scale = days / 7;
    const weeklyScaled = (v: number) => v * scale;

    const cargoWeekly = fixed.cargoInsurance.frequency === 'weekly'
        ? fixed.cargoInsurance.amount
        : fixed.cargoInsurance.amount * 7 / monthDays;
    const trailerWeekly = fixed.trailerRent.frequency === 'weekly'
        ? fixed.trailerRent.amount
        : fixed.trailerRent.amount * 7 / monthDays;

    return {
        // Dispatch fee is a percentage of gross income for the period
        dispatchFee: money(grossTotal * (fixed.dispatchFeePercentage ?? 0) / 100),
        cargoInsurance: weeklyScaled(cargoWeekly),
        administrationFee: weeklyScaled(fixed.administrationFee),
        ifta: weeklyScaled(fixed.ifta),
        eld: weeklyScaled(fixed.eld ?? 0),
        def: 0, // Consumables are actual receipts, never an automatic additional accrual.
        truckLease: weeklyScaled(fixed.truckLease.fixedPaymentPerWeek) + miles * fixed.truckLease.perMilePayment,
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
    workCalendarTrips: Trip[] = trips,
    workCalendarExpenses: FlexibleExpense[] = flexibleExpenses,
): DetailedPeriodAnalysis {
    const periodTrips = trips.filter((t) => {
        const d = new Date(ledgerDate(t));
        return d >= since && d <= until;
    });

    const income = incomeSummary(periodTrips, profile);
    const grossTotal = income.income;

    // Inclusive calendar dates drive estimated fixed-cost allocations.
    const days = calendarDays(since, until);

    const workStart = profile?.workPeriodStart ?? 'M';
    const weekKeyForDate = (date: Date) => localDate(computeWorkWeekStart(workStart, date));
    const tripWeekKeys = new Set(workCalendarTrips.map(trip => weekKeyForDate(new Date(ledgerDate(trip)))));
    const positiveWorkedWeekKeys = new Set([
        ...tripWeekKeys,
        ...Object.entries(fixed.workDaysByWeek ?? {}).filter(([, count]) => count > 0).map(([weekKey]) => weekKey),
    ]);
    const nextWorkedWeek = (sourceWeek: string) => [...positiveWorkedWeekKeys]
        .filter(weekKey => weekKey > sourceWeek && fixed.workDaysByWeek?.[weekKey] !== 0)
        .sort()[0];
    const assignedExpenseWeek = (expense: FlexibleExpense) => {
        const sourceWeek = weekKeyForDate(new Date(ledgerDate(expense)));
        return fixed.workDaysByWeek?.[sourceWeek] === 0 ? nextWorkedWeek(sourceWeek) : sourceWeek;
    };
    const weekIntersectsPeriod = (weekKey: string) => {
        const start = new Date(`${weekKey}T00:00:00`);
        const end = new Date(start);
        end.setDate(end.getDate() + 7);
        return start <= until && end > since;
    };
    const allApplicableExpenses = uniqueExpenses(workCalendarTrips, workCalendarExpenses).filter(e => applicableExpense(e, profile));
    const applicable = allApplicableExpenses
        .filter(e => { const assignedWeek = assignedExpenseWeek(e); return Boolean(assignedWeek && weekIntersectsPeriod(assignedWeek)); });
    const warnings = [...income.warnings];
    const itemizedFixed: FixedDeductionItems = { dispatchFee: 0, cargoInsurance: 0, administrationFee: 0, ifta: 0, eld: 0, def: 0, truckLease: 0, trailerRent: 0 };
    const history = fixed.rateHistory;
    const carryByWorkedWeek = new Map<string, FixedDeductionItems>();
    for (const [sourceWeek, workedDays] of Object.entries(fixed.workDaysByWeek ?? {})) {
        if (workedDays !== 0) continue;
        const targetWeek = nextWorkedWeek(sourceWeek);
        if (!targetWeek || !weekIntersectsPeriod(targetWeek)) continue;
        const sourceStart = new Date(`${sourceWeek}T00:00:00`);
        const deferred: FixedDeductionItems = { dispatchFee: 0, cargoInsurance: 0, administrationFee: 0, ifta: 0, eld: 0, def: 0, truckLease: 0, trailerRent: 0 };
        const sourceActuals = allApplicableExpenses.filter(expense => weekKeyForDate(new Date(ledgerDate(expense))) === sourceWeek);
        for (let offset = 0; offset < 7; offset++) {
            const date = new Date(sourceStart);
            date.setDate(sourceStart.getDate() + offset);
            const key = localDate(date);
            const rates = history?.filter(v => v.effectiveFrom <= key).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]?.rates;
            if (!rates) continue;
            const dayTrips = workCalendarTrips.filter(trip => localDate(new Date(ledgerDate(trip))) === key);
            const daily = calcWeeklyFixedItemized(rates, 0, rates.driverType ?? profile?.driverType, 1, dayTrips.reduce((sum, trip) => sum + trip.totalMiles, 0), new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate());
            for (const expense of sourceActuals) {
                const replaces = expense.replacesFixedCost ?? (expense.type === 'lease' ? 'truckLease' : expense.type === 'insurance' ? 'cargoInsurance' : undefined);
                if (replaces) daily[replaces] = 0;
            }
            deferred.cargoInsurance += daily.cargoInsurance;
            deferred.administrationFee += daily.administrationFee;
            deferred.ifta += daily.ifta;
            deferred.eld += daily.eld;
            deferred.trailerRent += daily.trailerRent;
            if ((rates.driverType ?? profile?.driverType) !== 'Company driver') deferred.truckLease += Math.max(0, daily.truckLease - dayTrips.reduce((sum, trip) => sum + trip.totalMiles, 0) * rates.truckLease.perMilePayment);
        }
        const previous = carryByWorkedWeek.get(targetWeek) ?? { dispatchFee: 0, cargoInsurance: 0, administrationFee: 0, ifta: 0, eld: 0, def: 0, truckLease: 0, trailerRent: 0 };
        for (const key of Object.keys(deferred) as (keyof FixedDeductionItems)[]) previous[key] += deferred[key];
        carryByWorkedWeek.set(targetWeek, previous);
    }
    // Unknown historical rates are excluded and disclosed, never invented.
    for (let date = new Date(since.getFullYear(), since.getMonth(), since.getDate()); date <= until; date.setDate(date.getDate() + 1)) {
        const key = localDate(date);
        const rates = history?.filter(v => v.effectiveFrom <= key).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]?.rates;
        if (!rates) { if (profile?.driverType !== 'Company driver') warnings.push('Fixed rates unavailable for some dates; legacy settings preserved but excluded until explicitly dated.'); continue; }
        const weekKey = weekKeyForDate(date);
        const workedDays = fixed.workDaysByWeek?.[weekKey];
        if (workedDays === 0) continue;
        const dayTrips = periodTrips.filter(t => localDate(new Date(ledgerDate(t))) === key);
        const dayRevenue = incomeSummary(dayTrips, profile).carrierRevenue;
        if (rates.dispatchFeePercentage > 0 && (rates.driverType ?? profile?.driverType) !== 'Company driver' && dayTrips.some(t => t.grossPayMeaning !== 'carrierRevenue' || t.grossPay == null)) warnings.push('Dispatch estimate incomplete: carrier revenue is missing for some trips.');
        const items = calcWeeklyFixedItemized(rates, dayRevenue, rates.driverType ?? profile?.driverType, 1, dayTrips.reduce((sum, t) => sum + t.totalMiles, 0), new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate());
        if (workedDays != null && workedDays > 0) {
            const workdayFactor = workedDays / 7;
            items.cargoInsurance *= workdayFactor;
            items.administrationFee *= workdayFactor;
            items.ifta *= workdayFactor;
            items.eld *= workdayFactor;
            items.trailerRent *= workdayFactor;
            if ((rates.driverType ?? profile?.driverType) !== 'Company driver') {
                items.truckLease = (rates.truckLease.fixedPaymentPerWeek / 7) * workdayFactor + dayTrips.reduce((sum, t) => sum + t.totalMiles, 0) * rates.truckLease.perMilePayment;
            }
        }
        // An actual payment replaces the corresponding estimate in its assigned work week.
        const actual = applicable.filter(e => assignedExpenseWeek(e) === weekKey);
        for (const expense of actual) {
            const key = expense.replacesFixedCost ?? (expense.type === 'lease' ? 'truckLease' : expense.type === 'insurance' ? 'cargoInsurance' : undefined);
            if (key) items[key] = 0;
        }
        for (const k of Object.keys(items) as (keyof FixedDeductionItems)[]) itemizedFixed[k] += items[k];
    }
    for (const carry of carryByWorkedWeek.values()) {
        for (const key of Object.keys(carry) as (keyof FixedDeductionItems)[]) itemizedFixed[key] += carry[key];
    }
    for (const k of Object.keys(itemizedFixed) as (keyof FixedDeductionItems)[]) itemizedFixed[k] = money(itemizedFixed[k]);
    const fixedTotal = sumMoney(Object.values(itemizedFixed));
    const variableTotal = sumMoney(applicable.map(e => e.amount));
    const carriedFixedTotal = sumMoney([...carryByWorkedWeek.values()].flatMap(carry => Object.values(carry)));
    const carriedExpenseTotal = sumMoney(applicable.filter(expense => assignedExpenseWeek(expense) !== weekKeyForDate(new Date(ledgerDate(expense)))).map(expense => expense.amount));
    const carriedForwardTotal = sumMoney([carriedFixedTotal, carriedExpenseTotal]);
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
        payableMiles: periodTrips.some(t => t.payableMiles != null) ? periodTrips.reduce((sum, t) => sum + (t.payableMiles ?? 0), 0) : null,
        incomeComplete: income.incomeComplete, carrierRevenue: income.carrierRevenue, warnings: [...new Set(warnings)],
        grossTotal,
        itemizedFixed,
        fixedTotal,
        variableTotal,
        carriedForwardTotal,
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
                if (accountLocked(state.userId)) throw new Error('Account deletion is in progress. Wait for its result before editing.');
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
            setFixedExpenses: (expenses, effectiveFrom = localDate()) => {
                if (!parseDate(effectiveFrom)) throw new Error('Invalid effective date.');
                if (effectiveFrom < localDate()) throw new Error('Fixed rate changes can only apply today or in the future.');
                const { rateHistory: _ignored, workDaysByWeek: _workDays, ...inputRates } = expenses;
                const rates = { ...inputRates, driverType: get().profile?.driverType };
                const today = effectiveFrom;
                const saved = { ...rates, workDaysByWeek: get().fixedExpenses.workDaysByWeek, rateHistory: [...(get().fixedExpenses.rateHistory ?? []).filter(v => v.effectiveFrom !== today), { effectiveFrom: today, rates }] };
                commit({ fixedExpenses: saved }, { type: 'upsert_fixed_expenses', payload: saved, timestamp: Date.now() });
            },
            setWorkDaysWorked: (weekStart, days) => {
                if (!parseDate(weekStart) || !Number.isInteger(days) || days < 0 || days > 7) throw new Error('Worked days must be a whole number from 0 to 7.');
                const fixedExpenses = { ...get().fixedExpenses, workDaysByWeek: { ...get().fixedExpenses.workDaysByWeek, [weekStart]: days } };
                commit({ fixedExpenses }, { type: 'upsert_fixed_expenses', payload: fixedExpenses, timestamp: Date.now() });
            },
            addFlexibleExpense: (expense) => {
                const saved = { ...expense, driverTypeAtEntry: expense.driverTypeAtEntry ?? get().profile?.driverType, id: genId() };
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
                const saved = { ...trip, compensationSnapshot: trip.compensationSnapshot ?? get().profile ?? undefined, id: genId(), expenses: [] };
                commit({ trips: [saved, ...get().trips] }, { type: 'upsert_trip', payload: saved, timestamp: Date.now() });
                return saved.id;
            },
            removeTrip: (id) => commit({ trips: get().trips.filter(item => item.id !== id) }, { type: 'delete_trip', payload: { id }, timestamp: Date.now() }),
            updateTrip: (id, updates) => editTrip(id, trip => ({ ...trip, ...updates })),
            addExpenseToTrip: (id, expense) => editTrip(id, trip => ({ ...trip, expenses: [...trip.expenses, { ...expense, driverTypeAtEntry: trip.compensationSnapshot?.driverType ?? get().profile?.driverType, id: genId() }] })),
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

                const timestamps = selected.map(t => new Date(ledgerDate(t)).getTime());
                const since = selected.length ? new Date(Math.min(...timestamps)) : new Date();
                const until = selected.length ? new Date(Math.max(...timestamps)) : new Date();
                since.setHours(0, 0, 0, 0); until.setHours(23, 59, 59, 999);
                return calcDetailedPeriodAnalysis(selected, profile, fixedExpenses, [], since, until);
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

                weekEnd.setMilliseconds(-1);
                const analysis = calcDetailedPeriodAnalysis(trips, profile, fixedExpenses, flexibleExpenses, weekStart, weekEnd);
                const tripExpenseDeductions = sumMoney(uniqueExpenses(weekTrips, []).filter(e => applicableExpense(e, profile)).map(e => e.amount));
                return {
                    payableMiles: analysis.payableMiles, incomeComplete: analysis.incomeComplete, warnings: analysis.warnings,
                    grossIncome: analysis.grossTotal, fixedDeductions: analysis.fixedTotal,
                    tripExpenseDeductions, flexibleDeductions: money(analysis.variableTotal - tripExpenseDeductions),
                    carriedForwardTotal: analysis.carriedForwardTotal,
                    totalDeductions: analysis.totalDeductions, netIncome: analysis.netTakeHome,
                    weeklyTripCount: weekTrips.length, fixedItems: analysis.itemizedFixed, days: 7,
                    totalMiles: weekTrips.reduce((sum, t) => sum + t.totalMiles, 0),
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
