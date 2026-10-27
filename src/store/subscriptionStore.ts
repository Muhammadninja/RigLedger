import { create } from 'zustand';
import { supabase } from '../services/supabase';

export const PAYMENTS_CONFIGURED = false;
export const MONTHLY_PRICE_USD = 6.99;
export type PaywallSource = 'tax_statement' | 'export_pdf' | 'analytics' | 'general';
export interface SubscriptionState {
    isPremium: boolean;
    paywallVisible: boolean;
    paywallSource: PaywallSource;
    celebrationVisible: boolean;
    showPaywall: (source?: PaywallSource) => void;
    hidePaywall: () => void;
    /** Legacy UI compatibility: cannot grant access. */
    setPremium: (_value: boolean) => void;
    hideCelebration: () => void;
    refresh: (userId: string | null) => Promise<void>;
}
let generation = 0;
export const useSubscriptionStore = create<SubscriptionState>((set) => ({
    isPremium: false, paywallVisible: false, paywallSource: 'general', celebrationVisible: false,
    showPaywall: (source = 'general') => set({ paywallVisible: PAYMENTS_CONFIGURED, paywallSource: source }),
    hidePaywall: () => set({ paywallVisible: false }),
    setPremium: () => set({ isPremium: false, celebrationVisible: false }),
    hideCelebration: () => set({ celebrationVisible: false }),
    refresh: async userId => {
        const current = ++generation;
        set({ isPremium: false, celebrationVisible: false });
        if (!userId) return;
        try {
            const { data, error } = await supabase.from('entitlements').select('status,valid_until').eq('user_id', userId).maybeSingle();
            if (current === generation && !error) set({ isPremium: Boolean(data && ['active', 'canceled'].includes(data.status) && Date.parse(data.valid_until) > Date.now()) });
        } catch { /* Fail closed. Ledger reading/export remains available. */ }
    },
}));
