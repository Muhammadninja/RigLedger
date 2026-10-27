// Real HTTP integration suite; localhost only, never reads .env or app config.
const { createClient } = require('@supabase/supabase-js');
const assert = require('node:assert/strict');
async function main() {
    const url = process.env.RIGLEDGER_TEST_URL;
    const key = process.env.RIGLEDGER_TEST_ANON_KEY;
    if (!url || !key) throw new Error('BLOCKED: set RIGLEDGER_TEST_URL and RIGLEDGER_TEST_ANON_KEY for disposable local Supabase. No requests sent.');
    if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) throw new Error('Refusing non-local project. No requests sent.');
    const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const a = client(), b = client(), anon = client();
    const password = `Disposable-${Date.now()}-only!`;
    const prefix = `rl-${Date.now()}`;
    const users = [];
    try {
        for (const [index, c] of [a, b].entries()) {
            const email = `${prefix}-${index}@example.test`;
            const signup = await c.auth.signUp({ email, password });
            assert.ifError(signup.error); assert.ok(signup.data.session, 'Local test Auth must disable email confirmation; otherwise verify links via local mail inbox first.');
            users.push(signup.data.user);
            assert.ifError((await c.auth.signInWithPassword({ email, password })).error);
        }
        // Real ownership attempts on every non-file ledger table.
        const records = [
            ['profiles', { id: users[0].id, driver_type: 'Company driver', company_name: '', work_period_start: 'M', compensation_type: 'perMile', per_mile_amount: .6 }],
            ['fixed_expenses', { id: users[0].id, data: {} }],
            ['driver_details', { id: users[0].id, data: {} }],
            ['trips', { id: `${prefix}-trip`, user_id: users[0].id, name: 'HTTP test', date: '2026-10-26', expenses: [], financial_data: { grossPayMeaning: 'unknown' } }],
        ];
        for (const [table, record] of records) {
            assert.ifError((await a.from(table).insert(record)).error);
            assert.equal((await a.from(table).select('*').eq('id', record.id)).data.length, 1);
            for (const outsider of [b, anon]) {
                const read = await outsider.from(table).select('*').eq('id', record.id);
                assert.equal(read.data?.length ?? 0, 0);
                assert.ok((await outsider.from(table).insert({ ...record, ...(table === 'trips' ? { id: `${prefix}-${Math.random()}` } : {}) })).error);
                const patch = table === 'profiles' ? { company_name: 'forged' } : table === 'trips' ? { name: 'forged' } : { data: { forged: true } };
                const update = await outsider.from(table).update(patch).eq('id', record.id).select(); assert.equal(update.data?.length ?? 0, 0);
                const removal = await outsider.from(table).delete().eq('id', record.id).select(); assert.equal(removal.data?.length ?? 0, 0);
            }
        }
        const payload = { id: `${prefix}-expense`, user_id: users[0].id, date: '2026-10-26', amount: 10, type: 'parking', details: {} };
        assert.ifError((await a.from('standalone_expenses').insert(payload)).error);
        const own = await a.from('standalone_expenses').select('*').eq('id', payload.id); assert.ifError(own.error); assert.equal(own.data.length, 1);
        for (const outsider of [b, anon]) {
            const read = await outsider.from('standalone_expenses').select('*').eq('id', payload.id); assert.equal(read.data?.length ?? 0, 0);
            assert.ok((await outsider.from('standalone_expenses').insert({ ...payload, id: `${prefix}-${Math.random()}` })).error);
            const update = await outsider.from('standalone_expenses').update({ amount: 999 }).eq('id', payload.id).select(); assert.equal(update.data?.length ?? 0, 0);
            const remove = await outsider.from('standalone_expenses').delete().eq('id', payload.id).select(); assert.equal(remove.data?.length ?? 0, 0);
        }
        assert.equal((await a.from('standalone_expenses').select('amount').eq('id', payload.id).single()).data.amount, 10);
        assert.ok((await a.from('entitlements').insert({ user_id: users[0].id, status: 'active', valid_until: '2099-01-01', provider: 'forged' })).error);
        const path = `${users[0].id}/${prefix}.png`;
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1cAAAAASUVORK5CYII=', 'base64');
        assert.ifError((await a.storage.from('receipts').upload(path, png, { contentType: 'image/png' })).error);
        assert.ok((await a.storage.from('receipts').upload(path, png, { contentType: 'image/png' })).error, 'Duplicate immutable upload must fail');
        assert.ifError((await a.storage.from('receipts').createSignedUrl(path, 60)).error);
        assert.ok((await b.storage.from('receipts').createSignedUrl(path, 60)).error);
        assert.ok((await anon.storage.from('receipts').download(path)).error);
        assert.ok((await b.storage.from('receipts').upload(`${users[0].id}/forged.png`, png, { contentType: 'image/png' })).error);
        await b.storage.from('receipts').remove([path]);
        assert.ifError((await a.storage.from('receipts').download(path)).error);
        assert.ifError((await a.storage.from('receipts').remove([path])).error);
        const version = own.data[0].revision;
        const write = await a.from('standalone_expenses').update({ amount: 11, mutation_id: prefix }).eq('id', payload.id).eq('revision', version).select(); assert.equal(write.data.length, 1);
        const stale = await a.from('standalone_expenses').update({ amount: 12 }).eq('id', payload.id).eq('revision', version).select(); assert.equal(stale.data.length, 0);
        assert.ifError((await a.auth.refreshSession()).error);
        assert.ifError((await a.auth.resetPasswordForEmail(users[0].email)).error);
        assert.ifError((await a.from('standalone_expenses').update({ deleted_at: new Date().toISOString() }).eq('id', payload.id)).error);
        assert.ifError((await a.auth.signOut()).error);
        assert.equal((await a.from('standalone_expenses').select('*')).data?.length ?? 0, 0);
        console.log('PASS real local HTTP: signup/login/logout/refresh/reset request; owner CRUD; foreign/anonymous denial; private Storage; duplicates; optimistic conflict; client entitlement denial.');
        console.log('NOT COVERED: emailed recovery completion, native devices, interrupted transfers, account endpoint deletion. Disposable Auth users remain for manual lifecycle tests.');
    } finally { await Promise.all([a.auth.signOut(), b.auth.signOut()]); }
}
main().catch(() => { console.error('BLOCKED/FAILED: local backend suite did not complete. Check local Supabase, migrations and dedicated test configuration. No credentials logged.'); process.exitCode = 1; });
