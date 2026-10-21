const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.cjs');
test('report escapes user text, itemizes expenses, and prints on the web', async () => {
    globalThis.__storage = new Map();
    const { buildHTML, generateAndShareStatement } = await load('src/utils/generateStatement.ts');
    const trips = [{ id: 'test', name: '<script>alert(1)</script>', loadNumber: '<img>', date: '2026-10-11T12:00:00Z', totalMiles: 10, grossPay: 100.3, expenses: [{ id: 'e', date: '2026-10-11T12:00:00Z', type: 'other', description: '<b>Unsafe</b>', amount: .3 }] }];
    const html = buildHTML(trips, null, '<iframe>');
    assert.ok(!html.includes('<script>')); assert.ok(!html.includes('<img>'));
    assert.match(html, /&lt;script&gt;/); assert.match(html, /&lt;b&gt;Unsafe/); assert.match(html, /Itemized Trip Expenses/); assert.match(html, /\$100\.00/);
    globalThis.window = { open: () => ({ document: { open() {}, write(html) { globalThis.__print = { html }; }, close() {} }, focus() {}, print() {} }) };
    await generateAndShareStatement(trips, null, 'Test period'); assert.match(globalThis.__print.html, /Test period/);
});
test('statement includes standalone diesel DEF receipt and fixed costs exactly once', async () => {
    globalThis.__storage = new Map();
    const { buildHTML } = await load('src/utils/generateStatement.ts');
    const trips = [{ id: 'trip', name: 'Test', date: '2026-10-11', totalMiles: 100, grossPay: 1000, expenses: [{ id: 'toll', date: '2026-10-11', type: 'toll', description: 'Toll', amount: 10 }] }];
    const html = buildHTML(trips, null, 'Week 1', { standalone: [{ id: 'fuel', date: '2026-10-11', type: 'fuel', description: '<receipt>', fuelType: 'Diesel', amount: 120, dieselAmount: 100, defAmount: 20 }], fixedItems: { 'Trailer Rent': 70 } });
    assert.match(html, /\$200\.00/); assert.match(html, /\$800\.00/);
    assert.match(html, /Diesel: \$100\.00 · DEF: \$20\.00/);
    assert.match(html, /&lt;receipt&gt;/); assert.ok(!html.includes('excludes fixed and standalone'));
});
