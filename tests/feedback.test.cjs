const { test } = require('node:test');
const assert = require('node:assert/strict');
async function fixture(privateRepo = true) {
    const { createHandler } = await import('../server/feedback.mjs');
    const issues = [], comments = []; let calls = 0;
    const env = { FEEDBACK_GITHUB_TOKEN: 'fixture-token', FEEDBACK_GITHUB_REPOSITORY: 'test/private', FEEDBACK_TESTER_CODE: 'fixture-access-code', FEEDBACK_SIGNING_SECRET: 'fixture-signing-value'.repeat(3) };
    const handler = createHandler(env, async (url, options) => {
        calls++;
        const path = new URL(url).pathname.replace('/repos/test/private', '');
        const body = options.body ? JSON.parse(options.body) : null;
        if (!path) return Response.json({ private: privateRepo });
        if (path.endsWith('/comments')) {
            if (options.method === 'POST') comments.push({ id: comments.length + 1, body: body.body, created_at: '2026-10-12T12:00:00Z' });
            return Response.json(options.method === 'POST' ? comments.at(-1) : comments);
        }
        if (/\/issues\/\d+$/.test(path)) return Response.json(issues.find(issue => issue.number === Number(path.split('/').at(-1))));
        if (options.method === 'POST') { const issue = { number: issues.length + 1, ...body, created_at: '2026-10-12T12:00:00Z', state: 'open' }; issues.push(issue); return Response.json(issue); }
        return Response.json(issues);
    });
    const request = (body, headers = {}, method = 'POST', suffix = '') => handler(new Request(`https://rigledger-test.vercel.app/api/feedback${suffix}`, { method, headers: { 'Content-Type': 'application/json', 'X-Tester-Code': env.FEEDBACK_TESTER_CODE, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }));
    const report = { kind: 'bug', title: 'Test problem', message: 'Test reproduction steps', requestId: 'fixture-request-0001' };
    return { request, report, issues, comments, calls: () => calls, handler };
}
test('feedback fails closed when unconfigured and denies unauthenticated requests before contacting GitHub', async () => {
    const { createHandler } = await import('../server/feedback.mjs');
    const handler = createHandler({}, () => { throw new Error('Must not contact GitHub'); });
    assert.deepEqual(await (await handler(new Request('https://example.test/api/feedback'))).json(), { enabled: false });
    assert.equal((await handler(new Request('https://example.test/api/feedback', { method: 'POST' }))).status, 503);
    const f = await fixture();
    assert.equal((await f.request(f.report, { 'X-Tester-Code': 'wrong' })).status, 401);
    assert.equal((await f.request(undefined, {}, 'GET', '?ticket=1')).status, 403);
    assert.equal(f.calls(), 0);
});
test('feedback rejects malformed, empty, excessive and cross-origin input', async () => {
    const f = await fixture();
    assert.equal((await f.request({ ...f.report, message: ' ' })).status, 400);
    assert.equal((await f.request({ ...f.report, message: 'x'.repeat(4001) })).status, 400);
    assert.equal((await f.request({ ...f.report, title: 'x'.repeat(121) })).status, 400);
    assert.equal((await f.request({ ...f.report, message: 'x'.repeat(12001) })).status, 413);
    assert.equal((await f.request(f.report, { Origin: 'https://evil.test' })).status, 403);
    assert.equal(f.issues.length, 0);
});
test('feedback requires a private inbox and does not leak upstream errors', async () => {
    const f = await fixture(false);
    const response = await f.request(f.report);
    assert.equal(response.status, 502); assert.equal(f.issues.length, 0);
    assert.doesNotMatch(JSON.stringify(await response.json()), /fixture-token|privateRepo/);
});
test('feedback persists a receipt, avoids duplicate reports, isolates two conversations and shows replies', async () => {
    const f = await fixture();
    const first = await (await f.request(f.report)).json();
    const retry = await (await f.request(f.report)).json();
    assert.equal(first.id, retry.id); assert.equal(f.issues.length, 1);
    const second = await (await f.request({ ...f.report, requestId: 'fixture-request-0002' })).json();
    assert.equal((await f.request(undefined, { Authorization: `Bearer ${first.token}` }, 'GET', `?ticket=${second.id}`)).status, 403);
    assert.equal((await f.request({ ticket: second.id, message: 'spoof', requestId: 'fixture-reply-0001' }, { Authorization: `Bearer ${first.token}` })).status, 403);
    const reply = { ticket: first.id, message: 'Extra steps', requestId: 'fixture-reply-0001' };
    await f.request(reply, { Authorization: `Bearer ${first.token}` });
    await f.request(reply, { Authorization: `Bearer ${first.token}` });
    assert.equal(f.comments.length, 1);
    f.comments.push({ id: 2, body: 'Team response', created_at: '2026-10-12T13:00:00Z' });
    const thread = await (await f.request(undefined, { Authorization: `Bearer ${first.token}` }, 'GET', `?ticket=${first.id}`)).json();
    assert.equal(thread.messages[0].text, f.report.message);
    assert.equal(thread.messages[1].text, 'Extra steps');
    assert.equal(thread.messages[2].author, 'Team');
});
