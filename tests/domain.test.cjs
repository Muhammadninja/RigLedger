const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.cjs');
let utils;
before(async () => { utils = await load('src/utils/validation.ts'); });
test('strict USD parsing rejects partial input, infinities, negatives, and excess decimals', () => {
    for (const input of ['', ' ', '12abc', 'Infinity', '-1', '1e4', '1,2', '0.001', '1000000001']) assert.ok(Number.isNaN(utils.parseNumber(input)), input);
    assert.equal(utils.parseNumber('1,234.56'), 1234.56);
    assert.equal(utils.parseNumber('0'), 0);
    assert.equal(utils.parseNumber('3.999', 3), 3.999);
});
test('money uses cents and rounds fuel totals once', () => {
    assert.equal(utils.sumMoney([0.1, 0.2]), 0.3);
    assert.equal(utils.money(1.005), 1.01);
    assert.equal(utils.money(3.999 * 12.345), 49.37);
});
test('calendar dates reject impossible and malformed values', () => {
    for (const value of ['2026-02-30', '2026-13-01', '2026-2-1', '', 'garbage', '2025-02-29']) assert.equal(utils.parseDate(value), null);
    assert.equal(utils.localDate(utils.parseDate('2024-02-29')), '2024-02-29');
    assert.equal(utils.calendarDays(new Date(2026, 2, 7), new Date(2026, 2, 9)), 3);
});
test('client accepts only public Supabase keys', async () => {
    const { isPublicSupabaseKey } = await load('src/utils/publicConfig.ts');
    const jwt = role => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ role })).toString('base64url'), 'signature'].join('.');
    assert.equal(isPublicSupabaseKey(jwt('anon')), true);
    assert.equal(isPublicSupabaseKey(jwt('service_role')), false);
    assert.equal(isPublicSupabaseKey(['sb', 'secret', 'fake', 'test', 'key'].join('_')), false);
    assert.equal(isPublicSupabaseKey('not-a-key'), false);
});
test('new record calendar date survives timezone changes independently of assigned week', async () => {
    const { actualDate, ledgerDate } = await load('src/utils/ledgerPeriod.ts');
    const prior = process.env.TZ;
    try {
        const row = { date: '2026-10-06T04:00:00Z', calendarDate: '2026-10-06', workWeekStart: '2026-09-28' };
        for (const zone of ['America/New_York', 'America/Los_Angeles', 'Pacific/Auckland']) {
            process.env.TZ = zone;
            assert.equal(utils.localDate(actualDate(row)), '2026-10-06');
            assert.equal(utils.localDate(new Date(ledgerDate(row))), '2026-09-28');
        }
    } finally { if (prior == null) delete process.env.TZ; else process.env.TZ = prior; }
});
