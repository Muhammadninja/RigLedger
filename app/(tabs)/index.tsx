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
    TouchableOpacity,
    useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks';
import { useExpenseStore } from '@/store';
import type { DetailedPeriodAnalysis, FixedDeductionItems, WeeklyBreakdown } from '@/store/expenseStore';
import { computeWorkWeekStart } from '@/store/expenseStore';
import type { FlexibleExpense, Trip } from '@/types';
import { ledgerDate } from '@/utils/ledgerPeriod';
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
    C,
}: {
    bd: WeeklyBreakdown | DetailedPeriodAnalysis;
    companyName?: string;
    driverType?: string;
    mode: 'week' | 'trips';
    selectedCount: number;
    daysUntilReset?: number;
    historical?: boolean;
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
        <AppView style={[s.heroCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <AppView style={s.heroTop}>
                <AppView style={[s.heroBadge, { backgroundColor: C.orangeFaint }]}>
                    <Ionicons name="wallet-outline" size={14} color={C.orange} />
                    <AppText style={[s.heroBadgeText, { color: C.orange }]}>
                        {mode === 'trips' ? 'Selected Trip Gross' : 'Weekly Gross'}
                    </AppText>
                </AppView>
                <AppView style={s.heroMeta}>
                    {companyName && <AppText style={[s.heroCompany, { color: C.text }]}>{companyName}</AppText>}
                    {driverType && <AppText style={[s.heroDriver, { color: C.muted }]}>{driverType}</AppText>}
                </AppView>
            </AppView>
            <AppText style={[s.heroAmount, { color: C.text }]}>{fmt(gross)}</AppText>
            <AppText style={[s.heroTripNote, { color: C.muted }]}>{label}</AppText>
            {mode === 'week' && daysUntilReset !== undefined && (
                <AppView style={[s.resetPill, { backgroundColor: C.inputBg }]}>
                    <Ionicons name="refresh-outline" size={11} color={C.muted} />
                    <AppText style={[s.resetPillText, { color: C.muted }]}>
                        {daysUntilReset === 0 ? 'New week today' : `Next week in ${daysUntilReset}d`}
                    </AppText>
                </AppView>
            )}
            <AppView style={[s.heroFooter, { backgroundColor: C.bg }]}>
                <AppView style={s.heroStat}>
                    <AppText style={[s.heroStatLabel, { color: C.muted }]}>Gross</AppText>
                    <AppText style={[s.heroStatValue, { color: C.text }]}>{fmt(gross)}</AppText>
                </AppView>
                <AppView style={[s.heroStatDivider, { backgroundColor: C.border }]} />
                <AppView style={s.heroStat}>
                    <AppText style={[s.heroStatLabel, { color: C.muted }]}>Net</AppText>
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
    C,
}: {
    label: string;
    value: number;
    running?: number;
    isTotal?: boolean;
    accent?: string;
    C: AppColors;
}) {
    if (value === 0 && !isTotal) return null;
    return (
        <AppView style={[s.wfRow, isTotal && s.wfTotalRow]}>
            <AppView style={s.wfLeft}>
                {!isTotal && (
                    <AppView style={[s.wfBar, { backgroundColor: (accent ?? colors.danger) + '30' }]}>
                        <AppText style={[s.wfBarText, { color: accent ?? colors.danger }]}>−</AppText>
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
    netIncome,
    days,
    C,
}: {
    gross: number;
    fixedItems: FixedDeductionItems;
    fixedTotal: number;
    tripExpenses: number;
    flexExpenses: number;
    netIncome: number;
    days: number;
    C: AppColors;
}) {
    const afterTripCosts = gross - tripExpenses - flexExpenses;
    const isPartialWeek = days < 7;

    return (
        <AppView style={[s.breakdownCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <AppView style={s.breakdownHeader}>
                <Ionicons name="git-merge-outline" size={16} color={C.orange} />
                <AppText style={[s.breakdownTitle, { color: C.text }]}>Profit Waterfall</AppText>
                {isPartialWeek && (
                    <AppView style={[s.daysPill, { backgroundColor: C.orangeFaint }]}>
                        <AppText style={[s.daysPillText, { color: C.orange }]}>
                            {days}d of 7
                        </AppText>
                    </AppView>
                )}
            </AppView>

            {/* Gross income anchor */}
            <AppView style={[s.breakdownDivider, { backgroundColor: C.border }]} />
            <AppView style={s.wfGrossRow}>
                <AppText style={[s.wfGrossLabel, { color: C.muted }]}>Gross Income</AppText>
                <AppText style={[s.wfGrossValue, { color: C.text }]}>{fmtDec(gross)}</AppText>
            </AppView>

            {/* ── Stage 1: On-road / variable costs ── */}
            {(tripExpenses > 0 || flexExpenses > 0) && (
                <>
                    <AppView style={[s.breakdownDivider, { backgroundColor: C.border }]} />
                    <AppText style={[s.wfStageLabel, { color: C.faint }]}>On-Road Costs</AppText>
                    {tripExpenses > 0 && (
                        <WaterfallRow C={C} label="Trip Expenses (fuel/tolls)" value={tripExpenses} accent={colors.warning} />
                    )}
                    {flexExpenses > 0 && (
                        <WaterfallRow C={C} label="Violations / Fees / Other" value={flexExpenses} accent={colors.warning} />
                    )}
                    <AppView style={[s.wfSubtotalRow, { borderColor: C.border }]}>
                        <AppText style={[s.wfSubtotalLabel, { color: C.muted }]}>After On-Road Costs</AppText>
                        <AppText style={[s.wfSubtotalValue, { color: afterTripCosts >= 0 ? C.text : C.red }]}>
                            {afterTripCosts >= 0 ? fmtDec(afterTripCosts) : `−${fmtDec(Math.abs(afterTripCosts))}`}
                        </AppText>
                    </AppView>
                </>
            )}

            {/* ── Stage 2: Fixed overhead ── */}
            {fixedTotal > 0 && (
                <>
                    <AppView style={[s.breakdownDivider, { backgroundColor: C.border }]} />
                    <AppText style={[s.wfStageLabel, { color: C.faint }]}>
                        Fixed Overhead{isPartialWeek ? ` (${days}-day proportional)` : ''}
                    </AppText>
                    {fixedItems.dispatchFee > 0 && (
                        <WaterfallRow C={C} label="Dispatch Fee" value={fixedItems.dispatchFee} accent={colors.danger} />
                    )}
                    {fixedItems.truckLease > 0 && (
                        <WaterfallRow C={C} label="Truck Lease" value={fixedItems.truckLease} accent={colors.danger} />
                    )}
                    {fixedItems.trailerRent > 0 && (
                        <WaterfallRow C={C} label="Trailer Rent" value={fixedItems.trailerRent} accent={colors.danger} />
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
                        <WaterfallRow C={C} label="DEF" value={fixedItems.def} accent={colors.danger} />
                    )}
                    {fixedItems.administrationFee > 0 && (
                        <WaterfallRow C={C} label="Admin Fee" value={fixedItems.administrationFee} accent={colors.danger} />
                    )}
                </>
            )}

            {/* ── Net profit ── */}
            <AppView style={[s.breakdownDivider, { backgroundColor: C.border }]} />
            <WaterfallRow
                C={C}
                label="Net Profit"
                value={0}
                running={netIncome}
                isTotal
            />
        </AppView>
    );
}

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
    label,
    value,
    sub,
    icon,
    accent,
    bgColor,
    C,
}: {
    label: string;
    value: string;
    sub?: string;
    icon: string;
    accent: string;
    bgColor: string;
    C: AppColors;
}) {
    return (
        <AppView style={[s.statCard, { backgroundColor: bgColor }]}>
            <AppView style={[s.statIconWrap, { backgroundColor: accent + '20' }]}>
                <Ionicons name={icon as any} size={16} color={accent} />
            </AppView>
            <AppText style={[s.statValue, { color: accent }]}>{value}</AppText>
            {sub && <AppText style={[s.statSub, { color: accent + 'AA' }]}>{sub}</AppText>}
            <AppText style={[s.statLabel, { color: C.muted }]}>{label}</AppText>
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
                                    {new Date(trip.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                    {trip.totalMiles > 0 ? ` · ${trip.totalMiles.toLocaleString()} mi` : ''}
                                </AppText>
                            </AppView>
                            <AppText style={[s.tripSelectGross, { color: C.text }]}>
                                {trip.grossPay ? fmt(trip.grossPay) : '—'}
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
                        {new Date(item.date).toLocaleDateString('en-US', {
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
        profile, flexibleExpenses, trips, lastWeekStartEpoch,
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
    const [weeksOpen, setWeeksOpen] = useState(false);
    const workStart = profile?.workPeriodStart ?? 'M';
    const signedUpAt = useAuthStore(state => state.user?.created_at);
    const currentWeek = computeWorkWeekStart(workStart).getTime();
    const startCandidates = [profile?.workStartedAt, signedUpAt, lastWeekStartEpoch, ...trips.map(ledgerDate), ...flexibleExpenses.map(ledgerDate)]
        .filter((value): value is string | number => value != null && Number.isFinite(new Date(value).getTime()))
        .map(value => computeWorkWeekStart(workStart, new Date(value)).getTime());
    const firstWorkWeek = startCandidates.length ? startCandidates.reduce((earliest, start) => Math.min(earliest, start), currentWeek) : currentWeek;
    const weekStarts = Array.from(new Set([currentWeek, ...[...trips, ...flexibleExpenses]
        .filter(item => Number.isFinite(new Date(ledgerDate(item)).getTime()))
        .map(item => computeWorkWeekStart(workStart, new Date(ledgerDate(item))).getTime())]))
        .sort((a, b) => b - a);
    const activeWeek = selectedWeek !== null && weekStarts.includes(selectedWeek) ? selectedWeek : currentWeek;
    const historical = activeWeek !== currentWeek;
    const weekLabel = (epoch: number) => {
        const start = new Date(epoch);
        const end = new Date(start); end.setDate(end.getDate() + 6);
        const year = end.getFullYear();
        const number = Math.round((epoch - firstWorkWeek) / 604800000) + 1;
        const date = (value: Date) => value.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return `${epoch === currentWeek ? 'Current Week · ' : ''}Week ${number} · ${date(start)} – ${date(end)}, ${year}`;
    };

    const toggleTrip = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    };

    // ── Data for current view ─────────────────────────────────────────────────
    const weekBd = getWeeklyBreakdown(new Date(activeWeek));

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
    const displayDays = mode === 'trips' && tripAnalysis
        ? Math.max(1, Math.ceil(tripAnalysis.days))
        : weekBd.days;
    const displayMiles = mode === 'trips'
        ? selectedTrips.reduce((s, t) => s + (t.totalMiles ?? 0), 0)
        : weekBd.totalMiles;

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

                {storageError ? <AppText accessibilityRole="alert" style={{ color: C.red, padding: 12 }}>{storageError}</AppText> : null}
                {syncError ? <AppView style={{ padding: 12 }}>
                    <AppText accessibilityRole="alert" style={{ color: C.red }}>{syncError}</AppText>
                    <TouchableOpacity onPress={() => void processSyncQueue()}><AppText style={{ color: C.orange }}>Retry sync ({syncQueue.length})</AppText></TouchableOpacity>
                </AppView> : null}
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add expense" style={[s.quickAdd, { backgroundColor: C.orange }]} onPress={() => router.push('/(modals)/add-expense')}>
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

                {mode === 'week' && (
                    <AppView style={{ marginBottom: 16 }}>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Select week" accessibilityState={{ expanded: weeksOpen }}
                            onPress={() => setWeeksOpen(!weeksOpen)}
                            style={{ padding: 16, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <Ionicons name="calendar-outline" size={18} color={C.orange} />
                            <AppText style={{ color: C.text, flex: 1 }}>{weekLabel(activeWeek)}</AppText>
                            <Ionicons name={weeksOpen ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
                        </TouchableOpacity>
                        {weeksOpen && <ScrollView style={{ maxHeight: 280, backgroundColor: C.card, borderRadius: 14 }} nestedScrollEnabled>
                            {weekStarts.map(epoch => <TouchableOpacity key={epoch} accessibilityRole="button" accessibilityState={{ selected: epoch === activeWeek }}
                                onPress={() => { setSelectedWeek(epoch === currentWeek ? null : epoch); setWeeksOpen(false); }}
                                style={{ padding: 16, minHeight: 48 }}>
                                <AppText style={{ color: epoch === activeWeek ? C.orange : C.text }}>{weekLabel(epoch)}</AppText>
                            </TouchableOpacity>)}
                        </ScrollView>}
                    </AppView>
                )}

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
                            daysUntilReset={mode === 'week' && !historical ? getDaysUntilReset() : undefined}
                        />

                        </AppView><AppView style={wide ? { flex: 1 } : undefined}><BreakdownCard
                            C={C}
                            gross={displayGross}
                            fixedItems={displayFixed}
                            fixedTotal={displayFixedTotal}
                            tripExpenses={displayTripExp}
                            flexExpenses={displayFlexExp}
                            netIncome={displayNet}
                            days={displayDays}
                        />
                        </AppView>
                    </AppView>
                )}

                {/* ── Pay/Mile (week mode only) ──────────────────────────────── */}
                {mode === 'week' && (
                    <AppView style={s.statsRow}>
                        <StatCard
                            C={C}
                            label="Pay / Mile"
                            value={payPerMile !== null ? `$${payPerMile.toFixed(2)}` : '—'}
                            icon="speedometer-outline"
                            accent={colors.infoDark}
                            bgColor={C.card}
                        />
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
                    </AppView>
                    <Ionicons name="chevron-forward" size={18} color={C.faint} />
                </TouchableOpacity>

                <AppView accessibilityLabel="Standalone Expenses" style={[s.expenseList, { backgroundColor: C.card, borderColor: C.border }]}>
                    <AppView style={s.ledgerHeader}>
                        <AppView style={{ flex: 1 }}>
                            <AppText style={[s.ledgerTitle, { color: C.text }]}>Expenses</AppText>
                            <AppText style={[s.ledgerSubtitle, { color: C.muted }]}>Not linked to a trip</AppText>
                        </AppView>
                        {flexibleExpenses.length > 0 ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add standalone expense"
                            style={[s.ledgerAdd, { borderColor: C.border }]} onPress={() => router.push('/(modals)/add-expense')}>
                            <Ionicons name="add" size={18} color={C.orange} /><AppText style={{ color: C.orange, fontWeight: '600' }}>Add</AppText>
                        </TouchableOpacity> : null}
                    </AppView>
                    {flexibleExpenses.length === 0 ? <AppView style={s.ledgerEmpty}>
                        <Ionicons name="receipt-outline" size={28} color={C.faint} />
                        <AppText style={[s.ledgerEmptyTitle, { color: C.text }]}>No expenses yet</AppText>
                        <AppText style={[s.ledgerEmptyCopy, { color: C.muted }]}>Log fuel, tolls or other costs in seconds.</AppText>
                        <PrimaryButton label="Add expense" onPress={() => router.push('/(modals)/add-expense')} />
                    </AppView> : <>
                        {[...flexibleExpenses].sort((a, b) => b.date.localeCompare(a.date)).map(item => <AppView key={item.id} style={{ borderTopWidth: 1, borderColor: C.border }}>
                            <ExpenseRow item={item} C={C}
                                onEdit={id => router.push({ pathname: '/(modals)/add-expense', params: { expenseId: id } })}
                                onDelete={id => confirmDelete('Delete this expense?', () => removeFlexibleExpense(id))} />
                        </AppView>)}
                    </>}
                </AppView>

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
