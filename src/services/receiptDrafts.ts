import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
export type ReceiptDraft = { uri: string; mimeType: string; uploadId: string };
const key = (userId: string, expenseId: string) => `rigledger-receipt-draft:${userId}:${expenseId}`;
export async function saveReceiptDraft(userId: string, expenseId: string, draft: ReceiptDraft) {
    let uri = draft.uri;
    if (Platform.OS === 'web') {
        const blob = await (await fetch(uri)).blob();
        uri = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob);
        });
    } else {
        const directory = `${FileSystem.documentDirectory}receipt-drafts/${userId}/`;
        await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
        uri = `${directory}${draft.uploadId}`;
        await FileSystem.copyAsync({ from: draft.uri, to: uri });
    }
    const saved = { ...draft, uri };
    // Unlike the ledger's user-facing health wrapper, staging must throw on quota.
    await AsyncStorage.setItem(key(userId, expenseId), JSON.stringify(saved));
    return saved;
}
export async function loadReceiptDraft(userId: string, expenseId: string): Promise<ReceiptDraft | null> {
    const json = await AsyncStorage.getItem(key(userId, expenseId));
    return json ? JSON.parse(json) : null;
}
export async function clearReceiptDraft(userId: string, expenseId: string, draft?: ReceiptDraft) {
    await AsyncStorage.removeItem(key(userId, expenseId));
    if (Platform.OS !== 'web' && draft?.uri.startsWith(`${FileSystem.documentDirectory}receipt-drafts/${userId}/`)) await FileSystem.deleteAsync(draft.uri, { idempotent: true });
}
export async function clearAccountReceiptDrafts(userId: string) {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(`rigledger-receipt-draft:${userId}:`));
    await AsyncStorage.multiRemove(keys);
    if (Platform.OS !== 'web') await FileSystem.deleteAsync(`${FileSystem.documentDirectory}receipt-drafts/${userId}/`, { idempotent: true });
}
