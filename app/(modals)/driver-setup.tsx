import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { localDate, parseDate } from '@/utils/validation';
import { useSaveNotice } from '@/components/ui/SaveNotice';
import { flushLocalWrites, useStorageHealth } from '@/services/localStorage';
import { parseNumber } from '@/utils/validation';
import { notify } from '@/utils/alerts';
import { AppText, AppView } from '@/components/ui';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TouchableOpacity,
} from 'react-native';

import { useAppTheme } from '@/hooks';
import { useExpenseStore } from '@/store';
import type {
    CargoInsuranceFrequency,
    CompensationType,
    DayOfWeek,
    DriverProfile,
    DriverType,
    FixedExpenses,
    TrailerRentFrequency,
} from '@/types';

// ─── Constants ────────────────────────────────────────────────────────────────

const DRIVER_TYPES: DriverType[] = ['Company driver', 'Lease driver', 'Owner operator'];
const DAYS: DayOfWeek[] = ['M', 'T', 'W', 'Th', 'F', 'Sa', 'Sun'];

function toNum(val: string): number {
    const n = val.trim() ? parseNumber(val, 3) : 0;
    return isNaN(n) ? 0 : n;
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function SectionLabel({ title, C }: { title: string; C: any; }) {
    return (
        <AppView style={[s.sectionLabel]}>
            <AppView style={[s.sectionAccent, { backgroundColor: C.orange }]} />
            <AppText style={[s.sectionLabelText, { color: C.text }]}>{title}</AppText>
        </AppView>
    );
}

function Card({ children, C }: { children: React.ReactNode; C: any; }) {
    return <AppView style={[s.card, { backgroundColor: C.card, borderColor: C.border }]}>{children}</AppView>;
}

function Divider({ C }: { C: any; }) {
    return <AppView style={[s.divider, { backgroundColor: C.border }]} />;
}

function Field({
    label, value, onChangeText, placeholder = '0.00',
    keyboardType = 'decimal-pad', suffix, prefix = '$', C,
}: {
    label: string; value: string; onChangeText: (v: string) => void;
    placeholder?: string; keyboardType?: 'default' | 'decimal-pad';
    suffix?: string; prefix?: string | null; C: any;
}) {
    return (
        <AppView style={s.fieldGroup}>
            <AppText style={[s.fieldLabel, { color: C.muted }]}>{label}</AppText>
            <AppView style={[s.inputRow, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                {prefix && !suffix && <AppText style={[s.inputPrefix, { color: C.muted }]}>{prefix}</AppText>}
                <TextInput
                    style={[s.textInput, { color: C.text }, prefix && !suffix ? s.withPrefix : null, suffix ? s.withSuffix : null]}
                    accessibilityLabel={label}
                    value={value}
                    onChangeText={onChangeText}
                    keyboardType={keyboardType}
                    placeholder={placeholder}
                    placeholderTextColor={C.placeholder}
                />
                {suffix && <AppText style={[s.inputSuffix, { color: C.muted }]}>{suffix}</AppText>}
            </AppView>
        </AppView>
    );
}

function Segments<T extends string>({
    label, options, value, onChange, C,
}: {
    label: string; options: readonly T[]; value: T; onChange: (v: T) => void; C: any;
}) {
    return (
        <AppView style={s.fieldGroup}>
            <AppText style={[s.fieldLabel, { color: C.muted }]}>{label}</AppText>
            <AppView style={[s.segRow, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                {options.map((opt) => (
                    <TouchableOpacity
                        key={opt}
                        style={[s.seg, value === opt && { backgroundColor: C.orange }]}
                        onPress={() => onChange(opt)}
                        activeOpacity={0.75}
                    >
                        <AppText style={[s.segText, { color: value === opt ? '#FFF' : C.muted }]}>{opt}</AppText>
                    </TouchableOpacity>
                ))}
            </AppView>
        </AppView>
    );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function DriverSetupModal() {
    const router = useRouter();
    const { C } = useAppTheme();
    const { profile, fixedExpenses, setProfile, setFixedExpenses } = useExpenseStore();

    // Driver profile
    const [driverType, setDriverType] = useState<DriverType>(profile?.driverType ?? 'Company driver');
    const [compensationType, setCompType] = useState<CompensationType>(profile?.compensationType ?? 'perMile');
    const [perMileAmount, setPerMileAmount] = useState(profile?.perMileAmount?.toString() ?? '');
    const [effectiveFrom, setEffectiveFrom] = useState(localDate());
    const [percentageFromGross, setPct] = useState(profile?.percentageFromGross?.toString() ?? '');
    const [companyName, setCompanyName] = useState(profile?.companyName ?? '');
    const [workPeriodStart, setWorkPeriodStart] = useState<DayOfWeek>(profile?.workPeriodStart ?? 'M');
    const [grossWeeklyIncome, setGrossWeekly] = useState(profile?.grossWeeklyIncome?.toString() ?? '');

    // Fixed expenses
    const [dispatchFee, setDispatchFee] = useState(((fixedExpenses as any).dispatchFeePercentage ?? 0).toString());
    const storedCargo = fixedExpenses.cargoInsurance as any;
    const [cargoFreq, setCargoFreq] = useState<CargoInsuranceFrequency>(
        storedCargo?.frequency ?? 'weekly'
    );
    const [cargoInsurance, setCargo] = useState(
        ((storedCargo?.amount ?? storedCargo) || 0).toString()
    );
    const [adminFee, setAdminFee] = useState(fixedExpenses.administrationFee.toString());
    const [ifta, setIfta] = useState(fixedExpenses.ifta.toString());
    const [def, setDef] = useState(fixedExpenses.def.toString());
    const [eld, setEld] = useState((fixedExpenses.eld ?? 0).toString());

    // Trailer
    const [trailerFreq, setTrailerFreq] = useState<TrailerRentFrequency>(fixedExpenses.trailerRent.frequency);
    const [trailerAmount, setTrailerAmount] = useState(fixedExpenses.trailerRent.amount.toString());
    const [trailerPayDay, setTrailerPayDay] = useState(fixedExpenses.trailerRent.paymentDayOfMonth?.toString() ?? '');

    // Truck lease
    const [truckFixed, setTruckFixed] = useState(fixedExpenses.truckLease.fixedPaymentPerWeek.toString());
    const [truckPerMile, setTruckPerMile] = useState(fixedExpenses.truckLease.perMilePayment.toString());

    const usesCompensation = driverType !== 'Owner operator';

    function handleReset() {
        Alert.alert(
            'Reset Setup',
            'This will clear all driver profile and expense data. Are you sure?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Reset',
                    style: 'destructive',
                    onPress: () => {
                        // Reset local form state
                        setDriverType('Company driver');
                        setCompType('perMile');
                        setPerMileAmount('');
                        setPct('');
                        setCompanyName('');
                        setWorkPeriodStart('M');
                        setGrossWeekly('');
                        setDispatchFee('10');
                        setCargo('0');
                        setCargoFreq('weekly');
                        setAdminFee('0');
                        setIfta('0');
                        setDef('0');
                        setEld('0');
                        setTrailerFreq('weekly');
                        setTrailerAmount('0');
                        setTrailerPayDay('');
                        setTruckFixed('0');
                        setTruckPerMile('0');

                        // Persist reset values to the store
                        const defaultProfile: DriverProfile = {
                            driverType: 'Company driver',
                            companyName: '',
                            workPeriodStart: 'M',
                            compensationType: 'perMile',
                            perMileAmount: 0,
                            grossWeeklyIncome: 0,
                        };
                        const defaultFixed: FixedExpenses = {
                            dispatchFeePercentage: 0,
                            cargoInsurance: { frequency: 'weekly', amount: 0 },
                            administrationFee: 0,
                            ifta: 0,
                            def: 0,
                            eld: 0,
                            trailerRent: { frequency: 'weekly', amount: 0 },
                            truckLease: { fixedPaymentPerWeek: 0, perMilePayment: 0 },
                        };
                        setProfile(defaultProfile);
                        setFixedExpenses(defaultFixed);
                    },
                },
            ],
        );
    }

    async function handleSave() {
        if (!parseDate(effectiveFrom)) { Alert.alert('Invalid date', 'Enter a valid fixed-rate effective date.'); return; }
        if (effectiveFrom < localDate()) { Alert.alert('Past date not allowed', 'Rate changes apply today or later so past trip history keeps its saved rates.'); return; }
        const values = [grossWeeklyIncome, perMileAmount, percentageFromGross, dispatchFee, cargoInsurance, adminFee, ifta, def, eld, trailerAmount, truckFixed, truckPerMile];
        if (values.some(value => value.trim() && !Number.isFinite(parseNumber(value, 3)))) {
            notify('Invalid value', 'Enter nonnegative numbers; use a dot for decimals.'); return;
        }
        if (toNum(dispatchFee) > 100 || toNum(percentageFromGross) > 100) {
            notify('Invalid percentage', 'Percentages must be between 0 and 100.'); return;
        }
        if (trailerFreq === 'monthly' && trailerPayDay && (!Number.isInteger(parseNumber(trailerPayDay)) || toNum(trailerPayDay) < 1 || toNum(trailerPayDay) > 31)) {
            notify('Invalid day', 'Payment day must be from 1 to 31.'); return;
        }
        if (!companyName.trim()) {
            Alert.alert('Required', 'Please enter your company name.');
            return;
        }

        const newProfile: DriverProfile = {
            ...profile,
            driverType,
            companyName: companyName.trim(),
            workPeriodStart,
            compensationType,
            grossWeeklyIncome: toNum(grossWeeklyIncome),
            ...(compensationType === 'perMile'
                ? { perMileAmount: toNum(perMileAmount) }
                : { percentageFromGross: toNum(percentageFromGross) }),
        };

        const newFixed: FixedExpenses = {
            dispatchFeePercentage: toNum(dispatchFee),
            cargoInsurance: {
                frequency: cargoFreq,
                amount: toNum(cargoInsurance),
            },
            administrationFee: toNum(adminFee),
            ifta: toNum(ifta),
            def: toNum(def),
            eld: toNum(eld),
            trailerRent: {
                frequency: trailerFreq,
                amount: toNum(trailerAmount),
                ...(trailerFreq === 'monthly' && trailerPayDay
                    ? { paymentDayOfMonth: toNum(trailerPayDay) }
                    : {}),
            },
            truckLease: {
                fixedPaymentPerWeek: toNum(truckFixed),
                perMilePayment: toNum(truckPerMile),
            },
        };

        newProfile.taxEstimateRate = profile?.taxEstimateRate;
        try { setProfile(newProfile); setFixedExpenses(newFixed, effectiveFrom); }
        catch (error) { Alert.alert('Unable to save', error instanceof Error ? error.message : 'Please try again.'); return; }
        await flushLocalWrites();
        if (!useStorageHealth.getState().error) useSaveNotice.getState().show('Driver setup saved');
        router.back();
    }

    return (
        <KeyboardAvoidingView
            style={[s.flex, { backgroundColor: C.card }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            {/* Handle bar */}
            <AppView style={s.handleWrap}>
                <AppView style={[s.handle, { backgroundColor: C.border }]} />
            </AppView>

            {/* Header */}
            <AppView style={[s.header, { borderBottomColor: C.border }]}>
                <AppView style={[s.headerIcon, { backgroundColor: C.orangeFaint }]}>
                    <Ionicons name="construct" size={22} color={C.orange} />
                </AppView>
                <AppView style={s.headerText}>
                    <AppText style={[s.headerTitle, { color: C.text }]}>Driver Setup</AppText>
                    <AppText style={[s.headerSub, { color: C.muted }]}>Profile, expenses & lease</AppText>
                </AppView>
                <TouchableOpacity
                    style={[s.closeBtn, { backgroundColor: C.inputBg }]}
                    onPress={() => router.back()}
                    activeOpacity={0.7}
                >
                    <Ionicons name="close" size={18} color={C.muted} />
                </TouchableOpacity>
            </AppView>

            <ScrollView
                contentContainerStyle={[s.scroll, { backgroundColor: C.bg }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* ── Driver Profile ──────────────────────────────────── */}
                <SectionLabel C={C} title="Driver Profile" />
                <Card C={C}>
                    <Segments C={C} label="Driver Type" options={DRIVER_TYPES} value={driverType} onChange={setDriverType} />
                    <Divider C={C} />
                    <AppView style={s.fieldGroup}>
                        <AppText style={[s.fieldLabel, { color: C.muted }]}>Company Name</AppText>
                        <AppView style={[s.inputRow, { backgroundColor: C.inputBg, borderColor: C.inputBorder }]}>
                            <TextInput
                                style={[s.textInput, { color: C.text }]}
                                value={companyName}
                                onChangeText={setCompanyName}
                                placeholder="e.g. Swift Transportation"
                                placeholderTextColor={C.placeholder}
                                keyboardType="default"
                            />
                        </AppView>
                    </AppView>

                    {usesCompensation && (
                        <>
                            <Divider C={C} />
                            <Segments C={C} label="Compensation Type" options={['perMile', 'percentageFromGross'] as const} value={compensationType} onChange={setCompType} />
                            <Divider C={C} />
                            {compensationType === 'perMile' ? (
                                <Field C={C} label="Per Mile Amount" value={perMileAmount} onChangeText={setPerMileAmount} placeholder="0.55" />
                            ) : (
                                <Field C={C} label="Percentage of Gross" value={percentageFromGross} onChangeText={setPct} placeholder="25" suffix="%" prefix={null} />
                            )}
                        </>
                    )}
                    <Divider C={C} />
                    <Segments C={C} label="Work Week Starts On" options={DAYS} value={workPeriodStart} onChange={setWorkPeriodStart} />
                </Card>

                {/* ── Fixed Expenses ──────────────────────────────────── */}
                <SectionLabel C={C} title="Fixed Expenses" />
                <Card C={C}>
                    <Field C={C} label="Dispatch Fee" value={dispatchFee} onChangeText={setDispatchFee} placeholder="10" suffix="%" prefix={null} />
                    <AppText style={[s.hint, { color: C.faint }]}>% of gross income deducted each week</AppText>
                    <Divider C={C} />
                    <Segments C={C} label="Cargo Insurance" options={['weekly', 'monthly'] as const} value={cargoFreq} onChange={setCargoFreq} />
                    <Divider C={C} />
                    <Field C={C} label={`Amount (${cargoFreq})`} value={cargoInsurance} onChangeText={setCargo} placeholder="350" />
                    <Divider C={C} />
                    <Field C={C} label="Administration Fee (weekly)" value={adminFee} onChangeText={setAdminFee} placeholder="100" />
                    <Divider C={C} />
                    <Field C={C} label="IFTA (weekly)" value={ifta} onChangeText={setIfta} placeholder="35" />
                    <Divider C={C} />
                    <Field C={C} label="ELD – Electronic Logging Device (weekly)" value={eld} onChangeText={setEld} placeholder="50" />
                </Card>

                {/* ── Trailer Rent ────────────────────────────────────── */}
                <SectionLabel C={C} title="Trailer Rent" />
                <Card C={C}>
                    <Segments C={C} label="Payment Frequency" options={['weekly', 'monthly'] as const} value={trailerFreq} onChange={setTrailerFreq} />
                    <Divider C={C} />
                    <Field C={C} label="Amount" value={trailerAmount} onChangeText={setTrailerAmount} placeholder="500" />
                    {trailerFreq === 'monthly' && (
                        <>
                            <Divider C={C} />
                            <Field C={C} label="Payment Day of Month" value={trailerPayDay} onChangeText={setTrailerPayDay} placeholder="1" prefix={null} />
                        </>
                    )}
                </Card>

                {/* ── Truck Lease ─────────────────────────────────────── */}
                {driverType === 'Lease driver' && (
                    <>
                        <SectionLabel C={C} title="Truck Lease" />
                        <Card C={C}>
                            <Field C={C} label="Fixed Payment per Week" value={truckFixed} onChangeText={setTruckFixed} placeholder="650" />
                            <Divider C={C} />
                            <Field C={C} label="Per Mile Payment" value={truckPerMile} onChangeText={setTruckPerMile} placeholder="0.10" />
                        </Card>
                    </>
                )}

                <AppText style={{ marginVertical: 16 }}>Fixed rates use the effective date below. Rate changes apply only to trips dated on or after that date; past trip history keeps its saved rates. Fixed costs are estimates; fuel and DEF use actual receipts. Undated legacy fixed settings are excluded from historical totals.</AppText>
                <AppText>Fixed rates effective from (today or a future date)</AppText>
                <CalendarDateField label="Fixed rates effective date" value={effectiveFrom} onChange={setEffectiveFrom} />
                {/* ── Save ────────────────────────────────────────────── */}
                <TouchableOpacity
                    style={[s.saveBtn, { backgroundColor: C.orange, shadowColor: C.orange }]}
                    onPress={handleSave}
                    activeOpacity={0.85}
                >
                    <Ionicons name="checkmark-circle" size={22} color="#FFF" />
                    <AppText style={s.saveBtnText}>Save Driver Setup</AppText>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[s.resetBtn, { borderColor: C.red }]}
                    onPress={handleReset}
                    activeOpacity={0.8}
                >
                    <Ionicons name="refresh-outline" size={18} color={C.red} />
                    <AppText style={[s.resetBtnText, { color: C.red }]}>Reset All Data</AppText>
                </TouchableOpacity>

                <AppView style={{ height: 40 }} />
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const s = StyleSheet.create({
    flex: { flex: 1 },
    handleWrap: { alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
    handle: { width: 40, height: 4, borderRadius: 2 },

    header: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth,
    },
    headerIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    headerText: { flex: 1 },
    headerTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4 },
    headerSub: { fontSize: 12, marginTop: 2 },
    closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

    scroll: { paddingTop: 8, paddingBottom: 40 },

    resetBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginHorizontal: 20,
        marginTop: 12,
        borderRadius: 16,
        paddingVertical: 15,
        borderWidth: 1,
        backgroundColor: 'transparent',
    },
    resetBtnText: { fontSize: 15, fontWeight: '700' },

    sectionLabel: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, marginTop: 24, marginBottom: 10 },
    sectionAccent: { width: 4, height: 20, borderRadius: 2 },
    sectionLabelText: { fontSize: 14, fontWeight: '800', letterSpacing: -0.2 },

    card: { marginHorizontal: 16, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
    divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },

    fieldGroup: { paddingHorizontal: 16, paddingVertical: 10 },
    fieldLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
    hint: { fontSize: 11, paddingHorizontal: 16, marginTop: -4, marginBottom: 6 },

    inputRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
    inputPrefix: { paddingHorizontal: 14, fontSize: 17, fontWeight: '600' },
    inputSuffix: { paddingHorizontal: 14, fontSize: 14, fontWeight: '600' },
    textInput: { flex: 1, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, fontWeight: '500' },
    withPrefix: { paddingLeft: 0 },
    withSuffix: { paddingRight: 0 },

    segRow: { flexDirection: 'row', borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
    seg: { flex: 1, paddingVertical: 10, alignItems: 'center' },
    segText: { fontSize: 12, fontWeight: '600' },

    saveBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
        marginHorizontal: 16, marginTop: 32, borderRadius: 18, paddingVertical: 18,
        shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6,
    },
    saveBtnText: { fontSize: 17, fontWeight: '800', color: '#FFF' },
});
