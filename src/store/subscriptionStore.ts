import { localStorage } from '../services/localStorage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const PAYMENTS_CONFIGURED = false;

// ─── Types ────────────────────────────────────────────────────────────────────

/** Every feature that can trigger the paywall. Add new keys here as the app grows. */
export type PaywallSource =
    | 'tax_statement'
    | 'export_pdf'
    | 'analytics'
    | 'general';

export interface SubscriptionState {
    /** True once the user has an active paid subscription. */
    isPremium: boolean;
    /** Controls visibility of the paywall modal. */
    paywallVisible: boolean;
    /** Which feature triggered the paywall — drives contextual copy. */
    paywallSource: PaywallSource;
    /** Controls visibility of the Pro celebration modal. */
    celebrationVisible: boolean;

    // ─── Actions ──────────────────────────────────────────────────────────────

    /** Open the paywall modal, optionally specifying what triggered it. */
    showPaywall: (source?: PaywallSource) => void;
    /** Close the paywall modal. */
    hidePaywall: () => void;
    /**
     * Set premium status. When activating (value=true), also triggers celebration.
     * Persisted to AsyncStorage so status survives app restarts.
     */
    setPremium: (value: boolean) => void;
    /** Dismiss the celebration modal. */
    hideCelebration: () => void;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useSubscriptionStore = create<SubscriptionState>()(
    persist(
        (set) => ({
            isPremium: false,
            paywallVisible: false,
            paywallSource: 'general',
            celebrationVisible: false,

            showPaywall: (source = 'general') =>
                set({ paywallVisible: PAYMENTS_CONFIGURED, paywallSource: source }),

            hidePaywall: () =>
                set({ paywallVisible: false }),

            setPremium: (value) =>
                set({
                    isPremium: value,
                    paywallVisible: false,
                    celebrationVisible: value, // show celebration on activation
                }),

            hideCelebration: () =>
                set({ celebrationVisible: false }),
        }),
        {
            name: 'rigledger-subscription',
            storage: createJSONStorage(() => localStorage),
            // Only persist the isPremium flag — never persist modal open state
            partialize: (state) => ({ isPremium: state.isPremium }),
        },
    ),
);
