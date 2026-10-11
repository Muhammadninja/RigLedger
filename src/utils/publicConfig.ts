/** Accept only publishable keys or legacy anon JWTs in the client. */
export function isPublicSupabaseKey(key: string): boolean {
    if (key.startsWith('sb_publishable_')) return key.length > 20;
    try {
        const body = key.split('.')[1];
        if (!body) return false;
        const json = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
        return JSON.parse(json).role === 'anon';
    } catch { return false; }
}
