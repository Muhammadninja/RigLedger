import React, { useRef } from 'react';
import { ScrollView, TouchableOpacity } from 'react-native';
import type { AppColors } from '@/constants';
import { AppText, AppView } from '@/components/ui';

export function WeekBar({ weeks, current, selected, label, onSelect, C, accessibilityLabel }: {
    weeks: number[];
    current: number;
    selected: number;
    label: (epoch: number) => string;
    onSelect: (epoch: number) => void;
    C: AppColors;
    accessibilityLabel: string;
}) {
    const scroll = useRef<ScrollView>(null);
    return <AppView accessibilityLabel={accessibilityLabel} style={{ marginBottom: 16, minWidth: 0 }}>
        <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
            onContentSizeChange={() => { if (selected === current) scroll.current?.scrollToEnd({ animated: false }); }}>
            {[...weeks].sort((a, b) => a - b).map(epoch => <TouchableOpacity key={epoch} accessibilityRole="button" accessibilityLabel={label(epoch)} accessibilityState={{ selected: epoch === selected }}
                onPress={() => onSelect(epoch)} style={{ minHeight: 48, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: epoch === selected ? C.orange : C.border, backgroundColor: epoch === selected ? C.orange : C.card }}>
                <AppText style={{ color: epoch === selected ? '#FFFFFF' : C.text, fontWeight: '700' }}>
                    {label(epoch).replace('Current Week · ', '').split(' · ')[0]}{epoch === current ? ' · Current' : ''}
                </AppText>
            </TouchableOpacity>)}
        </ScrollView>
        <AppText style={{ color: C.muted, fontSize: 12, marginTop: 8 }}>{label(selected)}</AppText>
    </AppView>;
}
