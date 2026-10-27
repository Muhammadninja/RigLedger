const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.cjs');
test('receipt validation rejects invalid MIME, empty files and files over 10 MiB', async () => {
    const { validateReceipt } = await load('src/services/receipts.ts');
    for (const [type, size] of [['text/html', 10], ['image/jpeg', 0], ['image/png', 10485761]]) assert.throws(() => validateReceipt(type, size));
    assert.doesNotThrow(() => validateReceipt('image/jpeg', 10485760));
});
test('receipt retry preserves immutable path and recovers a lost metadata response', async () => {
    const uploads = []; const priorFetch = globalThis.fetch;
    globalThis.__auth = { getUser: async () => ({ data: { user: { id: 'owner' } }, error: null }) };
    globalThis.__client = {
        storage: { from: () => ({ upload: async path => { uploads.push(path); return { error: { statusCode: '409', message: 'already exists' } }; } }) },
        from: () => ({ insert: async () => ({ error: { code: '23505' } }), select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: { object_path: 'owner/expense-same' } }) }),
    };
    globalThis.fetch = async () => ({ arrayBuffer: async () => new Uint8Array([1, 2]).buffer });
    try {
        const { uploadReceipt } = await load('src/services/receipts.ts');
        const result = await uploadReceipt('test://receipt', 'image/png', 'expense', undefined, 'same');
        assert.equal(result.path, 'owner/expense-same'); assert.deepEqual(uploads, ['owner/expense-same']);
    } finally { globalThis.fetch = priorFetch; }
});
