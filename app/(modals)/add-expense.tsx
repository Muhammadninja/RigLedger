import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ReceiptControls } from '@/components/ui/ReceiptControls';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useSaveNotice } from '@/components/ui/SaveNotice';
import { flushLocalWrites, useStorageHealth } from '@/services/localStorage';
import { localDate, parseDate, parseNumber, money } from '@/utils/validation';
import { AppText, AppView } from '@/components/ui';
import { EXPENSE_TYPES_LIST } from '@/constants/expenseTypes';
import { Ionicons } from '@expo/vector-icons';
import {
    useLocalSearchParams,
    useRouter
} from 'expo-router';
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
import { useExpenseStore } from '@/store';
import type { FlexibleExpense, FlexibleExpenseType } from '@/types';

type FuelType = 'Diesel' | 'DEF' | 'Gas';
const FUEL_TYPES: FuelType[] = ['Diesel', 'DEF', 'Gas'];

export default function AddExpenseModal() {
    const router = useRouter();
    const { C } = useAppTheme();
    const { tripId, expenseId, weekStart } = useLocalSearchParams<{ tripId?: string; expenseId?: string; weekStart?: string }>();

    const addFlexibleExpense = useExpenseStore((s) => s.addFlexibleExpense);
    const addExpenseToTrip = useExpenseStore((s) => s.addExpenseToTrip);
    const updateExpenseInTrip = useExpenseStore((s) => s.updateExpenseInTrip);
    const trips = useExpenseStore((s) => s.trips);

    const saving = useRef(false);
    const [submitting, setSubmitting] = useState(false);
    async function finishSave() {
        await flushLocalWrites();
        if (!useStorageHealth.getState().error) useSaveNotice.getState().show('Expense saved');
        // Keep the disabled modal over underlying actions through a double tap.
        await new Promise(resolve => setTimeout(resolve, 400));
        router.back();
    }
    const [error, setError] = useState('');
    const updateFlexibleExpense = useExpenseStore((s) => s.updateFlexibleExpense);
    const flexibleExpenses = useExpenseStore((s) => s.flexibleExpenses);
    const isEdit = Boolean(expenseId);
    const existing = isEdit
        ? (tripId ? trips.find((t) => t.id === tripId)?.expenses : flexibleExpenses)?.find((e) => e.id === expenseId)
        : undefined;

    const assignedWeek = existing?.workWeekStart ?? trips.find(trip => trip.id === tripId)?.workWeekStart ?? (weekStart && parseDate(weekStart) ? weekStart : undefined);

    const [replacesFixedCost, setReplacesFixedCost] = useState<FlexibleExpense['replacesFixedCost']>(existing?.replacesFixedCost);
    const [moreCategories, setMoreCategories] = useState(false);
    const [showCostMatch, setShowCostMatch] = useState(Boolean(existing?.replacesFixedCost));
    const [advancedFuel, setAdvancedFuel] = useState(Boolean(existing?.fuelLocation || existing?.defAmount || existing?.totalGallons));
    const [responsibility, setResponsibility] = useState<'business' | 'driver'>(existing?.responsibility ?? 'business');
    const [date, setDate] = useState(existing ? existing.calendarDate ?? localDate(new Date(existing.date)) : localDate());
    const [selectedType, setSelectedType] = useState<FlexibleExpenseType>(existing?.type ?? 'other');
    const [amount, setAmount] = useState(
        existing ? String(existing.dieselAmount ?? existing.amount) : ''
    );
    const [description, setDescription] = useState(
        existing?.description ?? ''
    );

    const [fuelMethod, setFuelMethod] = useState<'amount' | 'gallons'>(existing?.pricePerGallon != null ? 'gallons' : 'amount');

    // Fuel-specific state
    const [fuelLocation, setFuelLocation] = useState(existing?.fuelLocation ?? '');
    const [fuelType, setFuelType] = useState<FuelType>((existing?.fuelType as FuelType) ?? 'Diesel');
    const [pricePerGallon, setPricePerGallon] = useState(
        existing?.pricePerGallon != null ? String(existing.pricePerGallon) : ''
    );
    const [totalGallons, setTotalGallons] = useState(
        existing?.totalGallons != null ? String(existing.totalGallons) : ''
    );

    // Diesel and DEF share one receipt and expense total.
    const [includeDef, setIncludeDef] = useState(Boolean(existing?.defAmount));
    const [defPricePerGallon, setDefPricePerGallon] = useState(existing?.defPricePerGallon != null ? String(existing.defPricePerGallon) : '');
    const [defTotalGallons, setDefTotalGallons] = useState(existing?.defTotalGallons != null ? String(existing.defTotalGallons) : '');

    const selectedMeta = EXPENSE_TYPES_LIST.find((t) => t.type === selectedType)!;
    const isFuel = selectedType === 'fuel';
    const isForTrip = Boolean(tripId);

    // Auto-calculate total amount for fuel
    const computedFuelAmount =
        pricePerGallon && totalGallons
            ? money(parseNumber(pricePerGallon, 3) * parseNumber(totalGallons, 3))
            : 0;
    const computedDefAmount =
        defPricePerGallon && defTotalGallons
            ? money(parseNumber(defPricePerGallon, 3) * parseNumber(defTotalGallons, 3))
            : 0;

    function handleAdd() {
        if (saving.current) return;
        setError('');
        if ((isEdit && !existing) || (tripId && !trips.some(t => t.id === tripId))) { setError('This record no longer exists.'); return; }
        const expenseDate = parseDate(date);
        if (!expenseDate) { setError('Enter a valid date: YYYY-MM-DD.'); return; }
        if (isFuel && fuelType === 'Diesel' && includeDef && (!Number.isFinite(computedDefAmount) || computedDefAmount <= 0)) { setError('Enter valid positive DEF price and gallons.'); return; }
        let finalAmount: number;

        if (isFuel && fuelMethod === 'gallons') {
            if (!pricePerGallon || !totalGallons) {
                setError('Please enter price per gallon and total gallons.');
                return;
            }
            finalAmount = computedFuelAmount;
            if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
                setError('Fuel total must be greater than $0.');
                return;
            }
        } else {
            finalAmount = parseNumber(amount);
            if (!amount || isNaN(finalAmount) || finalAmount <= 0) {
                setError('Please enter a valid amount greater than $0.');
                return;
            }
        }

        const expenseData = {
            type: selectedType,
            calendarDate: date, responsibility, replacesFixedCost,
            amount: money(finalAmount + (isFuel && fuelType === 'Diesel' && includeDef ? computedDefAmount : 0)),
            dieselAmount: isFuel && fuelType === 'Diesel' && includeDef ? finalAmount : undefined,
            defAmount: isFuel && fuelType === 'Diesel' && includeDef ? computedDefAmount : undefined,
            defPricePerGallon: isFuel && fuelType === 'Diesel' && includeDef ? parseNumber(defPricePerGallon, 3) : undefined,
            defTotalGallons: isFuel && fuelType === 'Diesel' && includeDef ? parseNumber(defTotalGallons, 3) : undefined,
            description: isFuel
                ? description.trim() || `${fuelType}${fuelLocation ? ' · ' + fuelLocation : ''}`
                : description.trim(),
            date: expenseDate.toISOString(),
            workWeekStart: assignedWeek,
            fuelLocation: undefined, fuelType: undefined, pricePerGallon: undefined, totalGallons: undefined,
            ...(isFuel && {
                fuelLocation: fuelLocation.trim() || undefined,
                fuelType,
                pricePerGallon: fuelMethod === 'gallons' ? parseNumber(pricePerGallon, 3) : undefined,
                totalGallons: fuelMethod === 'gallons' ? parseNumber(totalGallons, 3) : undefined,
            }),
        };

        saving.current = true;
        setSubmitting(true);
        try {
        if (isEdit && !tripId && expenseId) { updateFlexibleExpense(expenseId, expenseData); void finishSave(); return; }

        // ── Edit mode ───────────────────────────────────────────────────────
        if (isEdit && tripId && expenseId) {
            updateExpenseInTrip(tripId, expenseId, expenseData);
            void finishSave();
            return;
        }

        // ── Create mode ─────────────────────────────────────────────────────
        if (isForTrip && tripId) {
            addExpenseToTrip(tripId, expenseData);
        } else {
            addFlexibleExpense(expenseData);
        }

        void finishSave();
        } catch (error) { saving.current = false; setSubmitting(false); setError(error instanceof Error ? error.message : 'Unable to save expense.'); }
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
                {/* Title */}
                <AppView style={s.titleRow}>
                    <AppView style={[s.titleIcon, { backgroundColor: C.orangeFaint }]}>
                        <Ionicons name={selectedMeta.icon as any} size={22} color={selectedMeta.color} />
                    </AppView>
                    <AppView>
                        <AppText style={[s.title, { color: C.text }]}>
                            {isEdit ? 'Edit Expense' : isForTrip ? 'Add to Trip' : 'Log Expense'}
                        </AppText>
                        <AppText style={[s.subtitle, { color: C.muted }]}>
                            {isEdit ? 'Update this expense' : isForTrip ? 'Expense for this ride' : 'Quick entry for ad-hoc costs'}
                        </AppText>
                    </AppView>
                </AppView>

                {/* ── Non-fuel fields ───────────────────────────────── */}
                {(!isFuel || fuelMethod === 'amount') && (
                    <>
                        <AppText style={[s.label, { color: C.muted }]}>{isFuel && fuelType === 'Diesel' && includeDef ? 'Diesel Amount' : 'Amount'}</AppText>
                        <AppView style={[s.amountCard, { backgroundColor: C.orangeFaint, borderColor: C.inputBorder }]}>
                            <AppText style={[s.dollarSign, { color: C.muted }]}>$</AppText>
                            <TextInput
                                style={[s.amountInput, { color: C.text }]}
                                accessibilityLabel="Expense amount" value={amount}
                                onChangeText={value => { setAmount(value); setError(''); }}
                                keyboardType="decimal-pad"
                                placeholder="0.00"
                                placeholderTextColor={C.placeholder}
                                autoFocus
                            />
                        </AppView>

                    </>
                )}
                {/* Expense Type */}
                <AppText style={[s.label, { color: C.muted }]}>Expense Type</AppText>
                <AppView style={s.typeRow}>
                    {EXPENSE_TYPES_LIST.filter(meta => moreCategories || ['fuel', 'toll', 'other', selectedType].includes(meta.type)).map(({ type, label, icon, color }) => {
                        const active = selectedType === type;
                        return (
                            <TouchableOpacity
                                key={type}
                                style={[
                                    s.typeCard,
                                    { borderColor: C.border, backgroundColor: C.bg },
                                    active && { borderColor: color, backgroundColor: C.orangeFaint },
                                ]}
                                onPress={() => setSelectedType(type)}
                                activeOpacity={0.8}
                            >
                                <AppView
                                    style={[
                                        s.typeIconWrap,
                                        { backgroundColor: active ? color + '20' : C.border },
                                    ]}
                                >
                                    <Ionicons name={icon as any} size={16} color={active ? color : C.faint} />
                                </AppView>
                                <AppText style={[s.typeLabel, { color: active ? color : C.faint }, active && { fontWeight: '700' }]}>
                                    {label}
                                </AppText>
                            </TouchableOpacity>
                        );
                    })}
                </AppView>

                {/* ── Fuel fields ───────────────────────────────────── */}
                <TouchableOpacity style={{ paddingVertical: 12 }} onPress={() => setMoreCategories(v => !v)}><AppText style={{ color: C.orange }}>{moreCategories ? 'Fewer categories' : 'More expense categories'}</AppText></TouchableOpacity>
                {isFuel && <TouchableOpacity onPress={() => setAdvancedFuel(v => !v)} style={{ paddingVertical: 16 }}><AppText style={{ color: C.orange }}>{advancedFuel ? 'Hide' : 'Show'} fuel details / gallons / DEF</AppText></TouchableOpacity>}
                {isFuel && advancedFuel && (
                    <>
                        <AppText style={[s.label, { color: C.muted }]}>Location</AppText>
                        <TextInput
                            accessibilityLabel="Fuel location" style={[s.textInput, { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text }]}
                            value={fuelLocation}
                            onChangeText={value => { setFuelLocation(value); setError(''); }}
                            placeholder="e.g. Pilot Flying J, Memphis TN"
                            placeholderTextColor={C.placeholder}
                            keyboardType="default"
                        />

                        <AppText style={[s.label, { color: C.muted }]}>Fuel Type</AppText>
                        <AppView style={[s.segRow, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                            {FUEL_TYPES.map((ft) => (
                                <TouchableOpacity
                                    key={ft}
                                    style={[s.seg, fuelType === ft && { backgroundColor: '#2563EB' }]}
                                    onPress={() => setFuelType(ft)}
                                    activeOpacity={0.75}
                                >
                                    <AppText style={[s.segText, { color: fuelType === ft ? '#FFF' : C.muted }]}>
                                        {ft}
                                    </AppText>
                                </TouchableOpacity>
                            ))}
                        </AppView>

                        <AppView style={s.fuelMethodRow}>
                            {(['amount', 'gallons'] as const).map(method => <TouchableOpacity key={method} accessibilityRole="button"
                                onPress={() => { if (method === 'amount' && !amount.trim() && fuelMethod === 'gallons' && computedFuelAmount > 0) setAmount(String(computedFuelAmount)); setFuelMethod(method); }} style={[s.methodChip, { backgroundColor: fuelMethod === method ? C.orangeFaint : C.inputBg, borderColor: fuelMethod === method ? C.orange : C.border }]}>
                                <AppText style={{ color: fuelMethod === method ? C.orange : C.muted }}>{method === 'amount' ? 'Enter total' : 'Calculate by gallons'}</AppText>
                            </TouchableOpacity>)}
                        </AppView>
                        {fuelMethod === 'gallons' ? <>
                        <AppText style={[s.label, { color: C.muted }]}>Price per Gallon</AppText>
                        <AppView style={[s.amountCard, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                            <AppText style={[s.dollarSign, { color: C.muted }]}>$</AppText>
                            <TextInput
                                style={[s.amountInput, { color: C.text }]}
                                accessibilityLabel="Fuel price per gallon" value={pricePerGallon}
                                onChangeText={value => { setPricePerGallon(value); setError(''); }}
                                keyboardType="decimal-pad"
                                placeholder="3.99"
                                placeholderTextColor={C.placeholder}
                            />
                        </AppView>

                        <AppText style={[s.label, { color: C.muted }]}>Total Gallons</AppText>
                        <AppView style={[s.amountCard, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                            <TextInput
                                style={[s.amountInput, { color: C.text, paddingLeft: 4 }]}
                                accessibilityLabel="Fuel gallons" value={totalGallons}
                                onChangeText={value => { setTotalGallons(value); setError(''); }}
                                keyboardType="decimal-pad"
                                placeholder="120"
                                placeholderTextColor={C.placeholder}
                            />
                            <AppText style={[s.dollarSign, { color: C.muted }]}>gal</AppText>
                        </AppView>

                        {computedFuelAmount > 0 && (
                            <AppView style={[s.totalPreview, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                                <Ionicons name="checkmark-circle" size={16} color="#2563EB" />
                                <AppText style={[s.totalPreviewText, { color: '#1D4ED8' }]}>
                                    {fuelType} Total: ${computedFuelAmount.toFixed(2)}
                                </AppText>
                            </AppView>
                        )}

                        </> : null}

                        {/* ── DEF alongside Diesel ──────────────────── */}
                        {fuelType === 'Diesel' && (
                            <>
                                <TouchableOpacity
                                    accessibilityRole="checkbox"
                                    accessibilityState={{ checked: includeDef }}
                                    style={[s.defToggle, { borderColor: includeDef ? '#2563EB' : C.border, backgroundColor: includeDef ? '#EFF6FF' : C.inputBg }]}
                                    onPress={() => setIncludeDef((v) => !v)}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons name={includeDef ? 'checkmark-circle' : 'add-circle-outline'} size={18} color={includeDef ? '#2563EB' : C.faint} />
                                    <AppText style={[s.defToggleText, { color: includeDef ? '#2563EB' : C.muted }]}>
                                        Add DEF to diesel amount (diesel input excludes DEF)
                                    </AppText>
                                </TouchableOpacity>

                                {includeDef && (
                                    <>
                                        <AppText style={[s.label, { color: C.muted }]}>DEF Price per Gallon</AppText>
                                        <AppView style={[s.amountCard, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                                            <AppText style={[s.dollarSign, { color: C.muted }]}>$</AppText>
                                            <TextInput
                                                style={[s.amountInput, { color: C.text }]}
                                                accessibilityLabel="DEF price per gallon" value={defPricePerGallon}
                                                onChangeText={value => { setDefPricePerGallon(value); setError(''); }}
                                                keyboardType="decimal-pad"
                                                placeholder="2.99"
                                                placeholderTextColor={C.placeholder}
                                            />
                                        </AppView>

                                        <AppText style={[s.label, { color: C.muted }]}>DEF Total Gallons</AppText>
                                        <AppView style={[s.amountCard, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                                            <TextInput
                                                style={[s.amountInput, { color: C.text, paddingLeft: 4 }]}
                                                accessibilityLabel="DEF gallons" value={defTotalGallons}
                                                onChangeText={value => { setDefTotalGallons(value); setError(''); }}
                                                keyboardType="decimal-pad"
                                                placeholder="5"
                                                placeholderTextColor={C.placeholder}
                                            />
                                            <AppText style={[s.dollarSign, { color: C.muted }]}>gal</AppText>
                                        </AppView>

                                        {computedDefAmount > 0 && (
                                            <AppView style={[s.totalPreview, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                                                <Ionicons name="checkmark-circle" size={16} color="#2563EB" />
                                                <AppText style={[s.totalPreviewText, { color: '#1D4ED8' }]}>
                                                    DEF Total: ${computedDefAmount.toFixed(2)}
                                                </AppText>
                                            </AppView>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                    </>
                )}

                {isFuel && fuelType === 'Diesel' && includeDef && (
                    <AppView style={[s.totalPreview, { backgroundColor: C.orangeFaint, borderColor: C.border }]}>
                        <AppText style={[s.totalPreviewText, { color: C.text }]}>
                            Receipt Total: ${money((fuelMethod === 'gallons' ? computedFuelAmount : parseNumber(amount) || 0) + computedDefAmount).toFixed(2)}
                        </AppText>
                    </AppView>
                )}

                {assignedWeek && <AppText style={{ color: C.orange, marginBottom: 12 }}>Assigned work week starts {assignedWeek}. Receipt date is kept separately.</AppText>}

                {(!isFuel || fuelMethod === 'amount') && (<>
                        <AppText style={[s.label, { color: C.muted }]}>Note (optional)</AppText>
                        <TextInput
                            style={[
                                s.noteInput,
                                { backgroundColor: C.inputBg, borderColor: C.inputBorder, color: C.text },
                            ]}
                            accessibilityLabel="Expense note" value={description}
                            onChangeText={value => { setDescription(value); setError(''); }}
                            placeholder="What was this expense for?"
                            placeholderTextColor={C.placeholder}
                            keyboardType="default"
                            multiline
                            numberOfLines={3}
                        />
                    </>
                )}

                <TouchableOpacity style={{ paddingVertical: 16 }} onPress={() => setShowCostMatch(v => !v)}><AppText style={{ color: C.orange }}>Match an actual fixed payment</AppText></TouchableOpacity>
                {showCostMatch && <AppView style={{ gap: 12 }}>
                    <AppText style={{ color: C.muted }}>This actual payment replaces that estimate in its assigned work week. Lease and Insurance categories match truck lease and cargo insurance automatically.</AppText>
                    {([undefined, 'dispatchFee', 'cargoInsurance', 'administrationFee', 'ifta', 'eld', 'truckLease', 'trailerRent'] as const).map(key => <TouchableOpacity key={key ?? 'none'} onPress={() => setReplacesFixedCost(key)}><AppText style={{ color: C.orange }}>{key ?? 'No explicit match'} {replacesFixedCost === key ? '✓' : ''}</AppText></TouchableOpacity>)}
                </AppView>}
                <AppText style={{ color: C.muted }}>Expense responsibility (categories are not automatic tax deductions)</AppText>
                {(['business', 'driver'] as const).map(value => <TouchableOpacity key={value} onPress={() => setResponsibility(value)} style={{ padding: 12 }}><AppText style={{ color: responsibility === value ? C.orange : C.muted }}>{value === 'business' ? 'Business expense' : 'Driver expense / deduction'} {responsibility === value ? '✓' : ''}</AppText></TouchableOpacity>)}
                <AppText style={[s.label, { color: C.muted }]}>Actual receipt date</AppText>
                <CalendarDateField label="Expense date" value={date} onChange={value => { setDate(value); setError(''); }} />
                {error ? <AppText accessibilityRole="alert" style={{ color: C.red }}>{error}</AppText> : null}
                {existing && <ReceiptControls expense={existing} tripId={tripId} />}
                {/* Actions */}
                <PrimaryButton label={isEdit ? 'Save Changes' : 'Add Expense'} onPress={handleAdd} loading={submitting} />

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
    fuelMethodRow: { flexDirection: 'row', gap: 8, marginTop: 20 },
    methodChip: { flex: 1, minHeight: 44, padding: 12, borderWidth: 1, borderRadius: 12, alignItems: 'center' },
    handleWrap: { alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
    handle: { width: 40, height: 4, borderRadius: 2 },
    container: { paddingHorizontal: 24, paddingBottom: 40, paddingTop: 12, maxWidth: 600, width: '100%', alignSelf: 'center' },

    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginBottom: 28 },
    titleIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
    subtitle: { fontSize: 12, marginTop: 3 },

    label: {
        fontSize: 14,
        fontWeight: '700',
        textTransform: 'none',
        letterSpacing: 0,
        marginBottom: 10,
        marginTop: 20,
    },

    typeRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    typeCard: {
        minHeight: 44,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        gap: 8,
    },
    typeIconWrap: { width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
    typeLabel: { fontSize: 14, fontWeight: '600', textAlign: 'center' },

    segRow: {
        flexDirection: 'row',
        borderRadius: 12,
        borderWidth: 1,
        overflow: 'hidden',
    },
    seg: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    segText: { fontSize: 13, fontWeight: '700' },

    textInput: {
        borderRadius: 14,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 15,
        fontWeight: '500',
    },

    amountCard: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 14,
        borderWidth: 1,
        paddingHorizontal: 16,
    },
    dollarSign: { fontSize: 16, fontWeight: '700', marginRight: 4 },
    amountInput: { flex: 1, fontSize: 20, fontWeight: '700', paddingVertical: 12, letterSpacing: -0.5 },

    totalPreview: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
        marginTop: 12,
    },
    totalPreviewText: { fontSize: 15, fontWeight: '800' },

    noteInput: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 16,
        fontSize: 16,
        minHeight: 88,
        textAlignVertical: 'top',
    },

    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        marginTop: 28,
        borderRadius: 18,
        paddingVertical: 18,
        shadowOpacity: 0.25,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 5,
    },
    addBtnText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },

    cancelBtn: { alignItems: 'center', paddingVertical: 16 },
    cancelBtnText: { fontSize: 15, fontWeight: '600' },

    defToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginTop: 16,
    },
    defToggleText: { fontSize: 14, fontWeight: '600' },
});
