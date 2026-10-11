const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.cjs');
test('storage failure is surfaced and a later successful write clears the error', async () => {
    globalThis.__storage = { set() { throw new Error('quota'); }, get() { throw new Error('unavailable'); } };
    const { localStorage, useStorageHealth } = await load('src/services/localStorage.ts');
    assert.equal(await localStorage.getItem('test'), null); assert.ok(useStorageHealth.getState().error);
    await localStorage.setItem('test', 'data'); assert.match(useStorageHealth.getState().error, /only in memory/);
    globalThis.__storage = new Map(); await localStorage.setItem('test', 'saved');
    assert.equal(useStorageHealth.getState().error, null); assert.equal(await localStorage.getItem('test'), 'saved');
});
