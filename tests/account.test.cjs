const { test } = require('node:test');
const assert = require('node:assert/strict');
test('account deletion authenticates token, ignores supplied owner, cleans files before Auth', async () => {
    const { createAccountHandler } = await import('../server/account.mjs');
    const calls = []; let listed = false;
    const handler = createAccountHandler({ url: 'http://localhost', publicKey: 'public-test', serviceKey: 'private-test', fetchImpl: async (url, init) => {
        calls.push({ url, init });
        if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'owner' });
        if (url.includes('/object/list/')) { const rows = listed ? [] : [{ id: 'one', name: 'receipt' }]; listed = true; return Response.json(rows); }
        return Response.json({});
    } });
    assert.equal((await handler(new Request('http://local', { method: 'POST' }))).status, 401);
    assert.equal(calls.length, 0);
    const response = await handler(new Request('http://local', { method: 'POST', headers: { authorization: 'Bearer user-token' }, body: JSON.stringify({ userId: 'victim', confirmation: 'DELETE MY ACCOUNT' }) }));
    assert.equal(response.status, 200);
    assert.equal(calls.at(-1).url, 'http://localhost/auth/v1/admin/users/owner');
    assert.deepEqual(JSON.parse(calls[2].init.body), { prefixes: ['owner/receipt'] });
    assert.ok(!JSON.stringify(calls).includes('victim'));
});
test('file cleanup failure stops account deletion and permits retry', async () => {
    const { createAccountHandler } = await import('../server/account.mjs');
    let deletes = 0;
    const handler = createAccountHandler({ url: 'http://localhost', publicKey: 'public', serviceKey: 'private', fetchImpl: async url => {
        if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'owner' });
        if (url.includes('/admin/users/')) deletes++;
        return new Response('', { status: 503 });
    } });
    assert.equal((await handler(new Request('http://local', { method: 'POST', headers: { authorization: 'Bearer test' }, body: JSON.stringify({ confirmation: 'DELETE MY ACCOUNT' }) }))).status, 502);
    assert.equal(deletes, 0);
});
