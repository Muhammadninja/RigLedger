import type { DriverProfile, FlexibleExpense, Trip } from '../types';
import { money, sumMoney } from './validation';

/** Missing and ambiguous income is deliberately not converted to confirmed zero. */
export function tripIncome(trip: Trip, _profile: DriverProfile | null) {
    const terms = trip.compensationSnapshot;
    const warnings: string[] = [];
    const meaning = trip.grossPayMeaning ?? 'unknown';
    const revenue = meaning === 'carrierRevenue' ? trip.grossPay : undefined;
    let earnings: number | undefined;
    if (meaning === 'driverEarnings') earnings = trip.grossPay;
    else if (terms?.driverType === 'Owner operator') earnings = revenue;
    else if (terms?.compensationType === 'perMile' && trip.payableMiles != null && terms.perMileAmount != null)
        earnings = money(trip.payableMiles * terms.perMileAmount);
    else if (terms?.compensationType === 'percentageFromGross' && revenue != null && terms.percentageFromGross != null)
        earnings = money(revenue * terms.percentageFromGross / 100);
    if (!trip.compensationSnapshot) warnings.push('Historical compensation terms unavailable; no current pay rate applied retroactively.');
    if (meaning === 'unknown' && trip.grossPay != null) warnings.push('Legacy grossPay meaning unresolved; original amount preserved.');
    if (earnings == null) warnings.push('Driver income is incomplete.');
    return { revenue, earnings, warnings };
}
export function incomeSummary(trips: Trip[], profile: DriverProfile | null) {
    const rows = trips.map(trip => tripIncome(trip, profile));
    return {
        income: sumMoney(rows.map(row => row.earnings ?? 0)),
        carrierRevenue: sumMoney(rows.map(row => row.revenue ?? 0)),
        incomeComplete: rows.length > 0 && rows.every(row => row.earnings != null),
        warnings: [...new Set(rows.flatMap(row => row.warnings))],
    };
}
export function uniqueExpenses(trips: Trip[], standalone: FlexibleExpense[]) {
    return [...new Map([...trips.flatMap(trip => trip.expenses), ...standalone].map(row => [row.id, row])).values()];
}
export function applicableExpense(expense: FlexibleExpense, profile: DriverProfile | null) {
    return (expense.driverTypeAtEntry ?? profile?.driverType) !== 'Company driver' || expense.responsibility === 'driver';
}
