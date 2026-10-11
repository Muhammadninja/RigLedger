import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
    StyleSheet,
    TouchableOpacity,
    type TouchableOpacityProps,
} from 'react-native';
import { AppText } from './AppText';
import { AppView } from './AppView';

import type { AppColors } from '@/constants/Colors';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface SettingsListRowProps extends Omit<TouchableOpacityProps, 'style' | 'children'> {
    /** Ionicons icon name shown inside the colored badge */
    icon: IoniconName;
    /** Background color of the icon badge */
    iconBg: string;
    /** Tint color of the icon */
    iconColor: string;
    /** Row label text */
    label: string;
    /** Render a hairline divider below this row (default: true) */
    showDivider?: boolean;
    colors: AppColors;
}

export function SettingsListRow({
    icon,
    iconBg,
    iconColor,
    label,
    showDivider = true,
    colors: C,
    ...touchableProps
}: SettingsListRowProps) {
    return (
        <>
            <TouchableOpacity
                style={ss.row}
                activeOpacity={0.7}
                accessibilityRole="button"
                {...touchableProps}
            >
                <AppView style={[ss.iconWrap, { backgroundColor: iconBg }]}>
                    <Ionicons name={icon} size={19} color={iconColor} />
                </AppView>
                <AppText style={[ss.label, { color: C.text }]}>{label}</AppText>
                <Ionicons name="chevron-forward" size={16} color={C.faint} />
            </TouchableOpacity>
            {showDivider && <AppView style={[ss.divider, { backgroundColor: C.border }]} />}
        </>
    );
}

const ss = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    iconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    label: { flex: 1, fontSize: 15, fontWeight: '600' },
    divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
});
