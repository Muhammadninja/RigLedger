import { supabase } from './supabase';
/** Handles allowlisted confirmation/recovery links on web and native. */
export async function consumeAuthLink(link: string) {
    const url = new URL(link);
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
    if (url.searchParams.has('error') || fragment.has('error')) throw new Error('This authentication link is invalid or expired. Request another link.');
    const code = url.searchParams.get('code');
    if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw new Error('This authentication link is invalid or expired.');
        return;
    }
    const access_token = fragment.get('access_token');
    const refresh_token = fragment.get('refresh_token');
    if (access_token && refresh_token) {
        const { error } = await supabase.auth.setSession({ access_token, refresh_token });
        if (error) throw new Error('This authentication link is invalid or expired.');
    }
}
