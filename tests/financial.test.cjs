const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.cjs');
let calc, financial, store;
const since = new Date(2026, 9, 5), until = new Date(2026, 9, 11, 23, 59, 59);
const profile = { driverType: 'Company driver', companyName: '', compensationType: 'perMile', perMileAmount: .6, workPeriodStart: 'M' };
const base = { dispatchFeePercentage: 0, cargoInsurance: { frequency: 'weekly', amount: 0 }, administrationFee: 0, ifta: 0, eld: 0, def: 30, fuel: 100, trailerRent: { frequency: 'weekly', amount: 0 }, truckLease: { fixedPaymentPerWeek: 650, perMilePayment: 0 } };
const fixed = { ...base, rateHistory: [{ effectiveFrom: '2026-10-01', rates: base }] };
const trip = { id: 'one', name: 'One', date: '2026-10-06T12:00:00', totalMiles: 1200, payableMiles: 1000, grossPay: 2000, grossPayMeaning: 'carrierRevenue', expenses: [], compensationSnapshot: profile };
before(async () => { globalThis.__storage = new Map(); const loaded = await load('src/store/expenseStore.ts'); calc = loaded.calcDetailedPeriodAnalysis; store = loaded.useExpenseStore; financial = await load('src/utils/financial.ts'); });
test('Company: 0.60 × 1000 explicitly payable miles = 600, business costs excluded', () => {
    const t = { ...trip, expenses: [{ id: 'fuel', type: 'fuel', amount: 200, date: trip.date }] };
    const result = calc([t], profile, fixed, [], since, until);
    assert.equal(result.grossTotal, 600); assert.equal(result.netTakeHome, 600); assert.equal(result.carrierRevenue, 2000);
    t.expenses.push({ id: 'deduction', type: 'other', amount: 20, responsibility: 'driver', date: trip.date });
    assert.equal(calc([t], profile, fixed, [], since, until).netTakeHome, 580);
});
test('25 percent of 2000 = 500 before applicable deductions', () => {
    const p = { ...profile, compensationType: 'percentageFromGross', percentageFromGross: 25 };
    assert.equal(financial.tripIncome({ ...trip, compensationSnapshot: p }, p).earnings, 500);
});
test('Lease driver weekly 650 accrues exactly once; actual lease replaces estimate', () => {
    const p = { ...profile, driverType: 'Lease driver' };
    const t = { ...trip, compensationSnapshot: p };
    assert.equal(calc([t], p, fixed, [], since, until).itemizedFixed.truckLease, 650);
    const actual = { id: 'lease', type: 'lease', amount: 650, date: trip.date };
    const result = calc([{ ...t, expenses: [actual] }], p, fixed, [actual], since, until);
    assert.equal(result.fixedTotal, 0); assert.equal(result.variableTotal, 650);
});
test('rate change preserves past period and trip compensation snapshot', () => {
    const p = { ...profile, driverType: 'Lease driver' };
    const t = { ...trip, compensationSnapshot: p };
    const changed = { ...fixed, rateHistory: [...fixed.rateHistory, { effectiveFrom: '2026-10-12', rates: { ...base, truckLease: { fixedPaymentPerWeek: 900, perMilePayment: 0 } } }] };
    const before = calc([t], p, fixed, [], since, until);
    const after = calc([t], { ...p, perMileAmount: 1.5 }, changed, [], since, until);
    assert.equal(after.netTakeHome, before.netTakeHome); assert.equal(after.grossTotal, 600);
});
test('fuel/DEF actual total counted once; legacy consumable budgets excluded', () => {
    const receipt = { id: 'fuel', type: 'fuel', amount: 120, dieselAmount: 100, defAmount: 20, date: trip.date };
    const p = { ...profile, driverType: 'Lease driver' };
    const r = calc([{ ...trip, compensationSnapshot: p, expenses: [receipt] }], p, fixed, [receipt], since, until);
    assert.equal(r.variableTotal, 120); assert.equal(r.itemizedFixed.def, 0); assert.equal(r.totalDeductions, 770);
});
test('missing or ambiguous income is incomplete and original amount is preserved', () => {
    const legacy = { ...trip, grossPayMeaning: undefined, compensationSnapshot: undefined, payableMiles: undefined };
    const r = calc([legacy], profile, fixed, [], since, until);
    assert.equal(r.incomeComplete, false); assert.equal(legacy.grossPay, 2000);
    assert.equal(calc([], profile, fixed, [], since, until).incomeComplete, false);
    assert.match(r.warnings.join(' '), /unresolved/);
});
test('weekly, selected and report totals use the same compensation and deductions', async () => {
    const t = { ...trip, expenses: [{ id: 'd', description: 'Driver deduction', amount: 25, type: 'other', date: trip.date, responsibility: 'driver' }] };
    store.setState({ profile, fixedExpenses: fixed, trips: [t], flexibleExpenses: [] });
    const weekly = store.getState().getWeeklyBreakdown(since);
    const selected = store.getState().getAnalysisForTrips(['one']);
    assert.equal(weekly.netIncome, 575); assert.equal(selected.netTakeHome, 575);
    const { buildHTML } = await load('src/utils/generateStatement.ts');
    assert.match(buildHTML([t], profile, 'Test', { standalone: [], fixedItems: selected.itemizedFixed, analysis: selected }), /\$575\.00/);
});
test('monthly payments allocate over the actual calendar month and reconcile across weeks', () => {
    const p = { ...profile, driverType: 'Lease driver' };
    const rates = { ...base, truckLease: { fixedPaymentPerWeek: 0, perMilePayment: 0 }, cargoInsurance: { frequency: 'monthly', amount: 310 } };
    const f = { ...rates, rateHistory: [{ effectiveFrom: '2026-10-01', rates }] };
    const month = calc([], p, f, [], new Date(2026, 9, 1), new Date(2026, 9, 31, 23, 59, 59));
    assert.equal(month.itemizedFixed.cargoInsurance, 310);
    const week = calc([], p, f, [], since, until);
    assert.equal(week.itemizedFixed.cargoInsurance, 70);
});
test('explicit matching prevents dispatch/admin/ELD and trailer double counting', () => {
    const p = { ...profile, driverType: 'Lease driver' };
    const rates = { ...base, truckLease: { fixedPaymentPerWeek: 0, perMilePayment: 0 }, administrationFee: 70, eld: 35 };
    const f = { ...rates, rateHistory: [{ effectiveFrom: '2026-10-01', rates }] };
    const actuals = [{ id: 'admin', type: 'other', amount: 70, replacesFixedCost: 'administrationFee', date: trip.date }, { id: 'eld', type: 'other', amount: 35, replacesFixedCost: 'eld', date: trip.date }];
    const result = calc([{ ...trip, compensationSnapshot: p }], p, f, actuals, since, until);
    assert.equal(result.fixedTotal, 0); assert.equal(result.totalDeductions, 105);
});
