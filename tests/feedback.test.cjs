const { test } = require('node:test');
const assert = require('node:assert/strict');
async function fixture(privateRepo = true) {
    const { createHandler } = await import('../server/feedback.mjs');
    const issues = []; let calls = 0; let timestamp = 1000;
    const env = { FEEDBACK_GITHUB_TOKEN: 'fixture-token', FEEDBACK_GITHUB_REPOSITORY: 'test/private' };
    const handler = createHandler(env, async (url, options) => {
        calls++;
        const path = new URL(url).pathname.replace('/repos/test/private', '');
        const body = options.body ? JSON.parse(options.body) : null;
        if (!path) return Response.json({ private: privateRepo });
        if (options.method === 'POST') { const issue = { number: issues.length + 1, ...body }; issues.push(issue); return Response.json(issue); }
        return Response.json(issues);
    }, () => timestamp);
    const request = (body, headers = {}, method = 'POST', suffix = '') => handler(new Request(`https://rigledger-test.vercel.app/api/feedback${suffix}`, { method, headers: { 'Content-Type': 'application/json', Origin: 'https://rigledger-test.vercel.app', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }));
    const report = { message: 'Test reproduction steps', requestId: 'fixture-request-0001' };
    return { request, report, issues, calls: () => calls, advance: () => { timestamp += 60001; } };
}
test('feedback needs no tester code and never exposes private conversations', async () => {
    const f = await fixture();
    assert.deepEqual(await (await f.request(f.report)).json(), { sent: true });
    assert.equal(f.issues.length, 1);
    assert.match(f.issues[0].title, /^\[Feedback\]/);
    assert.equal((await f.request(undefined, {}, 'GET', '?ticket=1')).status, 404);
    assert.equal((await f.request({ ...f.report, ticket: 1 })).status, 400);
    assert.deepEqual(await (await f.request(undefined, {}, 'GET')).json(), { enabled: true });
});
test('feedback fails honestly when unconfigured without contacting GitHub', async () => {
    const { createHandler } = await import('../server/feedback.mjs');
    const handler = createHandler({}, () => { throw new Error('Must not contact GitHub'); });
    assert.deepEqual(await (await handler(new Request('https://example.test/api/feedback'))).json(), { enabled: false });
    assert.equal((await handler(new Request('https://example.test/api/feedback', { method: 'POST' }))).status, 503);
});
test('feedback rejects empty, excessive, malformed and cross-origin input', async () => {
    const f = await fixture();
    assert.equal((await f.request({ ...f.report, message: ' ' })).status, 400);
    assert.equal((await f.request({ ...f.report, message: 'x'.repeat(4001) })).status, 400);
    assert.equal((await f.request({ ...f.report, requestId: 'bad' })).status, 400);
    assert.equal((await f.request({ ...f.report, message: 'x'.repeat(12001) })).status, 413);
    assert.equal((await f.request(f.report, { Origin: 'https://evil.test' })).status, 403);
    assert.equal((await f.request(f.report, { Origin: '' })).status, 403);
    assert.equal(f.calls(), 0);
});
test('feedback requires a private inbox and hides upstream errors', async () => {
    const f = await fixture(false);
    const response = await f.request(f.report);
    assert.equal(response.status, 502); assert.equal(f.issues.length, 0);
    assert.doesNotMatch(JSON.stringify(await response.json()), /fixture-token|privateRepo/);
});
test('concurrent submissions and retries create one issue; rate limit resets', async () => {
    const f = await fixture();
    const responses = await Promise.all([f.request(f.report), f.request(f.report)]);
    for (const response of responses) assert.deepEqual(await response.json(), { sent: true });
    await f.request(f.report);
    assert.equal(f.issues.length, 1);
    for (let i = 2; i <= 4; i++) assert.equal((await f.request({ ...f.report, requestId: `fixture-request-000${i}` })).status, 200);
    assert.equal((await f.request({ ...f.report, requestId: 'fixture-request-0005' })).status, 429);
    f.advance();
    assert.equal((await f.request({ ...f.report, requestId: 'fixture-request-0005' })).status, 200);
});
