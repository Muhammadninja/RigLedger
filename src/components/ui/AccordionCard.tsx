import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
    StyleSheet,
    TouchableOpacity,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import { AppText } from './AppText';
import { AppView } from './AppView';

import type { AppColors } from '@/constants/Colors';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface AccordionCardProps {
    /** Ionicons icon shown in the header badge */
    icon: IoniconName;
    /** Bold section title */
    title: string;
    /** Short one-line summary shown only when collapsed */
    preview: string;
    /** Whether the body is currently visible */
    open: boolean;
    /** Called when the header row is tapped */
    onToggle: () => void;
    /** Section body content */
    children: React.ReactNode;
    colors: AppColors;
    /** Optional override for the outer container */
    style?: StyleProp<ViewStyle>;
}

export function AccordionCard({
    icon,
    title,
    preview,
    open,
    onToggle,
    children,
    colors: C,
    style,
}: AccordionCardProps) {
    return (
        <AppView style={[ss.container, { backgroundColor: C.card, borderColor: C.border }, style]}>
            {/* ── Header ─────────────────────────────────────────── */}
            <TouchableOpacity
                style={ss.header}
                onPress={onToggle}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`${title}, ${open ? 'collapse' : 'expand'}`}
            >
                <AppView style={[ss.iconWrap, { backgroundColor: C.orangeFaint }]}>
                    <Ionicons name={icon} size={19} color={C.orange} />
                </AppView>
                <AppView style={ss.meta}>
                    <AppText style={[ss.title, { color: C.text }]}>{title}</AppText>
                    {!open && (
                        <AppText style={[ss.preview, { color: C.muted }]} numberOfLines={1}>
                            {preview}
                        </AppText>
                    )}
                </AppView>
                <Ionicons
                    name={open ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={C.faint}
                />
            </TouchableOpacity>

            {/* ── Body ───────────────────────────────────────────── */}
            {open && (
                <>
                    <AppView style={[ss.divider, { backgroundColor: C.border }]} />
                    {children}
                </>
            )}
        </AppView>
    );
}

const ss = StyleSheet.create({
    container: {
        borderRadius: 20,
        borderWidth: StyleSheet.hairlineWidth,
        overflow: 'hidden',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
    },
    iconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    meta: { flex: 1 },
    title: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
    preview: { fontSize: 12, marginTop: 2 },
    divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 0 },
});
