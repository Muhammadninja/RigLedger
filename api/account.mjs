import { createAccountHandler } from '../server/account.mjs';
export const POST = async request => {
    try {
        return await createAccountHandler({ url: process.env.SUPABASE_URL, publicKey: process.env.SUPABASE_ANON_KEY, serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY })(request);
    } catch { return new Response(JSON.stringify({ error: 'Account operation failed. Retry.' }), { status: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }
};
