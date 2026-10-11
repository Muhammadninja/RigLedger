import { Stack } from 'expo-router';

export default function ModalsLayout() {
    return (
        <Stack screenOptions={{ presentation: 'modal', headerShown: false }}>
            <Stack.Screen name="add-expense" />
            <Stack.Screen name="add-trip" />
            <Stack.Screen name="driver-setup" />
            <Stack.Screen name="settings" options={{ headerShown: true, title: 'Settings' }} />
            <Stack.Screen name="notifications" options={{ headerShown: true, title: 'Notifications' }} />
            <Stack.Screen name="terms" options={{ headerShown: true, title: 'Terms & Conditions' }} />
        </Stack>
    );
}
