import type { DriverProfile, FixedExpenses, Trip } from '../types';
import { supabase } from './supabase';

// ─── Profile ──────────────────────────────────────────────────────────────────

export async function syncProfileUp(userId: string, profile: DriverProfile) {
    const { error } = await supabase.from('profiles').upsert({
        id: userId,
        driver_type: profile.driverType,
        company_name: profile.companyName,
        work_period_start: profile.workPeriodStart,
        compensation_type: profile.compensationType,
        per_mile_amount: profile.perMileAmount ?? null,
        percentage_from_gross: profile.percentageFromGross ?? null,
        gross_weekly_income: profile.grossWeeklyIncome ?? null,
        tax_estimate_rate: profile.taxEstimateRate ?? null,
        updated_at: new Date().toISOString(),
    });
    if (error) throw error;
}

export async function fetchProfile(userId: string): Promise<DriverProfile | null> {
    const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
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

export async function syncFixedExpensesUp(userId: string, expenses: FixedExpenses) {
    const { error } = await supabase.from('fixed_expenses').upsert({
        id: userId,
        data: expenses,
        updated_at: new Date().toISOString(),
    });
    if (error) throw error;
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

export async function syncTripUp(userId: string, trip: Trip) {
    const { error } = await supabase.from('trips').upsert({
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
        distance_tracking_method: trip.distanceTrackingMethod,
        total_miles: trip.totalMiles,
        odometer_start: trip.odometerStart ?? null,
        odometer_end: trip.odometerEnd ?? null,
        expenses: trip.expenses,
    });
    if (error) throw error;
}

export async function deleteTripRemote(tripId: string, userId: string) {
    const { error } = await supabase.from('trips').delete().eq('id', tripId).eq('user_id', userId);
    if (error) throw error;
}

export async function fetchTrips(userId: string): Promise<Trip[]> {
    const { data, error } = await supabase
        .from('trips')
        .select('*')
        .eq('user_id', userId)
        .order('date', { ascending: false });
    if (error) throw error;
    if (!data) return [];
    return data.map((row) => ({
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
    }));
}
