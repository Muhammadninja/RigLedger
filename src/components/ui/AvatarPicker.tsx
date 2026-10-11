import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
    Image,
    StyleSheet,
    TouchableOpacity,
    type StyleProp,
    type TouchableOpacityProps,
    type ViewStyle,
} from 'react-native';
import { AppText } from './AppText';
import { AppView } from './AppView';

import type { AppColors } from '@/constants/Colors';

export interface AvatarPickerProps extends Omit<TouchableOpacityProps, 'style' | 'children'> {
    /** Remote or local URI of the chosen photo */
    uri?: string;
    /** Two-letter fallback shown when no photo is set */
    initials: string;
    /** Diameter of the avatar in dp (default: 64) */
    size?: number;
    colors: AppColors;
    style?: StyleProp<ViewStyle>;
}

export function AvatarPicker({
    uri,
    initials,
    size = 64,
    colors: C,
    style,
    ...touchableProps
}: AvatarPickerProps) {
    const radius = size / 2;
    const badgeSize = Math.round(size * 0.32);
    const badgeRadius = badgeSize / 2;

    return (
        <TouchableOpacity
            style={[ss.wrap, style]}
            activeOpacity={0.8}
            accessibilityLabel="Change profile photo"
            accessibilityRole="button"
            {...touchableProps}
        >
            {uri ? (
                <Image
                    source={{ uri }}
                    style={{ width: size, height: size, borderRadius: radius }}
                />
            ) : (
                <AppView
                    style={[
                        ss.fallback,
                        { width: size, height: size, borderRadius: radius, backgroundColor: C.orange },
                    ]}
                >
                    <AppText style={[ss.initials, { fontSize: size * 0.35 }]}>{initials}</AppText>
                </AppView>
            )}

            <AppView
                style={[
                    ss.badge,
                    {
                        width: badgeSize,
                        height: badgeSize,
                        borderRadius: badgeRadius,
                        backgroundColor: C.orange,
                        borderColor: C.card,
                    },
                ]}
            >
                <Ionicons name="camera" size={badgeSize * 0.5} color="#FFF" />
            </AppView>
        </TouchableOpacity>
    );
}

const ss = StyleSheet.create({
    wrap: { position: 'relative' },
    fallback: { alignItems: 'center', justifyContent: 'center' },
    initials: { fontWeight: '900', color: '#FFF' },
    badge: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
    },
});
