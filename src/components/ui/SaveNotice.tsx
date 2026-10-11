import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
export const useSaveNotice = create<{ message: string | null; show: (message: string) => void }>(set => ({
    message: null, show: message => set({ message }),
}));
export function SaveNotice() {
    const message = useSaveNotice(s => s.message); const { C } = useAppTheme(); const insets = useSafeAreaInsets();
    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => useSaveNotice.setState({ message: null }), 2800);
        return () => clearTimeout(timer);
    }, [message]);
    if (!message) return null;
    return <View pointerEvents="none" style={[styles.notice, { top: insets.top + 12, backgroundColor: C.text }]}>
        <AppText accessibilityRole="alert" style={{ color: C.card, fontSize: 14, fontWeight: '600' }}>{message}</AppText>
    </View>;
}
const styles = StyleSheet.create({ notice: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 14, borderRadius: 12, zIndex: 1000 } });
