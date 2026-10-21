import { isPublicSupabaseKey } from '../utils/publicConfig';
// Must be first — polyfills the URL API required by Supabase
// prettier-ignore
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://offline.invalid';
const configuredKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
const keyIsPublic = isPublicSupabaseKey(configuredKey);
const supabaseAnonKey = keyIsPublic ? configuredKey : 'offline-local-only';

export const cloudConfigured = Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && keyIsPublic);

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
    },
    global: {
        fetch: async (input, init) => {
            const controller = new AbortController();
            const abort = () => controller.abort();
            if (init?.signal?.aborted) controller.abort();
            init?.signal?.addEventListener('abort', abort, { once: true });
            const timer = setTimeout(abort, 20000);
            try { return await fetch(input, { ...init, signal: controller.signal }); }
            finally { clearTimeout(timer); init?.signal?.removeEventListener('abort', abort); }
        },
    },
});
