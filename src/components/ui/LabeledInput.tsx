import React from 'react';
import {
    StyleSheet,
    TextInput,
    type StyleProp,
    type TextInputProps,
    type ViewStyle,
} from 'react-native';
import { AppText } from './AppText';
import { AppView } from './AppView';

import type { AppColors } from '@/constants/Colors';

export interface LabeledInputProps extends TextInputProps {
    /** All-caps label displayed above the input */
    label: string;
    colors: AppColors;
    /** Optional override for the field group container */
    containerStyle?: StyleProp<ViewStyle>;
}

export function LabeledInput({
    label,
    colors: C,
    containerStyle,
    style,
    ...inputProps
}: LabeledInputProps) {
    return (
        <AppView style={[ss.container, containerStyle]}>
            <AppText style={[ss.label, { color: C.muted }]}>{label}</AppText>
            <TextInput accessibilityLabel={label}
                style={[
                    ss.input,
                    { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text },
                    style,
                ]}
                placeholderTextColor={C.placeholder}
                {...inputProps}
            />
        </AppView>
    );
}

const ss = StyleSheet.create({
    container: { paddingHorizontal: 16, paddingVertical: 12 },
    label: {
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 0,
        marginBottom: 8,
    },
    input: {
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 14,
        paddingVertical: 14,
        fontSize: 16,
        fontWeight: '500',
    },
});
