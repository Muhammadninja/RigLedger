import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useSaveNotice } from '@/components/ui/SaveNotice';
import { flushLocalWrites, useStorageHealth } from '@/services/localStorage';
import { localDate, parseDate, parseNumber, money } from '@/utils/validation';
import { AppText, AppView, CitySearchInput } from '@/components/ui';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TouchableOpacity,
} from 'react-native';

import { useAppTheme } from '@/hooks';
import type { Trip } from '@/types';
import { useExpenseStore } from '@/store';

export default function AddTripModal() {
    const router = useRouter();
    const { C } = useAppTheme();
    const { tripId, weekStart } = useLocalSearchParams<{ tripId?: string; weekStart?: string }>();

    const addTrip = useExpenseStore((s) => s.addTrip);
    const updateTrip = useExpenseStore((s) => s.updateTrip);
    const trips = useExpenseStore((s) => s.trips);

    const saving = useRef(false);
    const [submitting, setSubmitting] = useState(false);
    async function finishSave() {
        await flushLocalWrites();
        if (!useStorageHealth.getState().error) useSaveNotice.getState().show('Trip saved');
        // Keep the disabled modal over underlying actions through a double tap.
        await new Promise(resolve => setTimeout(resolve, 400));
        router.back();
    }
    const [error, setError] = useState('');
    const isEdit = Boolean(tripId);
    const existing = isEdit ? trips.find((t) => t.id === tripId) : undefined;

    const [pickup, setPickup] = useState(existing?.pickup ?? '');
    const [destination, setDestination] = useState(existing?.destination ?? '');
    const [loadNumber, setLoadNumber] = useState(existing?.loadNumber ?? '');
    const [notes, setNotes] = useState(existing?.notes ?? '');
    const [date, setDate] = useState(
        existing ? existing.calendarDate ?? localDate(new Date(existing.date)) : localDate()
    );
    const [grossPay, setGrossPay] = useState(
        existing?.grossPay != null ? String(existing.grossPay) : ''
    );

    const [grossPayMeaning, setGrossPayMeaning] = useState<NonNullable<Trip['grossPayMeaning']>>(existing?.grossPayMeaning ?? (existing ? 'unknown' : 'carrierRevenue'));
    const [payableMiles, setPayableMiles] = useState(existing?.payableMiles != null ? String(existing.payableMiles) : '');
    const assignedWeek = existing?.workWeekStart ?? (weekStart && parseDate(weekStart) ? weekStart : undefined);

    // Distance tracking
    const [distanceMethod, setDistanceMethod] = useState<'manual' | 'odometer'>(
        existing?.distanceTrackingMethod ?? 'manual'
    );
    const [totalMilesInput, setTotalMilesInput] = useState(
        existing?.distanceTrackingMethod === 'manual' && existing.totalMiles
            ? String(existing.totalMiles)
            : ''
    );
    const [odometerStart, setOdometerStart] = useState(
        existing?.odometerStart != null ? String(existing.odometerStart) : ''
    );
    const [odometerEnd, setOdometerEnd] = useState(
        existing?.odometerEnd != null ? String(existing.odometerEnd) : ''
    );

    const computedMiles =
        distanceMethod === 'odometer'
            ? Math.max(0, (parseNumber(odometerEnd) || 0) - (parseNumber(odometerStart) || 0))
            : parseNumber(totalMilesInput) || 0;

    function handleSave() {
        if (saving.current) return;
        setError('');
        const tripDate = parseDate(date);
        if (!tripDate) { setError('Enter a valid date: YYYY-MM-DD.'); return; }
        if (isEdit && !existing) { setError('This trip no longer exists.'); return; }
        if (grossPay.trim() && !Number.isFinite(parseNumber(grossPay))) { setError('Enter a valid nonnegative USD amount with up to two decimals.'); return; }
        if (distanceMethod === 'manual' && !Number.isFinite(parseNumber(totalMilesInput))) { setError('Enter valid nonnegative miles.'); return; }
        if (!pickup.trim() && !destination.trim()) {
            setError('Please enter at least a pickup or destination city.');
            return;
        }

        if (distanceMethod === 'odometer') {
            const start = parseNumber(odometerStart);
            const end = parseNumber(odometerEnd);
            if (isNaN(start) || isNaN(end)) {
                setError('Please enter both start and end odometer readings.');
                return;
            }
            if (end < start) {
                setError('End odometer must be greater than or equal to start odometer.');
                return;
            }
        }

        const name =
            pickup && destination ? `${pickup} → ${destination}` :
                pickup ? `From ${pickup}` :
                    `To ${destination}`;

        if (payableMiles.trim() && !Number.isFinite(parseNumber(payableMiles))) { setError('Enter valid payable miles.'); return; }
        const payload = {
            calendarDate: date, grossPayMeaning, payableMiles: payableMiles.trim() ? parseNumber(payableMiles) : undefined,
            name,
            pickup: pickup.trim() || undefined,
            destination: destination.trim() || undefined,
            loadNumber: loadNumber.trim() || undefined,
            notes: notes.trim() || undefined,
            date: tripDate.toISOString(),
            workWeekStart: assignedWeek,
            grossPay: grossPay.trim() ? money(parseNumber(grossPay)) : undefined,
            distanceTrackingMethod: distanceMethod,
            totalMiles: computedMiles,
            odometerStart: distanceMethod === 'odometer' ? parseNumber(odometerStart) : undefined,
            odometerEnd: distanceMethod === 'odometer' ? parseNumber(odometerEnd) : undefined,
        };

        saving.current = true;
        setSubmitting(true);
        try {
        if (isEdit && tripId) {
            updateTrip(tripId, payload);
        } else {
            addTrip(payload);
        }

        void finishSave();
        } catch (error) { saving.current = false; setSubmitting(false); setError(error instanceof Error ? error.message : 'Unable to save trip.'); }
    }

    return (
        <KeyboardAvoidingView
            style={[s.flex, { backgroundColor: C.card }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <AppView style={s.handleWrap}>
                <AppView style={[s.handle, { backgroundColor: C.border }]} />
            </AppView>

            <ScrollView
                contentContainerStyle={s.container}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <AppView style={s.titleRow}>
                    <AppView style={[s.titleIcon, { backgroundColor: C.orangeFaint }]}>
                        <Ionicons name="navigate-circle" size={24} color={C.orange} />
                    </AppView>
                    <AppView>
                        <AppText style={[s.title, { color: C.text }]}>{isEdit ? 'Edit Trip' : 'New Trip'}</AppText>
                        <AppText style={[s.subtitle, { color: C.muted }]}>{isEdit ? 'Update trip details' : 'Log a ride to track its expenses'}</AppText>
                        {assignedWeek && <AppText style={{ color: C.orange, marginTop: 8 }}>Assigned work week starts {assignedWeek}. Trip date is kept separately.</AppText>}
                    </AppView>
                </AppView>

                {/* Pickup */}
                <CitySearchInput
                    colors={C}
                    label="Pickup Location"
                    placeholder="City where you're picking up"
                    value={pickup}
                    onSelect={setPickup}
                    pinColor={C.green}
                />

                {/* Destination */}
                <CitySearchInput
                    colors={C}
                    label="Destination"
                    placeholder="City where you're going"
                    value={destination}
                    onSelect={setDestination}
                    pinColor={C.orange}
                />

                <AppText style={{ color: C.text }}>Amount represents (original amount is preserved):</AppText>
                {(['carrierRevenue', 'driverEarnings', 'unknown'] as const).map(value => <TouchableOpacity key={value} onPress={() => setGrossPayMeaning(value)} style={{ padding: 12 }}><AppText style={{ color: grossPayMeaning === value ? C.orange : C.muted }}>{value === 'carrierRevenue' ? 'Carrier revenue' : value === 'driverEarnings' ? 'Driver earnings before deductions' : 'Unresolved legacy amount'} {grossPayMeaning === value ? '✓' : ''}</AppText></TouchableOpacity>)}
                <AppText style={{ color: C.text }}>Payable miles (explicit; may differ from total miles)</AppText>
                <TextInput accessibilityLabel="Payable miles" value={payableMiles} onChangeText={setPayableMiles} keyboardType="decimal-pad" style={[s.input, { color: C.text }]} />
                {/* Gross Pay */}
                <AppText style={[s.label, { color: C.muted }]}>Revenue / earnings amount (optional)</AppText>
                <TextInput
                    style={[s.input, { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text }]}
                    accessibilityLabel="Gross pay" value={grossPay}
                    onChangeText={value => { setGrossPay(value); setError(''); }}
                    placeholder="e.g. 2500"
                    placeholderTextColor={C.placeholder}
                    keyboardType="decimal-pad"
                />

                {/* Distance Method Toggle */}
                <AppText style={[s.label, { color: C.muted }]}>Distance Tracking</AppText>
                <AppView style={[s.toggle, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                    <TouchableOpacity
                        style={[s.toggleOption, distanceMethod === 'manual' && { backgroundColor: C.orange }]}
                        onPress={() => setDistanceMethod('manual')}
                        activeOpacity={0.8}
                    >
                        <Ionicons
                            name="pencil-outline"
                            size={14}
                            color={distanceMethod === 'manual' ? '#fff' : C.muted}
                        />
                        <AppText style={[s.toggleText, { color: distanceMethod === 'manual' ? '#fff' : C.muted }]}>
                            Enter Miles
                        </AppText>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[s.toggleOption, distanceMethod === 'odometer' && { backgroundColor: C.orange }]}
                        onPress={() => setDistanceMethod('odometer')}
                        activeOpacity={0.8}
                    >
                        <Ionicons
                            name="speedometer-outline"
                            size={14}
                            color={distanceMethod === 'odometer' ? '#fff' : C.muted}
                        />
                        <AppText style={[s.toggleText, { color: distanceMethod === 'odometer' ? '#fff' : C.muted }]}>
                            Odometer
                        </AppText>
                    </TouchableOpacity>
                </AppView>

                {/* Manual: single total miles input */}
                {distanceMethod === 'manual' && (
                    <>
                        <AppText style={[s.label, { color: C.muted }]}>Total Miles</AppText>
                        <TextInput
                            style={[s.input, { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text }]}
                            accessibilityLabel="Total miles" value={totalMilesInput}
                            onChangeText={value => { setTotalMilesInput(value); setError(''); }}
                            placeholder="e.g. 482"
                            placeholderTextColor={C.placeholder}
                            keyboardType="decimal-pad"
                        />
                    </>
                )}

                {/* Odometer: start + end + auto preview */}
                {distanceMethod === 'odometer' && (
                    <>
                        <AppText style={[s.label, { color: C.muted }]}>Start Odometer</AppText>
                        <TextInput
                            style={[s.input, { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text }]}
                            accessibilityLabel="Start odometer" value={odometerStart}
                            onChangeText={value => { setOdometerStart(value); setError(''); }}
                            placeholder="e.g. 142000"
                            placeholderTextColor={C.placeholder}
                            keyboardType="decimal-pad"
                        />
                        <AppText style={[s.label, { color: C.muted }]}>End Odometer</AppText>
                        <TextInput
                            style={[s.input, { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text }]}
                            accessibilityLabel="End odometer" value={odometerEnd}
                            onChangeText={value => { setOdometerEnd(value); setError(''); }}
                            placeholder="e.g. 142482"
                            placeholderTextColor={C.placeholder}
                            keyboardType="decimal-pad"
                        />
                        {computedMiles > 0 && (
                            <AppView style={[s.milesPreview, { backgroundColor: C.orangeFaint, borderColor: C.orangeLight }]}>
                                <Ionicons name="checkmark-circle" size={15} color={C.orange} />
                                <AppText style={[s.milesPreviewText, { color: C.orangeDark }]}>
                                    Calculated: {computedMiles.toLocaleString()} miles
                                </AppText>
                            </AppView>
                        )}
                    </>
                )}

                {/* Load number */}
                <AppText style={[s.label, { color: C.muted }]}>Load / Order # (optional)</AppText>
                <TextInput
                    style={[s.input, { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text }]}
                    value={loadNumber}
                    onChangeText={value => { setLoadNumber(value); setError(''); }}
                    placeholder="e.g. 1234567"
                    placeholderTextColor={C.placeholder}
                    keyboardType="default"
                />

                {/* Date */}
                <AppText style={[s.label, { color: C.muted }]}>Date (YYYY-MM-DD)</AppText>
                <CalendarDateField label="Trip date" value={date} onChange={value => { setDate(value); setError(''); }} />

                {/* Notes */}
                <AppText style={[s.label, { color: C.muted }]}>Notes (optional)</AppText>
                <TextInput
                    style={[s.inputMulti, { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text }]}
                    value={notes}
                    onChangeText={value => { setNotes(value); setError(''); }}
                    placeholder="Any additional notes about this trip..."
                    placeholderTextColor={C.placeholder}
                    keyboardType="default"
                    multiline
                    numberOfLines={3}
                />

                {error ? <AppText accessibilityRole="alert" style={{ color: C.red }}>{error}</AppText> : null}
                {/* Create */}
                <PrimaryButton label={isEdit ? 'Save Changes' : 'Create Trip'} onPress={handleSave} loading={submitting} />

                <TouchableOpacity style={s.cancelBtn} onPress={() => router.back()} activeOpacity={0.7}>
                    <AppText style={[s.cancelBtnText, { color: C.faint }]}>Cancel</AppText>
                </TouchableOpacity>

                <AppView style={{ height: 20 }} />
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const s = StyleSheet.create({
    flex: { flex: 1 },
    handleWrap: { alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
    handle: { width: 40, height: 4, borderRadius: 2 },
    container: { paddingHorizontal: 24, paddingBottom: 40, paddingTop: 12, maxWidth: 600, width: '100%', alignSelf: 'center' },

    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 18, marginBottom: 28 },
    titleIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
    subtitle: { fontSize: 12, marginTop: 3 },

    label: {
        fontSize: 14,
        fontWeight: '700',
        textTransform: 'none',
        letterSpacing: 0,
        marginBottom: 8,
        marginTop: 18,
    },
    input: {
        borderRadius: 14,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        fontWeight: '500',
    },
    inputMulti: {
        borderRadius: 14,
        borderWidth: 1,
        padding: 16,
        fontSize: 15,
        minHeight: 90,
        textAlignVertical: 'top',
        lineHeight: 22,
    },

    toggle: {
        flexDirection: 'row',
        borderRadius: 14,
        borderWidth: 1,
        overflow: 'hidden',
    },
    toggleOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        borderRadius: 12,
        margin: 3,
    },
    toggleText: { fontSize: 13, fontWeight: '700' },

    milesPreview: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 10,
        borderRadius: 10,
        borderWidth: 1,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    milesPreviewText: { fontSize: 13, fontWeight: '700' },

    createBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        marginTop: 32,
        borderRadius: 18,
        paddingVertical: 18,
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
        elevation: 6,
    },
    createBtnText: { fontSize: 17, fontWeight: '800' },

    cancelBtn: { alignItems: 'center', paddingVertical: 16 },
    cancelBtnText: { fontSize: 15, fontWeight: '600' },
});
