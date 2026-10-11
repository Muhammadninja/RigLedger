import React from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';

import { useAppTheme } from '@/hooks';

export type AppTextProps = TextProps;

/**
 * Maps React Native fontWeight values to the correct Plus Jakarta Sans variant.
 * Android ignores fontWeight when a custom fontFamily is set, so the weight
 * must be encoded in the fontFamily name itself.
 */
const WEIGHT_TO_FAMILY: Record<string, string> = {
    '200': 'PlusJakartaSans_200ExtraLight',
    '300': 'PlusJakartaSans_300Light',
    '400': 'PlusJakartaSans_400Regular',
    'normal': 'PlusJakartaSans_400Regular',
    '500': 'PlusJakartaSans_500Medium',
    '600': 'PlusJakartaSans_600SemiBold',
    '700': 'PlusJakartaSans_700Bold',
    'bold': 'PlusJakartaSans_700Bold',
    '800': 'PlusJakartaSans_700Bold',
    '900': 'PlusJakartaSans_700Bold', // PJS max is 800 — map 900 → ExtraBold
};

/**
 * Drop-in replacement for <Text>.
 * - Applies the current theme's default text colour automatically.
 * - Automatically picks the correct Plus Jakarta Sans variant based on
 *   the `fontWeight` in the supplied `style` prop (works on Android & iOS).
 * - Override `fontFamily` explicitly in `style` to bypass the mapping.
 */
export function AppText({ style, ...props }: AppTextProps) {
    const { C } = useAppTheme();

    // Flatten the style array so we can read fontWeight
    const flat = StyleSheet.flatten(style) ?? {};
    const fontSize = Math.max(12, flat.fontSize ?? 14);
    const { fontWeight, fontFamily: explicitFamily, ...restStyle } = flat;

    // Only auto-map if the caller hasn't already set a fontFamily
    const fontFamily =
        explicitFamily ??
        WEIGHT_TO_FAMILY[fontWeight ? String(fontWeight) : '400'] ??
        'PlusJakartaSans_400Regular';

    return (
        <Text
            style={[{ color: C.text }, restStyle, { fontFamily, fontSize, color: flat.color === C.orange ? C.accentText : (flat.color ?? C.text), lineHeight: flat.lineHeight ?? Math.round(fontSize * 1.4) }]}
            {...props}
        />
    );
}
