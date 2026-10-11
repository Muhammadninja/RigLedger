import { StyleSheet } from 'react-native';
import { AppText, AppView } from '@/components/ui';

export default function NotificationsModal() {
    return (
        <AppView style={styles.container}>
            <AppText style={styles.heading}>Notifications</AppText>
            {/* TODO: Notification list */}
        </AppView>
    );
}

const styles = StyleSheet.create({
    container: { maxWidth: 640, width: '100%', alignSelf: 'center', flex: 1, padding: 16 },
    heading: { fontSize: 22, fontWeight: '700', marginBottom: 16 },
});
