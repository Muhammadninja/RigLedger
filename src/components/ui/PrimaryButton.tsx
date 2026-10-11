import { ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';
import { AppText } from './AppText';

export function PrimaryButton({ label, onPress, loading = false }: { label: string; onPress: () => void; loading?: boolean }) {
    const { C } = useAppTheme();
    return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: loading, busy: loading }}
        disabled={loading} onPress={onPress} activeOpacity={0.8} style={[styles.button, { backgroundColor: C.orange, opacity: loading ? 0.7 : 1 }]}>
        {loading ? <ActivityIndicator color="#FFFFFF" /> : null}
        <AppText style={styles.label}>{loading ? 'Saving…' : label}</AppText>
    </TouchableOpacity>;
}
const styles = StyleSheet.create({
    button: { minHeight: 52, borderRadius: 12, padding: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, marginTop: 24 },
    label: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
