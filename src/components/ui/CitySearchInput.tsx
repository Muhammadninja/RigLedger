import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useRef, useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    type TextInputProps,
} from 'react-native';

import type { AppColors } from '@/constants/Colors';
import { AppText } from './AppText';
import { AppView } from './AppView';

// ─── Nominatim result shape (subset we need) ─────────────────────────────────

interface NominatimResult {
    place_id: number;
    display_name: string;
    address: {
        city?: string;
        town?: string;
        village?: string;
        county?: string;
        state?: string;
        country_code?: string;
    };
}

/** Formats a Nominatim result as "City, State" */
function formatPlace(r: NominatimResult): string {
    const city = r.address.city ?? r.address.town ?? r.address.village ?? r.address.county ?? '';
    const state = r.address.state ?? '';
    if (city && state) return `${city}, ${state}`;
    if (city) return city;
    if (state) return state;
    // Fallback: first two comma-separated parts of display_name
    const parts = r.display_name.split(',');
    return parts.slice(0, 2).map(s => s.trim()).join(', ');
}

// ─── Props ────────────────────────────────────────────────────────────────────

export interface CitySearchInputProps extends Omit<TextInputProps, 'value' | 'onChangeText'> {
    /** Controlled value – the confirmed "City, State" string */
    value: string;
    /** Called with the confirmed "City, State" when user picks a suggestion */
    onSelect: (place: string) => void;
    colors: AppColors;
    label?: string;
    pinColor?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function CitySearchInput({
    value,
    onSelect,
    colors: C,
    label,
    pinColor,
    placeholder = 'Search city…',
    ...inputProps
}: CitySearchInputProps) {
    const [query, setQuery] = useState(value);
    const [results, setResults] = useState<NominatimResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const search = useCallback((text: string) => {
        setQuery(text);
        onSelect(text); // Keep manual entry available when search is offline.

        if (debounceRef.current) clearTimeout(debounceRef.current);
        if (text.trim().length < 2) { setResults([]); setOpen(false); return; }

        debounceRef.current = setTimeout(async () => {
            setLoading(true);
            try {
                const url =
                    `https://nominatim.openstreetmap.org/search` +
                    `?q=${encodeURIComponent(text)}` +
                    `&countrycodes=us` +
                    `&format=json` +
                    `&addressdetails=1` +
                    `&limit=6` +
                    `&featuretype=city`;
                const res = await fetch(url, {
                    headers: { 'Accept-Language': 'en-US,en', 'User-Agent': 'RigLedger/1.0' },
                });
                const data: NominatimResult[] = await res.json();
                // Keep only US results with a recognisable place name
                const filtered = data.filter(
                    r => r.address.country_code === 'us' && (r.address.city || r.address.town || r.address.village)
                );
                setResults(filtered);
                setOpen(filtered.length > 0);
            } catch {
                setResults([]);
            } finally {
                setLoading(false);
            }
        }, 350);
    }, [onSelect]);

    function pick(r: NominatimResult) {
        const place = formatPlace(r);
        setQuery(place);
        onSelect(place);
        setResults([]);
        setOpen(false);
    }

    const iconColor = pinColor ?? C.orange;

    return (
        <AppView>
            {label && (
                <AppText style={[ss.label, { color: C.muted }]}>{label}</AppText>
            )}

            {/* Text field */}
            <AppView style={[ss.inputRow, { backgroundColor: C.inputBg, borderColor: value ? C.orange : C.inputBorder }]}>
                <Ionicons name="location-sharp" size={18} color={iconColor} style={ss.pin} />
                <TextInput
                    style={[ss.input, { color: C.text }]}
                    value={query}
                    onChangeText={search}
                    placeholder={placeholder}
                    placeholderTextColor={C.placeholder}
                    returnKeyType="search"
                    autoCorrect={false}
                    {...inputProps}
                />
                {loading && <ActivityIndicator size="small" color={C.orange} style={ss.spinner} />}
                {!loading && query.length > 0 && (
                    <TouchableOpacity onPress={() => { setQuery(''); onSelect(''); setResults([]); setOpen(false); }}>
                        <Ionicons name="close-circle" size={17} color={C.faint} style={ss.clear} />
                    </TouchableOpacity>
                )}
            </AppView>

            {/* Dropdown */}
            {open && (
                <AppView style={[ss.dropdown, { backgroundColor: C.card, borderColor: C.border, shadowColor: C.shadow }]}>
                    {results.map((r, idx) => {
                        const place = formatPlace(r);
                        return (
                            <React.Fragment key={r.place_id}>
                                <TouchableOpacity style={ss.option} onPress={() => pick(r)} activeOpacity={0.75}>
                                    <Ionicons name="location-outline" size={15} color={C.orange} style={ss.optionPin} />
                                    <AppText style={[ss.optionText, { color: C.text }]}>{place}</AppText>
                                </TouchableOpacity>
                                {idx < results.length - 1 && (
                                    <AppView style={[ss.divider, { backgroundColor: C.border }]} />
                                )}
                            </React.Fragment>
                        );
                    })}
                </AppView>
            )}
        </AppView>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const ss = StyleSheet.create({
    label: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.7,
        marginBottom: 8,
        marginTop: 18,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 14,
        borderWidth: 1.5,
        paddingHorizontal: 14,
        paddingVertical: 2,
    },
    pin: { marginRight: 8 },
    clear: { marginLeft: 6 },
    spinner: { marginLeft: 6 },
    input: { flex: 1, fontSize: 16, fontWeight: '500', paddingVertical: 13 },

    dropdown: {
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
        marginTop: 4,
        overflow: 'hidden',
        shadowOpacity: 0.08,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
        zIndex: 999,
    },
    option: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 13 },
    optionPin: { marginRight: 10 },
    optionText: { fontSize: 15, fontWeight: '500' },
    divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 14 },
});
