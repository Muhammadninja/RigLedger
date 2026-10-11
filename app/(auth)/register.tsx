import { notify } from '@/utils/alerts';
import { AppText, AppView } from '@/components/ui';
import { useAuthStore } from '@/store';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TouchableOpacity,
} from 'react-native';

export default function RegisterScreen() {
    const router = useRouter();
    const { signUp, loading } = useAuthStore();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [showPass, setShowPass] = useState(false);

    async function handleRegister() {
        if (!email.trim() || !password) {
            notify('Required', 'Please fill in all fields.');
            return;
        }
        if (password !== confirm) {
            notify('Mismatch', 'Passwords do not match.');
            return;
        }
        if (password.length < 6) {
            notify('Too Short', 'Password must be at least 6 characters.');
            return;
        }
        const error = await signUp(email.trim(), password);
        if (error) {
            notify('Registration Failed', error);
        } else {
            notify('Check your email', 'Verify your email then sign in.');
            router.replace('/(auth)/login');
        }
    }

    return (
        <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
                <AppView style={s.logoWrap}>
                    <Ionicons name="speedometer" size={48} color="#2563EB" />
                </AppView>
                <AppText style={s.title}>Create Account</AppText>
                <AppText style={s.subtitle}>Start tracking your trucking expenses</AppText>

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

                <AppText style={s.label}>Password</AppText>
                <AppView style={s.passRow}>
                    <TextInput
                        style={[s.input, s.passInput]}
                        value={password}
                        onChangeText={setPassword}
                        placeholder="Min. 6 characters"
                        placeholderTextColor="#9CA3AF"
                        secureTextEntry={!showPass}
                        autoCapitalize="none"
                    />
                    <TouchableOpacity style={s.eyeBtn} onPress={() => setShowPass((v) => !v)}>
                        <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={20} color="#6B7280" />
                    </TouchableOpacity>
                </AppView>

                <AppText style={s.label}>Confirm Password</AppText>
                <TextInput
                    style={s.input}
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="••••••••"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry={!showPass}
                    autoCapitalize="none"
                />

                <TouchableOpacity style={s.btn} onPress={handleRegister} activeOpacity={0.85} disabled={loading}>
                    <AppText style={s.btnText}>{loading ? 'Creating account…' : 'Create Account'}</AppText>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => router.back()} style={s.switchWrap}>
                    <AppText style={s.switchText}>Already have an account? <AppText style={s.switchLink}>Sign In</AppText></AppText>
                </TouchableOpacity>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const s = StyleSheet.create({
    flex: { flex: 1, backgroundColor: '#FFF' },
    container: { maxWidth: 640, width: '100%', alignSelf: 'center', flexGrow: 1, justifyContent: 'center', padding: 28 },
    logoWrap: { alignItems: 'center', marginBottom: 12 },
    title: { fontSize: 32, fontWeight: '700', textAlign: 'center', color: '#111827', letterSpacing: -1 },
    subtitle: { fontSize: 15, color: '#6B7280', textAlign: 'center', marginBottom: 36, marginTop: 6 },
    label: { fontSize: 12, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8, marginTop: 18 },
    input: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#111827', backgroundColor: '#F9FAFB' },
    passRow: { position: 'relative' },
    passInput: { paddingRight: 50 },
    eyeBtn: { position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' },
    btn: { backgroundColor: '#2563EB', borderRadius: 16, paddingVertical: 17, alignItems: 'center', marginTop: 28, shadowColor: '#2563EB', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
    btnText: { color: '#FFF', fontSize: 17, fontWeight: '800' },
    switchWrap: { alignItems: 'center', marginTop: 24 },
    switchText: { fontSize: 14, color: '#6B7280' },
    switchLink: { color: '#2563EB', fontWeight: '700' },
});
