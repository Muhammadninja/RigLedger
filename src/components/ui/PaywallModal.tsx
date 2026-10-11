import { notify } from '@/utils/alerts';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { PaywallSource } from '@/store/subscriptionStore';
import { useSubscriptionStore } from '@/store/subscriptionStore';
import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import {
    Alert,
    Animated,
    Dimensions,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    TextInput,
    TouchableOpacity,
} from 'react-native';
import { AppText } from './AppText';
import { AppView } from './AppView';



const SOURCE_COPY: Record<
    PaywallSource,
    { icon: string; headline: string; sub: string }
> = {
    tax_statement: {
        icon: '📄',
        headline: 'Tax Statements',
        sub: 'Generate a tax-ready PDF of every trip and expense — ready for your accountant.',
    },
    export_pdf: {
        icon: '📤',
        headline: 'PDF Export',
        sub: 'Export your full history as a clean, printable PDF report.',
    },
    analytics: {
        icon: '📊',
        headline: 'Advanced Analytics',
        sub: 'Dive deep into earnings trends, cost breakdowns, and mile-by-mile performance.',
    },
    general: {
        icon: '⚡',
        headline: 'RigLedger Pro',
        sub: 'Unlock every feature designed to maximize your take-home pay.',
    },
};


const FEATURES = [
    { icon: 'document-text-outline', label: 'Tax-ready PDF statements' },
    { icon: 'download-outline', label: 'Full trip history export' },
    { icon: 'bar-chart-outline', label: 'Advanced earnings analytics' },
    { icon: 'shield-checkmark-outline', label: 'Trip sync requires configured Supabase' },

];



const VALID_PROMO_CODES: Record<string, string> = {
    RIGPRO2026: 'Full Pro access — enjoy RigLedger Pro!',
    TESTDRIVE:  'Test mode activated — all Pro features unlocked.',
};

const { height: SCREEN_H } = Dimensions.get('window');

export function PaywallModal() {
    const { C, isDark } = useAppTheme();
    const { paywallVisible, paywallSource, hidePaywall, setPremium } = useSubscriptionStore();

    const [promoOpen, setPromoOpen] = useState(false);
    const [promoCode, setPromoCode] = useState('');
    const [promoError, setPromoError] = useState('');
    const promoAnim = useRef(new Animated.Value(0)).current;

    const copy = SOURCE_COPY[paywallSource] ?? SOURCE_COPY.general;

    function togglePromo() {
        const toVal = promoOpen ? 0 : 1;
        setPromoOpen(!promoOpen);
        Animated.spring(promoAnim, {
            toValue: toVal,
            useNativeDriver: false,
            tension: 80,
            friction: 10,
        }).start();
    }

    const promoHeight = promoAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 88],
    });

    function handleStripe() {
        notify('Unavailable', 'Payments are not configured. No payment has been made.');
    }

    function handlePayPal() {
        notify('Unavailable', 'Payments are not configured. No payment has been made.');
    }

    function handleApplyPromo() {
        const msg = VALID_PROMO_CODES[promoCode.trim()];
        if (msg) {
            setPremium(true);
            Alert.alert('🎉 Code accepted!', msg);
        } else {
            setPromoError('Invalid promo code. Try again.');
        }
    }

    return (
        <Modal
            visible={paywallVisible}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={hidePaywall}
        >
            <Pressable style={s.scrim} onPress={hidePaywall}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={s.kbav}
                >

                    <Pressable
                        style={[
                            s.card,
                            {
                                backgroundColor: C.card,
                                shadowColor: C.shadow,
                            },
                        ]}
                        onPress={() => {}}
                    >

                        <TouchableOpacity
                            style={[s.closeBtn, { backgroundColor: C.inputBg, borderColor: C.border }]}
                            onPress={hidePaywall}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="close" size={18} color={C.muted} />
                        </TouchableOpacity>

                        <AppView style={s.heroBlock}>
                            <AppView style={[s.heroIconRing, { backgroundColor: C.orangeFaint, borderColor: C.orangeLight }]}>
                                <AppText style={s.heroEmoji}>{copy.icon}</AppText>
                            </AppView>

                            <AppView style={[s.proBadge, { backgroundColor: C.orange }]}>
                                <AppText style={s.proBadgeText}>PRO</AppText>
                            </AppView>

                            <AppText style={[s.headline, { color: C.text }]}>
                                Unlock {copy.headline}
                            </AppText>
                            <AppText style={[s.sub, { color: C.muted }]}>{copy.sub}</AppText>
                        </AppView>

                        {/* Feature list */}
                        <AppView style={[s.featureList, { borderColor: C.border }]}>
                            {FEATURES.map((f) => (
                                <AppView key={f.icon} style={s.featureRow}>
                                    <AppView style={[s.featureIconWrap, { backgroundColor: C.orangeFaint }]}>
                                        <Ionicons name={f.icon as any} size={14} color={C.orange} />
                                    </AppView>
                                    <AppText style={[s.featureLabel, { color: C.textSecondary }]}>
                                        {f.label}
                                    </AppText>
                                </AppView>
                            ))}
                        </AppView>

                        {/* Price */}
                        <AppView style={s.priceRow}>
                            <AppText style={[s.price, { color: C.text }]}>Preview</AppText>
                            <AppText style={[s.priceSub, { color: C.muted }]}></AppText>
                            <AppView style={[s.cancelBadge, { backgroundColor: C.greenBg }]}>
                                <AppText style={[s.cancelText, { color: C.green }]}>Payments unavailable</AppText>
                            </AppView>
                        </AppView>

                        {/* Primary CTA — Stripe */}
                        <TouchableOpacity
                            style={[s.btnPrimary, { backgroundColor: C.orange, shadowColor: C.orange }]}
                            onPress={handleStripe}
                            activeOpacity={0.85}
                        >
                            <Ionicons name="card-outline" size={18} color="#FFF" />
                            <AppText style={s.btnPrimaryText}>Subscribe with Card</AppText>
                        </TouchableOpacity>

                        {/* Secondary CTA — PayPal */}
                        <TouchableOpacity
                            style={[s.btnSecondary, { borderColor: C.border, backgroundColor: isDark ? C.inputBg : '#F0F4FF' }]}
                            onPress={handlePayPal}
                            activeOpacity={0.85}
                        >
                            <AppText style={s.paypalP}>Pay</AppText>
                            <AppText style={s.paypalPal}>Pal</AppText>
                        </TouchableOpacity>

                        {/* Promo code */}
                        <TouchableOpacity onPress={togglePromo} activeOpacity={0.7} style={s.promoToggle}>
                            <Ionicons
                                name={promoOpen ? 'chevron-up' : 'pricetag-outline'}
                                size={13}
                                color={C.orange}
                            />
                            <AppText style={[s.promoToggleText, { color: C.orange }]}>
                                {promoOpen ? 'Hide promo code' : 'Have a promo code?'}
                            </AppText>
                        </TouchableOpacity>

                        <Animated.View style={[s.promoInputWrap, { height: promoHeight, overflow: 'hidden' }]}>
                            <AppView style={s.promoRow}>
                                <TextInput
                                    style={[
                                        s.promoInput,
                                        {
                                            backgroundColor: C.inputBg,
                                            borderColor: promoError ? C.red : C.inputBorder,
                                            color: C.text,
                                            flex: 1,
                                        },
                                    ]}
                                    value={promoCode}
                                    onChangeText={(t) => { setPromoCode(t.toUpperCase()); setPromoError(''); }}
                                    placeholder="PROMO CODE"
                                    placeholderTextColor={C.placeholder}
                                    autoCapitalize="characters"
                                    returnKeyType="done"
                                    onSubmitEditing={handleApplyPromo}
                                />
                                <TouchableOpacity
                                    style={[s.promoApplyBtn, { backgroundColor: C.orange }]}
                                    onPress={handleApplyPromo}
                                    activeOpacity={0.85}
                                >
                                    <AppText style={s.promoApplyText}>Apply</AppText>
                                </TouchableOpacity>
                            </AppView>
                            {promoError ? (
                                <AppText style={[s.promoErrorText, { color: C.red }]}>{promoError}</AppText>
                            ) : null}
                        </Animated.View>

                        {/* Dismiss */}
                        <TouchableOpacity onPress={hidePaywall} activeOpacity={0.6} style={s.dismissBtn}>
                            <AppText style={[s.dismissText, { color: C.faint }]}>Maybe later</AppText>
                        </TouchableOpacity>
                    </Pressable>
                </KeyboardAvoidingView>
            </Pressable>
        </Modal>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
    scrim: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end',
    },
    kbav: { width: '100%' },

    card: {
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingHorizontal: 24,
        paddingTop: 28,
        paddingBottom: 36,
        shadowOpacity: 0.35,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: -8 },
        elevation: 24,
        maxHeight: SCREEN_H * 0.92,
    },

    closeBtn: {
        position: 'absolute',
        top: 16,
        right: 16,
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Hero
    heroBlock: { alignItems: 'center', marginBottom: 20 },
    heroIconRing: {
        width: 72,
        height: 72,
        borderRadius: 36,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    heroEmoji: { fontSize: 30 },
    proBadge: {
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 3,
        marginBottom: 10,
    },
    proBadgeText: {
        fontSize: 10,
        fontWeight: '900',
        color: '#FFF',
        letterSpacing: 2,
    },
    headline: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5, textAlign: 'center' },
    sub: { fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20 },

    // Features
    featureList: {
        borderWidth: 1,
        borderRadius: 16,
        paddingVertical: 6,
        paddingHorizontal: 14,
        marginBottom: 18,
        gap: 2,
    },
    featureRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
    featureIconWrap: {
        width: 26,
        height: 26,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    featureLabel: { fontSize: 14, fontWeight: '500' },

    // Price
    priceRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 16, gap: 4 },
    price: { fontSize: 32, fontWeight: '900', letterSpacing: -1 },
    priceSub: { fontSize: 16 },
    cancelBadge: { marginLeft: 8, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
    cancelText: { fontSize: 11, fontWeight: '700' },

    // Buttons
    btnPrimary: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 16,
        borderRadius: 16,
        marginBottom: 10,
        shadowOpacity: 0.3,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    btnPrimaryText: { fontSize: 16, fontWeight: '800', color: '#FFF' },

    btnSecondary: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        borderRadius: 16,
        borderWidth: 1.5,
        marginBottom: 14,
        gap: 0,
    },
    paypalP: { fontSize: 16, fontWeight: '800', color: '#003087' },
    paypalPal: { fontSize: 16, fontWeight: '800', color: '#009CDE' },

    // Promo
    promoToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', marginBottom: 8 },
    promoToggleText: { fontSize: 13, fontWeight: '600' },
    promoInputWrap: { marginBottom: 4 },
    promoRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    promoInput: {
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 2,
        textAlign: 'center',
    },
    promoApplyBtn: {
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 13,
    },
    promoApplyText: { fontSize: 14, fontWeight: '800', color: '#FFF' },
    promoErrorText: { fontSize: 12, fontWeight: '600', marginTop: 4, textAlign: 'center' },

    // Dismiss
    dismissBtn: { alignItems: 'center', marginTop: 10 },
    dismissText: { fontSize: 13 },
});
