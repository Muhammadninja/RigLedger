import { createHmac, timingSafeEqual } from 'node:crypto';

const failure = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
const success = data => Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;

// No Supabase access, no model calls, no credential/request logging.
export function createHandler(env = process.env, githubFetch = fetch) {
    const pending = new Map();
    const configured = () => Boolean(env.FEEDBACK_GITHUB_TOKEN && /^[\w.-]+\/[\w.-]+$/.test(env.FEEDBACK_GITHUB_REPOSITORY || '') && env.FEEDBACK_TESTER_CODE?.length >= 12 && env.FEEDBACK_SIGNING_SECRET?.length >= 32);
    const sign = value => createHmac('sha256', env.FEEDBACK_SIGNING_SECRET).update(value).digest('hex');
    const token = id => sign(`ticket:${id}`);
    async function github(path, method = 'GET', body) {
        const response = await githubFetch(`https://api.github.com/repos/${env.FEEDBACK_GITHUB_REPOSITORY}${path}`, {
            method, headers: { Authorization: `Bearer ${env.FEEDBACK_GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
            body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error('Inbox unavailable');
        return response.json();
    }
    async function privateInbox() {
        const repo = await github('');
        if (repo.private !== true) throw new Error('Inbox must be private');
    }
    async function ticket(id, authorization) {
        if (!Number.isSafeInteger(id) || id < 1 || !same(authorization, `Bearer ${token(id)}`)) return null;
        const issue = await github(`/issues/${id}`);
        if (issue.pull_request || !issue.body?.startsWith('<!-- rigledger-feedback:')) return null;
        return issue;
    }
    return async function handler(request) {
        if (!['GET', 'POST'].includes(request.method)) return failure(405, 'Method not allowed.');
        const url = new URL(request.url);
        if (request.method === 'GET' && !url.searchParams.has('ticket')) return success({ enabled: configured() });
        if (!configured()) return failure(503, 'Feedback inbox is not configured yet. Your message has not been sent.');
        const origin = request.headers.get('origin');
        if (origin && origin !== (env.FEEDBACK_ORIGIN || 'https://rigledger-test.vercel.app')) return failure(403, 'This website is not allowed.');
        try {
            if (request.method === 'GET') {
                const id = Number(url.searchParams.get('ticket'));
                if (!Number.isSafeInteger(id) || id < 1 || !same(request.headers.get('authorization'), `Bearer ${token(id)}`)) return failure(403, 'You do not have access to this conversation.');
                await privateInbox();
                const issue = await ticket(id, request.headers.get('authorization'));
                if (!issue) return failure(403, 'You do not have access to this conversation.');
                const comments = await github(`/issues/${id}/comments?per_page=100`);
                return success({ id, title: issue.title, status: issue.state, messages: [
                    { id: 0, author: 'You', text: issue.body.split('\n').slice(2).join('\n'), date: issue.created_at },
                    ...comments.map(comment => ({ id: comment.id, author: comment.body?.startsWith('Tester follow-up:\n') ? 'You' : 'Team', text: comment.body?.replace(/^Tester follow-up:\n/, '').replace(/\n\n<!-- rigledger-reply:[a-f0-9]+ -->$/, '') || '', date: comment.created_at })),
                ], moreMessages: comments.length === 100 });
            }
            if (!request.headers.get('content-type')?.startsWith('application/json')) return failure(415, 'Use JSON.');
            const raw = await request.text();
            if (Buffer.byteLength(raw) > 12000) return failure(413, 'Message is too long.');
            let body; try { body = JSON.parse(raw); } catch { return failure(400, 'Invalid request.'); }
            if (!body || !text(body.message, 4000)) return failure(400, 'Write a message of 1–4000 characters.');
            if (body.ticket !== undefined) {
                if (!Number.isSafeInteger(body.ticket) || body.ticket < 1 || !same(request.headers.get('authorization'), `Bearer ${token(body.ticket)}`)) return failure(403, 'You do not have access to this conversation.');
                if (!/^[a-zA-Z0-9-]{16,80}$/.test(body.requestId || '')) return failure(400, 'Invalid request ID.');
                await privateInbox();
                const issue = await ticket(body.ticket, request.headers.get('authorization'));
                if (!issue) return failure(403, 'You do not have access to this conversation.');
                const marker = `<!-- rigledger-reply:${sign(body.requestId)} -->`;
                const comments = await github(`/issues/${body.ticket}/comments?per_page=100`);
                if (!comments.some(comment => comment.body?.includes(marker))) await github(`/issues/${body.ticket}/comments`, 'POST', { body: `Tester follow-up:\n${body.message.trim()}\n\n${marker}` });
                return success({ sent: true });
            }
            if (!same(request.headers.get('x-tester-code'), env.FEEDBACK_TESTER_CODE)) return failure(401, 'Enter the tester access code provided by the owner.');
            if (!text(body.title, 120) || !['bug', 'feature'].includes(body.kind) || !/^[a-zA-Z0-9-]{16,80}$/.test(body.requestId || '')) return failure(400, 'Add a title and select a feedback type.');
            await privateInbox();
            const marker = `<!-- rigledger-feedback:${sign(body.requestId)} -->`;
            // A retry reuses the same ID. GitHub is the durable queue; never use function disk.
            if (!pending.has(marker)) {
                const operation = (async () => {
                    const recent = await github('/issues?state=all&per_page=100&sort=created&direction=desc');
                    let issue = recent.find(item => !item.pull_request && item.body?.startsWith(marker));
                    if (!issue) issue = await github('/issues', 'POST', { title: `[Feedback: ${body.kind}] ${body.title.trim()}`, body: `${marker}\n\n${body.message.trim()}` });
                    return { id: issue.number, token: token(issue.number), title: issue.title };
                })();
                pending.set(marker, operation);
                operation.finally(() => pending.delete(marker)).catch(() => {});
            }
            return success(await pending.get(marker));
        } catch {
            return failure(502, 'Unable to reach the feedback inbox. Please retry; your text is still here.');
        }
    };
}
