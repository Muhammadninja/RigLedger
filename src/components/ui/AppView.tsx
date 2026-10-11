import React from 'react';
import { View, type ViewProps } from 'react-native';

export type AppViewProps = ViewProps;

/**
 * Drop-in replacement for <View>. Acts as a semantic wrapper that can be
 * extended with global layout/accessibility behaviour in one place.
 */
export function AppView(props: AppViewProps) {
    return <View {...props} />;
}
