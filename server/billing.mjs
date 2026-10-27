/** Provider adapter must verify raw bytes/signature with the provider SDK,
 * resolve its customer to an internal user, and reject live-mode events. */
export function createBillingHandler({ verifySandboxEvent, applyEvent }) {
    return async request => {
        const reply = status => new Response(null, { status });
        if (!verifySandboxEvent || !applyEvent) return reply(503);
        if (request.method !== 'POST') return reply(405);
        if (Number(request.headers.get('content-length') ?? 0) > 262144) return reply(413);
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.length > 262144) return reply(413);
        let event;
        try { event = await verifySandboxEvent(bytes, request.headers); }
        catch { return reply(401); }
        if (!event || event.mode !== 'test' || !event.id || !event.provider || !event.userId || !['active', 'canceled', 'expired', 'revoked'].includes(event.status) || !Number.isFinite(Date.parse(event.validUntil)) || !Number.isFinite(Date.parse(event.occurredAt))) return reply(400);
        try { await applyEvent(event); return reply(204); }
        catch { return reply(503); } // provider retries; database event ID is atomic
    };
}
