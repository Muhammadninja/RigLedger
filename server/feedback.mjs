import { createHash } from 'node:crypto';

const failure = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
const success = data => Response.json(data, { headers: { 'Cache-Control': 'no-store' } });

// Write-only public test feedback. No private issue reading or client secrets.
export function createHandler(env = process.env, githubFetch = fetch, now = Date.now) {
    const pending = new Map();
    const limits = new Map();
    const repository = env.FEEDBACK_GITHUB_REPOSITORY || 'Muhammadninja/RigLedger-private';
    const configured = () => Boolean(env.FEEDBACK_GITHUB_TOKEN && /^[\w.-]+\/[\w.-]+$/.test(repository));
    async function github(path, method = 'GET', body) {
        const response = await githubFetch(`https://api.github.com/repos/${repository}${path}`, {
            method, headers: { Authorization: `Bearer ${env.FEEDBACK_GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
            body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error('Inbox unavailable');
        return response.json();
    }
    return async function handler(request) {
        if (!['GET', 'POST'].includes(request.method)) return failure(405, 'Method not allowed.');
        // GET is health only. Previous conversation URLs never expose private data.
        if (request.method === 'GET') {
            if (new URL(request.url).search) return failure(404, 'Not found.');
            return success({ enabled: configured() });
        }
        if (!configured()) return failure(503, "Sending is temporarily unavailable. Your message hasn't been sent.");
        if (request.headers.get('origin') !== (env.FEEDBACK_ORIGIN || 'https://rigledger-test.vercel.app')) return failure(403, 'Please send feedback from the test website.');
        if (!request.headers.get('content-type')?.startsWith('application/json')) return failure(415, 'Use JSON.');
        try {
            const raw = await request.text();
            if (Buffer.byteLength(raw) > 12000) return failure(413, 'Message is too long.');
            let body; try { body = JSON.parse(raw); } catch { return failure(400, 'Invalid request.'); }
            if (!body || typeof body.message !== 'string' || !body.message.trim() || body.message.trim().length > 4000) return failure(400, 'Write a message of 1–4000 characters.');
            if (!/^[a-zA-Z0-9-]{16,80}$/.test(body.requestId || '') || body.ticket !== undefined) return failure(400, 'Invalid request.');
            const message = body.message.trim();
            const marker = `<!-- rigledger-feedback:${createHash('sha256').update(body.requestId + '\0' + message).digest('hex')} -->`;
            if (!pending.has(marker)) {
                const timestamp = now();
                for (const [key, value] of limits) if (timestamp - value.start >= 60000) limits.delete(key);
                const client = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
                const limit = limits.get(client) || { start: timestamp, count: 0 };
                if (limit.count >= 5 || limits.size >= 1000) return failure(429, 'Please wait a minute before sending another message.');
                limit.count++; limits.set(client, limit);
                const operation = (async () => {
                    const repo = await github('');
                    if (repo.private !== true) throw new Error('Inbox must be private');
                    const recent = await github('/issues?state=all&per_page=100&sort=created&direction=desc');
                    if (!recent.some(item => !item.pull_request && item.body?.startsWith(marker))) {
                        const summary = message.replace(/\s+/g, ' ').slice(0, 100);
                        await github('/issues', 'POST', { title: `[Feedback] ${summary}`, body: `${marker}\n\n${message}` });
                    }
                    return { sent: true };
                })();
                pending.set(marker, operation);
                operation.finally(() => pending.delete(marker)).catch(() => {});
            }
            return success(await pending.get(marker));
        } catch { return failure(502, "Couldn't send your message. Please try again."); }
    };
}
