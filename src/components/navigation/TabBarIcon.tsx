import { Ionicons } from '@expo/vector-icons';
import { type ComponentProps } from 'react';

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

export function TabBarIcon({
    name,
    color,
    size = 24,
}: {
    name: IoniconsName;
    color: string;
    size?: number;
}) {
    return <Ionicons name={name} size={size} color={color} />;
}
