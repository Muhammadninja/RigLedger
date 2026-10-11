const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.cjs');

test('auth network errors clear loading and repeated requests are rejected', async () => {
    let resolveRequest; let requests = 0;
    globalThis.__auth = {
        getSession: async () => { throw new Error('offline'); },
        onAuthStateChange: () => {},
        signInWithPassword: () => { requests++; return new Promise(resolve => { resolveRequest = resolve; }); },
        signUp: async () => { throw new Error('offline'); },
        resetPasswordForEmail: async () => { throw new Error('offline'); },
        signOut: async () => ({ error: new Error('failed') }),
    };
    const { useAuthStore } = await load('src/store/authStore.ts');
    const store = useAuthStore.getState();
    await store.initialize();
    assert.equal(useAuthStore.getState().initialized, true);
    assert.equal(useAuthStore.getState().user, null);
    const request = store.signIn('test@example.invalid', 'test-only');
    assert.match(await store.signIn('test@example.invalid', 'test-only'), /Please wait/);
    assert.equal(requests, 1);
    resolveRequest({ error: { message: 'Invalid credentials' } });
    assert.equal(await request, 'Invalid credentials');
    assert.equal(useAuthStore.getState().loading, false);
    assert.match(await store.signUp('test@example.invalid', 'test-only'), /Network unavailable/);
    assert.equal(useAuthStore.getState().loading, false);
    assert.match(await store.resetPassword('test@example.invalid'), /Network unavailable/);
    assert.equal(useAuthStore.getState().loading, false);
    await assert.rejects(store.signOut(), /failed/);
});
