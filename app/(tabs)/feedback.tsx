import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, AppView, LabeledInput } from '@/components/ui';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useAppTheme } from '@/hooks';

type Receipt = { id: number; token: string; title: string };
type Conversation = { status: string; moreMessages?: boolean; messages: { id: number; author: string; text: string; date: string }[] };
const storageKey = 'rigledger-feedback-receipts';

export default function FeedbackScreen() {
    const { C } = useAppTheme();
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [code, setCode] = useState('');
    const [kind, setKind] = useState<'bug' | 'feature'>('bug');
    const [receipts, setReceipts] = useState<Receipt[]>([]);
    const [selected, setSelected] = useState<Receipt | null>(null);
    const [conversation, setConversation] = useState<Conversation | null>(null);
    const [busy, setBusy] = useState(false);
    const [enabled, setEnabled] = useState<boolean | null>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const lock = useRef(false);
    const requestId = useRef('');
    const selection = useRef(0);

    async function api(method: string, body?: object, receipt?: Receipt) {
        if (Platform.OS !== 'web') throw new Error('Feedback is available on the test website.');
        const response = await fetch(`/api/feedback${method === 'GET' && receipt ? `?ticket=${receipt.id}` : ''}`, {
            method, headers: { 'Content-Type': 'application/json', ...(receipt ? { Authorization: `Bearer ${receipt.token}` } : { 'X-Tester-Code': code }) },
            body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
        });
        let data; try { data = await response.json(); } catch { throw new Error('Feedback is not available on this server yet. Your text has not been sent.'); }
        if (!response.ok) throw new Error(data.error || 'Unable to send. Please retry.');
        return data;
    }

    useEffect(() => {
        let active = true;
        AsyncStorage.getItem(storageKey).then(raw => {
            if (!active || !raw) return;
            const data = JSON.parse(raw);
            if (Array.isArray(data)) setReceipts(data.filter(item => Number.isSafeInteger(item.id) && typeof item.token === 'string' && typeof item.title === 'string'));
        }).catch(() => { if (active) setError('Unable to load saved conversations on this device.'); });
        if (Platform.OS === 'web') {
            fetch('/api/feedback').then(res => res.json()).then(data => { if (active) setEnabled(data.enabled === true); }).catch(() => { if (active) setEnabled(false); });
        } else setEnabled(false);
        return () => { active = false; selection.current++; };
    }, []);

    async function open(receipt: Receipt) {
        const version = ++selection.current;
        setSelected(receipt); setConversation(null); setError(''); setNotice('');
        try { const data = await api('GET', undefined, receipt); if (version === selection.current) setConversation(data); }
        catch (e) { if (version === selection.current) setError(e instanceof Error ? e.message : 'Unable to load replies.'); }
    }

    async function send() {
        if (lock.current) return;
        setError(''); setNotice('');
        if (enabled !== true) { setError('Feedback inbox is not connected yet. Your message has not been sent.'); return; }
        if (!message.trim() || (!selected && !title.trim())) { setError(selected ? 'Write a reply before sending.' : 'Add a title and describe what happened.'); return; }
        if (!selected && !code.trim()) { setError('Enter the tester access code provided by the owner.'); return; }
        lock.current = true; setBusy(true);
        if (!requestId.current) requestId.current = globalThis.crypto.randomUUID();
        try {
            if (selected) {
                await api('POST', { ticket: selected.id, message, requestId: requestId.current }, selected);
                setMessage(''); requestId.current = ''; await open(selected); setNotice('Message sent.');
            } else {
                const receipt: Receipt = await api('POST', { title, message, kind, requestId: requestId.current });
                const next = [receipt, ...receipts.filter(item => item.id !== receipt.id)];
                setReceipts(next);
                setMessage(''); setTitle(''); setCode(''); requestId.current = '';
                await open(receipt);
                try { await AsyncStorage.setItem(storageKey, JSON.stringify(next)); setNotice(`Report #${receipt.id} sent. The team can reply here.`); }
                catch { setError(`Report #${receipt.id} was sent, but this device could not save access to its conversation. Keep this page open.`); }
            }
        } catch (e) { setError(e instanceof Error ? e.message : 'Network unavailable. Please retry.'); }
        finally { lock.current = false; setBusy(false); }
    }

    return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'left', 'right']}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.container}>
            <AppText style={[s.heading, { color: C.text }]}>Tester Feedback</AppText>
            <AppText style={{ color: C.muted }}>Report a problem or suggest an improvement. Use test data; do not include passwords, receipts or financial details.</AppText>
            {enabled === null ? <AppText style={{ color: C.muted }}>Connecting to feedback…</AppText> : enabled === false ? <AppText accessibilityRole="alert" style={{ color: C.muted }}>Feedback inbox is not connected yet. Messages cannot be sent.</AppText> : null}
            <AppView style={[s.card, { backgroundColor: C.card, borderColor: C.border }]}>
                {selected ? <>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="New report" disabled={busy} style={s.action} onPress={() => { selection.current++; setSelected(null); setConversation(null); setMessage(''); setError(''); setNotice(''); requestId.current = ''; }}><AppText style={{ color: C.accentText }}>← New report</AppText></TouchableOpacity>
                    <AppText style={[s.title, { color: C.text }]}>{selected.title}</AppText>
                    <AppText style={{ color: C.muted }}>#{selected.id} · {conversation?.status === 'closed' ? 'Closed' : 'Open'}</AppText>
                    {conversation ? conversation.messages.map(item => <AppView key={item.id} style={[s.bubble, { backgroundColor: item.author === 'You' ? C.cardAlt : C.orangeFaint }]}>
                        <AppText style={{ color: C.muted }}>{item.author} · {new Date(item.date).toLocaleDateString('en-US')}</AppText>
                        <AppText style={{ color: C.text }}>{item.text}</AppText>
                    </AppView>) : !error ? <AppText style={{ color: C.muted }}>Loading conversation…</AppText> : null}
                    {conversation?.moreMessages ? <AppText style={{ color: C.muted }}>Showing the first 100 replies. Contact the owner for the full thread.</AppText> : null}
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh replies" disabled={busy} style={s.action} onPress={() => open(selected)}><AppText style={{ color: C.accentText }}>Refresh replies</AppText></TouchableOpacity>
                </> : <>
                    <AppText style={[s.title, { color: C.text }]}>What would you like to report?</AppText>
                    <AppView style={s.types}>{(['bug', 'feature'] as const).map(value => <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected: kind === value }} disabled={busy} onPress={() => { setKind(value); requestId.current = ''; }} style={[s.type, { borderColor: kind === value ? C.orange : C.border, backgroundColor: kind === value ? C.orangeFaint : C.card }]}><AppText style={{ color: C.text }}>{value === 'bug' ? 'Problem' : 'Suggestion'}</AppText></TouchableOpacity>)}</AppView>
                    <LabeledInput label="Report title" colors={C} value={title} onChangeText={value => { setTitle(value); requestId.current = ''; }} maxLength={120} editable={!busy} placeholder="Example: expense total is incorrect" />
                    <LabeledInput label="Tester access code" colors={C} value={code} onChangeText={setCode} secureTextEntry autoCapitalize="none" autoCorrect={false} editable={!busy} placeholder="Provided by the owner" />
                </>}
                <LabeledInput label={selected ? 'Reply' : 'Your message'} colors={C} value={message} onChangeText={value => { setMessage(value); requestId.current = ''; }} multiline maxLength={4000} editable={!busy} style={{ minHeight: 140, textAlignVertical: 'top' }} placeholder="Which screen? What did you do? What happened, and what did you expect?" />
                {error ? <AppText accessibilityRole="alert" style={{ color: C.red }}>{error}</AppText> : null}
                {notice ? <AppText accessibilityLiveRegion="polite" style={{ color: C.accentText }}>{notice}</AppText> : null}
                <PrimaryButton label={selected ? 'Send reply' : 'Send report'} onPress={send} loading={busy} />
                <AppText style={{ color: C.muted, marginTop: 12 }}>Sent reports go to the private development inbox. Replies are shown here. Fixes are reviewed and tested before release.</AppText>
            </AppView>
            <AppText style={[s.title, { color: C.text }]}>Your conversations</AppText>
            {!receipts.length ? <AppText style={{ color: C.muted }}>No reports sent from this browser yet.</AppText> : receipts.map(receipt => <TouchableOpacity key={receipt.id} accessibilityRole="button" accessibilityLabel={`Open report ${receipt.id}`} disabled={busy} onPress={() => open(receipt)} style={[s.card, { backgroundColor: C.card, borderColor: C.border }]}><AppText style={{ color: C.text }}>#{receipt.id} · {receipt.title}</AppText></TouchableOpacity>)}
            <AppText style={{ color: C.muted }}>Conversation access is saved on this device. Clearing browser data removes access to your threads.</AppText>
        </ScrollView>
    </SafeAreaView>;
}
const s = StyleSheet.create({
    container: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 20, paddingBottom: 32, gap: 16 },
    heading: { fontSize: 28, fontWeight: '700' }, title: { fontSize: 18, fontWeight: '700' },
    card: { padding: 20, borderRadius: 16, borderWidth: 1, gap: 8 },
    types: { flexDirection: 'row', gap: 12 }, type: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    action: { minHeight: 48, justifyContent: 'center' }, bubble: { padding: 14, borderRadius: 12, gap: 8 },
});
