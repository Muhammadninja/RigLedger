const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.cjs');
let store, computeWorkWeekStart, initial;
const pause = () => new Promise(resolve => setImmediate(resolve));
const expense = (amount, date = new Date().toISOString()) => ({ type: 'toll', amount, date, description: 'test toll' });
const trip = (grossPay = 100) => ({ name: 'Test trip', date: new Date().toISOString(), grossPay, totalMiles: 100, distanceTrackingMethod: 'manual' });
before(async () => {
    globalThis.__storage = new Map();
    const loaded = await load('src/store/expenseStore.ts');
    store = loaded.useExpenseStore; computeWorkWeekStart = loaded.computeWorkWeekStart;
    await pause(); initial = store.getState();
});
beforeEach(() => {
    globalThis.__cloud = { syncProfileUp: async () => {}, syncFixedExpensesUp: async () => {}, syncTripUp: async () => {}, deleteTripRemote: async () => {}, fetchProfile: async () => null, fetchFixedExpenses: async () => null, fetchTrips: async () => [] };
    store.setState({ ...initial, accounts: {}, trips: [], flexibleExpenses: [], syncQueue: [], userId: null, isSyncing: false, syncError: null });
});
test('trip and expense CRUD persist and calculations preserve cents', async () => {
    const id = store.getState().addTrip(trip(100.30));
    store.getState().addExpenseToTrip(id, expense(.1)); store.getState().addExpenseToTrip(id, expense(.2));
    const e = store.getState().trips[0].expenses[0];
    store.getState().updateExpenseInTrip(id, e.id, { amount: 1.1 });
    assert.equal(store.getState().getAnalysisForTrips([id]).variableTotal, 1.3);
    assert.equal(store.getState().getAnalysisForTrips([id]).netTakeHome, 99);
    store.getState().removeExpenseFromTrip(id, e.id);
    store.getState().updateTrip(id, { grossPay: 200 });
    assert.equal(store.getState().getWeeklyBreakdown().netIncome, 199.8);
    await pause();
    const saved = JSON.parse(globalThis.__storage.get('rigledger-expense-store'));
    assert.equal(saved.state.trips[0].grossPay, 200);
    store.getState().removeTrip(id); assert.equal(store.getState().trips.length, 0);
});
test('standalone expenses edit, delete, survive rollover, and filter by week', () => {
    store.getState().addFlexibleExpense(expense(10));
    store.getState().addFlexibleExpense(expense(999, new Date(2020, 0, 1).toISOString()));
    const id = store.getState().flexibleExpenses[0].id;
    store.getState().updateFlexibleExpense(id, { amount: 12.34 });
    store.setState({ lastWeekStartEpoch: 1 }); store.getState().checkWeekRollover();
    assert.equal(store.getState().flexibleExpenses.length, 2);
    assert.equal(store.getState().getWeeklyBreakdown().flexibleDeductions, 12.34);
    store.getState().removeFlexibleExpense(id); assert.equal(store.getState().getWeeklyBreakdown().flexibleDeductions, 0);
});
test('selected trips charge whole calendar days, include mileage costs, and exclude unrelated records', () => {
    store.getState().setFixedExpenses({ ...initial.fixedExpenses, administrationFee: 70, truckLease: { fixedPaymentPerWeek: 0, perMilePayment: .1 } });
    const id = store.getState().addTrip({ ...trip(100), date: new Date(2026, 2, 8, 15).toISOString() });
    store.getState().addTrip(trip(9999)); store.getState().addFlexibleExpense(expense(500));
    const analysis = store.getState().getAnalysisForTrips([id]);
    assert.equal(analysis.days, 1); assert.equal(analysis.grossTotal, 100); assert.equal(analysis.fixedTotal, 20); assert.equal(analysis.netTakeHome, 80);
});
test('week boundaries use driver start day at local midnight', () => {
    assert.equal(computeWorkWeekStart('M', new Date(2026, 2, 8, 18)).getDate(), 2);
    assert.equal(computeWorkWeekStart('Sun', new Date(2026, 2, 8, 18)).getHours(), 0);
});
test('cloud failure retains queued operation and retries successfully', async () => {
    globalThis.__cloud.syncTripUp = async () => { throw new Error('offline'); };
    store.getState().setUserId('test-user');
    store.getState().addTrip(trip()); await pause();
    assert.equal(store.getState().syncQueue.length, 1); assert.ok(store.getState().syncError);
    globalThis.__cloud.syncTripUp = async () => {};
    await store.getState().processSyncQueue(); assert.equal(store.getState().syncQueue.length, 0);
});
test('new edits during sync are retained and uploaded in order', async () => {
    let release; const uploads = [];
    globalThis.__cloud.syncTripUp = async (_user, value) => { uploads.push(value.grossPay); if (uploads.length === 1) await new Promise(resolve => { release = resolve; }); };
    store.getState().setUserId('test-user');
    const id = store.getState().addTrip(trip(100));
    store.getState().updateTrip(id, { grossPay: 200 }); release(); await pause(); await pause();
    assert.deepEqual(uploads, [100, 200]); assert.equal(store.getState().syncQueue.length, 0);
});
test('accounts are isolated and anonymous data remains available', async () => {
    store.getState().addTrip(trip(55)); store.getState().setUserId('account-a');
    assert.equal(store.getState().trips.length, 0);
    store.getState().addTrip(trip(100)); await pause(); store.getState().setUserId('account-b');
    assert.equal(store.getState().trips.length, 0);
    store.getState().setUserId('account-a'); assert.equal(store.getState().trips[0].grossPay, 100);
    store.getState().setUserId(null); assert.equal(store.getState().trips[0].grossPay, 55);
});
test('empty cloud result removes stale synced trips, failed reads preserve local data', async () => {
    store.getState().setUserId('test-user'); store.getState().addTrip(trip()); await pause();
    await store.getState().loadFromCloud('test-user'); assert.equal(store.getState().trips.length, 0);
    store.getState().addTrip(trip()); await pause();
    globalThis.__cloud.fetchTrips = async () => { throw new Error('offline'); };
    await assert.rejects(store.getState().loadFromCloud('test-user'));
    assert.equal(store.getState().trips.length, 1);
});
test('a cloud read cannot overwrite edits which synced while the read was pending', async () => {
    store.getState().setUserId('test-user'); const id = store.getState().addTrip(trip(100)); await pause();
    const staleTrip = store.getState().trips[0]; let release;
    globalThis.__cloud.fetchTrips = async () => new Promise(resolve => { release = resolve; });
    const reading = store.getState().loadFromCloud('test-user');
    store.getState().updateTrip(id, { grossPay: 200 }); await pause();
    release([staleTrip]); await reading;
    assert.equal(store.getState().trips[0].grossPay, 200);
});
test('a cloud read cannot resurrect a trip deleted while the read was pending', async () => {
    store.getState().setUserId('test-user'); const id = store.getState().addTrip(trip()); await pause();
    const staleTrip = store.getState().trips[0]; let release;
    globalThis.__cloud.fetchTrips = async () => new Promise(resolve => { release = resolve; });
    const reading = store.getState().loadFromCloud('test-user');
    store.getState().removeTrip(id); await pause(); release([staleTrip]); await reading;
    assert.equal(store.getState().trips.length, 0);
});
