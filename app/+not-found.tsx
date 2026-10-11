import { useRouter } from 'expo-router';
import { StyleSheet,
    TouchableOpacity,
} from 'react-native';
import { AppText, AppView } from '@/components/ui';

export default function NotFoundScreen() {
    const router = useRouter();

    return (
        <AppView style={styles.container}>
            <AppText style={styles.title}>404</AppText>
            <AppText style={styles.subtitle}>Screen not found</AppText>
            <TouchableOpacity onPress={() => router.replace('/(tabs)')}>
                <AppText style={styles.link}>Go to Dashboard</AppText>
            </TouchableOpacity>
        </AppView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    title: { fontSize: 64, fontWeight: '700' },
    subtitle: { fontSize: 18, color: '#666', marginBottom: 24 },
    link: { color: '#0066CC', fontSize: 16 },
});
