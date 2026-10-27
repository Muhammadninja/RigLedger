import React, { useEffect, useState } from 'react';
import { ScrollView, TextInput, TouchableOpacity, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/ui';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useAppTheme } from '@/hooks';
import { consumeAuthLink } from '@/services/authCallback';
import { supabase } from '@/services/supabase';

export default function ResetPassword() {
    const { C } = useAppTheme();
    const router = useRouter();
    const link = Linking.useURL();
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!link) return;
        void consumeAuthLink(link).then(() => {
            if (Platform.OS === 'web') window.history.replaceState({}, '', window.location.pathname);
        }).catch(e => setError(e.message));
    }, [link]);
    return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 28, gap: 20, maxWidth: 600, width: '100%', alignSelf: 'center' }} style={{ backgroundColor: C.bg }}>
        <AppText style={{ color: C.text, fontSize: 24 }}>Set a new password</AppText>
        <TextInput accessibilityLabel="New password" secureTextEntry value={password} onChangeText={setPassword} placeholder="At least 8 characters" style={{ color: C.text, borderColor: C.border, borderWidth: 1, padding: 16 }} />
        {error ? <AppText accessibilityRole="alert" style={{ color: C.red }}>{error}</AppText> : null}
        <PrimaryButton label="Update password" loading={busy} onPress={async () => {
            if (busy) return;
            if (password.length < 8) { setError('Use at least 8 characters.'); return; }
            setBusy(true);
            try {
                const { error } = await supabase.auth.updateUser({ password });
                if (error) throw error;
                setPassword(''); router.replace('/(tabs)/profile');
            } catch { setError('Unable to change password. Request a new link and retry.'); }
            finally { setBusy(false); }
        }} />
        <TouchableOpacity onPress={() => router.replace('/(auth)/forgot-password')}><AppText style={{ color: C.orange }}>Request another link</AppText></TouchableOpacity>
    </ScrollView>;
}
