import { WeekBar } from '@/components/ui/WeekBar';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useAuthStore } from '@/store/authStore';
import { useStorageHealth } from '@/services/localStorage';
import { confirmDelete } from '@/utils/alerts';
import { AppText, AppView } from '@/components/ui';
import { AppColors } from '@/constants';
import { EXPENSE_TYPE_META } from '@/constants/expenseTypes';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks';
import { useExpenseStore } from '@/store';
import type { DetailedPeriodAnalysis, FixedDeductionItems, WeeklyBreakdown } from '@/store/expenseStore';
import type { FlexibleExpense, Trip } from '@/types';
import { inPeriod, ledgerDate } from '@/utils/ledgerPeriod';
import { sumMoney, money, localDate } from '@/utils/validation';
import { workWeeks } from '@/utils/workWeeks';
import { actualDate } from '@/utils/ledgerPeriod';
import { tripIncome, uniqueExpenses, applicableExpense } from '@/utils/financial';
import { fmt, fmtDec } from '@/utils/format';

// ─── Hero ─────────────────────────────────────────────────────────────────────

function HeroCard({
    bd,
    companyName,
    driverType,
    mode,
    selectedCount,
    daysUntilReset,
    historical = false,
    payPerMile,
    C,
}: {
    bd: WeeklyBreakdown | DetailedPeriodAnalysis;
    companyName?: string;
    driverType?: string;
    mode: 'week' | 'trips';
    selectedCount: number;
    daysUntilReset?: number;
    historical?: boolean;
    payPerMile?: number | null;
    C: any;
}) {
    const gross = 'grossIncome' in bd ? bd.grossIncome : bd.grossTotal;
    const net = 'netIncome' in bd ? bd.netIncome : bd.netTakeHome;
    const tripCount = 'weeklyTripCount' in bd ? bd.weeklyTripCount : bd.tripCount;
    const label = mode === 'trips'
        ? `from ${selectedCount} selected trip${selectedCount !== 1 ? 's' : ''}`
        : tripCount > 0
            ? `from ${tripCount} trip${tripCount !== 1 ? 's' : ''} ${historical ? 'in selected week' : 'this week'}`
            : historical ? 'No trips logged in selected week' : 'No trips logged this week';
    return (
        <AppView accessibilityLabel="Gross summary" style={[s.heroCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <AppView style={s.heroTop}>
                <AppView style={[s.heroBadge, { backgroundColor: C.orangeFaint }]}>
                    <Ionicons name="wallet-outline" size={14} color={C.orange} />
                    <AppText style={[s.heroBadgeText, { color: C.orange }]}>
                        {driverType === 'Owner operator' ? 'Estimated business profit' : 'Driver earnings after deductions'}
                    </AppText>
                </AppView>
                <AppView style={s.heroMeta}>
                    {companyName && <AppText style={[s.heroCompany, { color: C.text }]}>{companyName}</AppText>}
                    {driverType && <AppText style={[s.heroDriver, { color: C.muted }]}>{driverType}</AppText>}
                </AppView>
            </AppView>
            <AppText style={[s.heroAmount, { color: C.text }]}>{fmt(net)}</AppText>
            <AppText style={[s.heroTripNote, { color: C.muted }]}>{label}</AppText>
            <AppText style={{ color: C.muted, marginTop: 10 }}>{mode === 'trips' ? 'Selected trips only; standalone expenses excluded. Estimated fixed costs allocated by calendar day.' : 'Includes trip and standalone expenses, plus estimated fixed costs.'} This is not a bank balance.</AppText>
            {bd.warnings.map(warning => <AppText key={warning} style={{ color: C.muted, marginTop: 6 }}>{warning}</AppText>)}
            {mode === 'week' && daysUntilReset !== undefined && (
                <AppView style={[s.resetPill, { backgroundColor: C.inputBg }]}>
                    <Ionicons name="refresh-outline" size={11} color={C.muted} />
                    <AppText style={[s.resetPillText, { color: C.muted }]}>
                        {daysUntilReset === 0 ? 'New week today' : `Next week in ${daysUntilReset}d`}
                    </AppText>
                </AppView>
            )}
            {mode === 'week' && <AppView accessibilityLabel="Pay per mile" style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, marginTop: 12, borderRadius: 10, backgroundColor: C.bg }}>
                <Ionicons name="speedometer-outline" size={14} color={C.orange} />
                <AppText style={{ color: C.muted, fontSize: 12 }}>Income / total mile</AppText>
                <AppText style={{ color: C.text, fontWeight: '700', fontSize: 14 }}>{payPerMile != null ? `$${payPerMile.toFixed(2)}` : '—'}</AppText>
            </AppView>}
            <AppText style={{ color: C.muted, marginTop: 10 }}>Entered payable miles: {bd.payableMiles == null ? 'not provided' : bd.payableMiles.toLocaleString()}</AppText>
            <AppView style={[s.heroFooter, { backgroundColor: C.bg }]}>
                <AppView style={s.heroStat}>
                    <AppText style={[s.heroStatLabel, { color: C.muted }]}>Income before deductions</AppText>
                    <AppText style={[s.heroStatValue, { color: C.text }]}>{fmt(gross)}</AppText>
                </AppView>
                <AppView style={[s.heroStatDivider, { backgroundColor: C.border }]} />
                <AppView style={s.heroStat}>
                    <AppText style={[s.heroStatLabel, { color: C.muted }]}>Calculated result</AppText>
                    <AppText style={[s.heroStatValue, { color: net < 0 ? C.red : C.text }]}>
                        {fmt(net)}
                    </AppText>
                </AppView>
                <AppView style={[s.heroStatDivider, { backgroundColor: C.border }]} />
                <AppView style={s.heroStat}>
                    <AppText style={[s.heroStatLabel, { color: C.muted }]}>Expenses</AppText>
                    <AppText style={[s.heroStatValue, { color: C.orange }]}>
                        {fmt('totalDeductions' in bd ? bd.totalDeductions : (bd as WeeklyBreakdown).totalDeductions)}
                    </AppText>
                </AppView>
            </AppView>
        </AppView>
    );
}

// ─── Waterfall breakdown card ─────────────────────────────────────────────────

function WaterfallRow({
    label,
    value,
    running,
    isTotal,
    accent,
    icon,
    C,
}: {
    label: string;
    value: number;
    running?: number;
    isTotal?: boolean;
    accent?: string;
    icon?: React.ComponentProps<typeof Ionicons>['name'];
    C: AppColors;
}) {
    if (value === 0 && !isTotal) return null;
    return (
        <AppView style={[s.wfRow, isTotal && s.wfTotalRow]}>
            <AppView style={s.wfLeft}>
                {!isTotal && (
                    <AppView style={[s.wfBar, { backgroundColor: (accent ?? colors.danger) + '30' }]}>
                        <Ionicons name={icon ?? "remove-outline"} size={13} color={accent ?? colors.danger} />
                    </AppView>
                )}
                <AppText style={[s.wfLabel, { color: isTotal ? C.text : C.muted }, isTotal && s.wfLabelBold]}>
                    {label}
                </AppText>
            </AppView>
            <AppView style={s.wfRight}>
                {!isTotal && (
                    <AppText style={[s.wfDeduct, { color: accent ?? colors.danger }]}>
                        −{fmtDec(value)}
                    </AppText>
                )}
                {running !== undefined && (
                    <AppText style={[s.wfRunning, { color: running >= 0 ? C.text : C.red }, isTotal && s.wfRunningBold]}>
                        {running >= 0 ? fmtDec(running) : `−${fmtDec(Math.abs(running))}`}
                    </AppText>
                )}
            </AppView>
        </AppView>
    );
}

function BreakdownCard({
    gross,
    fixedItems,
    fixedTotal,
    tripExpenses,
    flexExpenses,
    fuelTotal,
    netIncome,
    carriedForwardTotal,
    workedDays,
    C,
}: {
    gross: number;
    fixedItems: FixedDeductionItems;
    fixedTotal: number;
    tripExpenses: number;
    flexExpenses: number;
    fuelTotal: number;
    netIncome: number;
    carriedForwardTotal: number;
    workedDays: number;
    C: AppColors;
}) {
    const otherExpenses = money(tripExpenses + flexExpenses - fuelTotal);
    return (
        <AppView style={[s.breakdownCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <AppView style={s.breakdownHeader}>
                <Ionicons name="git-merge-outline" size={16} color={C.orange} />
                <AppText style={[s.breakdownTitle, { color: C.text }]}>Profit Waterfall</AppText>
                <AppView style={[s.daysPill, { backgroundColor: C.orangeFaint }]}>
                    <AppText style={[s.daysPillText, { color: C.orange }]}>
                        {workedDays} {workedDays === 1 ? 'day' : 'days'} worked
                    </AppText>
                </AppView>
            </AppView>

            {/* Gross income anchor */}
            {carriedForwardTotal > 0 && <AppText style={{ color: C.orange, fontSize: 11, paddingHorizontal: 16, paddingTop: 8 }}>
                Includes {fmtDec(carriedForwardTotal)} carried from unworked weeks
            </AppText>}
            <AppView style={[s.breakdownDivider, { backgroundColor: C.border }]} />
            <AppView style={s.wfGrossRow}>
                <AppText style={[s.wfGrossLabel, { color: C.muted }]}>Income before deductions</AppText>
                <AppText style={[s.wfGrossValue, { color: C.text }]}>{fmtDec(gross)}</AppText>
            </AppView>

            {/* ── Stage 2: Fixed overhead ── */}
            {(fixedTotal > 0 || tripExpenses > 0 || flexExpenses > 0) && (
                <>
                    <AppView style={[s.breakdownDivider, { backgroundColor: C.border }]} />
                    <AppText style={[s.wfStageLabel, { color: C.faint }]}>
                        Estimated fixed allocations
                    </AppText>
                    {fixedItems.dispatchFee > 0 && (
                        <WaterfallRow C={C} label="Dispatch Fee" value={fixedItems.dispatchFee} accent={colors.danger} />
                    )}
                    {fixedItems.truckLease > 0 && (
                        <WaterfallRow C={C} label="Truck Lease" value={fixedItems.truckLease} accent={colors.danger} />
                    )}
                    {fixedItems.cargoInsurance > 0 && (
                        <WaterfallRow C={C} label="Cargo Insurance" value={fixedItems.cargoInsurance} accent={colors.danger} />
                    )}
                    {fixedItems.ifta > 0 && (
                        <WaterfallRow C={C} label="IFTA" value={fixedItems.ifta} accent={colors.danger} />
                    )}
                    {fixedItems.eld > 0 && (
                        <WaterfallRow C={C} label="ELD" value={fixedItems.eld} accent={colors.danger} />
                    )}
                    {fixedItems.def > 0 && (
                        <WaterfallRow C={C} label="DEF (fixed allowance)" icon="water-outline" value={fixedItems.def} accent={colors.danger} />
                    )}
                    {fixedItems.administrationFee > 0 && (
                        <WaterfallRow C={C} label="Admin Fee" value={fixedItems.administrationFee} accent={colors.danger} />
                    )}
                    <WaterfallRow C={C} label="Fuel & DEF" icon="water-outline" value={fuelTotal} accent={colors.warning} />
                    <WaterfallRow C={C} label="Trailer Rent" icon="cube-outline" value={fixedItems.trailerRent} accent={colors.warning} />
                    <WaterfallRow C={C} label="Other Expenses" icon="receipt-outline" value={otherExpenses} accent={colors.warning} />
                </>
            )}

            {/* ── Net profit ── */}
            <AppView style={[s.breakdownDivider, { backgroundColor: C.border }]} />
            <WaterfallRow
                C={C}
                label="Calculated result"
                value={0}
                running={netIncome}
                isTotal
            />
        </AppView>
    );
}

// ─── Performance metric card ──────────────────────────────────────────────────

// ─── Trip selector (multi-trip mode) ─────────────────────────────────────────

function TripSelectorCard({
    trips,
    selectedIds,
    onToggle,
    C,
}: {
    trips: Trip[];
    selectedIds: Set<string>;
    onToggle: (id: string) => void;
    C: AppColors;
}) {
    if (trips.length === 0) {
        return (
            <AppView style={[s.tripSelectorCard, { backgroundColor: C.card, borderColor: C.border }]}>
                <AppText style={[s.tripSelectorEmpty, { color: C.muted }]}>
                    No trips logged yet. Add trips in the History tab.
                </AppText>
            </AppView>
        );
    }
    return (
        <AppView style={[s.tripSelectorCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <AppText style={[s.tripSelectorHint, { color: C.muted }]}>
                Select trips to analyse their combined P&amp;L:
            </AppText>
            {trips.slice(0, 20).map((trip, idx) => {
                const selected = selectedIds.has(trip.id);
                return (
                    <React.Fragment key={trip.id}>
                        {idx > 0 && <AppView style={[s.divider, { backgroundColor: C.border }]} />}
                        <TouchableOpacity
                            style={s.tripSelectRow}
                            onPress={() => onToggle(trip.id)}
                            activeOpacity={0.75}
                        >
                            <AppView style={[
                                s.tripCheckbox,
                                { borderColor: selected ? C.orange : C.faint, backgroundColor: selected ? C.orange : 'transparent' },
                            ]}>
                                {selected && <Ionicons name="checkmark" size={12} color="#FFF" />}
                            </AppView>
                            <AppView style={s.tripSelectInfo}>
                                <AppText style={[s.tripSelectName, { color: C.text }]} numberOfLines={1}>
                                    {trip.name}
                                </AppText>
                                <AppText style={[s.tripSelectMeta, { color: C.muted }]}>
                                    {actualDate(trip).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                    {trip.totalMiles > 0 ? ` · ${trip.totalMiles.toLocaleString()} mi` : ''}
                                </AppText>
                            </AppView>
                            <AppText style={[s.tripSelectGross, { color: C.text }]}>
                                {tripIncome(trip, null).earnings != null ? fmt(tripIncome(trip, null).earnings!) : 'Income unresolved'}
                            </AppText>
                        </TouchableOpacity>
                    </React.Fragment>
                );
            })}
            {trips.length > 20 && (
                <AppText style={[s.tripSelectorMore, { color: C.faint }]}>
                    + {trips.length - 20} more trips in History
                </AppText>
            )}
        </AppView>
    );
}
// ─── Expense row ──────────────────────────────────────────────────────────────

function ExpenseRow({
    item,
    onDelete,
    onEdit,
    C,
}: {
    item: FlexibleExpense;
    onDelete: (id: string) => void;
    onEdit: (id: string) => void;
    C: AppColors;
}) {
    const meta = EXPENSE_TYPE_META[item.type];
    return (
        <AppView style={s.expenseRow}>
            <AppView style={[s.expenseIconWrap, { backgroundColor: meta.bg }]}>
                <Ionicons name={meta.icon as any} size={18} color={meta.color} />
            </AppView>
            <AppView style={s.expenseInfo}>
                <AppText style={[s.expenseType, { color: C.text }]}>
                    {item.defAmount != null ? 'Diesel + DEF' : item.type === 'fuel' && item.fuelType ? item.fuelType : EXPENSE_TYPE_META[item.type].label}
                </AppText>
                {item.defAmount != null && item.dieselAmount != null && (
                    <AppView>
                        <AppText style={[s.expenseDesc, { color: C.muted }]}>Diesel: {fmt(item.dieselAmount)}</AppText>
                        <AppText style={[s.expenseDesc, { color: C.muted }]}>DEF: {fmt(item.defAmount)}</AppText>
                    </AppView>
                )}
                {item.type === 'fuel' && item.totalGallons && item.pricePerGallon ? (
                    <AppText style={[s.expenseDesc, { color: C.muted }]}>
                        {item.totalGallons} gal · ${item.pricePerGallon.toFixed(3)}/gal
                    </AppText>
                ) : item.description ? (
                    <AppText style={[s.expenseDesc, { color: C.muted }]} numberOfLines={1}>
                        {item.description}
                    </AppText>
                ) : null}
                {item.type === 'fuel' && item.fuelLocation ? (
                    <AppText style={[s.expenseDate, { color: C.faint }]} numberOfLines={1}>
                        {item.fuelLocation}
                    </AppText>
                ) : (
                    <AppText style={[s.expenseDate, { color: C.faint }]}>
                        {actualDate(item).toLocaleDateString('en-US', {
                            month: 'short', day: 'numeric', year: 'numeric',
                        })}
                    </AppText>
                )}
            </AppView>
            <AppView style={s.expenseRight}>
                <AppText style={[s.expenseAmount, { color: C.text }]}>{fmt(item.amount)}</AppText>
                <AppView style={{ flexDirection: 'row', gap: 4 }}>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Edit ${item.description || meta.label}`}
                        onPress={() => onEdit(item.id)} style={s.rowAction}>
                        <Ionicons name="pencil-outline" size={18} color={C.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Delete ${item.description || meta.label}`}
                        onPress={() => onDelete(item.id)} style={s.rowAction}>
                        <Ionicons name="trash-outline" size={18} color={C.muted} />
                    </TouchableOpacity>
                </AppView>
            </AppView>
        </AppView>
    );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function DashboardScreen() {
    const router = useRouter();
    const { width } = useWindowDimensions();
    const wide = width >= 900;
    const storageError = useStorageHealth(s => s.error);
    const { C } = useAppTheme();
    const {
        profile, flexibleExpenses, trips, lastWeekStartEpoch, fixedExpenses, setWorkDaysWorked,
        removeFlexibleExpense, getWeeklyBreakdown, syncError, syncQueue, processSyncQueue,
        getAnalysisForTrips, checkWeekRollover, getDaysUntilReset,
    } = useExpenseStore();

    // Auto-reset flexible expenses when the work week rolls over
    useFocusEffect(
        useCallback(() => {
            checkWeekRollover();
        }, []),
    );

    // ── View mode toggle ──────────────────────────────────────────────────────
    const [mode, setMode] = useState<'week' | 'trips'>('week');
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [selectedWeek, setSelectedWeek] = useState<number | null>(null);
    const workStart = profile?.workPeriodStart ?? 'M';
    const signedUpAt = useAuthStore(state => state.user?.created_at);
    const signedIn = useAuthStore(state => Boolean(state.user));
    const cloudLoaded = useExpenseStore(state => state.cloudLoaded);
    const weekOptions = workWeeks(trips, flexibleExpenses, workStart, [profile?.workStartedAt, signedUpAt, lastWeekStartEpoch]);
    const currentWeek = weekOptions.current;
    const weekStarts = weekOptions.weeks;
    const activeWeek = selectedWeek !== null && weekStarts.includes(selectedWeek) ? selectedWeek : currentWeek;
    const historical = activeWeek !== currentWeek;
    const weekLabel = (epoch: number) => `${epoch === currentWeek ? 'Current Week · ' : ''}${weekOptions.label(epoch)}`;

    const toggleTrip = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    };

    // ── Data for current view ─────────────────────────────────────────────────
    const weekBd = getWeeklyBreakdown(new Date(activeWeek));
    const activeWeekKey = localDate(new Date(activeWeek));
    const activeWeekRange = weekOptions.range(activeWeek);
    const activeWeekTrips = trips.filter(trip => inPeriod(ledgerDate(trip), activeWeekRange));
    const inferredWeekDays = new Set(activeWeekTrips.map(trip => localDate(new Date(ledgerDate(trip))))).size;
    const workedDays = fixedExpenses.workDaysByWeek?.[activeWeekKey] ?? inferredWeekDays;

    // For "Selected Trips" mode: analyse exactly the ticked trips (no date-range bleed)
    const selectedTrips = trips.filter((t) => selectedIds.has(t.id));
    const tripAnalysis: DetailedPeriodAnalysis | null =
        selectedTrips.length > 0
            ? getAnalysisForTrips(Array.from(selectedIds))
            : null;

    // Unified display values
    const displayGross = mode === 'trips' && tripAnalysis ? tripAnalysis.grossTotal : weekBd.grossIncome;
    const displayFixed = mode === 'trips' && tripAnalysis ? tripAnalysis.itemizedFixed : weekBd.fixedItems;
    const displayFixedTotal = mode === 'trips' && tripAnalysis ? tripAnalysis.fixedTotal : weekBd.fixedDeductions;
    const displayTripExp = mode === 'trips' && tripAnalysis ? tripAnalysis.variableTotal : weekBd.tripExpenseDeductions;
    const displayFlexExp = mode === 'trips' ? 0 : weekBd.flexibleDeductions;
    const displayNet = mode === 'trips' && tripAnalysis ? tripAnalysis.netTakeHome : weekBd.netIncome;
    const displayCarriedForward = mode === 'trips' && tripAnalysis ? tripAnalysis.carriedForwardTotal : weekBd.carriedForwardTotal;
    const displayWorkedDays = mode === 'trips'
        ? new Set(selectedTrips.map(trip => localDate(new Date(ledgerDate(trip))))).size
        : workedDays;
    const displayMiles = mode === 'trips'
        ? selectedTrips.reduce((s, t) => s + (t.totalMiles ?? 0), 0)
        : weekBd.totalMiles;
    const [workDaysDraft, setWorkDaysDraft] = useState(String(workedDays));
    React.useEffect(() => setWorkDaysDraft(String(workedDays)), [activeWeekKey, workedDays]);
    const saveWorkedDays = (value: string) => {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed < 0) {
            setWorkDaysDraft(String(workedDays));
            return;
        }
        setWorkDaysDraft(String(parsed));
        setWorkDaysWorked(activeWeekKey, parsed);
    };

    const selectedPeriod = weekOptions.range(activeWeek);
    const periodTrips = mode === 'trips' ? selectedTrips : trips.filter(trip => inPeriod(ledgerDate(trip), selectedPeriod));
    const weekExpenses = flexibleExpenses.filter(expense => inPeriod(ledgerDate(expense), selectedPeriod));
    const periodStandalone = mode === 'trips' ? [] : weekExpenses;
    const addWeekExpense = () => router.push({ pathname: '/(modals)/add-expense', params: { weekStart: localDate(new Date(activeWeek)) } });
    const displayFuel = sumMoney(uniqueExpenses(periodTrips, periodStandalone).filter(expense => expense.type === 'fuel' && applicableExpense(expense, profile)).map(expense => expense.amount));

    // Performance metrics
    const payPerMile = displayMiles > 0 ? displayGross / displayMiles : null;


    const noProfile = !profile;

    return (
        <SafeAreaView style={[s.safe, { backgroundColor: C.topBarBg }]} edges={['top', 'left', 'right']}>
            <StatusBar barStyle={C.statusBar as "light-content" | "dark-content"} backgroundColor={C.topBarBg} />
            <AppView style={[s.topBar, { backgroundColor: C.topBarBg }]}>
                <AppView>
                    <AppText style={[s.appName, { color: C.text }]}>RigLedger</AppText>
                    <AppText style={[s.appTagline, { color: C.muted }]}>Truck Driver Expense Tracker</AppText>
                </AppView>
                <TouchableOpacity
                    style={s.profileBtn}
                    onPress={() => router.push('/(tabs)/profile')}
                    activeOpacity={0.8}
                >
                    <Ionicons name="person-circle-outline" size={28} color={C.text} />
                </TouchableOpacity>
            </AppView>

            <ScrollView
                style={[s.scroll, { backgroundColor: C.bg }]}
                contentContainerStyle={s.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {noProfile && (
                    <TouchableOpacity
                        style={[s.setupBanner, { backgroundColor: C.orangeFaint, borderColor: C.orangeLight }]}
                        onPress={() => router.push('/(modals)/driver-setup')}
                        activeOpacity={0.85}
                    >
                        <AppView style={[s.setupBannerIcon, { backgroundColor: C.orangeLight }]}>
                            <Ionicons name="alert-circle-outline" size={20} color={C.orange} />
                        </AppView>
                        <AppView style={s.setupBannerText}>
                            <AppText style={[s.setupBannerTitle, { color: C.orangeDark }]}>Profile not set up</AppText>
                            <AppText style={[s.setupBannerSub, { color: C.orange }]}>
                                Tap to complete your driver setup
                            </AppText>
                        </AppView>
                        <Ionicons name="chevron-forward" size={18} color={C.orange} />
                    </TouchableOpacity>
                )}

                {signedIn && !cloudLoaded && <AppView style={{ padding: 12, marginBottom: 12, backgroundColor: C.orangeFaint, borderRadius: 12 }}>
                    <AppText accessibilityRole="alert" style={{ color: C.orange }}>Showing cached records while cloud history loads. Totals may be incomplete until connected.</AppText>
                </AppView>}
                {storageError ? <AppText accessibilityRole="alert" style={{ color: C.red, padding: 12 }}>{storageError}</AppText> : null}
                {syncError ? <AppView style={{ padding: 12 }}>
                    <AppText accessibilityRole="alert" style={{ color: C.red }}>{syncError}</AppText>
                    <TouchableOpacity onPress={() => void processSyncQueue()}><AppText style={{ color: C.orange }}>Retry sync ({syncQueue.length})</AppText></TouchableOpacity>
                </AppView> : null}
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add expense" style={[s.quickAdd, { backgroundColor: C.orange }]} onPress={addWeekExpense}>
                    <Ionicons name="add" size={22} color="#FFFFFF" />
                    <AppText style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>Add expense</AppText>
                </TouchableOpacity>
                {/* ── Mode toggle ─────────────────────────────────────────── */}
                <AppView style={[s.modeToggle, { backgroundColor: C.card, borderColor: C.border }]}>
                    {(['week', 'trips'] as const).map((m) => (
                        <TouchableOpacity
                            key={m}
                            style={[s.modeBtn, mode === m && { backgroundColor: C.orange }]}
                            onPress={() => setMode(m)}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name={m === 'week' ? 'calendar-outline' : 'checkmark-circle-outline'}
                                size={14}
                                color={mode === m ? '#FFF' : C.muted}
                            />
                            <AppText style={[s.modeBtnText, { color: mode === m ? '#FFF' : C.muted }]}>
                                {m === 'week' ? 'Weekly Overview' : 'Selected Trips'}
                            </AppText>
                        </TouchableOpacity>
                    ))}
                </AppView>

                {mode === 'week' && <WeekBar weeks={weekStarts} current={currentWeek} selected={activeWeek} label={weekLabel}
                    onSelect={epoch => setSelectedWeek(epoch === currentWeek ? null : epoch)} C={C} accessibilityLabel="Select week" />}

                {/* ── Trip selector (shown in trips mode) ─────────────────── */}
                {mode === 'trips' && (
                    <TripSelectorCard
                        trips={trips}
                        selectedIds={selectedIds}
                        onToggle={toggleTrip}
                        C={C}
                    />
                )}

                {/* ── Hero + Waterfall ─────────────────────────────────────── */}
                {(mode === 'week' || selectedTrips.length > 0) && (
                    <AppView style={wide ? { flexDirection: 'row', gap: 20, alignItems: 'stretch' } : { gap: 0 }}>
                        <AppView style={wide ? { flex: 1 } : undefined}><HeroCard
                            C={C}
                            bd={mode === 'trips' && tripAnalysis ? tripAnalysis : weekBd}
                            companyName={profile?.companyName}
                            driverType={profile?.driverType}
                            mode={mode}
                            selectedCount={selectedIds.size}
                            historical={historical}
                            payPerMile={payPerMile}
                            daysUntilReset={mode === 'week' && !historical ? getDaysUntilReset() : undefined}
                        />

                        </AppView><AppView style={wide ? { flex: 1 } : undefined}><BreakdownCard
                            C={C}
                            gross={displayGross}
                            fixedItems={displayFixed}
                            fixedTotal={displayFixedTotal}
                            tripExpenses={displayTripExp}
                            flexExpenses={displayFlexExp}
                            fuelTotal={displayFuel}
                            netIncome={displayNet}
                            carriedForwardTotal={displayCarriedForward}
                            workedDays={displayWorkedDays}
                        />
                        </AppView>
                    </AppView>
                )}

                <TouchableOpacity
                    style={[s.driverSetupCard, { backgroundColor: C.card, borderColor: C.border }]}
                    onPress={() => router.push('/(modals)/driver-setup')}
                    activeOpacity={0.82}
                >
                    <AppView style={[s.driverSetupIconWrap, { backgroundColor: C.orangeFaint }]}>
                        <Ionicons name="construct-outline" size={20} color={C.orange} />
                    </AppView>
                    <AppView style={s.driverSetupText}>
                        <AppText style={[s.driverSetupTitle, { color: C.text }]}>Driver Setup</AppText>
                        <AppText style={[s.driverSetupSub, { color: C.muted }]}>
                            {profile ? 'Update your pay structure & fixed costs' : 'Set up rates, deductions & company info'}
                        </AppText>
                        <AppText style={{ color: C.orange, fontSize: 12, marginTop: 4 }}>{workedDays} {workedDays === 1 ? 'day' : 'days'} worked · {weekLabel(activeWeek)}</AppText>
                    </AppView>
                    <Ionicons name="chevron-forward" size={18} color={C.faint} />
                </TouchableOpacity>

                {mode === 'week' && <AppView style={[s.workDaysControl, { backgroundColor: C.card, borderColor: C.border }]}>
                    <AppView style={s.workDaysRow}>
                        <AppText style={{ color: C.text, flex: 1, fontWeight: '600' }}>Days worked this week</AppText>
                        <TextInput
                            accessibilityLabel="Days worked this week"
                            keyboardType="number-pad"
                            selectTextOnFocus
                            value={workDaysDraft}
                            onChangeText={setWorkDaysDraft}
                            onEndEditing={event => saveWorkedDays(event.nativeEvent.text)}
                            style={[s.workDaysInput, { color: C.orange, borderColor: C.border, backgroundColor: C.inputBg }]}
                        />
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Save days worked"
                            onPress={() => saveWorkedDays(workDaysDraft)}
                            activeOpacity={0.8}
                            style={[s.workDaysSave, { backgroundColor: C.orange }]}
                        >
                            <AppText style={s.workDaysSaveText}>Save</AppText>
                        </TouchableOpacity>
                    </AppView>
                    <AppText style={{ color: C.muted, fontSize: 11, marginTop: 6 }}>Enter fixed amounts in Driver Setup; this count prorates those saved costs. At 0 days, this week’s costs carry to the next week with work.</AppText>
                </AppView>}

                {mode === 'week' && <AppView accessibilityLabel="Standalone Expenses" style={[s.expenseList, { backgroundColor: C.card, borderColor: C.border }]}>
                    <AppView style={s.ledgerHeader}>
                        <AppView style={{ flex: 1 }}>
                            <AppText style={[s.ledgerTitle, { color: C.text }]}>Expenses</AppText>
                            <AppText style={[s.ledgerSubtitle, { color: C.muted }]}>{weekLabel(activeWeek)}</AppText>
                        </AppView>
                        {weekExpenses.length > 0 ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add standalone expense"
                            style={[s.ledgerAdd, { borderColor: C.border }]} onPress={addWeekExpense}>
                            <Ionicons name="add" size={18} color={C.orange} /><AppText style={{ color: C.orange, fontWeight: '600' }}>Add</AppText>
                        </TouchableOpacity> : null}
                    </AppView>
                    {weekExpenses.length === 0 ? <AppView style={s.ledgerEmpty}>
                        <Ionicons name="receipt-outline" size={28} color={C.faint} />
                        <AppText style={[s.ledgerEmptyTitle, { color: C.text }]}>No expenses yet</AppText>
                        <AppText style={[s.ledgerEmptyCopy, { color: C.muted }]}>No expenses recorded for the selected week.</AppText>
                        <PrimaryButton label="Add expense" onPress={addWeekExpense} />
                    </AppView> : <>
                        {[...weekExpenses].sort((a, b) => b.date.localeCompare(a.date)).map(item => <AppView key={item.id} style={{ borderTopWidth: 1, borderColor: C.border }}>
                            <ExpenseRow item={item} C={C}
                                onEdit={id => router.push({ pathname: '/(modals)/add-expense', params: { expenseId: id } })}
                                onDelete={id => confirmDelete('Delete this expense?', () => removeFlexibleExpense(id))} />
                        </AppView>)}
                    </>}
                </AppView>}

                <AppView style={{ height: 140 }} />
            </ScrollView>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    safe: {
        flex: 1
    },

    quickAdd: { minHeight: 52, borderRadius: 12, padding: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
    topBar: {
        maxWidth: 1080, width: '100%', alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 20,
    },
    appName: {
        fontSize: 24,
        fontWeight: '900',
        color: '#FFFFFF',
        letterSpacing: -0.5
    },
    appTagline: {
        fontSize: 11,
        color: 'rgba(255,255,255,0.7)',
        marginTop: 2,
        fontWeight: '500'
    },
    profileBtn: {
        width: 40, height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    },

    scroll: {
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
        marginTop: -4
    },
    scrollContent: {
        padding: 20, maxWidth: 1080, width: '100%', alignSelf: 'center'
    },

    setupBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 16,
        padding: 14,
        marginBottom: 20,
        borderWidth: 1.5,
        gap: 12,
    },
    setupBannerIcon: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center'
    },
    setupBannerText: {
        flex: 1
    },
    setupBannerTitle: {
        fontSize: 14,
        fontWeight: '700'
    },
    setupBannerSub: {
        fontSize: 12,
        marginTop: 2
    },

    driverSetupCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 14,
        marginBottom: 16,
    },
    driverSetupIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    driverSetupText: {
        flex: 1
    },
    driverSetupTitle: {
        fontSize: 15,
        fontWeight: '700'
    },
    driverSetupSub: {
        fontSize: 12,
        marginTop: 2
    },

    heroCard: {
        borderWidth: 1,
        borderRadius: 16,
        padding: 24,
        marginBottom: 16,
        shadowOpacity: 0.03,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 1,
    },
    heroTop: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 16
    },
    heroBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.22)',
        borderRadius: 20,
        paddingHorizontal: 10,
        paddingVertical: 9,
    },
    heroBadgeText: {
        fontSize: 12,
        color: '#FFFFFF',
        fontWeight: '700'
    },
    heroMeta: {
        alignItems: 'flex-end'
    },
    heroCompany: {
        fontSize: 18,
        color: colors.white,
        fontWeight: '800'
    },
    heroDriver: {
        fontSize: 11,
        color: colors.white,
        marginTop: 4,
        fontWeight: '600'
    },
    heroAmount: {
        fontSize: 40,
        fontWeight: '900',
        color: colors.white,
        letterSpacing: -1.5
    },
    heroTripNote: {
        fontSize: 12,
        color: 'rgba(255,255,255,0.6)',
        marginTop: 2,
        fontWeight: '500',
    },
    resetPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 8,
        backgroundColor: 'rgba(0,0,0,0.18)',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 5,
        alignSelf: 'flex-start',
    },
    resetPillText: {
        fontSize: 11,
        color: 'rgba(255,255,255,0.85)',
        fontWeight: '600',
    },
    heroNote: {
        fontSize: 13,
        color: 'rgba(255,255,255,0.65)',
        marginTop: 4,
        fontWeight: '500'
    },
    heroFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 16,
        backgroundColor: 'rgba(0,0,0,0.15)',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 16,
        gap: 0,
    },
    heroStat: {
        flex: 1,
        alignItems: 'center',
    },
    heroStatDivider: {
        width: 1,
        height: 28,
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    heroStatLabel: {
        fontSize: 10,
        color: 'rgba(255,255,255,0.65)',
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 2,
    },
    heroStatValue: {
        fontSize: 15,
        fontWeight: '800',
        color: '#FFFFFF',
    },
    heroStatNegative: {
        color: '#FCA5A5',
    },

    // ── Breakdown card ────────────────────────────────────────────────────────
    breakdownCard: {
        marginBottom: 16,
        borderRadius: 20,
        borderWidth: StyleSheet.hairlineWidth,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    breakdownHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    breakdownTitle: {
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: -0.2,
    },
    breakdownSubtitle: {
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 4,
    },
    breakdownDivider: {
        height: StyleSheet.hairlineWidth,
    },
    deductRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    deductLabel: {
        fontSize: 13,
        fontWeight: '500',
    },
    deductValue: {
        fontSize: 13,
        fontWeight: '700',
    },
    netRow: {
        paddingVertical: 14,
    },
    netLabel: {
        fontSize: 14,
        fontWeight: '800',
    },
    netValue: {
        fontSize: 18,
        fontWeight: '900',
        letterSpacing: -0.5,
    },

    statsRow: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 20
    },
    statCard: {
        flex: 1,
        borderRadius: 18,
        padding: 16,
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    statIconWrap: {
        width: 32,
        height: 32,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10
    },
    statValue: {
        fontSize: 20,
        fontWeight: '800',

        letterSpacing: -0.5
    },
    statSub: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 1,
    },
    statLabel: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 4,
        textTransform: 'uppercase',
        letterSpacing: 0.5
    },

    infoBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: '#FFFBEB',
        borderRadius: 12,
        padding: 12,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    infoText: {
        flex: 1,
        fontSize: 12,
        color: '#92400E',
        lineHeight: 18
    },

    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 14
    },
    sectionHeaderRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginLeft: 'auto',
    },
    resetBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    resetBtnText: {
        fontSize: 12,
        fontWeight: '700',
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '800'
    },
    countPill: {
        borderRadius: 12,
        paddingHorizontal: 8,
        paddingVertical: 2,
        minWidth: 24,
        alignItems: 'center'
    },
    countPillText: {
        fontSize: 12,
        color: '#FFFFFF',
        fontWeight: '700'
    },

    ledgerHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 20 },
    ledgerTitle: { fontSize: 18, fontWeight: '700' },
    ledgerSubtitle: { fontSize: 13, marginTop: 4 },
    ledgerAdd: { minHeight: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 6, alignItems: 'center' },
    ledgerEmpty: { paddingTop: 12, paddingBottom: 4 },
    ledgerEmptyTitle: { fontSize: 16, fontWeight: '600', marginTop: 12 },
    ledgerEmptyCopy: { fontSize: 14, lineHeight: 21, marginTop: 6 },
    rowAction: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
    expenseList: {
        padding: 20,
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 }, elevation: 2,
    },
    expenseRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 0,
        paddingVertical: 16,
        gap: 12
    },
    expenseIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center'
    },
    expenseInfo: { flex: 1, minWidth: 0 },
    expenseType: { fontSize: 14, fontWeight: '700' },
    expenseDesc: { fontSize: 12, marginTop: 2 },
    expenseDate: { fontSize: 11, marginTop: 3 },
    expenseRight: { minWidth: 92, alignItems: 'flex-end', gap: 6 },
    expenseAmount: { fontSize: 15, fontWeight: '800' },
    divider: { height: 1, marginHorizontal: 16 },

    emptyState: {
        alignItems: 'center',
        paddingVertical: 52
    },
    emptyIconWrap: {
        width: 72,
        height: 72,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16
    },
    emptyTitle: {
        fontSize: 17,
        fontWeight: '700',
        marginBottom: 6
    },
    emptySub: {
        fontSize: 13,
        textAlign: 'center',
        lineHeight: 20,
        paddingHorizontal: 24
    },

    fabWrap: {
        position: 'absolute',
        bottom: Platform.OS === 'ios' ? 116 : 96,
        right: 20
    },
    fab: {
        width: 62,
        height: 62,
        borderRadius: 31,
        alignItems: 'center',
        justifyContent: 'center',
        shadowOpacity: 0.5,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 }, elevation: 8,
    },

    // ── Mode toggle ───────────────────────────────────────────────────────────
    modeToggle: {
        flexDirection: 'row',
        borderRadius: 14,
        borderWidth: 1,
        overflow: 'hidden',
        marginBottom: 16,
    },
    modeBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderRadius: 13,
    },
    modeBtnText: {
        fontSize: 13,
        fontWeight: '700',
    },

    // ── Trip selector ─────────────────────────────────────────────────────────
    tripSelectorCard: {
        borderRadius: 16,
        borderWidth: 1,
        marginBottom: 16,
        overflow: 'hidden',
    },
    tripSelectorHint: {
        fontSize: 12,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 8,
        fontWeight: '500',
    },
    tripSelectorEmpty: {
        fontSize: 13,
        textAlign: 'center',
        padding: 24,
    },
    tripSelectRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 12,
    },
    tripCheckbox: {
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tripSelectInfo: { flex: 1 },
    tripSelectName: { fontSize: 13, fontWeight: '700' },
    tripSelectMeta: { fontSize: 11, marginTop: 2 },
    tripSelectGross: { fontSize: 14, fontWeight: '800' },
    tripSelectorMore: { fontSize: 12, textAlign: 'center', paddingBottom: 12 },

    // ── Waterfall rows ────────────────────────────────────────────────────────
    wfRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 7,
    },
    wfTotalRow: {
        paddingVertical: 14,
    },
    wfLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    wfBar: {
        width: 20,
        height: 20,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    wfBarText: {
        fontSize: 13,
        fontWeight: '900',
        lineHeight: 16,
    },
    wfLabel: { fontSize: 13, fontWeight: '500' },
    wfLabelBold: { fontWeight: '800', fontSize: 14 },
    wfRight: { alignItems: 'flex-end' },
    wfDeduct: { fontSize: 12, fontWeight: '600' },
    wfRunning: { fontSize: 14, fontWeight: '700' },
    wfRunningBold: { fontSize: 18, fontWeight: '900', letterSpacing: -0.5 },

    // Gross anchor row inside waterfall
    wfGrossRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    wfGrossLabel: { fontSize: 13, fontWeight: '500' },
    wfGrossValue: { fontSize: 15, fontWeight: '800' },

    // Stage label
    wfStageLabel: {
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 4,
    },

    // After on-road costs subtotal
    wfSubtotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 8,
        marginHorizontal: 12,
        marginBottom: 4,
        borderRadius: 8,
        borderWidth: 1,
    },
    wfSubtotalLabel: { fontSize: 12, fontWeight: '600' },
    wfSubtotalValue: { fontSize: 13, fontWeight: '800' },

    // Days pill in breakdown header
    daysPill: {
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: 3,
        marginLeft: 'auto',
    },
    daysPillText: {
        fontSize: 11,
        fontWeight: '700',
    },
    workDaysControl: {
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginTop: 8,
        marginBottom: 16,
    },
    workDaysRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    workDaysInput: { width: 84, height: 40, borderWidth: 1, borderRadius: 10, textAlign: 'center', fontSize: 17, fontWeight: '800' },
    workDaysSave: { minHeight: 40, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    workDaysSaveText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

    // ── Performance metrics ───────────────────────────────────────────────────
    metricsRow: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 12,
    },
    metricCard: {
        flex: 1,
        borderRadius: 14,
        padding: 14,
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    metricIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    metricValue: {
        fontSize: 17,
        fontWeight: '800',
        letterSpacing: -0.3,
    },
    metricLabel: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 3,
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
});
