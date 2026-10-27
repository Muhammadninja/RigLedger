import React, { useState, useEffect } from 'react';
import { Linking, TouchableOpacity } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { AppText } from './AppText';
import { AppView } from './AppView';
import { useAppTheme } from '@/hooks';
import { useExpenseStore } from '@/store/expenseStore';
import { loadReceiptDraft, saveReceiptDraft, clearReceiptDraft } from '@/services/receiptDrafts';
import { uploadReceipt, viewReceipt, deleteReceipt, validateReceipt } from '@/services/receipts';
import type { FlexibleExpense } from '@/types';

/** Failed uploads never alter the expense; the selected input remains retryable. */
export function ReceiptControls({ expense, tripId }: { expense: FlexibleExpense; tripId?: string }) {
    const { C } = useAppTheme();
    const [input, setInput] = useState<{ uri: string; mimeType: string; uploadId: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const userId = useExpenseStore(s => s.userId);
    useEffect(() => {
        let active = true; setInput(null);
        if (userId) void loadReceiptDraft(userId, expense.id).then(draft => { if (active) setInput(draft); }).catch(() => { if (active) setMessage('Unable to restore receipt draft. Expense is preserved.'); });
        return () => { active = false; };
    }, [userId, expense.id]);
    const update = (receipt: FlexibleExpense['receipt']) => {
        const state = useExpenseStore.getState();
        if (state.userId !== userId) throw new Error('Account changed. Reopen the expense.');
        if (tripId) state.updateExpenseInTrip(tripId, expense.id, { receipt });
        else state.updateFlexibleExpense(expense.id, { receipt });
    };
    const run = async (action: () => Promise<void>) => {
        if (busy) return;
        setBusy(true); setMessage('');
        try { await action(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Receipt operation failed. Retry.'); }
        finally { setBusy(false); }
    };
    const pick = (camera: boolean) => run(async () => {
        const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (permission.status !== 'granted') throw new Error('Allow camera or gallery access to attach a receipt.');
        const result = camera ? await ImagePicker.launchCameraAsync({ quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, mediaTypes: ['images'] });
        if (result.canceled) return;
        const asset = result.assets[0];
        const mimeType = asset.mimeType ?? 'image/jpeg';
        if (asset.fileSize) validateReceipt(mimeType, asset.fileSize);
        if (!userId) throw new Error('Sign in first.');
        const draft = await saveReceiptDraft(userId, expense.id, { uri: asset.uri, mimeType, uploadId: `${Date.now()}-${Math.random().toString(36).slice(2)}` });
        setInput(draft);
    });
    if (!userId) return <AppText style={{ color: C.muted }}>Sign in to attach private receipts. The expense stays available locally.</AppText>;
    return <AppView style={{ gap: 12, marginVertical: 20 }}>
        <AppText style={{ color: C.text }}>Private receipt</AppText>
        {expense.receipt ? <>
            <TouchableOpacity disabled={busy} onPress={() => void run(async () => { await Linking.openURL(await viewReceipt(expense.receipt!.path)); })}><AppText style={{ color: C.orange }}>View receipt (link expires in 60 seconds)</AppText></TouchableOpacity>
            <TouchableOpacity disabled={busy} onPress={() => void run(async () => { await deleteReceipt(expense.receipt!.path); update(undefined); })}><AppText style={{ color: C.red }}>Delete receipt file</AppText></TouchableOpacity>
        </> : <>
            <TouchableOpacity disabled={busy} onPress={() => void pick(false)}><AppText style={{ color: C.orange }}>Choose receipt from gallery</AppText></TouchableOpacity>
            <TouchableOpacity disabled={busy} onPress={() => void pick(true)}><AppText style={{ color: C.orange }}>Photograph receipt</AppText></TouchableOpacity>
            {input && <TouchableOpacity disabled={busy} onPress={() => void run(async () => {
                await useExpenseStore.getState().processSyncQueue();
                if (useExpenseStore.getState().syncQueue.length) throw new Error('Expense saved locally. Sync it before uploading; retry when online.');
                const receipt = await uploadReceipt(input.uri, input.mimeType, expense.id, tripId, input.uploadId);
                update(receipt); await clearReceiptDraft(userId, expense.id, input); setInput(null); setMessage('Receipt uploaded.');
            })}><AppText style={{ color: C.orange }}>{busy ? 'Uploading…' : 'Upload / retry selected receipt'}</AppText></TouchableOpacity>}
            <AppText style={{ color: C.muted }}>Save the expense first. Failed uploads preserve it. Selected drafts stay on this device for retry after reopening.</AppText>
        </>}
        {message ? <AppText accessibilityRole="alert" style={{ color: C.muted }}>{message}</AppText> : null}
    </AppView>;
}
