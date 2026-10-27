import type { DriverProfile, FixedExpenses, Trip, FlexibleExpense, DriverPersonalInfo } from '../types';
import { supabase } from './supabase';

export interface CloudWrite { revision: number; mutationId: string }
export type CloudVersions = Record<string, number>;
type LedgerTable = 'profiles' | 'fixed_expenses' | 'trips' | 'standalone_expenses' | 'driver_details';
export class SyncConflictError extends Error {
    constructor() { super('This record changed on another device. Your edit is retained for review in Profile.'); }
}

/** Conditional updates prevent one device silently overwriting another. Retries
 * of an acknowledged-but-lost response are recognized by their mutation ID. */
async function writeRecord(table: LedgerTable, id: string, userId: string, payload: Record<string, unknown>, write: CloudWrite, deleting = false): Promise<number> {
    const owner = table === 'trips' || table === 'standalone_expenses' ? 'user_id' : 'id';
    const patch = { ...payload, mutation_id: write.mutationId };
    if (write.revision > 0) {
        let update = supabase.from(table).update(patch).eq('id', id).eq(owner, userId).eq('revision', write.revision);
        if (!deleting && (table === 'trips' || table === 'standalone_expenses')) update = update.is('deleted_at', null);
        const { data, error } = await update.select('revision');
        if (error) throw error;
        if (data?.length) return data[0].revision;
    } else if (!deleting) {
        const { data, error } = await supabase.from(table).insert(patch).select('revision');
        if (!error && data?.length) return data[0].revision;
        if (error && error.code !== '23505') throw error;
    }
    const { data, error } = await supabase.from(table).select('*').eq('id', id).eq(owner, userId).maybeSingle();
    if (error) throw error;
    if (data?.mutation_id === write.mutationId || (deleting && data?.deleted_at)) return data.revision;
    if (!data && deleting && write.revision === 0) return 0;
    throw new SyncConflictError();
}

/** Keyset pagination has no row-limit truncation or shifting offset pages.
 * Soft-deleted rows are retained for version/conflict detection. */
async function readRows(table: LedgerTable, userId: string): Promise<Record<string, any>[]> {
    const rows: Record<string, any>[] = [];
    let cursor: string | undefined;
    for (;;) {
        let query = supabase.from(table).select('*').eq(table === 'trips' || table === 'standalone_expenses' ? 'user_id' : 'id', userId).order('id').limit(500);
        if (cursor) query = query.gt('id', cursor);
        const { data, error } = await query;
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
        const nextCursor = data[data.length - 1].id;
        if (cursor && nextCursor <= cursor) throw new Error('Cloud pagination did not advance; cached data was preserved.');
        cursor = nextCursor;
    }
    return rows;
}

export async function syncStandaloneUp(userId: string, expense: FlexibleExpense, write: CloudWrite) {
    const { id, date, amount, type, workWeekStart, ...details } = expense;
    return writeRecord('standalone_expenses', id, userId, { id, user_id: userId, date, amount, type, work_week_start: workWeekStart ?? null, details }, write);
}
export async function deleteStandaloneRemote(id: string, userId: string, write: CloudWrite) {
    return writeRecord('standalone_expenses', id, userId, { deleted_at: new Date().toISOString() }, write, true);
}
export async function syncDriverInfoUp(userId: string, info: DriverPersonalInfo, write: CloudWrite) {
    // Local image URIs are pointers into this device, not portable cloud assets.
    const { profileImageUri: _localImage, ...data } = info;
    return writeRecord('driver_details', userId, userId, { id: userId, data }, write);
}

export async function fetchCloudSnapshot(userId: string) {
    const [profiles, fixed, tripRows, expenseRows, details] = await Promise.all(
        (['profiles', 'fixed_expenses', 'trips', 'standalone_expenses', 'driver_details'] as const).map(table => readRows(table, userId)),
    );
    const versions: CloudVersions = {};
    for (const [kind, rows] of [['profile', profiles], ['fixed', fixed], ['trip', tripRows], ['expense', expenseRows], ['driver', details]] as const) {
        for (const row of rows) versions[`${kind}:${row.id}`] = row.revision;
    }
    return {
        profile: profiles[0] ? mapProfile(profiles[0]) : null,
        fixedExpenses: (fixed[0]?.data ?? null) as FixedExpenses | null,
        driverInfo: (details[0]?.data ?? null) as DriverPersonalInfo | null,
        trips: tripRows.filter(row => !row.deleted_at).map(mapTrip),
        flexibleExpenses: expenseRows.filter(row => !row.deleted_at).map(row => ({ ...row.details, id: row.id, date: row.date, workWeekStart: row.work_week_start ?? undefined, amount: Number(row.amount), type: row.type }) as FlexibleExpense),
        versions,
    };
}

// ─── Profile ──────────────────────────────────────────────────────────────────

export async function syncProfileUp(userId: string, profile: DriverProfile, write: CloudWrite) {
    return writeRecord('profiles', userId, userId, {
        id: userId,
        work_started_at: profile.workStartedAt ?? null,
        driver_type: profile.driverType,
        company_name: profile.companyName,
        work_period_start: profile.workPeriodStart,
        compensation_type: profile.compensationType,
        per_mile_amount: profile.perMileAmount ?? null,
        percentage_from_gross: profile.percentageFromGross ?? null,
        gross_weekly_income: profile.grossWeeklyIncome ?? null,
        tax_estimate_rate: profile.taxEstimateRate ?? null,
        updated_at: new Date().toISOString(),
    }, write);
}

export async function fetchProfile(userId: string): Promise<DriverProfile | null> {
    const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return mapProfile(data);
}

function mapProfile(data: Record<string, any>): DriverProfile {
    return {
        workStartedAt: data.work_started_at ?? undefined,
        driverType: data.driver_type,
        companyName: data.company_name,
        workPeriodStart: data.work_period_start,
        compensationType: data.compensation_type,
        perMileAmount: data.per_mile_amount ?? undefined,
        percentageFromGross: data.percentage_from_gross ?? undefined,
        grossWeeklyIncome: data.gross_weekly_income ?? undefined,
        taxEstimateRate: data.tax_estimate_rate ?? undefined,
    };
}

// ─── Fixed Expenses ───────────────────────────────────────────────────────────

export async function syncFixedExpensesUp(userId: string, expenses: FixedExpenses, write: CloudWrite) {
    return writeRecord('fixed_expenses', userId, userId, { id: userId, data: expenses }, write);
}

export async function fetchFixedExpenses(userId: string): Promise<FixedExpenses | null> {
    const { data, error } = await supabase
        .from('fixed_expenses')
        .select('data')
        .eq('id', userId)
        .maybeSingle();
    if (error) throw error;
    return data?.data ?? null;
}

// ─── Trips ────────────────────────────────────────────────────────────────────

export async function syncTripUp(userId: string, trip: Trip, write: CloudWrite) {
    return writeRecord('trips', trip.id, userId, {
        id: trip.id,
        user_id: userId,
        name: trip.name,
        pickup: trip.pickup ?? null,
        destination: trip.destination ?? null,
        load_number: trip.loadNumber ?? null,
        date: trip.date,
        work_week_start: trip.workWeekStart ?? null,
        notes: trip.notes ?? null,
        gross_pay: trip.grossPay ?? null,
        financial_data: { grossPayMeaning: trip.grossPayMeaning, payableMiles: trip.payableMiles, compensationSnapshot: trip.compensationSnapshot, calendarDate: trip.calendarDate },
        distance_tracking_method: trip.distanceTrackingMethod,
        total_miles: trip.totalMiles,
        odometer_start: trip.odometerStart ?? null,
        odometer_end: trip.odometerEnd ?? null,
        expenses: trip.expenses,
    }, write);
}

export async function deleteTripRemote(tripId: string, userId: string, write: CloudWrite) {
    return writeRecord('trips', tripId, userId, { deleted_at: new Date().toISOString() }, write, true);
}

export async function fetchTrips(userId: string): Promise<Trip[]> {
    const data = (await readRows('trips', userId)).filter(row => !row.deleted_at);
    return data.map(mapTrip);
}

function mapTrip(row: Record<string, any>): Trip {
    return ({
        ...row.financial_data,
        id: row.id,
        name: row.name,
        pickup: row.pickup ?? undefined,
        destination: row.destination ?? undefined,
        loadNumber: row.load_number ?? undefined,
        date: row.date,
        workWeekStart: row.work_week_start ?? undefined,
        notes: row.notes ?? undefined,
        grossPay: row.gross_pay ?? undefined,
        distanceTrackingMethod: row.distance_tracking_method ?? 'manual',
        totalMiles: row.total_miles ?? 0,
        odometerStart: row.odometer_start ?? undefined,
        odometerEnd: row.odometer_end ?? undefined,
        expenses: row.expenses ?? [],
    });
}
