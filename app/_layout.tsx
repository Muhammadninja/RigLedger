import { SaveNotice } from '@/components/ui/SaveNotice';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
// Required: polyfills the URL API for Supabase and other libraries that depend on it.
import {
    PlusJakartaSans_200ExtraLight,
    PlusJakartaSans_300Light,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-url-polyfill/auto';

import { PaywallModal } from '@/components/ui/PaywallModal';
import { useSubscriptionStore, PAYMENTS_CONFIGURED } from '@/store/subscriptionStore';
import { ProCelebrationModal } from '@/components/ui/ProCelebrationModal';
import { useAuthStore } from '@/store/authStore';
import { useExpenseStore } from '@/store/expenseStore';

// Prevent splash screen from auto-hiding before assets are loaded
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
    const [fontsLoaded] = useFonts({
        PlusJakartaSans_200ExtraLight,
        PlusJakartaSans_300Light,
        PlusJakartaSans_400Regular,
        PlusJakartaSans_500Medium,
        PlusJakartaSans_600SemiBold,
        PlusJakartaSans_700Bold,
        PlusJakartaSans_800ExtraBold,
    });

    const initialize = useAuthStore((s) => s.initialize);
    const initialized = useAuthStore(s => s.initialized);
    const [hydrated, setHydrated] = useState(useExpenseStore.persist.hasHydrated());
    useEffect(() => useExpenseStore.persist.onFinishHydration(() => setHydrated(true)), []);
    const session = useAuthStore((s) => s.session);
    const loadFromCloud = useExpenseStore((s) => s.loadFromCloud);
    const setUserId = useExpenseStore((s) => s.setUserId);

    // Kick off Supabase auth listener once on mount
    useEffect(() => {
        initialize();
    }, [initialize]);

    // When session changes, load cloud data (loadFromCloud stores userId internally)
    useEffect(() => {
        if (!initialized || !hydrated) return;
        void useSubscriptionStore.getState().refresh(session?.user?.id ?? null);
        if (session?.user?.id) {
            loadFromCloud(session.user.id).catch(() => { });
        } else {
            setUserId(null);
        }
    }, [session?.user?.id, initialized, hydrated, loadFromCloud, setUserId]);

    useEffect(() => {
        if (!initialized || !hydrated || !session?.user?.id) return;
        const refresh = () => {
            if (AppState.currentState !== 'background') {
                void loadFromCloud(session.user.id).catch(() => {});
                void useSubscriptionStore.getState().refresh(session.user.id);
            }
        };
        const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
        const timer = setInterval(refresh, 30000);
        if (Platform.OS === 'web') {
            window.addEventListener('online', refresh);
            window.addEventListener('focus', refresh);
        }
        return () => {
            listener.remove(); clearInterval(timer);
            if (Platform.OS === 'web') { window.removeEventListener('online', refresh); window.removeEventListener('focus', refresh); }
        };
    }, [session?.user?.id, initialized, hydrated, loadFromCloud]);

    useEffect(() => {
        if (fontsLoaded) {
            SplashScreen.hideAsync();
        }
    }, [fontsLoaded]);

    if (!fontsLoaded || !hydrated) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9' }}><ActivityIndicator size="large" color="#2563EB" /></View>;

    return (
        <GestureHandlerRootView style={styles.root}>
            <StatusBar style="auto" />
            <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="index" />
                <Stack.Screen name="(auth)" />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="(modals)" options={{ presentation: 'modal' }} />
            </Stack>
            {/* Global paywall modal — rendered above all screens */}
            <SaveNotice />
            {PAYMENTS_CONFIGURED && <PaywallModal />}
            {/* Pro celebration modal */}
            <ProCelebrationModal />
        </GestureHandlerRootView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
});
