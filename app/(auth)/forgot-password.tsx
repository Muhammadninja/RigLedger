import { notify } from '@/utils/alerts';
import { AppText, AppView } from '@/components/ui';
import { useAuthStore } from '@/store';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    TextInput,
    TouchableOpacity,
} from 'react-native';

export default function ForgotPasswordScreen() {
    const router = useRouter();
    const { resetPassword } = useAuthStore();
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);
    const [loading, setLoading] = useState(false);

    async function handleReset() {
        if (!email.trim()) {
            notify('Required', 'Please enter your email address.');
            return;
        }
        setLoading(true);
        const error = await resetPassword(email.trim());
        setLoading(false);
        if (error) {
            notify('Error', error);
        } else {
            setSent(true);
        }
    }

    return (
        <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <AppView style={s.container}>
                <TouchableOpacity style={s.back} onPress={() => router.back()}>
                    <Ionicons name="arrow-back" size={22} color="#111827" />
                </TouchableOpacity>

                <AppView style={s.logoWrap}>
                    <Ionicons name="lock-closed-outline" size={48} color="#2563EB" />
                </AppView>
                <AppText style={s.title}>Reset Password</AppText>
                <AppText style={s.subtitle}>
                    {sent
                        ? 'Check your inbox — we sent a reset link.'
                        : 'Enter your email and we\'ll send you a reset link.'}
                </AppText>

                {!sent && (
                    <>
                        <AppText style={s.label}>Email</AppText>
                        <TextInput
                            style={s.input}
                            value={email}
                            onChangeText={setEmail}
                            placeholder="you@example.com"
                            placeholderTextColor="#9CA3AF"
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                        <TouchableOpacity style={s.btn} onPress={handleReset} activeOpacity={0.85} disabled={loading}>
                            <AppText style={s.btnText}>{loading ? 'Sending…' : 'Send Reset Link'}</AppText>
                        </TouchableOpacity>
                    </>
                )}

                {sent && (
                    <TouchableOpacity style={s.btn} onPress={() => router.replace('/(auth)/login')} activeOpacity={0.85}>
                        <AppText style={s.btnText}>Back to Sign In</AppText>
                    </TouchableOpacity>
                )}
            </AppView>
        </KeyboardAvoidingView>
    );
}

const s = StyleSheet.create({
    flex: { flex: 1, backgroundColor: '#FFF' },
    container: { maxWidth: 640, width: '100%', alignSelf: 'center', flex: 1, justifyContent: 'center', padding: 28 },
    back: { position: 'absolute', top: 56, left: 20, padding: 8 },
    logoWrap: { alignItems: 'center', marginBottom: 12 },
    title: { fontSize: 32, fontWeight: '700', textAlign: 'center', color: '#111827', letterSpacing: -1 },
    subtitle: { fontSize: 15, color: '#6B7280', textAlign: 'center', marginBottom: 36, marginTop: 6, lineHeight: 22 },
    label: { fontSize: 12, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8, marginTop: 18 },
    input: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#111827', backgroundColor: '#F9FAFB' },
    btn: { backgroundColor: '#2563EB', borderRadius: 16, paddingVertical: 17, alignItems: 'center', marginTop: 28, shadowColor: '#2563EB', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
    btnText: { color: '#FFF', fontSize: 17, fontWeight: '800' },
});
