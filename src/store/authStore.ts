import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { cloudConfigured, supabase } from '../services/supabase';

interface AuthStore {
    session: Session | null;
    user: User | null;
    loading: boolean;
    initialized: boolean;

    initialize: () => Promise<void>;
    signIn: (email: string, password: string) => Promise<string | null>;
    signUp: (email: string, password: string) => Promise<string | null>;
    signOut: () => Promise<void>;
    resetPassword: (email: string) => Promise<string | null>;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
    session: null,
    user: null,
    loading: false,
    initialized: false,

    initialize: async () => {
        if (get().initialized) return;
        if (!cloudConfigured) { set({ initialized: true }); return; }
        try {
            const { data: { session }, error } = await supabase.auth.getSession();
            if (error) throw error;
            set({ session, user: session?.user ?? null });
        } catch { set({ session: null, user: null }); }
        finally { set({ initialized: true }); }

        supabase.auth.onAuthStateChange((_event, session) => {
            set({ session, user: session?.user ?? null });
        });
    },

    signIn: async (email, password) => {
        if (!cloudConfigured) return 'Cloud authentication is not configured. Use local mode.';
        if (get().loading) return 'Please wait for the current request.';
        set({ loading: true });
        try {
            const { error } = await supabase.auth.signInWithPassword({ email, password });
            return error?.message ?? null;
        } catch { return 'Network unavailable. Please try again.'; }
        finally { set({ loading: false }); }
    },

    signUp: async (email, password) => {
        if (!cloudConfigured) return 'Cloud authentication is not configured. Use local mode.';
        if (get().loading) return 'Please wait for the current request.';
        set({ loading: true });
        try {
            const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL } });
            return error?.message ?? null;
        } catch { return 'Network unavailable. Please try again.'; }
        finally { set({ loading: false }); }
    },

    signOut: async () => {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) throw error;
        set({ session: null, user: null });
    },

    resetPassword: async (email) => {
        if (!cloudConfigured) return 'Cloud authentication is not configured.';
        if (get().loading) return 'Please wait for the current request.';
        set({ loading: true });
        try {
            const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL });
            return error?.message ?? null;
        } catch { return 'Network unavailable. Please try again.'; }
        finally { set({ loading: false }); }
    },
}));
