import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Alert, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, AppView, SettingsListRow } from '@/components/ui';
import { useAppTheme } from '@/hooks';
import { useSubscriptionStore } from '@/store/subscriptionStore';

export default function SettingsModal() {
    const { C } = useAppTheme();
    const router = useRouter();
    const isPremium = useSubscriptionStore((s) => s.isPremium);
    const setPremium = useSubscriptionStore((s) => s.setPremium);

    function handleCancelSubscription() {
        Alert.alert(
            'Cancel Subscription',
            'Are you sure you want to cancel your RigLedger PRO subscription? You will lose access to premium features immediately.',
            [
                { text: 'Keep PRO', style: 'cancel' },
                {
                    text: 'Cancel Subscription',
                    style: 'destructive',
                    onPress: () => {
                        setPremium(false);
                        Alert.alert('Subscription Cancelled', 'Your PRO subscription has been cancelled. You can re-subscribe at any time.');
                    },
                },
            ],
        );
    }

    return (
        <SafeAreaView style={[ss.safe, { backgroundColor: C.bg }]} edges={['bottom', 'left', 'right']}>
            <ScrollView
                style={{ backgroundColor: C.bg }}
                contentContainerStyle={ss.scroll}
                showsVerticalScrollIndicator={false}
            >
                {/* ── Subscription ─────────────────────────────────────── */}
                <AppText style={[ss.sectionLabel, { color: C.muted }]}>SUBSCRIPTION</AppText>

                <AppView style={[ss.card, { backgroundColor: C.card, borderColor: C.border }]}>
                    {/* Plan status banner */}
                    <AppView style={[ss.planBanner, { backgroundColor: isPremium ? C.orangeFaint : C.cardAlt }]}>
                        <Ionicons
                            name={isPremium ? 'star' : 'star-outline'}
                            size={20}
                            color={isPremium ? C.orange : C.muted}
                        />
                        <AppView style={ss.planInfo}>
                            <AppText style={[ss.planName, { color: C.text }]}>
                                {isPremium ? 'RigLedger PRO' : 'Free Plan'}
                            </AppText>
                            <AppText style={[ss.planSub, { color: C.muted }]}>
                                {isPremium
                                    ? 'All features unlocked'
                                    : 'Upgrade for tax statements, PDF export & more'}
                            </AppText>
                        </AppView>
                        {isPremium && (
                            <AppView style={[ss.proBadge, { backgroundColor: C.orange }]}>
                                <AppText style={ss.proBadgeText}>PRO</AppText>
                            </AppView>
                        )}
                    </AppView>

                    {/* Upgrade row — only when free */}
                    {!isPremium && (
                        <>
                            <AppView style={[ss.divider, { backgroundColor: C.border }]} />
                            <SettingsListRow
                                icon="arrow-up-circle-outline"
                                iconBg={C.orangeFaint}
                                iconColor={C.orange}
                                label="Upgrade to PRO"
                                showDivider={false}
                                colors={C}
                                onPress={() => router.back()}
                            />
                        </>
                    )}

                    {/* Cancel — only when PRO */}
                    {isPremium && (
                        <>
                            <AppView style={[ss.divider, { backgroundColor: C.border }]} />
                            <TouchableOpacity
                                style={ss.cancelRow}
                                activeOpacity={0.7}
                                onPress={handleCancelSubscription}
                            >
                                <AppView style={[ss.iconWrap, { backgroundColor: C.redBg }]}>
                                    <Ionicons name="close-circle-outline" size={19} color={C.red} />
                                </AppView>
                                <AppText style={[ss.cancelLabel, { color: C.red }]}>Cancel Subscription</AppText>
                                <Ionicons name="chevron-forward" size={16} color={C.red} />
                            </TouchableOpacity>
                        </>
                    )}
                </AppView>

                {/* ── Legal ─────────────────────────────────────────────── */}
                <AppText style={[ss.sectionLabel, { color: C.muted }]}>LEGAL</AppText>

                <AppView style={[ss.card, { backgroundColor: C.card, borderColor: C.border }]}>
                    <SettingsListRow
                        icon="document-text-outline"
                        iconBg={C.orangeFaint}
                        iconColor={C.orange}
                        label="Terms & Conditions"
                        showDivider={false}
                        colors={C}
                        onPress={() => router.push('/(modals)/terms')}
                    />
                </AppView>
            </ScrollView>
        </SafeAreaView>
    );
}

const ss = StyleSheet.create({
    safe: { flex: 1 },
    scroll: { padding: 16, paddingBottom: 40 },

    sectionLabel: {
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.8,
        marginBottom: 8,
        marginTop: 16,
        marginLeft: 4,
    },

    card: {
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
        overflow: 'hidden',
        marginBottom: 4,
    },

    // Plan banner
    planBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        gap: 12,
    },
    planInfo: { flex: 1 },
    planName: { fontSize: 15, fontWeight: '600' },
    planSub: { fontSize: 12, marginTop: 2 },
    proBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    proBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },

    divider: { height: StyleSheet.hairlineWidth },

    // Cancel row
    cancelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 12,
        gap: 12,
    },
    iconWrap: {
        width: 32,
        height: 32,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
});
