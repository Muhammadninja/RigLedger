import React, { useState } from 'react';
import { TextInput, TouchableOpacity } from 'react-native';
import { AppText } from './AppText';
import { AppView } from './AppView';
import { useAppTheme } from '@/hooks';
import { localDate, parseDate } from '@/utils/validation';

export function CalendarDateField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
    const { C } = useAppTheme();
    const [open, setOpen] = useState(false);
    const [month, setMonth] = useState(() => parseDate(value) ?? new Date());
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const offset = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
    return <AppView style={{ gap: 12, marginVertical: 16 }}>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" style={{ color: C.text, padding: 14, borderWidth: 1, borderRadius: 10, borderColor: C.border }} />
        <AppView style={{ flexDirection: 'row', gap: 24 }}>
            {[0, 1].map(days => <TouchableOpacity key={days} style={{ minHeight: 44 }} onPress={() => { const date = new Date(); date.setDate(date.getDate() - days); onChange(localDate(date)); }}><AppText style={{ color: C.orange }}>{days ? 'Yesterday' : 'Today'}</AppText></TouchableOpacity>)}
            <TouchableOpacity style={{ minHeight: 44 }} accessibilityRole="button" accessibilityLabel={`Choose ${label.toLowerCase()}`} onPress={() => setOpen(v => !v)}><AppText style={{ color: C.orange }}>Calendar</AppText></TouchableOpacity>
        </AppView>
        {open && <AppView style={{ borderWidth: 1, borderColor: C.border, padding: 8, borderRadius: 10 }}>
            <AppView style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <TouchableOpacity accessibilityLabel="Previous month" style={{ padding: 12 }} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><AppText style={{ color: C.orange }}>‹</AppText></TouchableOpacity>
                <AppText style={{ color: C.text }}>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</AppText>
                <TouchableOpacity accessibilityLabel="Next month" style={{ padding: 12 }} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><AppText style={{ color: C.orange }}>›</AppText></TouchableOpacity>
            </AppView>
            <AppView style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {Array.from({ length: offset + count }, (_, i) => {
                    const day = i - offset + 1;
                    const date = localDate(new Date(month.getFullYear(), month.getMonth(), day));
                    return <TouchableOpacity key={i} disabled={day < 1} accessibilityRole="button" accessibilityLabel={day > 0 ? date : undefined} onPress={() => { onChange(date); setOpen(false); }} style={{ width: '14.285%', minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: day > 0 && date === value ? C.orangeFaint : 'transparent' }}><AppText style={{ color: C.text }}>{day > 0 ? day : ''}</AppText></TouchableOpacity>;
                })}
            </AppView>
        </AppView>}
    </AppView>;
}
