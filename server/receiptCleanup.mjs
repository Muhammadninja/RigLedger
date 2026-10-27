import { URLSearchParams } from 'node:url';
/** Called only with a verified user ID, from the authenticated account endpoint. */
export async function cleanupReceipts({ url, userId, adminHeaders, userHeaders, fetchImpl, now = Date.now() }) {
    const active = new Set();
    for (const table of ['trips', 'standalone_expenses']) {
        let cursor = '';
        for (;;) {
            const query = new URLSearchParams({ select: '*', user_id: `eq.${userId}`, deleted_at: 'is.null', order: 'id.asc', limit: '500' });
            if (cursor) query.set('id', `gt.${cursor}`);
            const response = await fetchImpl(`${url}/rest/v1/${table}?${query}`, { headers: userHeaders });
            if (!response.ok) throw new Error('History unavailable; cleanup canceled.');
            const rows = await response.json();
            if (!Array.isArray(rows)) throw new Error('Invalid history response.');
            for (const row of rows) {
                for (const expense of table === 'trips' ? row.expenses : [row.details]) if (expense?.receipt?.path) active.add(expense.receipt.path);
            }
            if (!rows.length) break;
            const next = rows.at(-1).id;
            if (cursor && next <= cursor) throw new Error('History pagination incomplete.');
            cursor = next;
        }
    }
    let offset = 0, removed = 0;
    for (;;) {
        const response = await fetchImpl(`${url}/storage/v1/object/list/receipts`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ prefix: userId, limit: 100, offset, sortBy: { column: 'name', order: 'asc' } }) });
        if (!response.ok) throw new Error('Storage list unavailable.');
        const files = await response.json();
        if (!Array.isArray(files)) throw new Error('Invalid Storage response.');
        if (!files.length) break;
        const stale = files.filter(file => file.id && !file.name.includes('/') && !active.has(`${userId}/${file.name}`) && Date.parse(file.created_at) < now - 86400000);
        const paths = stale.map(file => `${userId}/${file.name}`);
        if (paths.length) {
            const deletion = await fetchImpl(`${url}/storage/v1/object/receipts`, { method: 'DELETE', headers: adminHeaders, body: JSON.stringify({ prefixes: paths }) });
            if (!deletion.ok) throw new Error('File cleanup incomplete. Retry.');
            for (const path of paths) {
                const query = new URLSearchParams({ user_id: `eq.${userId}`, object_path: `eq.${path}` });
                const metadata = await fetchImpl(`${url}/rest/v1/receipt_metadata?${query}`, { method: 'DELETE', headers: adminHeaders });
                if (!metadata.ok) throw new Error('Metadata cleanup incomplete. Retry.');
            }
            removed += paths.length;
        }
        offset += files.length - paths.length;
    }
    return removed;
}
