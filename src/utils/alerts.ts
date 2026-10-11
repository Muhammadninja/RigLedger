import { Alert, Platform } from 'react-native';
export function notify(title: string, message: string) {
    if (Platform.OS === 'web') window.alert(`${title}\n${message}`);
    else Alert.alert(title, message);
}
export function confirmDelete(message: string, onConfirm: () => void) {
    if (Platform.OS === 'web') { if (window.confirm(message)) onConfirm(); }
    else Alert.alert('Delete', message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onConfirm }]);
}
