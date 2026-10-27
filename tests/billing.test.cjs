const { test } = require('node:test');
const assert = require('node:assert/strict');
test('unconfigured or unverified payment never grants access; only test events reach writer', async () => {
    const { createBillingHandler } = await import('../server/billing.mjs');
    const request = () => new Request('https://local/api/billing', { method: 'POST', body: 'untrusted bytes' });
    assert.equal((await createBillingHandler({})(request())).status, 503);
    let writes = 0;
    const invalid = createBillingHandler({ verifySandboxEvent: async () => { throw new Error('Signature invalid'); }, applyEvent: async () => writes++ });
    assert.equal((await invalid(request())).status, 401); assert.equal(writes, 0);
    const event = { mode: 'live', id: 'one', provider: 'test-adapter', userId: 'one', status: 'active', validUntil: '2026-11-01', occurredAt: '2026-10-01' };
    const handler = createBillingHandler({ verifySandboxEvent: async () => event, applyEvent: async () => writes++ });
    assert.equal((await handler(request())).status, 400); assert.equal(writes, 0);
    event.mode = 'test'; assert.equal((await handler(request())).status, 204); assert.equal(writes, 1);
});
