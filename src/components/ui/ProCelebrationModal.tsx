import { useAppTheme } from '@/hooks/useAppTheme';
import { useExpenseStore } from '@/store/expenseStore';
import { useSubscriptionStore } from '@/store/subscriptionStore';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef } from 'react';
import {
    Animated,
    Dimensions,
    Easing,
    Modal,
    Pressable,
    StyleSheet,
    TouchableOpacity,
} from 'react-native';
import { AppText } from './AppText';
import { AppView } from './AppView';

// ─── Particle config ──────────────────────────────────────────────────────────

const PARTICLE_COLORS = [
    '#F97316', '#FB923C', '#FDBA74',  // orange family
    '#10B981', '#34D399',             // green
    '#8B5CF6', '#A78BFA',             // purple
    '#3B82F6', '#60A5FA',             // blue
    '#F59E0B', '#FBBF24',             // amber
    '#EF4444', '#F87171',             // red
];

const NUM_PARTICLES = 24;
const { width: W, height: H } = Dimensions.get('window');

interface Particle {
    anim: Animated.Value;
    x: number;
    y: number;
    color: string;
    size: number;
    angle: number;
    distance: number;
    rotate: Animated.Value;
}

function buildParticles(): Particle[] {
    return Array.from({ length: NUM_PARTICLES }, (_, i) => ({
        anim: new Animated.Value(0),
        rotate: new Animated.Value(0),
        x: 0,
        y: 0,
        color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
        size: 6 + Math.random() * 8,
        angle: (360 / NUM_PARTICLES) * i + Math.random() * 15 - 7,
        distance: 80 + Math.random() * 120,
    }));
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ProCelebrationModal() {
    const { C } = useAppTheme();
    const { celebrationVisible, hideCelebration } = useSubscriptionStore();
    const driverInfo = useExpenseStore((s) => s.driverInfo);

    const firstName = driverInfo?.firstName ?? 'Driver';
    const particles = useRef<Particle[]>(buildParticles()).current;

    // Scale / fade for the card
    const cardScale = useRef(new Animated.Value(0.6)).current;
    const cardOpacity = useRef(new Animated.Value(0)).current;
    const crownBounce = useRef(new Animated.Value(0)).current;

    const runAnimation = useCallback(() => {
        // Reset
        cardScale.setValue(0.6);
        cardOpacity.setValue(0);
        crownBounce.setValue(0);
        particles.forEach((p) => { p.anim.setValue(0); p.rotate.setValue(0); });

        // Card entrance
        Animated.parallel([
            Animated.spring(cardScale, { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
            Animated.timing(cardOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        ]).start();

        // Crown bounce loop
        Animated.loop(
            Animated.sequence([
                Animated.timing(crownBounce, { toValue: -10, duration: 400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                Animated.timing(crownBounce, { toValue: 0, duration: 400, easing: Easing.in(Easing.quad), useNativeDriver: true }),
            ]),
        ).start();

        // Burst particles
        Animated.stagger(
            15,
            particles.map((p) =>
                Animated.parallel([
                    Animated.timing(p.anim, {
                        toValue: 1,
                        duration: 900,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                    Animated.timing(p.rotate, {
                        toValue: 1,
                        duration: 900,
                        useNativeDriver: true,
                    }),
                ]),
            ),
        ).start();
    }, []);

    useEffect(() => {
        if (celebrationVisible) runAnimation();
    }, [celebrationVisible]);

    return (
        <Modal
            visible={celebrationVisible}
            transparent
            animationType="none"
            statusBarTranslucent
            onRequestClose={hideCelebration}
        >
            <Pressable style={s.overlay} onPress={hideCelebration}>
                {/* Burst particles */}
                {particles.map((p, i) => {
                    const rad = (p.angle * Math.PI) / 180;
                    const tx = p.anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(rad) * p.distance] });
                    const ty = p.anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(rad) * p.distance] });
                    const opacity = p.anim.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] });
                    const rot = p.rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(i % 2 === 0 ? 1 : -1) * 360}deg`] });

                    return (
                        <Animated.View
                            key={i}
                            style={[
                                s.particle,
                                {
                                    width: p.size,
                                    height: p.size,
                                    borderRadius: i % 3 === 0 ? 0 : p.size / 2,
                                    backgroundColor: p.color,
                                    opacity,
                                    transform: [{ translateX: tx }, { translateY: ty }, { rotate: rot }],
                                },
                            ]}
                        />
                    );
                })}

                {/* Card */}
                <Pressable onPress={() => {}}>
                    <Animated.View
                        style={[
                            s.card,
                            {
                                backgroundColor: C.card,
                                shadowColor: C.orange,
                                opacity: cardOpacity,
                                transform: [{ scale: cardScale }],
                            },
                        ]}
                    >
                        {/* Crown icon */}
                        <Animated.View style={{ transform: [{ translateY: crownBounce }] }}>
                            <AppView style={[s.crownWrap, { backgroundColor: C.orange + '20', borderColor: C.orange + '40' }]}>
                                <AppText style={s.crownEmoji}>👑</AppText>
                            </AppView>
                        </Animated.View>

                        {/* PRO badge */}
                        <AppView style={[s.proBadge, { backgroundColor: C.orange }]}>
                            <Ionicons name="star" size={11} color="#FFF" />
                            <AppText style={s.proBadgeText}>PRO MEMBER</AppText>
                        </AppView>

                        <AppText style={[s.headline, { color: C.text }]}>
                            Welcome, {firstName}! 🎉
                        </AppText>
                        <AppText style={[s.sub, { color: C.muted }]}>
                            You're now a RigLedger Pro member. Every feature is unlocked and ready to maximize your earnings.
                        </AppText>

                        {/* Perks recap */}
                        <AppView style={[s.perksBox, { backgroundColor: C.orangeFaint, borderColor: C.orangeLight }]}>
                            {[
                                '📄  Tax-ready PDF statements',
                                '📅  Full trip history (all time)',
                                '📊  Advanced analytics',
                                '☁️  Priority cloud sync',
                            ].map((perk) => (
                                <AppText key={perk} style={[s.perkText, { color: C.orangeDark }]}>{perk}</AppText>
                            ))}
                        </AppView>

                        <TouchableOpacity
                            style={[s.cta, { backgroundColor: C.orange, shadowColor: C.orange }]}
                            onPress={hideCelebration}
                            activeOpacity={0.85}
                        >
                            <Ionicons name="rocket-outline" size={18} color="#FFF" />
                            <AppText style={s.ctaText}>Start Exploring</AppText>
                        </TouchableOpacity>
                    </Animated.View>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.72)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Particles — all centered, translate outward via animation
    particle: {
        position: 'absolute',
        top: H / 2,
        left: W / 2,
    },

    card: {
        width: W * 0.86,
        borderRadius: 28,
        paddingHorizontal: 28,
        paddingTop: 32,
        paddingBottom: 28,
        alignItems: 'center',
        shadowOpacity: 0.5,
        shadowRadius: 40,
        shadowOffset: { width: 0, height: 12 },
        elevation: 30,
    },

    crownWrap: {
        width: 80,
        height: 80,
        borderRadius: 40,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    crownEmoji: { fontSize: 38 },

    proBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 4,
        marginBottom: 14,
    },
    proBadgeText: { fontSize: 11, fontWeight: '900', color: '#FFF', letterSpacing: 1.5 },

    headline: { fontSize: 24, fontWeight: '900', letterSpacing: -0.5, textAlign: 'center', marginBottom: 8 },
    sub: { fontSize: 14, textAlign: 'center', lineHeight: 21, marginBottom: 20 },

    perksBox: {
        width: '100%',
        borderRadius: 16,
        borderWidth: 1,
        paddingVertical: 14,
        paddingHorizontal: 18,
        gap: 6,
        marginBottom: 22,
    },
    perkText: { fontSize: 13, fontWeight: '600' },

    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 15,
        paddingHorizontal: 36,
        borderRadius: 16,
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    ctaText: { fontSize: 16, fontWeight: '800', color: '#FFF' },
});
