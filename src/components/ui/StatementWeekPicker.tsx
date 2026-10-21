import React, { useMemo, useState } from 'react';
import { FlatList, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AppColors } from '@/constants';
import { AppText, AppView } from '@/components/ui';

export function StatementWeekPicker({ weeks, selected, label, onSelect, C }: {
    weeks: number[];
    selected: number;
    label: (epoch: number) => string;
    onSelect: (epoch: number) => void;
    C: AppColors;
}) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const options = useMemo(() => [...weeks].sort((a, b) => b - a)
        .filter(epoch => label(epoch).toLowerCase().includes(query.trim().toLowerCase())), [weeks, label, query]);
    return <AppView style={{ marginBottom: 16 }}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Choose statement week" accessibilityState={{ expanded: open }}
            onPress={() => { setOpen(!open); setQuery(''); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.card }}>
            <Ionicons name="calendar-outline" size={20} color={C.orange} />
            <AppText style={{ flex: 1, color: C.text, fontWeight: '700' }}>{label(selected)}</AppText>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
        </TouchableOpacity>
        {open && <AppView style={{ marginTop: 8, borderWidth: 1, borderColor: C.border, borderRadius: 12, overflow: 'hidden', backgroundColor: C.card }}>
            <TextInput accessibilityLabel="Search saved weeks" placeholder="Search week number, month or year" placeholderTextColor={C.muted}
                value={query} onChangeText={setQuery} autoCorrect={false}
                style={{ minHeight: 48, padding: 14, color: C.text, borderBottomWidth: 1, borderBottomColor: C.border }} />
            <FlatList data={options} keyExtractor={epoch => String(epoch)} style={{ maxHeight: 240 }} nestedScrollEnabled keyboardShouldPersistTaps="handled"
                initialNumToRender={6} windowSize={3}
                ListEmptyComponent={<AppText style={{ padding: 16, color: C.muted }}>No matching saved weeks.</AppText>}
                renderItem={({ item }) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={label(item)} accessibilityState={{ selected: item === selected }}
                    onPress={() => { onSelect(item); setOpen(false); setQuery(''); }}
                    style={{ minHeight: 48, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: item === selected ? C.orangeFaint : C.card }}>
                    <AppText style={{ flex: 1, color: C.text }}>{label(item)}</AppText>
                    {item === selected && <Ionicons name="checkmark" size={18} color={C.orange} />}
                </TouchableOpacity>} />
        </AppView>}
    </AppView>;
}
