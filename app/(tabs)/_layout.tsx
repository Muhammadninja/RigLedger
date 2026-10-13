import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet } from 'react-native';

import { useAppTheme } from '@/hooks';

export default function TabsLayout() {
    const { C } = useAppTheme();

    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarActiveTintColor: C.orange,
                tabBarInactiveTintColor: C.faint,
                tabBarStyle: {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: C.border,
                    elevation: 0,
                    height: Platform.OS === 'ios' ? 88 : 80,
                    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
                    maxWidth: 1080, width: '100%', alignSelf: 'center',
                    paddingTop: Platform.OS === 'ios' ? 0 : 8,
                    backgroundColor: C.navBg,
                },
                tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
            }}
        >
            <Tabs.Screen
                name="index"
                options={{
                    title: 'Dashboard',
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? 'home' : 'home-outline'} size={24} color={color} />
                    ),
                }}
            />
            <Tabs.Screen
                name="history"
                options={{
                    title: 'History',
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? 'map' : 'map-outline'} size={24} color={color} />
                    ),
                }}
            />
            <Tabs.Screen
                name="feedback"
                options={{ title: 'Feedback', tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'chatbubble' : 'chatbubble-outline'} size={24} color={color} /> }}
            />
            <Tabs.Screen
                name="profile"
                options={{
                    title: 'Profile',
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? 'person-circle' : 'person-circle-outline'} size={24} color={color} />
                    ),
                }}
            />
        </Tabs>
    );
}
