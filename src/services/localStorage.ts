import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** Storage failures must be visible: an in-memory edit is not a saved edit. */
export const useStorageHealth = create<{ error: string | null }>(() => ({ error: null }));
let writes: Promise<void> = Promise.resolve();
const pending = new Map<string, { value: string; completion: Promise<void> }>();
export const localStorage = {
    async getItem(key: string) {
        try { await writes; return await AsyncStorage.getItem(key); }
        catch { useStorageHealth.setState({ error: 'Unable to read device storage. Do not close the app until storage is available.' }); return null; }
    },
    setItem(key: string, value: string) {
        const queued = pending.get(key);
        if (queued) { queued.value = value; return queued.completion; }
        const entry = { value, completion: Promise.resolve() };
        pending.set(key, entry);
        writes = writes.then(async () => {
            pending.delete(key);
            try { await AsyncStorage.setItem(key, entry.value); useStorageHealth.setState({ error: null }); }
            catch { useStorageHealth.setState({ error: 'Unable to save on this device. Your latest changes are only in memory. Free storage and make another edit to retry.' }); }
        });
        entry.completion = writes;
        return writes;
    },
    async removeItem(key: string) {
        await writes;
        try { await AsyncStorage.removeItem(key); }
        catch { useStorageHealth.setState({ error: 'Unable to remove saved data from this device.' }); }
    },
};

export const flushLocalWrites = () => writes;
