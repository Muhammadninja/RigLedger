import { cleanupReceipts } from './receiptCleanup.mjs';
/** Server only. Never import from the Expo application. */
export function createAccountHandler({ url, publicKey, serviceKey, fetchImpl = fetch }) {
    return async request => {
        const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
        const reply = (status, message) => new Response(JSON.stringify(message), { status, headers });
        if (!url || !publicKey || !serviceKey) return reply(503, { error: 'Account operations unavailable.' });
        if (request.method !== 'POST') return reply(405, { error: 'POST required.' });
        const token = request.headers.get('authorization');
        if (!token?.startsWith('Bearer ')) return reply(401, { error: 'Sign in required.' });
        const userResponse = await fetchImpl(`${url}/auth/v1/user`, { headers: { apikey: publicKey, Authorization: token } });
        if (!userResponse.ok) return reply(401, { error: 'Session expired. Sign in again.' });
        const user = await userResponse.json();
        if (!user.id) return reply(401, { error: 'Invalid session.' });
        const body = await request.json().catch(() => null);
        const adminHeaders = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
        if (body?.action === 'cleanupReceipts') {
            const removed = await cleanupReceipts({ url, userId: user.id, adminHeaders, userHeaders: { apikey: publicKey, Authorization: token }, fetchImpl });
            return reply(200, { removed });
        }
        if (body?.confirmation !== 'DELETE MY ACCOUNT') return reply(400, { error: 'Explicit confirmation required.' });
        // Delete in pages from the head: retry resumes safely after interruption.
        // Includes orphaned uploads, not only files with metadata.
        for (;;) {
            const list = await fetchImpl(`${url}/storage/v1/object/list/receipts`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ prefix: user.id, limit: 100, offset: 0 }) });
            if (!list.ok) return reply(502, { error: 'File cleanup incomplete. Retry deletion.' });
            const objects = await list.json();
            if (!Array.isArray(objects)) return reply(502, { error: 'File cleanup incomplete.' });
            if (!objects.length) break;
            const paths = objects.map(row => `${user.id}/${row.name}`);
            if (objects.some(row => !row.id || row.name.includes('/'))) return reply(409, { error: 'Storage requires operator review.' });
            const removal = await fetchImpl(`${url}/storage/v1/object/receipts`, { method: 'DELETE', headers: adminHeaders, body: JSON.stringify({ prefixes: paths }) });
            if (!removal.ok) return reply(502, { error: 'File cleanup incomplete. Retry deletion.' });
        }
        const result = await fetchImpl(`${url}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE', headers: adminHeaders });
        return result.ok ? reply(200, { deleted: true }) : reply(502, { error: 'Account deletion incomplete. Retry.' });
    };
}
