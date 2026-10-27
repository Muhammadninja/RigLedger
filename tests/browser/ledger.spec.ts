import { test, expect, type Page } from '@playwright/test';

const pageErrors = new WeakMap<Page, string[]>();

async function state(page: Page) {
    return page.evaluate(() => JSON.parse(window.localStorage.getItem('rigledger-expense-store') || '{"state":{}}').state);
}
async function openExpense(page: Page) {
    await page.getByRole('button', { name: 'Add expense', exact: true }).first().click();
    await expect(page.getByText('Quick entry for ad-hoc costs', { exact: true })).toBeVisible();
}
test.beforeEach(async ({ context, page }) => {
    const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', error => errors.push(error.message));
    // No calls to an existing Supabase account or external service are permitted.
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    page.on('dialog', dialog => dialog.accept());
    await page.clock.install({ time: new Date('2026-10-11T18:00:00-04:00') });
    await page.goto('/');
    await expect(page.getByLabel('Standalone Expenses', { exact: true })).toBeVisible();
});

test.afterEach(async ({ page }) => { expect(pageErrors.get(page)).toEqual([]); });

test('week calendar opens without a payment modal while payments are disabled', async ({ page }) => {
    await page.getByText('History', { exact: true }).click();
    await page.getByText('Pick Week', { exact: true }).click();
    await expect(page.getByText('October 2026', { exact: true })).toBeVisible();
    await expect(page.getByText('Unlock', { exact: false })).toHaveCount(0);
});

test('standalone expense validation, CRUD, cents, reload, and narrow layout', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await openExpense(page);
    await page.getByText('Other', { exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('12abc');
    await page.getByText('Add Expense', { exact: true }).last().click();
    expect((await state(page)).flexibleExpenses).toHaveLength(0);
    await page.getByLabel('Expense amount', { exact: true }).fill('12.34');
    await page.getByLabel('Expense note').fill('Browser test');
    await page.getByLabel('Expense date', { exact: true }).fill('2026-02-30');
    await page.getByText('Add Expense', { exact: true }).last().click();
    await expect(page.getByText('Enter a valid date: YYYY-MM-DD.')).toBeVisible();
    await page.getByLabel('Expense date', { exact: true }).fill('2026-10-11');
    await page.screenshot({ path: `test-results/${test.info().project.name}-expense-form.png` });
    await page.getByText('Add Expense', { exact: true }).dblclick();
    await expect.poll(async () => (await state(page)).flexibleExpenses.length).toBe(1);
    await expect(page.getByText('$12.34', { exact: true }).last()).toBeVisible();
    await page.getByLabel('Edit Browser test', { exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('20.01');
    await page.getByText('Save Changes', { exact: true }).click();
    await expect(page).not.toHaveURL(/add-(expense|trip)/);
    await expect.poll(async () => (await state(page)).flexibleExpenses[0].amount).toBe(20.01);
    await page.reload();
    await expect(page.getByText('Browser test', { exact: true })).toBeVisible();
    await page.screenshot({ path: `test-results/${test.info().project.name}-expense-dashboard.png` });
    await page.getByLabel('Delete Browser test', { exact: true }).click();
    await expect.poll(async () => (await state(page)).flexibleExpenses.length).toBe(0);
    await expect(page.getByText('No expenses yet')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `test-results/${test.info().project.name}-empty-dashboard.png` });
});

test('diesel and DEF share one receipt, retain breakdown, and edit together', async ({ page }) => {
    await openExpense(page);
    await page.getByText('Fuel', { exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('80.25');
    await page.getByText('Show fuel details / gallons / DEF', { exact: true }).click();
    await page.getByRole('button', { name: 'Calculate by gallons' }).click();
    await page.getByLabel('Fuel price per gallon', { exact: true }).fill('3.999');
    await page.getByLabel('Fuel gallons', { exact: true }).fill('12.345');
    await page.getByRole('button', { name: 'Enter total', exact: true }).click();
    await expect(page.getByLabel('Expense amount', { exact: true })).toHaveValue('80.25');
    await page.getByRole('button', { name: 'Calculate by gallons', exact: true }).click();
    await expect(page.getByLabel('Fuel gallons', { exact: true })).toHaveValue('12.345');
    await page.getByText('Add DEF to diesel amount (diesel input excludes DEF)', { exact: true }).click();
    await page.getByText('Add Expense', { exact: true }).last().click();
    await expect(page.getByText('Enter valid positive DEF price and gallons.')).toBeVisible();
    expect((await state(page)).flexibleExpenses).toHaveLength(0);
    await page.getByLabel('DEF price per gallon', { exact: true }).fill('2.99');
    await page.getByLabel('DEF gallons', { exact: true }).fill('5');
    await page.getByText('Add Expense', { exact: true }).last().click();
    await expect.poll(async () => (await state(page)).flexibleExpenses.length).toBe(1);
    expect((await state(page)).flexibleExpenses[0]).toMatchObject({ amount: 64.32, dieselAmount: 49.37, defAmount: 14.95 });
    await expect(page.getByText('Diesel: $49.37', { exact: true })).toBeVisible();
    await expect(page.getByText('DEF: $14.95', { exact: true })).toBeVisible();
    await page.reload();
    await page.getByLabel('Edit Diesel', { exact: true }).click();
    await expect(page.getByText('DEF Total:', { exact: false })).toBeVisible();
    await page.getByLabel('DEF gallons', { exact: true }).fill('10');
    await page.getByText('Save Changes', { exact: true }).click();
    await expect(page).not.toHaveURL(/add-(expense|trip)/);
    await expect.poll(async () => (await state(page)).flexibleExpenses[0].amount).toBe(79.27);
});

test('trip CRUD, offline manual cities, date filters, trip expense CRUD, and persistence', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await page.getByText('History', { exact: true }).click();
    await expect(page.getByText('No trips yet', { exact: true })).toBeVisible();
    await page.getByLabel('New trip', { exact: true }).click();
    await expect(page.getByText('Log a ride to track its expenses')).toBeVisible();
    await page.getByPlaceholder("City where you're picking up").fill('Chicago, IL');
    await page.getByPlaceholder("City where you're going").fill('Dallas, TX');
    await page.getByLabel('Gross pay', { exact: true }).fill('1,234.56');
    await page.getByLabel('Total miles', { exact: true }).fill('100');
    await page.screenshot({ path: `test-results/${test.info().project.name}-trip-form.png` });
    await page.getByLabel('Trip date', { exact: true }).fill('invalid');
    await page.getByText('Create Trip', { exact: true }).click();
    await expect(page.getByText('Enter a valid date: YYYY-MM-DD.')).toBeVisible();
    await page.getByLabel('Trip date', { exact: true }).fill('2026-10-11');
    await page.getByText('Create Trip', { exact: true }).dblclick();
    await expect.poll(async () => (await state(page)).trips.length).toBe(1);
    await page.getByText('Chicago, IL → Dallas, TX', { exact: true }).click();
    await page.getByText('Add Expense', { exact: true }).last().click();
    await page.getByText('Other', { exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('0.30');
    await page.getByText('Add Expense', { exact: true }).last().click();
    await expect.poll(async () => (await state(page)).trips[0].expenses.length).toBe(1);
    await page.getByLabel('Edit expense', { exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('1.20');
    await page.getByText('Save Changes', { exact: true }).click();
    await expect(page).not.toHaveURL(/add-(expense|trip)/);
    await expect.poll(async () => (await state(page)).trips[0].expenses[0].amount).toBe(1.2);
    await page.getByLabel('Delete expense', { exact: true }).click();
    await expect.poll(async () => (await state(page)).trips[0].expenses.length).toBe(0);
    await page.getByText('Edit Trip', { exact: true }).click();
    await page.getByLabel('Gross pay', { exact: true }).fill('2000');
    await page.getByText('Save Changes', { exact: true }).click();
    await expect(page).not.toHaveURL(/add-(expense|trip)/);
    await expect.poll(async () => (await state(page)).trips[0].grossPay).toBe(2000);
    await page.screenshot({ path: `test-results/${test.info().project.name}-history.png` });
    await page.getByText('Last Week', { exact: true }).click();
    await expect(page.getByText('No trips found', { exact: true })).toBeVisible();
    await page.getByText('This Week', { exact: true }).click();
    await expect(page.getByText('Chicago, IL → Dallas, TX', { exact: true })).toBeVisible();
    await page.getByPlaceholder('Search trips, loads, locations…').fill('unmatched');
    await expect(page.getByText('No trips found', { exact: true })).toBeVisible();
    await page.getByPlaceholder('Search trips, loads, locations…').fill('Dallas');
    await expect(page.getByText('Chicago, IL → Dallas, TX', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Chicago, IL → Dallas, TX', { exact: true })).toBeVisible();
    await page.getByText('Chicago, IL → Dallas, TX', { exact: true }).click();
    await page.getByLabel('Delete trip', { exact: true }).click();
    await expect.poll(async () => (await state(page)).trips.length).toBe(0);
    expect(errors).toEqual([]);
});

test('quick fuel entry needs only a total and confirms successful local saving', async ({ page }) => {
    await page.getByRole('button', { name: 'Add expense', exact: true }).first().click();
    await page.getByText('Fuel', { exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('80.25');
    await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
    await expect(page.getByText('Expense saved', { exact: true })).toBeVisible();
    expect((await state(page)).flexibleExpenses[0].amount).toBe(80.25);
});

test('trip report opens escaped, itemized HTML and invokes its print dialog', async ({ page, context }) => {
    await page.evaluate(() => {
        const current = JSON.parse(localStorage.getItem('rigledger-expense-store')!).state;
        current.trips = [{ id: 'report-test', name: '<script>Test</script>', date: '2026-10-11T12:00:00Z', grossPay: 100.3, grossPayMeaning: 'driverEarnings', totalMiles: 100, distanceTrackingMethod: 'manual', expenses: [{ id: 'report-expense', type: 'toll', description: 'Test toll', date: '2026-10-11T12:00:00Z', amount: .3 }] }];
        localStorage.setItem('rigledger-expense-store', JSON.stringify({ state: current, version: 0 }));
        localStorage.setItem('rigledger-subscription', JSON.stringify({ state: { isPremium: true }, version: 0 }));
    });
    await page.reload();
    await page.getByText('History', { exact: true }).click();
    await page.getByText('Statements', { exact: true }).click();
    await expect(page.getByText('Get Your Statement')).toBeVisible();
    await page.evaluate(() => {
        const original = window.open;
        window.open = (...args) => {
            const report = original(...args);
            if (report) report.print = () => report.document.documentElement.setAttribute('data-printed', 'true');
            return report;
        };
    });
    const reportReady = context.waitForEvent('page', { timeout: 8000 });
    await page.getByRole('button', { name: 'Export Trip Statement', exact: true }).click();
    const report = await reportReady;
    await expect(report.locator('html')).toHaveAttribute('data-printed', 'true');
    await expect(report.getByText('Itemized Trip Expenses')).toBeVisible();
    await expect(report.getByText('<script>Test</script>', { exact: true }).first()).toBeVisible();
    expect(await report.locator('script').count()).toBe(0);
    await expect(report.getByText('Test toll', { exact: true })).toBeVisible();
    await report.pdf({ path: `test-results/${test.info().project.name}-statement.pdf`, format: 'Letter' });
    await report.screenshot({ path: `test-results/${test.info().project.name}-report.png`, fullPage: true });
});

test('saved week selection updates dashboard totals and returns to current week', async ({ page }) => {
    await page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('rigledger-expense-store')!);
        data.state.trips = [{ id: 'saved-trip', name: 'Saved trip', date: '2026-01-07T12:00:00', grossPay: 1500, grossPayMeaning: 'driverEarnings', totalMiles: 100, expenses: [{ id: 'fuel', type: 'fuel', amount: 100 }] }];
        data.state.flexibleExpenses = [{ id: 'parking', type: 'other', amount: 50, date: '2026-01-08T12:00:00', description: 'Parking' }];
        localStorage.setItem('rigledger-expense-store', JSON.stringify(data));
    });
    await page.reload();
    await page.getByRole('button', { name: 'Week 1 · Jan 5 – Jan 11, 2026', exact: true }).click();
    await expect(page.getByText('$1,500.00', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('$1,350.00', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('from 1 trip in selected week', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^Current Week · Week/ }).click();
    await expect(page.getByText('No trips logged this week', { exact: true })).toBeVisible();
});

test('dashboard expense list follows selected week and History hides its standalone list', async ({ page }) => {
    await page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('rigledger-expense-store')!);
        data.state.flexibleExpenses = [
            { id: 'current', type: 'other', description: 'Current week parking', date: '2026-10-11T12:00:00Z', amount: 25 },
            { id: 'previous', type: 'other', description: 'Previous week toll', date: '2026-10-11T12:00:00Z', workWeekStart: '2026-09-28', amount: 40 },
        ];
        localStorage.setItem('rigledger-expense-store', JSON.stringify(data));
    });
    await page.reload();
    const expenses = page.getByLabel('Standalone Expenses', { exact: true });
    await expect(expenses.getByText('Current week parking', { exact: true })).toBeVisible();
    await expect(expenses.getByText('Previous week toll', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Week 1 · Sep 28 – Oct 4, 2026', exact: true }).click();
    await expect(expenses).toBeVisible();
    await expect(expenses.getByText('Previous week toll', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^Current Week · Week/ }).click();
    await expect(expenses.getByText('Current week parking', { exact: true })).toBeVisible();
    await expect(expenses.getByText('Previous week toll', { exact: true })).toHaveCount(0);
    expect((await state(page)).flexibleExpenses).toHaveLength(2);
    await page.getByText('History', { exact: true }).click();
    await expect(page.getByLabel('History Standalone Expenses')).toHaveCount(0);
});

test('Last Week assigns new trips and expenses to that week regardless of their actual date', async ({ page }) => {
    await page.getByText('History', { exact: true }).click();
    await page.getByText('Last Week', { exact: true }).click();
    await page.getByLabel('New trip', { exact: true }).click();
    await expect(page.getByText('Assigned work week starts 2026-09-28. Trip date is kept separately.')).toBeVisible();
    await page.getByPlaceholder("City where you're picking up").fill('Chicago');
    await page.getByPlaceholder("City where you're going").fill('Dallas');
    await page.getByLabel('Gross pay', { exact: true }).fill('1000');
    await page.getByLabel('Total miles', { exact: true }).fill('100');
    await page.getByLabel('Trip date', { exact: true }).fill('2026-10-11');
    await page.getByRole('button', { name: 'Create Trip', exact: true }).click();
    await expect(page.getByText('Chicago → Dallas', { exact: true })).toBeVisible();
    expect((await state(page)).trips[0].workWeekStart).toBe('2026-09-28');
    await page.getByRole('button', { name: 'Add history expense', exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('120');
    await page.getByLabel('Expense note').fill('Last week receipt');
    await page.getByLabel('Expense date', { exact: true }).fill('2026-10-11');
    await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
    await expect(page.getByLabel('History Standalone Expenses')).toHaveCount(0);
    expect((await state(page)).flexibleExpenses[0].workWeekStart).toBe('2026-09-28');
    await page.getByText('This Week', { exact: true }).click();
    await expect(page.getByText('Chicago → Dallas', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('History Standalone Expenses').getByText('Last week receipt', { exact: true })).toHaveCount(0);
    await page.reload();
    expect((await state(page)).trips[0].date).toContain('2026-10-11');
});

test('history and printed statement include standalone fuel instead of zero expenses', async ({ page, context }) => {
    await page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('rigledger-expense-store')!);
        data.state.flexibleExpenses = [{ id: 'receipt', type: 'fuel', description: 'Combined receipt', date: '2026-10-11T12:00:00Z', amount: 120, dieselAmount: 100, defAmount: 20, fuelType: 'Diesel' }];
        localStorage.setItem('rigledger-expense-store', JSON.stringify(data));
    });
    await page.reload();
    await page.getByText('History', { exact: true }).click();
    await expect(page.getByLabel('History Standalone Expenses')).toHaveCount(0);
    await page.getByText('Statements', { exact: true }).click();
    await page.evaluate(() => {
        const original = window.open;
        window.open = (...args) => { const report = original(...args); if (report) report.print = () => {}; return report; };
    });
    const reportReady = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Export Trip Statement', exact: true }).click();
    const report = await reportReady;
    await expect(report.getByRole('heading', { name: 'Standalone Expenses', exact: true })).toBeVisible();
    await expect(report.getByText('Diesel: $100.00 · DEF: $20.00', { exact: false })).toBeVisible();
    await expect(report.getByText('$120.00', { exact: true }).first()).toBeVisible();
});

test('weekly statement uses assigned week and reconciles fuel, trip, and fixed expenses', async ({ page, context }) => {
    await page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('rigledger-expense-store')!);
        data.state.trips = [{ id: 'weekly-trip', name: 'Previous week load', date: '2026-10-11T12:00:00Z', workWeekStart: '2026-09-28', grossPay: 1000, grossPayMeaning: 'driverEarnings', totalMiles: 100, distanceTrackingMethod: 'manual', expenses: [{ id: 'toll', type: 'toll', description: 'Trip toll', date: '2026-10-11T12:00:00Z', amount: 10 }] }];
        data.state.flexibleExpenses = [
            { id: 'fuel', type: 'fuel', description: 'Weekly receipt', date: '2026-10-11T12:00:00Z', workWeekStart: '2026-09-28', amount: 120, dieselAmount: 100, defAmount: 20, fuelType: 'Diesel' },
            { id: 'outside-week', type: 'other', description: 'Outside selected week', date: '2026-09-21T12:00:00Z', amount: 999 },
        ];
        data.state.fixedExpenses.administrationFee = 70;
        data.state.fixedExpenses.rateHistory = [{ effectiveFrom: '2026-09-01', rates: { ...data.state.fixedExpenses } }];
        localStorage.setItem('rigledger-expense-store', JSON.stringify(data));
    });
    await page.reload();
    await page.getByText('History', { exact: true }).click();
    await page.getByText('Last Week', { exact: true }).click();
    await page.getByText('Statements', { exact: true }).click();
    await page.getByText(/^Last Week · Week/).click();
    await page.evaluate(() => { const original = window.open; window.open = (...args) => { const report = original(...args); if (report) report.print = () => {}; return report; }; });
    const reportReady = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Export Trip Statement', exact: true }).click();
    const report = await reportReady;
    await expect(report.getByRole('row', { name: 'Total Expenses $200.00', exact: true })).toBeVisible();
    await expect(report.getByRole('row', { name: 'Fuel & DEF Total $120.00', exact: true })).toBeVisible();
    await expect(report.getByRole('row', { name: 'Other Expenses $10.00', exact: true })).toBeVisible();
    await expect(report.getByRole('row', { name: /^Standalone Expenses \$/ })).toHaveCount(0);
    await expect(report.getByRole('row', { name: /^Trip Expenses \$/ })).toHaveCount(0);
    await expect(report.getByRole('row', { name: 'Calculated result $800.00', exact: true })).toBeVisible();
    await expect(report.getByText('Outside selected week', { exact: true })).toHaveCount(0);
    await expect(report.getByText('Diesel: $100.00 · DEF: $20.00', { exact: false })).toBeVisible();
    await page.getByText('Saved Week', { exact: true }).click();
    await page.getByRole('button', { name: 'Choose statement week', exact: true }).click();
    await page.getByRole('textbox', { name: 'Search saved weeks' }).fill('no matching week');
    await expect(page.getByText('No matching saved weeks.', { exact: true })).toBeVisible();
    await page.getByRole('textbox', { name: 'Search saved weeks' }).fill('Sep 28');
    await page.getByRole('button', { name: /Week \d+ · Sep 28 – Oct 4, 2026/ }).click();
    await expect(page.getByRole('textbox', { name: 'Search saved weeks' })).toHaveCount(0);
    const savedReportReady = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Export Trip Statement', exact: true }).click();
    const savedReport = await savedReportReady;
    await expect(savedReport.getByRole('row', { name: 'Total Expenses $200.00', exact: true })).toBeVisible();
    await page.getByText('Pick Week', { exact: true }).last().click();
    const statementCalendar = page.getByLabel('Statement week calendar', { exact: true });
    await expect(statementCalendar.getByText('September 2026', { exact: true })).toBeVisible();
    await statementCalendar.getByText('28', { exact: true }).click();
    const calendarReportReady = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Export Trip Statement', exact: true }).click();
    const calendarReport = await calendarReportReady;
    await expect(calendarReport.getByRole('row', { name: 'Total Expenses $200.00', exact: true })).toBeVisible();
});

test('statement calendar uses the driver Wednesday work week', async ({ page, context }) => {
    await page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('rigledger-expense-store')!);
        data.state.profile = { ...data.state.profile, workPeriodStart: 'W' };
        data.state.flexibleExpenses = [
            { id: 'before-wednesday', type: 'other', description: 'Previous work week', date: '2026-10-06T12:00:00Z', amount: 99 },
            { id: 'wednesday-cost', type: 'fuel', description: 'Selected work week', date: '2026-10-07T12:00:00Z', amount: 25 },
        ];
        localStorage.setItem('rigledger-expense-store', JSON.stringify(data));
    });
    await page.reload();
    await page.getByText('History', { exact: true }).click();
    await page.getByText('Statements', { exact: true }).click();
    await page.getByText('Pick Week', { exact: true }).last().click();
    const calendar = page.getByLabel('Statement week calendar', { exact: true });
    await expect(calendar.getByText('Work week starts Wednesday.', { exact: false })).toBeVisible();
    await calendar.getByText('8', { exact: true }).click();
    await expect(calendar.getByText(/Oct 7 – Oct 13, 2026/)).toBeVisible();
    await page.evaluate(() => { const original = window.open; window.open = (...args) => { const report = original(...args); if (report) report.print = () => {}; return report; }; });
    const ready = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Export Trip Statement', exact: true }).click();
    const report = await ready;
    await expect(report.getByRole('row', { name: 'Fuel & DEF Total $25.00', exact: true })).toBeVisible();
    await expect(report.getByText('Previous work week', { exact: true })).toHaveCount(0);
});

test('cloud-backed combined receipt survives cache removal and offline retry', async ({ page }) => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'tester@example.invalid', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, created_at: '2026-10-01T12:00:00Z' };
    const tables: Record<string, any[]> = { profiles: [], fixed_expenses: [], driver_details: [], trips: [], standalone_expenses: [] };
    let offline = false;
    await page.route('https://rigledger-test.supabase.co/**', async route => {
        const url = new URL(route.request().url());
        if (url.pathname.startsWith('/auth/')) return route.fulfill({ json: user });
        if (offline) return route.fulfill({ status: 503, json: { message: 'Test offline' } });
        const table = url.pathname.split('/').pop()!;
        let rows = tables[table] ?? [];
        const method = route.request().method();
        if (method === 'POST') {
            const payload = route.request().postDataJSON();
            if (rows.some(row => row.id === payload.id)) return route.fulfill({ status: 409, json: { code: '23505', message: 'duplicate' } });
            const row = { ...payload, revision: 1 }; rows.push(row); tables[table] = rows;
            return route.fulfill({ status: 201, json: [row] });
        }
        for (const [key, value] of url.searchParams) {
            if (value.startsWith('eq.')) rows = rows.filter(row => String(row[key]) === value.slice(3));
            if (value.startsWith('gt.')) rows = rows.filter(row => row[key] > value.slice(3));
        }
        if (method === 'PATCH') {
            const payload = route.request().postDataJSON();
            rows.forEach(row => Object.assign(row, payload, { revision: row.revision + 1 }));
        }
        return route.fulfill({ json: route.request().headers().accept?.includes('vnd.pgrst.object') ? rows[0] ?? null : rows.slice(0, Number(url.searchParams.get('limit') ?? 500)) });
    });
    await page.evaluate(({ user, userId }) => {
        const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: userId, role: 'authenticated', exp: 4102444800 }))}.test-signature`;
        localStorage.setItem('sb-rigledger-test-auth-token', JSON.stringify({ access_token: token, refresh_token: 'test-refresh', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user }));
    }, { user, userId });
    await page.reload();
    await page.getByText('Profile', { exact: true }).last().click();
    await expect(page.getByText('Signed in: tester@example.invalid')).toBeVisible();
    await page.getByText('Dashboard', { exact: true }).click();
    offline = true;
    await openExpense(page);
    await page.getByText('Fuel', { exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('100');
    await page.getByText('Show fuel details / gallons / DEF', { exact: true }).click();
    await page.getByText('Add DEF to diesel amount (diesel input excludes DEF)', { exact: true }).click();
    await page.getByLabel('DEF price per gallon', { exact: true }).fill('4');
    await page.getByLabel('DEF gallons', { exact: true }).fill('5');
    await page.getByLabel('Expense note').fill('Offline receipt');
    await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
    await expect.poll(async () => (await state(page)).syncQueue.length).toBe(1);
    offline = false;
    await page.getByText('Profile', { exact: true }).last().click();
    await page.getByRole('button', { name: 'Sync now', exact: true }).click();
    await expect.poll(() => tables.standalone_expenses.length).toBe(1);
    await expect.poll(async () => (await state(page)).syncQueue.length).toBe(0);
    // Test-only cache removal simulates a fresh device. No real account is used.
    await page.evaluate(() => localStorage.removeItem('rigledger-expense-store'));
    await page.goto('/');
    await page.reload();
    await expect(page.getByText('Offline receipt', { exact: true })).toBeVisible();
    expect((await state(page)).flexibleExpenses[0]).toMatchObject({ amount: 120, dieselAmount: 100, defAmount: 20 });
});

test('storage quota failure shows an error instead of success', async ({ page }) => {
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('test quota'); }; });
    await openExpense(page);
    await page.getByLabel('Expense amount', { exact: true }).fill('10');
    await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
    await expect(page.getByText(/Unable to save on this device/)).toBeVisible();
    await expect(page.getByText('Expense saved', { exact: true })).toHaveCount(0);
});

test('profile and dark theme stay usable and show local-mode status', async ({ page }) => {
    await page.getByText('Profile', { exact: true }).last().click();
    await expect(page.getByText('Local mode · data stays on this device')).toBeVisible();
    await page.screenshot({ path: `test-results/${test.info().project.name}-profile.png` });
    await page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('rigledger-expense-store')!);
        data.state.appSettings.theme = 'dark'; localStorage.setItem('rigledger-expense-store', JSON.stringify(data));
    });
    await page.goto('/');
    await expect(page.getByText('Driver earnings after deductions')).toBeVisible();
    await page.screenshot({ path: `test-results/${test.info().project.name}-dark-dashboard.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('expenses card has comfortable spacing in empty and populated states', async ({ page }) => {
    const card = page.getByLabel('Standalone Expenses', { exact: true });
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/${test.info().project.name}-expenses-empty.png` });
    expect(await card.evaluate(element => parseFloat(getComputedStyle(element).paddingLeft))).toBeGreaterThanOrEqual(20);
    await card.getByRole('button', { name: 'Add expense', exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('42.75');
    await page.getByLabel('Expense note').fill('Test parking');
    await page.getByRole('button', { name: 'Add Expense', exact: true }).click();
    await expect(card.getByText('Test parking', { exact: true })).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/${test.info().project.name}-expenses-populated.png` });
});

test('feedback is one field, submits once without a code, and retains failed text', async ({ page, context }) => {
    let sent = 0; let fail = true;
    await context.route('**/api/feedback', async route => {
        const data = route.request().postDataJSON();
        expect(Object.keys(data).sort()).toEqual(['message', 'requestId']);
        expect(route.request().headers()['x-tester-code']).toBeUndefined();
        if (fail) return route.fulfill({ status: 502, json: { error: 'Test network failure. Please retry.' } });
        sent++; await route.fulfill({ json: { sent: true } });
    });
    await page.getByText('Feedback', { exact: true }).last().click();
    await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(1);
    await expect(page.getByLabel('Tester access code', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Report title', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText('Write a message before sending.')).toBeVisible();
    await page.getByLabel('Message', { exact: true }).fill('Test feedback');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText('Test network failure. Please retry.')).toBeVisible();
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue('Test feedback');
    fail = false;
    await page.getByRole('button', { name: 'Send message' }).dblclick();
    await expect(page.getByText('Message sent. Thank you!')).toBeVisible();
    expect(sent).toBe(1);
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/${test.info().project.name}-feedback.png` });
});

test('feedback without a connected server does not pretend to deliver a message', async ({ page }) => {
    await page.getByText('Feedback', { exact: true }).last().click();
    await page.getByLabel('Message', { exact: true }).fill('Test feedback');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText("Sending is temporarily unavailable. Your message hasn't been sent.")).toBeVisible();
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue('Test feedback');
    await expect(page.getByText('Message sent. Thank you!')).toHaveCount(0);
});

test('calendar selection, previous-week expense editing and financial scope stay visible', async ({ page }) => {
    await page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('rigledger-expense-store')!);
        const profile = { driverType: 'Company driver', companyName: 'Test fleet', workPeriodStart: 'M', compensationType: 'perMile', perMileAmount: .6 };
        data.state.profile = profile;
        data.state.trips = [{ id: 'pay', name: 'Payable miles test', date: '2026-10-06T12:00:00', grossPayMeaning: 'carrierRevenue', grossPay: 2000, totalMiles: 1200, payableMiles: 1000, compensationSnapshot: profile, expenses: [] }];
        data.state.flexibleExpenses = [{ id: 'old', type: 'parking', amount: 25, description: 'Prior parking', date: '2026-09-30T12:00:00', calendarDate: '2026-09-30' }];
        localStorage.setItem('rigledger-expense-store', JSON.stringify(data));
    });
    await page.reload();
    const summary = page.getByLabel('Gross summary');
    await expect(summary.getByText('$600.00', { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: `test-results/${test.info().project.name}-compensation.png` });
    await page.getByText('Selected Trips', { exact: true }).click();
    await page.getByText('Payable miles test', { exact: true }).click();
    await expect(page.getByText(/Selected trips only; standalone expenses excluded/)).toBeVisible();
    await page.getByLabel('Gross summary').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/${test.info().project.name}-selected-trips.png` });
    await page.getByText('Weekly Overview', { exact: true }).click();
    await page.getByRole('button', { name: 'Week 1 · Sep 28 – Oct 4, 2026', exact: true }).click();
    await page.getByLabel('Edit Prior parking', { exact: true }).click();
    await page.getByLabel('Expense amount', { exact: true }).fill('30');
    await page.getByRole('button', { name: 'Choose expense date', exact: true }).click();
    await page.getByRole('button', { name: '2026-09-29', exact: true }).click();
    await expect(page.getByLabel('Expense date', { exact: true })).toHaveValue('2026-09-29');
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect(page).not.toHaveURL(/add-(expense|trip)/);
    await expect(page.getByText('Prior parking', { exact: true })).toBeVisible();
    await page.screenshot({ path: `test-results/${test.info().project.name}-historical-expenses.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('Lease setup retains pay rates and weekly lease through trip and dashboard', async ({ page }) => {
    await page.getByText('Driver Setup', { exact: true }).click();
    await page.getByText('Lease driver', { exact: true }).click();
    await page.getByPlaceholder('e.g. Swift Transportation').fill('Lease test fleet');
    await page.getByLabel('Per Mile Amount', { exact: true }).fill('0.60');
    await page.getByLabel('Fixed Payment per Week', { exact: true }).fill('650');
    await page.getByLabel('Fixed rates effective date', { exact: true }).fill('2026-10-05');
    await page.getByText('Save Driver Setup', { exact: true }).click();
    await expect(page).not.toHaveURL(/driver-setup/);
    expect((await state(page)).profile).toMatchObject({ driverType: 'Lease driver', perMileAmount: .6 });
    await page.getByText('History', { exact: true }).click();
    await page.getByLabel('New trip', { exact: true }).click();
    await page.getByPlaceholder("City where you're picking up").fill('Chicago');
    await page.getByLabel('Gross pay', { exact: true }).fill('2000');
    await page.getByLabel('Payable miles', { exact: true }).fill('1000');
    await page.getByLabel('Total miles', { exact: true }).fill('1000');
    await page.getByRole('button', { name: 'Create Trip', exact: true }).click();
    await expect(page).not.toHaveURL(/add-trip/);
    await page.getByText('Dashboard', { exact: true }).click();
    await expect(page.getByLabel('Gross summary').getByText('-$50.00', { exact: true }).first()).toBeVisible();
    const saved = await state(page);
    expect(saved.fixedExpenses.rateHistory[0].rates.truckLease.fixedPaymentPerWeek).toBe(650);
    expect(saved.trips[0].compensationSnapshot.perMileAmount).toBe(.6);
});
