import { lockAccount, unlockAccount } from '../store/accountLocks';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { clearAccountReceiptDrafts } from './receiptDrafts';
import { supabase } from './supabase';
import { useExpenseStore } from '../store/expenseStore';
import { useAuthStore } from '../store/authStore';
import { flushLocalWrites } from './localStorage';

export function accountExport() {
    const state = useExpenseStore.getState();
    if (state.userId && !state.cloudLoaded) throw new Error('Load complete cloud history before exporting.');
    return JSON.stringify({ format: 'rigledger-account-v1', exportedAt: new Date().toISOString(), profile: state.profile, driverInfo: state.driverInfo, fixedExpenses: state.fixedExpenses, trips: state.trips, expenses: state.flexibleExpenses, pendingChanges: state.syncQueue.length }, null, 2);
}
export async function deleteAccount(confirmation: string) {
    const state = useExpenseStore.getState();
    const userId = state.userId;
    if (!userId) throw new Error('Sign in first.');
    if (state.syncQueue.length || state.isSyncing) throw new Error('Sync or export pending edits before deleting your account.');
    lockAccount(userId);
    try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error('Sign in again.');
    const base = process.env.EXPO_PUBLIC_API_URL ?? '';
    if (Platform.OS !== 'web' && !base) throw new Error('Native account API URL is not configured.');
    const result = await fetch(`${base}/api/account`, { method: 'POST', headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmation }) });
    if (!result.ok) throw new Error('Deletion incomplete. Retry when online; contact support if it persists.');
    // A response for the old account must not sign out a newly selected account.
    const stillActive = useExpenseStore.getState().userId === userId;
    if (stillActive) useExpenseStore.getState().setUserId(null);
    useExpenseStore.setState(current => ({ accounts: Object.fromEntries(Object.entries(current.accounts).filter(([id]) => id !== userId)) }));
    await clearAccountReceiptDrafts(userId);
    await flushLocalWrites();
    if (stillActive) await useAuthStore.getState().signOut();
    } finally { unlockAccount(userId); }
}

export async function shareAccountExport() {
    const json = accountExport();
    if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'rigledger-account.json'; anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
        if (!await Sharing.isAvailableAsync()) throw new Error('Sharing is unavailable on this device.');
        const path = `${FileSystem.cacheDirectory}rigledger-account-${Date.now()}.json`;
        await FileSystem.writeAsStringAsync(path, json);
        try { await Sharing.shareAsync(path, { mimeType: 'application/json' }); }
        finally { await FileSystem.deleteAsync(path, { idempotent: true }); }
    }
}
