const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.cjs');
let service, respond;
class Query {
    constructor(table) { this.table = table; this.filters = []; this.operation = 'select'; }
    select() { return this; }
    eq(key, value) { this.filters.push([key, 'eq', value]); return this; }
    gt(key, value) { this.filters.push([key, 'gt', value]); return this; }
    is(key, value) { this.filters.push([key, 'is', value]); return this; }
    order() { return this; }
    limit(value) { this.pageSize = value; return this; }
    maybeSingle() { this.single = true; return this; }
    insert(value) { this.operation = 'insert'; this.payload = value; return this; }
    update(value) { this.operation = 'update'; this.payload = value; return this; }
    then(resolve, reject) { return Promise.resolve().then(() => respond(this)).then(resolve, reject); }
}
before(async () => {
    globalThis.__client = { from: table => new Query(table) };
    service = await load('src/services/syncService.ts', { realSync: true });
});
beforeEach(() => { respond = () => ({ data: [], error: null }); });

test('cloud reads paginate beyond 1000 rows, keep versions for deletions, and preserve assigned weeks', async () => {
    const rows = Array.from({ length: 1301 }, (_, index) => ({ id: String(index).padStart(5, '0'), user_id: 'owner', name: 'Trip', date: '2026-10-11', work_week_start: '2026-09-28', expenses: [], revision: 2, deleted_at: index === 1300 ? '2026-10-12' : null }));
    const pages = [];
    respond = query => {
        assert.ok(query.filters.some(([key, op, value]) => (key === 'user_id' || key === 'id') && op === 'eq' && value === 'owner'));
        if (query.table !== 'trips') return { data: [], error: null };
        const cursor = query.filters.find(([, op]) => op === 'gt')?.[2] ?? '';
        pages.push(cursor);
        return { data: rows.filter(row => row.id > cursor).slice(0, query.pageSize), error: null };
    };
    const snapshot = await service.fetchCloudSnapshot('owner');
    assert.equal(snapshot.trips.length, 1300);
    assert.equal(snapshot.trips[0].workWeekStart, '2026-09-28');
    assert.equal(snapshot.versions['trip:01300'], 2);
    assert.equal(pages.length, 4);
});

test('an update includes owner and expected revision, and a lost response can be retried safely', async () => {
    let updates = 0;
    respond = query => {
        if (query.operation === 'update') {
            updates++;
            assert.ok(query.filters.some(([key, , value]) => key === 'revision' && value === 3));
            assert.ok(query.filters.some(([key, , value]) => key === 'user_id' && value === 'owner'));
            assert.equal(query.payload.mutation_id, 'same-operation');
            return { data: [], error: null }; // expected revision already advanced
        }
        return { data: { revision: 4, mutation_id: 'same-operation' }, error: null };
    };
    const result = await service.syncStandaloneUp('owner', { id: 'one', date: '2026-10-11', type: 'fuel', amount: 120, description: 'Receipt' }, { revision: 3, mutationId: 'same-operation' });
    assert.equal(result, 4); assert.equal(updates, 1);
});

test('another device edit raises a conflict instead of unconditional overwrite', async () => {
    respond = query => query.operation === 'update' ? { data: [], error: null } : { data: { revision: 8, mutation_id: 'another-device' }, error: null };
    await assert.rejects(service.syncStandaloneUp('owner', { id: 'one', amount: 100, date: '2026-10-11', type: 'fuel', description: '' }, { revision: 3, mutationId: 'local' }), service.SyncConflictError);
});

test('combined fuel receipt is inserted atomically with its actual date and assigned week', async () => {
    respond = query => {
        assert.equal(query.operation, 'insert');
        assert.equal(query.payload.amount, 120);
        assert.equal(query.payload.date, '2026-10-11');
        assert.equal(query.payload.work_week_start, '2026-09-28');
        assert.equal(query.payload.details.dieselAmount, 100);
        assert.equal(query.payload.details.defAmount, 20);
        return { data: [{ revision: 1 }], error: null };
    };
    await service.syncStandaloneUp('owner', { id: 'one', type: 'fuel', description: 'Receipt', date: '2026-10-11', workWeekStart: '2026-09-28', amount: 120, dieselAmount: 100, defAmount: 20 }, { revision: 0, mutationId: 'new' });
});
