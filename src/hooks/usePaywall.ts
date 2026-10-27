import type { PaywallSource } from '@/store/subscriptionStore';
import { PAYMENTS_CONFIGURED, useSubscriptionStore } from '@/store/subscriptionStore';
import { useCallback } from 'react';

/**
 * usePaywall — thin wrapper over the subscription store.
 *
 * Usage:
 *   const { isPremium, gate } = usePaywall();
 *
 *   // Run an action only when subscribed; otherwise open the paywall:
 *   gate('tax_statement', () => router.push('/(modals)/tax-statement'));
 *
 *   // Or check manually:
 *   if (isPremium) { ... } else { showPaywall('analytics'); }
 */
export function usePaywall() {
    const isPremium = useSubscriptionStore((s) => s.isPremium);
    const showPaywall = useSubscriptionStore((s) => s.showPaywall);

    /**
     * Run `action` if the user is a premium subscriber.
     * Otherwise open the paywall modal with the given source context.
     * Returns the action's return value, or `undefined` if gated.
     */
    const gate = useCallback(
        <T>(source: PaywallSource, action: () => T): T | undefined => {
            if (source === 'export_pdf' || source === 'tax_statement' || !PAYMENTS_CONFIGURED || isPremium) return action();
            showPaywall(source);
            return undefined;
        },
        [isPremium, showPaywall],
    );

    return {
        isPremium,
        showPaywall,
        gate,
    };
}
