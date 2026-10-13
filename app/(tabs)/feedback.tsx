import React, { useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, AppView, LabeledInput } from '@/components/ui';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useAppTheme } from '@/hooks';

export default function FeedbackScreen() {
    const { C } = useAppTheme();
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState(false);
    const lock = useRef(false);
    const requestId = useRef('');

    async function send() {
        if (lock.current) return;
        setError(''); setSent(false);
        if (!message.trim()) { setError('Write a message before sending.'); return; }
        if (Platform.OS !== 'web') { setError('Please send feedback from the test website.'); return; }
        lock.current = true; setBusy(true);
        try {
            if (!requestId.current) requestId.current = globalThis.crypto.randomUUID();
            const response = await fetch('/api/feedback', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: message.trim(), requestId: requestId.current }),
                signal: AbortSignal.timeout(20000),
            });
            let data;
            try { data = await response.json(); }
            catch { setError("Couldn't send your message. Please try again."); return; }
            if (!response.ok || data.sent !== true) {
                setError(typeof data.error === 'string' ? data.error : "Couldn't send your message. Please try again."); return;
            }
            setMessage(''); requestId.current = ''; setSent(true);
        } catch { setError("Couldn't send your message. Your text is still here. Please try again."); }
        finally { lock.current = false; setBusy(false); }
    }

    return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'left', 'right']}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.container}>
            <AppText style={[s.heading, { color: C.text }]}>Feedback</AppText>
            <AppText style={{ color: C.muted }}>What should we fix or improve?</AppText>
            <AppView style={[s.card, { backgroundColor: C.card, borderColor: C.border }]}>
                <LabeledInput label="Message" colors={C} value={message}
                    onChangeText={value => { setMessage(value); requestId.current = ''; setError(''); setSent(false); }}
                    multiline maxLength={4000} editable={!busy} style={s.input}
                    containerStyle={{ paddingHorizontal: 0, paddingVertical: 0 }}
                    placeholder="Tell us what happened or what you would like to change…" />
                {error ? <AppText accessibilityRole="alert" style={{ color: C.red }}>{error}</AppText> : null}
                {sent ? <AppText accessibilityLiveRegion="polite" style={{ color: C.accentText }}>Message sent. Thank you!</AppText> : null}
                <PrimaryButton label="Send message" onPress={send} loading={busy} />
            </AppView>
        </ScrollView>
    </SafeAreaView>;
}
const s = StyleSheet.create({
    container: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 20, paddingBottom: 32, gap: 16 },
    heading: { fontSize: 28, fontWeight: '700' },
    card: { padding: 20, borderRadius: 16, borderWidth: 1, gap: 12 },
    input: { minHeight: 180, textAlignVertical: 'top' },
});
