import { StatementWeekPicker } from '@/components/ui/StatementWeekPicker';
import { PAYMENTS_CONFIGURED } from '@/store/subscriptionStore';
import { confirmDelete as confirmRemoval, notify } from '@/utils/alerts';
import { AppText, AppView } from '@/components/ui';
import { EXPENSE_TYPE_META } from '@/constants/expenseTypes';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    Modal,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    TextInput,
    TouchableOpacity
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme, usePaywall } from '@/hooks';
import { computeWorkWeekStart, useExpenseStore } from '@/store';
import type { DayOfWeek, DriverProfile, FlexibleExpense, Trip } from '@/types';
import { useAuthStore } from '@/store/authStore';
import { workWeeks } from '@/utils/workWeeks';
import { calcDetailedPeriodAnalysis } from '@/store/expenseStore';
import { allRecordsPeriod, inPeriod, ledgerDate, type LedgerPeriod } from '@/utils/ledgerPeriod';
import { localDate } from '@/utils/validation';
import { actualDate } from '@/utils/ledgerPeriod';
import { tripIncome, applicableExpense } from '@/utils/financial';
import { fmt } from '@/utils/format';
import { generateAndShareStatement } from '@/utils/generateStatement';

function tripTotal(trip: Trip): number {
    return trip.expenses.filter(e => applicableExpense(e, trip.compensationSnapshot ?? null)).reduce((sum, e) => sum + e.amount, 0);
}

function calcRpm(trip: Trip): string {
    const miles = trip.totalMiles ?? 0;
    const pay = tripIncome(trip, null).earnings ?? 0;
    if (miles <= 0 || pay <= 0) return '—';
    const rpm = pay / miles;
    return `$${rpm.toFixed(2)}/mi`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ExpenseRow({
    expense,
    onDelete,
    onEdit,
    C,
}: {
    expense: FlexibleExpense;
    onDelete: () => void;
    onEdit: () => void;
    C: ReturnType<typeof useAppTheme>['C'];
}) {
    const meta = EXPENSE_TYPE_META[expense.type];
    return (
        <AppView style={[xStyles.expRow, { borderBottomColor: C.border }]}>
            <AppView style={[xStyles.expDot, { backgroundColor: meta.color + '20' }]}>
                <Ionicons name={meta.icon as any} size={13} color={meta.color} />
            </AppView>
            <AppView style={xStyles.expInfo}>
                <AppText style={[xStyles.expType, { color: C.text }]}>{meta.label}</AppText>
                {expense.defAmount != null && expense.dieselAmount != null && (
                    <AppText style={[xStyles.expDesc, { color: C.muted }]}>Diesel: {fmt(expense.dieselAmount)} · DEF: {fmt(expense.defAmount)}</AppText>
                )}
                {expense.description ? (
                    <AppText style={[xStyles.expDesc, { color: C.muted }]} numberOfLines={1}>
                        {expense.description}
                    </AppText>
                ) : null}
            </AppView>
            <AppText style={[xStyles.expAmount, { color: meta.color }]}>{fmt(expense.amount)}</AppText>
            <TouchableOpacity
                accessibilityLabel="Edit expense" onPress={onEdit}
                hitSlop={8}
                style={{ marginLeft: 6, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            >
                <Ionicons name="pencil-outline" size={14} color={C.muted} />
            </TouchableOpacity>
            <TouchableOpacity
                accessibilityLabel="Delete expense" onPress={onDelete}
                hitSlop={8}
                style={{ marginLeft: 6, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            >
                <Ionicons name="trash-outline" size={14} color={C.faint} />
            </TouchableOpacity>
        </AppView>
    );
}

function TripCard({
    trip,
    C,
    isDark: _isDark,
    onAddExpense,
    onEdit,
    onDelete,
}: {
    trip: Trip;
    C: ReturnType<typeof useAppTheme>['C'];
    isDark: boolean;
    onAddExpense: () => void;
    onEdit: () => void;
    onDelete: () => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const router = useRouter();
    const { removeExpenseFromTrip } = useExpenseStore();
    const total = tripTotal(trip);
    const hasExpenses = trip.expenses.length > 0;
    const rpm = calcRpm(trip);
    const hasMiles = (trip.totalMiles ?? 0) > 0;

    return (
        <AppView style={[xStyles.tripCard, { backgroundColor: C.card, borderColor: C.border }]}>
            {/* Card header - always visible */}
            <TouchableOpacity
                style={xStyles.tripHeader}
                onPress={() => setExpanded((v) => !v)}
                activeOpacity={0.75}
            >
                <AppView style={xStyles.tripHeaderLeft}>
                    <AppView style={xStyles.tripIconWrap}>
                        <Ionicons name="navigate" size={16} color={C.orange} />
                    </AppView>
                    <AppView style={{ flex: 1 }}>
                        <AppText style={[xStyles.tripName, { color: C.text }]} numberOfLines={1}>
                            {trip.name}
                        </AppText>
                        <AppView style={xStyles.tripMeta}>
                            {trip.loadNumber ? (
                                <AppView style={[xStyles.loadBadge, { backgroundColor: C.orangeFaint, borderColor: C.orangeLight }]}>
                                    <AppText style={[xStyles.loadBadgeText, { color: C.orangeDark }]}>
                                        #{trip.loadNumber}
                                    </AppText>
                                </AppView>
                            ) : null}
                            <AppText style={[xStyles.tripDate, { color: C.muted }]}>
                                {actualDate(trip).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                })}
                            </AppText>
                        </AppView>
                        {/* Miles + RPM + Load Price row */}
                        {(hasMiles || rpm !== '—' || (trip.grossPay ?? 0) > 0) && (
                            <AppView style={xStyles.tripStatsRow}>
                                {(trip.grossPay ?? 0) > 0 && (
                                    <AppView style={[xStyles.statChip, { backgroundColor: C.greenBg }]}>
                                        <Ionicons name="cash-outline" size={11} color={C.green} />
                                        <AppText style={[xStyles.statChipText, { color: C.green }]}>
                                            {tripIncome(trip, null).earnings != null ? fmt(tripIncome(trip, null).earnings!) : 'Income unresolved'}
                                        </AppText>
                                    </AppView>
                                )}
                                {hasMiles && (
                                    <AppView style={[xStyles.statChip, { backgroundColor: C.inputBg }]}>
                                        <Ionicons name="speedometer-outline" size={11} color={C.muted} />
                                        <AppText style={[xStyles.statChipText, { color: C.muted }]}>
                                            {(trip.totalMiles ?? 0).toLocaleString()} mi
                                        </AppText>
                                    </AppView>
                                )}
                                {rpm !== '—' && (
                                    <AppView style={[xStyles.statChip, { backgroundColor: C.orangeFaint }]}>
                                        <Ionicons name="trending-up-outline" size={11} color={C.orange} />
                                        <AppText style={[xStyles.statChipText, { color: C.orange }]}>
                                            {rpm}
                                        </AppText>
                                    </AppView>
                                )}
                            </AppView>
                        )}
                    </AppView>
                </AppView>
                <AppView style={xStyles.tripHeaderRight}>
                    <AppText style={[xStyles.tripTotal, { color: total > 0 ? C.red : C.muted }]}>
                        {total > 0 ? fmt(total) : '—'}
                    </AppText>
                    <Ionicons
                        name={expanded ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={C.faint}
                        style={{ marginTop: 2 }}
                    />
                </AppView>
            </TouchableOpacity>

            {/* Expanded: notes + expenses */}
            {expanded && (
                <AppView>
                    <AppView style={[xStyles.expDivider, { backgroundColor: C.border }]} />

                    {trip.notes ? (
                        <AppText style={[xStyles.notesText, { color: C.muted, backgroundColor: C.cardAlt }]}>
                            {trip.notes}
                        </AppText>
                    ) : null}

                    {hasExpenses ? (
                        trip.expenses.map((e) => (
                            <ExpenseRow
                                key={e.id}
                                expense={e}
                                C={C}
                                onEdit={() => router.push(`/(modals)/add-expense?tripId=${trip.id}&expenseId=${e.id}`)}
                                onDelete={() => confirmRemoval('Delete this expense?', () => removeExpenseFromTrip(trip.id, e.id))}
                            />
                        ))
                    ) : (
                        <AppView style={xStyles.noExpenses}>
                            <AppText style={[xStyles.noExpText, { color: C.faint }]}>
                                No expenses logged for this trip.
                            </AppText>
                        </AppView>
                    )}

                    <AppView style={[xStyles.expDivider, { backgroundColor: C.border }]} />

                    {/* Actions row */}
                    <AppView style={xStyles.actionsRow}>
                        <TouchableOpacity
                            style={[xStyles.actionBtn, { backgroundColor: C.orangeFaint }]}
                            onPress={onAddExpense}
                            activeOpacity={0.8}
                        >
                            <AppView style={[xStyles.actionBtnIcon, { backgroundColor: C.orange }]}>
                                <Ionicons name="add" size={14} color="#fff" />
                            </AppView>
                            <AppText style={[xStyles.actionBtnText, { color: C.orange }]}>Add Expense</AppText>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[xStyles.actionBtn, { backgroundColor: C.amberBg }]}
                            accessibilityLabel="Edit trip" onPress={onEdit}
                            activeOpacity={0.8}
                        >
                            <AppView style={[xStyles.actionBtnIcon, { backgroundColor: C.amber }]}>
                                <Ionicons name="pencil" size={12} color="#fff" />
                            </AppView>
                            <AppText style={[xStyles.actionBtnText, { color: C.amber }]}>Edit Trip</AppText>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[xStyles.actionBtn, { backgroundColor: C.redBg }]}
                            accessibilityLabel="Delete trip" onPress={onDelete}
                            activeOpacity={0.8}
                        >
                            <AppView style={[xStyles.actionBtnIcon, { backgroundColor: C.red }]}>
                                <Ionicons name="trash" size={12} color="#fff" />
                            </AppView>
                            <AppText style={[xStyles.actionBtnText, { color: C.red }]}>Delete</AppText>
                        </TouchableOpacity>
                    </AppView>
                </AppView>
            )}
        </AppView>
    );
}

// ─── Calendar picker ──────────────────────────────────────────────────────────

const DOW_LABELS_ALL = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const DOW_INDEX: Record<DayOfWeek, number> = { Sun: 0, M: 1, T: 2, W: 3, Th: 4, F: 5, Sa: 6 };

function CalendarPicker({
    trips,
    workPeriodStart,
    selectedWeekStart,
    onSelectWeek,
    C,
}: {
    trips: Trip[];
    workPeriodStart: DayOfWeek;
    selectedWeekStart: Date | null;
    onSelectWeek: (weekStart: Date) => void;
    C: ReturnType<typeof useAppTheme>['C'];
}) {
    const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
    const [viewYear, setViewYear] = useState((selectedWeekStart ?? today).getFullYear());
    const [viewMonth, setViewMonth] = useState((selectedWeekStart ?? today).getMonth());

    const tripDays = useMemo(
        () => new Set(trips.map((t) => localDate(new Date(ledgerDate(t))))),
        [trips],
    );

    const startDow = DOW_INDEX[workPeriodStart]; // 0–6
    const colHeaders = Array.from({ length: 7 }, (_, i) => DOW_LABELS_ALL[(startDow + i) % 7]);

    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    let offset = firstDow - startDow;
    if (offset < 0) offset += 7;

    const cells: (Date | null)[] = [
        ...Array(offset).fill(null),
        ...Array.from({ length: daysInMonth }, (_, i) => new Date(viewYear, viewMonth, i + 1)),
    ];
    while (cells.length % 7 !== 0) cells.push(null);

    function toDateStr(d: Date): string {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function isInSelectedWeek(d: Date): boolean {
        if (!selectedWeekStart) return false;
        const ws = computeWorkWeekStart(workPeriodStart, selectedWeekStart);
        const end = new Date(ws); end.setDate(end.getDate() + 7);
        return d >= ws && d < end;
    }

    function prevMonth() {
        if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
        else setViewMonth((m) => m - 1);
    }
    function nextMonth() {
        if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
        else setViewMonth((m) => m + 1);
    }

    const monthLabel = new Date(viewYear, viewMonth).toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const weeks = cells.length / 7;
    const todayStr = toDateStr(today);

    return (
        <AppView style={[xStyles.cal, { backgroundColor: C.card, borderColor: C.border }]}>
            {/* Month navigation */}
            <AppView style={xStyles.calNavRow}>
                <TouchableOpacity onPress={prevMonth} hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}>
                    <Ionicons name="chevron-back" size={20} color={C.text} />
                </TouchableOpacity>
                <AppText style={[xStyles.calMonthLabel, { color: C.text }]}>{monthLabel}</AppText>
                <TouchableOpacity onPress={nextMonth} hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}>
                    <Ionicons name="chevron-forward" size={20} color={C.text} />
                </TouchableOpacity>
            </AppView>

            {/* Column headers */}
            <AppView style={xStyles.calRow}>
                {colHeaders.map((h, i) => (
                    <AppView key={i} style={xStyles.calCell}>
                        <AppText style={[xStyles.calColHeader, { color: C.muted }]}>{h}</AppText>
                    </AppView>
                ))}
            </AppView>

            {/* Date grid */}
            {Array.from({ length: weeks }, (_, wi) => (
                <AppView key={wi} style={xStyles.calRow}>
                    {cells.slice(wi * 7, wi * 7 + 7).map((date, ci) => {
                        if (!date) return <AppView key={ci} style={xStyles.calCell} />;

                        const dateStr = toDateStr(date);
                        const hasTrip = tripDays.has(dateStr);
                        const inSel = isInSelectedWeek(date);
                        const isToday = dateStr === todayStr;

                        return (
                            <TouchableOpacity
                                key={ci}
                                style={[
                                    xStyles.calCell,
                                    inSel && { backgroundColor: C.orange + '28' },
                                    inSel && ci === 0 && xStyles.calSelStart,
                                    inSel && ci === 6 && xStyles.calSelEnd,
                                ]}
                                onPress={() => onSelectWeek(computeWorkWeekStart(workPeriodStart, date))}
                                activeOpacity={0.75}
                            >
                                <AppView style={[
                                    xStyles.calDayInner,
                                    isToday && { backgroundColor: C.orange, borderRadius: 14 },
                                ]}>
                                    <AppText style={[xStyles.calDayNum, { color: isToday ? '#FFF' : C.text }]}>
                                        {date.getDate()}
                                    </AppText>
                                </AppView>
                                {hasTrip && (
                                    <AppView style={[xStyles.calTripDot, { backgroundColor: inSel ? C.orange : C.muted }]} />
                                )}
                            </TouchableOpacity>
                        );
                    })}
                </AppView>
            ))}
        </AppView>
    );
}

// ─── Tax Statement Sidebar ────────────────────────────────────────────────────

type TaxPeriodKey = 'this-week' | 'last-week' | 'saved-week' | 'pick-week' | 'current-filter' | 'this-month' | 'last-month' | 'this-year' | 'all-time';

const SHEET_H = Dimensions.get('window').height * 0.78;

function TaxStatementSheet({
    visible,
    onClose,
    trips,
    profile,
    visibleTrips,
    currentPeriod,
    C,
    isDark,
}: {
    visible: boolean;
    onClose: () => void;
    trips: Trip[];
    profile: DriverProfile | null | undefined;
    visibleTrips: Trip[];
    currentPeriod: LedgerPeriod;
    C: ReturnType<typeof useAppTheme>['C'];
    isDark: boolean;
}) {
    const { flexibleExpenses, fixedExpenses, lastWeekStartEpoch, cloudLoaded } = useExpenseStore();
    const signedIn = useAuthStore(state => Boolean(state.user));
    const signedUpAt = useAuthStore(state => state.user?.created_at);
    const slideY = useRef(new Animated.Value(SHEET_H)).current;
    const scrimOpacity = useRef(new Animated.Value(0)).current;
    const [selectedPeriod, setSelectedPeriod] = useState<TaxPeriodKey>('current-filter');
    const [pdfLoading, setPdfLoading] = useState(false);

    React.useEffect(() => {
        Animated.parallel([
            Animated.spring(slideY, {
                toValue: visible ? 0 : SHEET_H,
                tension: 70, friction: 14, useNativeDriver: true,
            }),
            Animated.timing(scrimOpacity, {
                toValue: visible ? 1 : 0,
                duration: 220, useNativeDriver: true,
            }),
        ]).start();
    }, [visible]);

    const now = new Date();
    const reportWeeks = workWeeks(trips, flexibleExpenses, profile?.workPeriodStart ?? 'M', [profile?.workStartedAt, signedUpAt, lastWeekStartEpoch]);
    const [savedWeekAnchor, setSavedWeek] = useState(reportWeeks.current);
    const savedWeek = computeWorkWeekStart(profile?.workPeriodStart ?? 'M', new Date(savedWeekAnchor)).getTime();
    const lastWeek = new Date(reportWeeks.current); lastWeek.setDate(lastWeek.getDate() - 7);
    const weeklyTrips = (epoch: number) => trips.filter(row => inPeriod(ledgerDate(row), reportWeeks.range(epoch)));

    const PERIODS: { key: TaxPeriodKey; label: string; icon: string; getTrips: () => Trip[] }[] = [
        { key: 'this-week', label: `This Week · ${reportWeeks.label(reportWeeks.current)}`, icon: 'calendar-outline', getTrips: () => weeklyTrips(reportWeeks.current) },
        { key: 'last-week', label: `Last Week · ${reportWeeks.label(lastWeek.getTime())}`, icon: 'time-outline', getTrips: () => weeklyTrips(lastWeek.getTime()) },
        { key: 'saved-week', label: 'Saved Week', icon: 'archive-outline', getTrips: () => weeklyTrips(savedWeek) },
        { key: 'pick-week', label: 'Pick Week', icon: 'calendar-outline', getTrips: () => weeklyTrips(savedWeek) },
        {
            key: 'current-filter',
            label: 'Current Filter',
            icon: 'filter-outline',
            getTrips: () => visibleTrips,
        },
        {
            key: 'this-month',
            label: now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
            icon: 'calendar-outline',
            getTrips: () => {
                const start = new Date(now.getFullYear(), now.getMonth(), 1);
                const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
                return trips.filter((t) => { const d = new Date(ledgerDate(t)); return d >= start && d <= end; });
            },
        },
        {
            key: 'last-month',
            label: new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
            icon: 'time-outline',
            getTrips: () => {
                const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
                return trips.filter((t) => { const d = new Date(ledgerDate(t)); return d >= start && d <= end; });
            },
        },
        {
            key: 'this-year',
            label: `Full Year ${now.getFullYear()}`,
            icon: 'stats-chart-outline',
            getTrips: () => {
                const start = new Date(now.getFullYear(), 0, 1);
                const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
                return trips.filter((t) => { const d = new Date(ledgerDate(t)); return d >= start && d <= end; });
            },
        },
        {
            key: 'all-time',
            label: 'All Time',
            icon: 'infinite-outline',
            getTrips: () => trips,
        },
    ];

    const activePeriod = PERIODS.find((p) => p.key === selectedPeriod)!;
    const periodTrips = activePeriod.getTrips();

    const reportPeriod = selectedPeriod === 'this-week' ? reportWeeks.range(reportWeeks.current)
        : selectedPeriod === 'last-week' ? reportWeeks.range(lastWeek.getTime())
        : selectedPeriod === 'saved-week' || selectedPeriod === 'pick-week' ? reportWeeks.range(savedWeek)
        : selectedPeriod === 'current-filter' ? currentPeriod
        : selectedPeriod === 'all-time' ? allRecordsPeriod(trips, flexibleExpenses)
        : selectedPeriod === 'this-year' ? { since: new Date(now.getFullYear(), 0, 1), until: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999) }
        : selectedPeriod === 'last-month' ? { since: new Date(now.getFullYear(), now.getMonth() - 1, 1), until: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999) }
        : { since: new Date(now.getFullYear(), now.getMonth(), 1), until: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999) };
    const periodStandalone = flexibleExpenses.filter(row => inPeriod(ledgerDate(row), reportPeriod));
    const analysis = calcDetailedPeriodAnalysis(periodTrips, profile ?? null, fixedExpenses, periodStandalone, reportPeriod.since, reportPeriod.until, trips, flexibleExpenses);
    const gross = analysis.grossTotal;
    const expenses = analysis.totalDeductions;
    const fixedLabels: Record<string, string> = { dispatchFee: 'Dispatch Fee', cargoInsurance: 'Cargo Insurance', administrationFee: 'Administration Fee', ifta: 'IFTA', eld: 'ELD', def: 'DEF', truckLease: 'Truck Lease', trailerRent: 'Trailer Rent' };
    const statementCosts = { analysis, standalone: periodStandalone, fixedItems: Object.fromEntries(Object.entries(analysis.itemizedFixed).map(([key, value]) => [fixedLabels[key] ?? key, value])) };
    const hasRecords = (!signedIn || cloudLoaded) && (periodTrips.length > 0 || periodStandalone.length > 0 || selectedPeriod.endsWith('week'));
    const reportLabel = selectedPeriod === 'saved-week' || selectedPeriod === 'pick-week' ? reportWeeks.label(savedWeek) : activePeriod.label;
    const net = analysis.netTakeHome;
    const miles = periodTrips.reduce((s, t) => s + (t.totalMiles ?? 0), 0);

    async function handleGenerate() {
        if (pdfLoading || !hasRecords) return;
        setPdfLoading(true);
        try {
            await generateAndShareStatement(periodTrips, profile ?? null, reportLabel, statementCosts);
        } catch {
            notify('Error', 'Could not generate PDF. Please try again.');
        } finally {
            setPdfLoading(false);
        }
    }

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            {/* Scrim */}
            <Animated.View style={[xStyles.sheetScrim, { opacity: scrimOpacity }]}>
                <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
            </Animated.View>

            {/* Sheet */}
            <Animated.View
                style={[
                    xStyles.sheet,
                    { backgroundColor: C.card, shadowColor: C.shadow, transform: [{ translateY: slideY }] },
                ]}
            >
                {/* Drag handle */}
                <AppView style={xStyles.sheetHandle}>
                    <AppView style={[xStyles.sheetHandleBar, { backgroundColor: C.border }]} />
                </AppView>

                {/* Header */}
                <AppView style={[xStyles.sheetHeader, { borderBottomColor: C.border }]}>
                    <AppView style={[xStyles.sheetTitleIcon, { backgroundColor: C.orangeFaint }]}>
                        <Ionicons name="document-text" size={16} color={C.orange} />
                    </AppView>
                    <AppView style={{ flex: 1 }}>
                        <AppView style={xStyles.sheetTitleRow}>
                            <AppText style={[xStyles.sheetTitle, { color: C.text }]}>Get Your Statement</AppText>
                            <AppView style={[xStyles.proBadgeSidebar, { backgroundColor: C.orange }]}>
                                <Ionicons name="star" size={9} color="#FFF" />
                                <AppText style={xStyles.proBadgeSidebarText}>PRO</AppText>
                            </AppView>
                        </AppView>
                        <AppText style={[xStyles.sheetSubtitle, { color: C.muted }]}>Choose a period & export PDF</AppText>
                    </AppView>
                    <TouchableOpacity
                        onPress={onClose}
                        style={[xStyles.sheetCloseBtn, { backgroundColor: C.inputBg }]}
                        activeOpacity={0.7}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <Ionicons name="close" size={18} color={C.text} />
                    </TouchableOpacity>
                </AppView>

                <ScrollView
                    style={{ flex: 1, minHeight: 0 }}
                    contentContainerStyle={[xStyles.sheetScroll, { backgroundColor: isDark ? C.bg : '#F7F7F7' }]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Period chips — horizontal scroll */}
                    <AppText style={[xStyles.sheetSectionLabel, { color: C.muted }]}>SELECT PERIOD</AppText>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={xStyles.periodChipsRow}
                    >
                        {PERIODS.map((p) => {
                            const active = selectedPeriod === p.key;
                            return (
                                <TouchableOpacity
                                    key={p.key}
                                    style={[
                                        xStyles.periodChip,
                                        {
                                            backgroundColor: active ? C.orange : C.card,
                                            borderColor: active ? C.orange : C.border,
                                        },
                                    ]}
                                    onPress={() => setSelectedPeriod(p.key)}
                                    activeOpacity={0.75}
                                >
                                    <Ionicons name={p.icon as any} size={13} color={active ? '#FFF' : C.muted} />
                                    <AppText style={[xStyles.periodChipLabel, { color: active ? '#FFF' : C.text }]}>
                                        {p.label}
                                    </AppText>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    {/* Summary cards */}
                    <AppView style={xStyles.summaryRow}>
                        <AppView style={[xStyles.summaryCard, { backgroundColor: C.card, borderColor: C.border }]}>
                            <AppText style={[xStyles.summaryCardVal, { color: C.green }]}>{fmt(gross)}</AppText>
                            <AppText style={[xStyles.summaryCardLabel, { color: C.muted }]}>Income before deductions</AppText>
                        </AppView>
                        <AppView style={[xStyles.summaryCard, { backgroundColor: C.card, borderColor: C.border }]}>
                            <AppText style={[xStyles.summaryCardVal, { color: C.red }]}>{fmt(expenses)}</AppText>
                            <AppText style={[xStyles.summaryCardLabel, { color: C.muted }]}>Expenses</AppText>
                        </AppView>
                        <AppView style={[xStyles.summaryCard, { backgroundColor: C.card, borderColor: C.border }]}>
                            <AppText style={[xStyles.summaryCardVal, { color: net >= 0 ? C.green : C.red }]}>{fmt(net)}</AppText>
                            <AppText style={[xStyles.summaryCardLabel, { color: C.muted }]}>Net</AppText>
                        </AppView>
                    </AppView>

                    {miles > 0 && (
                        <AppView style={[xStyles.milesBadge, { backgroundColor: C.card, borderColor: C.border }]}>
                            <AppView style={[xStyles.milesIconWrap, { backgroundColor: C.orangeFaint }]}>
                                <Ionicons name="speedometer-outline" size={14} color={C.orange} />
                            </AppView>
                            <AppText style={[xStyles.milesText, { color: C.text }]}>
                                {miles.toLocaleString()} total miles in period
                            </AppText>
                        </AppView>
                    )}

                    {selectedPeriod === 'saved-week' && <StatementWeekPicker weeks={reportWeeks.weeks} selected={savedWeek}
                        label={reportWeeks.label} onSelect={setSavedWeek} C={C} />}
                    {selectedPeriod === 'pick-week' && <AppView accessibilityLabel="Statement week calendar">
                        <AppText style={{ color: C.muted, marginBottom: 8 }}>Work week starts {new Date(reportWeeks.current).toLocaleDateString('en-US', { weekday: 'long' })}. Select any day in that week.</AppText>
                        <CalendarPicker trips={trips} workPeriodStart={profile?.workPeriodStart ?? 'M'} selectedWeekStart={new Date(savedWeek)}
                            onSelectWeek={week => setSavedWeek(week.getTime())} C={C} />
                        <AppText style={{ color: C.muted, marginBottom: 16 }}>{reportWeeks.label(savedWeek)}</AppText>
                    </AppView>}

                    {!analysis.incomeComplete && <AppText style={{ color: C.orange, padding: 12 }}>Income incomplete; export discloses missing or unresolved amounts.</AppText>}
                    {analysis.warnings.map(message => <AppText key={message} style={{ color: C.muted, padding: 8 }}>{message}</AppText>)}
                    {signedIn && !cloudLoaded && <AppText accessibilityRole="alert" style={{ color: C.orange, padding: 12 }}>Connect to load full cloud history before printing a statement.</AppText>}
                    {/* Trips count for selected period */}
                    <AppView style={[xStyles.tripsCountBar, { backgroundColor: C.card, borderColor: C.border }]}>
                        <Ionicons name="car-outline" size={15} color={C.muted} />
                        <AppText style={[xStyles.tripsCountText, { color: C.text }]}>
                            <AppText style={{ fontWeight: '800' }}>{periodTrips.length}</AppText>
                            {' trip'}{periodTrips.length !== 1 ? 's' : ''} selected
                        </AppText>
                        <AppText style={[xStyles.tripsCountPeriod, { color: C.muted }]}>
                            {reportLabel}
                        </AppText>
                    </AppView>

                    {/* Generate button */}
                    <TouchableOpacity
                        style={[
                            xStyles.generateBtn,
                            { backgroundColor: !hasRecords ? C.faint : C.orange, shadowColor: C.orange },
                            pdfLoading && { opacity: 0.7 },
                        ]}
                        accessibilityRole="button" accessibilityLabel="Export Trip Statement"
                        onPress={handleGenerate}
                        activeOpacity={0.85}
                        disabled={pdfLoading || !hasRecords}
                    >
                        <AppView style={[xStyles.generateIconWrap, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                            <Ionicons
                                name={pdfLoading ? 'hourglass-outline' : 'document-text'}
                                size={20}
                                color="#FFF"
                            />
                        </AppView>
                        <AppView style={{ flex: 1 }}>
                            <AppText style={xStyles.generateBtnTitle}>
                                {pdfLoading ? 'Generating…' : 'Export Trip Statement'}
                            </AppText>
                            {!pdfLoading && (
                                <AppText style={xStyles.generateBtnSub}>
                                    {periodTrips.length} trip{periodTrips.length !== 1 ? 's' : ''} · {reportLabel}
                                </AppText>
                            )}
                        </AppView>
                        {!pdfLoading && <Ionicons name="share-outline" size={18} color="rgba(255,255,255,0.8)" />}
                    </TouchableOpacity>

                    {/* Info note */}
                    <AppView style={[xStyles.infoNote, { backgroundColor: C.card, borderColor: C.border }]}>
                        <Ionicons name="information-circle-outline" size={15} color={C.muted} />
                        <AppText style={[xStyles.infoNoteText, { color: C.muted }]}>
                            Includes trip income, trip expenses, standalone expenses, and fixed costs for the selected dates. On the web, use Save as PDF in the print dialog.
                        </AppText>
                    </AppView>
                </ScrollView>
            </Animated.View>
        </Modal>
    );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function HistoryScreen() {
    const router = useRouter();
    const { C, isDark } = useAppTheme();
    const { gate, isPremium, showPaywall } = usePaywall();
    const { trips, removeTrip, profile, flexibleExpenses, fixedExpenses } = useExpenseStore();
    const driverProfile = useExpenseStore((s) => s.profile);

    // ── Month gate ────────────────────────────────────────────────────────────
    const currentMonthStart = useMemo(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    }, []);

    const workPeriodStart: DayOfWeek = profile?.workPeriodStart ?? 'M';

    // ── Filter state ──────────────────────────────────────────────────────────
    type FilterMode = 'all' | 'this-week' | 'last-week' | 'this-month' | 'calendar';
    const [filterMode, setFilterMode] = useState<FilterMode>('all');
    const [calWeekStart, setCalWeekStart] = useState<Date | null>(null);
    const [showCalendar, setShowCalendar] = useState(false);
    const [searchText, setSearchText] = useState('');

    // ── Filtered trips ────────────────────────────────────────────────────────
    const filteredTrips = useMemo(() => {
        let result = trips;

        // Date range filter
        const now = new Date();
        if (filterMode === 'this-week') {
            const ws = computeWorkWeekStart(workPeriodStart);
            const we = new Date(ws); we.setDate(ws.getDate() + 7);
            result = result.filter((t) => { const d = new Date(ledgerDate(t)); return d >= ws && d < we; });
        } else if (filterMode === 'last-week') {
            const thisWs = computeWorkWeekStart(workPeriodStart);
            const lastWs = new Date(thisWs); lastWs.setDate(thisWs.getDate() - 7);
            result = result.filter((t) => { const d = new Date(ledgerDate(t)); return d >= lastWs && d < thisWs; });
        } else if (filterMode === 'this-month') {
            const since = new Date(now.getFullYear(), now.getMonth(), 1);
            const until = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
            result = result.filter((t) => { const d = new Date(ledgerDate(t)); return d >= since && d <= until; });
        } else if (filterMode === 'calendar' && calWeekStart) {
            const we = new Date(calWeekStart); we.setDate(calWeekStart.getDate() + 7);
            result = result.filter((t) => { const d = new Date(ledgerDate(t)); return d >= calWeekStart && d < we; });
        }

        // Text search
        if (searchText.trim()) {
            const q = searchText.trim().toLowerCase();
            result = result.filter((t) =>
                t.name.toLowerCase().includes(q) ||
                (t.pickup ?? '').toLowerCase().includes(q) ||
                (t.destination ?? '').toLowerCase().includes(q) ||
                (t.loadNumber ?? '').toLowerCase().includes(q),
            );
        }

        return result;
    }, [trips, filterMode, calWeekStart, searchText, workPeriodStart]);

    // ── Gate: free users see current month only ───────────────────────────────
    const { visibleTrips, lockedCount } = useMemo(() => {
        if (!PAYMENTS_CONFIGURED || isPremium) return { visibleTrips: filteredTrips, lockedCount: 0 };
        const visible = filteredTrips.filter((t) => new Date(ledgerDate(t)) >= currentMonthStart);
        return { visibleTrips: visible, lockedCount: filteredTrips.length - visible.length };
    }, [filteredTrips, isPremium, currentMonthStart]);

    const periodNow = new Date();
    const weekStart = computeWorkWeekStart(workPeriodStart);
    const weekEnd = (start: Date) => { const end = new Date(start); end.setDate(end.getDate() + 7); end.setMilliseconds(end.getMilliseconds() - 1); return end; };
    const previousWeek = new Date(weekStart); previousWeek.setDate(previousWeek.getDate() - 7);
    const currentPeriod: LedgerPeriod = filterMode === 'this-week' ? { since: weekStart, until: weekEnd(weekStart) }
        : filterMode === 'last-week' ? { since: previousWeek, until: weekEnd(previousWeek) }
        : filterMode === 'calendar' && calWeekStart ? { since: calWeekStart, until: weekEnd(calWeekStart) }
        : filterMode === 'this-month' ? { since: new Date(periodNow.getFullYear(), periodNow.getMonth(), 1), until: new Date(periodNow.getFullYear(), periodNow.getMonth() + 1, 0, 23, 59, 59, 999) }
        : allRecordsPeriod(trips, flexibleExpenses);
    const visibleStandalone = flexibleExpenses.filter(row => inPeriod(ledgerDate(row), currentPeriod) && (!searchText.trim() || `${row.description} ${row.fuelType ?? row.type}`.toLowerCase().includes(searchText.trim().toLowerCase())));
    const selectedWeekStart = filterMode === 'this-week' || filterMode === 'last-week' || (filterMode === 'calendar' && calWeekStart) ? localDate(currentPeriod.since) : undefined;
    const historyAnalysis = calcDetailedPeriodAnalysis(visibleTrips, profile, fixedExpenses, visibleStandalone, currentPeriod.since, currentPeriod.until, trips, flexibleExpenses);
    const filteredGross = historyAnalysis.grossTotal;
    const filteredExpenses = historyAnalysis.totalDeductions;

    const isFiltered = filterMode !== 'all' || searchText.trim().length > 0;

    function confirmDelete(tripId: string, tripName: string) {
        confirmRemoval(`Remove "${tripName}" and all its expenses?`, () => removeTrip(tripId));
    }

    const FILTER_CHIPS: { key: FilterMode; label: string }[] = [{ key: 'all', label: 'All Time' }, { key: 'this-week', label: 'This Week' }, { key: 'last-week', label: 'Last Week' }, { key: 'this-month', label: 'This Month' }];
    const [sidebarOpen, setSidebarOpen] = useState(false);


    return (
        <SafeAreaView style={[xStyles.safe, { backgroundColor: C.topBarBg }]} edges={['top', 'left', 'right']}>
            <StatusBar barStyle={C.statusBar as "light-content" | "dark-content"} backgroundColor={C.topBarBg} />

            {/* ── Top bar ─────────────────────────────────────────────── */}
            <AppView style={[xStyles.topBar, { backgroundColor: C.topBarBg }]}>
                <AppView style={{ flex: 1 }}>
                    <AppText style={[xStyles.pageTitle, { color: C.text }]}>Trip History</AppText>
                    <AppText style={[xStyles.pageSubtitle, { color: C.muted }]}>
                        {isFiltered
                            ? `${filteredTrips.length} of ${trips.length} trips · ${fmt(filteredGross)} income`
                            : `${trips.length} trip${trips.length !== 1 ? 's' : ''} · ${fmt(filteredGross)} income`}
                    </AppText>
                </AppView>

                {/* Tax Statement — gated behind Pro */}
                <TouchableOpacity
                    style={[xStyles.taxStmtBtn, { borderColor: C.border, backgroundColor: C.card }]}
                    onPress={() => gate('tax_statement', () => setSidebarOpen(true))}
                    activeOpacity={0.8}
                    hitSlop={8}
                >
                    <Ionicons name="document-text-outline" size={18} color={C.orange} />
                    <AppText style={[xStyles.taxStmtText, { color: C.orange }]}>Statements</AppText>
                    <AppView style={[xStyles.taxStmtProBadge, { backgroundColor: C.orangeFaint }]}>
                        <AppText style={[xStyles.taxStmtProText, { color: C.orange }]}>PRO</AppText>
                    </AppView>
                </TouchableOpacity>
            </AppView>

            {/* ── Content ─────────────────────────────────────────────── */}
            <ScrollView
                style={[xStyles.scroll, { backgroundColor: C.bg, borderTopLeftRadius: 0, borderTopRightRadius: 0 }]}
                contentContainerStyle={[xStyles.scrollContent, { paddingBottom: 120 }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* Search bar */}
                <AppView style={[xStyles.searchWrap, { backgroundColor: C.card, borderColor: C.border }]}>
                    <Ionicons name="search-outline" size={16} color={C.muted} />
                    <TextInput
                        style={[xStyles.searchInput, { color: C.text }]}
                        placeholder="Search trips, loads, locations…"
                        placeholderTextColor={C.faint}
                        value={searchText}
                        onChangeText={setSearchText}
                        returnKeyType="search"
                        clearButtonMode="never"
                    />
                    {searchText.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchText('')} hitSlop={8}>
                            <Ionicons name="close-circle" size={16} color={C.muted} />
                        </TouchableOpacity>
                    )}
                </AppView>

                {/* Filter chips */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={xStyles.filterRow}
                    style={{ marginBottom: 4 }}
                >
                    {FILTER_CHIPS.map(({ key, label }) => {
                        const active = filterMode === key;
                        return (
                            <TouchableOpacity
                                key={key}
                                style={[
                                    xStyles.filterChip,
                                    { borderColor: active ? C.orange : C.border, backgroundColor: active ? C.orange : C.card },
                                ]}
                                onPress={() => { setFilterMode(key); setShowCalendar(false); }}
                                activeOpacity={0.8}
                            >
                                <AppText style={[xStyles.filterChipText, { color: active ? '#FFF' : C.muted }]}>
                                    {label}
                                </AppText>
                            </TouchableOpacity>
                        );
                    })}
                    {/* Calendar toggle chip */}
                    <TouchableOpacity
                        style={[
                            xStyles.filterChip,
                            {
                                borderColor: (filterMode === 'calendar' || showCalendar) ? C.orange : C.border,
                                backgroundColor: (filterMode === 'calendar' || showCalendar) ? C.orange : C.card,
                            },
                        ]}
                        onPress={() => {
                            if (PAYMENTS_CONFIGURED && !isPremium) { showPaywall('analytics'); return; }
                            setShowCalendar((v) => !v);
                            if (!showCalendar && filterMode !== 'calendar') setFilterMode('calendar');
                        }}
                        activeOpacity={0.8}
                    >
                        <Ionicons
                            name="calendar-outline"
                            size={14}
                            color={(filterMode === 'calendar' || showCalendar) ? '#FFF' : C.muted}
                        />
                        <AppText style={[xStyles.filterChipText, {
                            color: (filterMode === 'calendar' || showCalendar) ? '#FFF' : C.muted,
                        }]}>
                            {calWeekStart && filterMode === 'calendar'
                                ? calWeekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                                : 'Pick Week'}
                        </AppText>
                    </TouchableOpacity>
                </ScrollView>

                {/* Inline calendar */}
                {showCalendar && (
                    <CalendarPicker
                        trips={trips}
                        workPeriodStart={workPeriodStart}
                        selectedWeekStart={calWeekStart}
                        onSelectWeek={(ws) => {
                            setCalWeekStart(ws);
                            setFilterMode('calendar');
                            setShowCalendar(false);
                        }}
                        C={C}
                    />
                )}

                {/* Active filter summary */}
                {(isFiltered || trips.length > 0 || flexibleExpenses.length > 0) && (
                    <AppView style={[xStyles.filterSummary, { backgroundColor: C.orangeFaint, borderColor: C.orangeLight }]}>
                        <AppText style={[xStyles.filterSummaryText, { color: C.orangeDark }]}>
                            {filteredTrips.length} trip{filteredTrips.length !== 1 ? 's' : ''} · {fmt(filteredGross)} income · {fmt(filteredExpenses)} expenses
                        </AppText>
                        <TouchableOpacity
                            onPress={() => { setFilterMode('all'); setCalWeekStart(null); setSearchText(''); setShowCalendar(false); }}
                            hitSlop={8}
                        >
                            <AppText style={[xStyles.filterClearText, { color: C.orange }]}>Clear</AppText>
                        </TouchableOpacity>
                    </AppView>
                )}

                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add history expense" onPress={() => router.push({ pathname: '/(modals)/add-expense', params: selectedWeekStart ? { weekStart: selectedWeekStart } : {} })} style={{ padding: 14, marginBottom: 16, borderRadius: 12, backgroundColor: C.orangeFaint }}>
                    <AppText style={{ color: C.orange, fontWeight: '700' }}>+ Add expense{selectedWeekStart ? ' to selected week' : ''}</AppText>
                </TouchableOpacity>

                {/* Trip list */}
                {visibleTrips.length === 0 && lockedCount === 0 ? (
                    <AppView style={xStyles.emptyState}>
                        <AppView style={[xStyles.emptyIconWrap, { backgroundColor: C.orangeFaint }]}>
                            <Ionicons name={isFiltered ? 'search-outline' : 'map-outline'} size={38} color={C.orange} />
                        </AppView>
                        <AppText style={[xStyles.emptyTitle, { color: C.text }]}>
                            {isFiltered ? 'No trips found' : 'No trips yet'}
                        </AppText>
                        <AppText style={[xStyles.emptySub, { color: C.muted }]}>
                            {isFiltered
                                ? 'Try a different search or filter.'
                                : 'Tap the + button to log your first ride and track its costs.'}
                        </AppText>
                    </AppView>
                ) : (
                    visibleTrips.map((trip) => (
                        <TripCard
                            key={trip.id}
                            trip={trip}
                            C={C}
                            isDark={isDark}
                            onAddExpense={() =>
                                router.push({
                                    pathname: '/(modals)/add-expense',
                                    params: { tripId: trip.id },
                                })
                            }
                            onEdit={() =>
                                router.push({
                                    pathname: '/(modals)/add-trip',
                                    params: { tripId: trip.id },
                                })
                            }
                            onDelete={() => confirmDelete(trip.id, trip.name)}
                        />
                    ))
                )}

                {/* Locked history teaser — shown to free users when older trips exist */}
                {lockedCount > 0 && (
                    <TouchableOpacity
                        style={[xStyles.lockedBanner, { borderColor: C.orange + '50', backgroundColor: C.orangeFaint }]}
                        onPress={() => showPaywall('analytics')}
                        activeOpacity={0.85}
                    >
                        <AppView style={[xStyles.lockedIconWrap, { backgroundColor: C.orange + '20' }]}>
                            <Ionicons name="lock-closed" size={22} color={C.orange} />
                        </AppView>
                        <AppView style={{ flex: 1 }}>
                            <AppText style={[xStyles.lockedTitle, { color: C.text }]}>
                                {lockedCount} older trip{lockedCount !== 1 ? 's' : ''} locked
                            </AppText>
                            <AppText style={[xStyles.lockedSub, { color: C.muted }]}>
                                Subscribe to view your full trip history beyond this month.
                            </AppText>
                        </AppView>
                        <AppView style={[xStyles.lockedProBadge, { backgroundColor: C.orange }]}>
                            <AppText style={xStyles.lockedProText}>PRO</AppText>
                        </AppView>
                    </TouchableOpacity>
                )}
            </ScrollView>

            {/* ── FAB ─────────────────────────────────────────────────── */}
            <AppView style={[xStyles.fabWrap, { bottom: Platform.OS === 'ios' ? 116 : 96 }]}>
                <TouchableOpacity
                    accessibilityLabel="New trip" style={[xStyles.fab, { backgroundColor: C.orangeDark, shadowColor: C.orange }]}
                    onPress={() => router.push({ pathname: '/(modals)/add-trip', params: selectedWeekStart ? { weekStart: selectedWeekStart } : {} })}
                    activeOpacity={0.85}
                >
                    <Ionicons name="add" size={30} color={C.white} />
                </TouchableOpacity>
            </AppView>

            {/* ── Tax Statement Bottom Sheet ───────────────────────────── */}
            <TaxStatementSheet
                visible={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                trips={trips}
                profile={driverProfile}
                visibleTrips={visibleTrips}
                currentPeriod={currentPeriod}
                C={C}
                isDark={isDark}
            />
        </SafeAreaView>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const xStyles = StyleSheet.create({
    safe: { flex: 1 },
    topBar: { maxWidth: 1080, width: '100%', alignSelf: 'center', minHeight: 88, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20 },

    taxStmtBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.15)',
        borderRadius: 12,
        paddingHorizontal: 11,
        paddingVertical: 12,
        minHeight: 44,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.25)',
    },
    taxStmtText: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },
    taxStmtProBadge: {
        backgroundColor: 'rgba(255,255,255,0.25)',
        borderRadius: 5,
        paddingHorizontal: 5,
        paddingVertical: 2,
    },
    taxStmtProText: { fontSize: 8, fontWeight: '900', color: '#FFF', letterSpacing: 1 },

    // ── Tax Statement Bottom Sheet ────────────────────────────────────────────
    sheetScrim: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.52)',
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    sheet: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: SHEET_H,
        maxHeight: SHEET_H,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        shadowOpacity: 0.3,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: -8 },
        elevation: 24,
        overflow: 'hidden',
    },
    sheetHandle: {
        alignItems: 'center',
        paddingTop: 10,
        paddingBottom: 4,
    },
    sheetHandleBar: {
        width: 40,
        height: 4,
        borderRadius: 2,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 18,
        paddingTop: 8,
        paddingBottom: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    sheetTitleIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sheetTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    sheetTitle: { fontSize: 17, fontWeight: '900', letterSpacing: -0.4 },
    sheetSubtitle: { fontSize: 12, marginTop: 2 },
    sheetCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    proBadgeSidebar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    proBadgeSidebarText: { fontSize: 8, fontWeight: '900', color: '#FFF', letterSpacing: 1 },

    sheetScroll: { padding: 16, paddingBottom: 48 },
    sheetSectionLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 10 },

    // Period chips — horizontal row
    periodChipsRow: { gap: 8, paddingBottom: 16, paddingRight: 4 },
    periodChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 20,
        borderWidth: 1.5,
    },
    periodChipLabel: { fontSize: 13, fontWeight: '700' },

    // Summary cards row
    summaryRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 10,
    },
    summaryCard: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 14,
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
    },
    summaryCardVal: { fontSize: 16, fontWeight: '900', letterSpacing: -0.4 },
    summaryCardLabel: { fontSize: 10, fontWeight: '600', marginTop: 3 },

    milesBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 12,
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
        marginBottom: 8,
    },
    milesIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    milesText: { fontSize: 13, fontWeight: '700' },

    tripsCountBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
        marginBottom: 10,
    },
    tripsCountText: { flex: 1, fontSize: 13 },
    tripsCountPeriod: { fontSize: 12 },

    generateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 16,
        borderRadius: 16,
        marginBottom: 10,
        shadowOpacity: 0.28,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 5,
    },
    generateIconWrap: {
        width: 38,
        height: 38,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    generateBtnTitle: { fontSize: 15, fontWeight: '800', color: '#FFF' },
    generateBtnSub: { fontSize: 11, color: 'rgba(255,255,255,0.72)', marginTop: 2 },

    infoNote: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
    },
    infoNoteText: { flex: 1, fontSize: 12, lineHeight: 17 },

    // Locked history teaser
    lockedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 16,
        borderRadius: 18,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        marginTop: 8,
    },
    lockedIconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    lockedTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
    lockedSub: { fontSize: 12, marginTop: 3, lineHeight: 16 },
    lockedProBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
    lockedProText: { fontSize: 9, fontWeight: '900', color: '#FFF', letterSpacing: 1.5 },
    pageTitle: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
    pageSubtitle: { fontSize: 12, marginTop: 3, fontWeight: '500' },

    scroll: { flex: 1 },
    scrollContent: { maxWidth: 1080, width: '100%', alignSelf: 'center', padding: 16 },

    // Trip card
    tripCard: {
        borderRadius: 18,
        borderWidth: 1,
        marginBottom: 12,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    tripHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        gap: 12,
    },
    tripHeaderLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    tripIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#FFF7ED',
        alignItems: 'center',
        justifyContent: 'center',
    },
    tripName: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
    tripMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    loadBadge: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 6,
        paddingVertical: 1,
    },
    loadBadgeText: { fontSize: 10, fontWeight: '700' },
    tripDate: { fontSize: 12 },
    tripHeaderRight: { alignItems: 'flex-end', gap: 4 },
    tripTotal: { fontSize: 16, fontWeight: '800' },

    tripStatsRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
    statChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        borderRadius: 8,
        paddingHorizontal: 7,
        paddingVertical: 3,
    },
    statChipText: { fontSize: 11, fontWeight: '700' },

    expDivider: { height: 1 },
    notesText: { fontSize: 13, padding: 12, lineHeight: 18 },

    noExpenses: { paddingVertical: 16, alignItems: 'center' },
    noExpText: { fontSize: 13 },

    // Expense row inside trip
    expRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderBottomWidth: 1,
        gap: 10,
    },
    expDot: {
        width: 28,
        height: 28,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    expInfo: { flex: 1 },
    expType: { fontSize: 13, fontWeight: '600' },
    expDesc: { fontSize: 12, marginTop: 1 },
    expAmount: { fontSize: 14, fontWeight: '800' },

    // Actions
    actionsRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
    actionBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 12,
    },
    actionBtnIcon: {
        width: 22,
        height: 22,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionBtnText: { fontSize: 11, fontWeight: '700' },

    // Empty
    emptyState: { alignItems: 'center', paddingTop: 72 },
    emptyIconWrap: {
        width: 76,
        height: 76,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 18,
    },
    emptyTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
    emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 20, paddingHorizontal: 32 },

    // FAB
    fabWrap: { position: 'absolute', right: 20 },
    fab: {
        width: 62,
        height: 62,
        borderRadius: 31,
        alignItems: 'center',
        justifyContent: 'center',
        shadowOpacity: 0.45,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
    },

    // ── Search ────────────────────────────────────────────────────────────────
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 14,
        borderWidth: 1,
        marginBottom: 10,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        paddingVertical: 0,
    },

    // ── Filter chips ──────────────────────────────────────────────────────────
    filterRow: {
        flexDirection: 'row',
        gap: 8,
        paddingBottom: 12,
        paddingRight: 4,
    },
    filterChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
        borderWidth: 1.5,
    },
    filterChipText: { fontSize: 13, fontWeight: '700' },

    // ── Active filter summary bar ─────────────────────────────────────────────
    filterSummary: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 14,
        paddingVertical: 9,
        marginBottom: 12,
    },
    filterSummaryText: { fontSize: 13, fontWeight: '600', flex: 1 },
    filterClearText: { fontSize: 13, fontWeight: '800', marginLeft: 12 },

    // ── Calendar ──────────────────────────────────────────────────────────────
    cal: {
        borderRadius: 16,
        borderWidth: 1,
        marginBottom: 14,
        overflow: 'hidden',
    },
    calNavRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    calMonthLabel: { fontSize: 15, fontWeight: '800' },
    calRow: { flexDirection: 'row' },
    calCell: {
        flex: 1,
        height: 44,
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingTop: 4,
    },
    calSelStart: { borderTopLeftRadius: 10, borderBottomLeftRadius: 10 },
    calSelEnd: { borderTopRightRadius: 10, borderBottomRightRadius: 10 },
    calColHeader: { fontSize: 11, fontWeight: '700', paddingBottom: 6 },
    calDayInner: {
        width: 30,
        height: 30,
        alignItems: 'center',
        justifyContent: 'center',
    },
    calDayNum: { fontSize: 13, fontWeight: '600' },
    calTripDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
        marginTop: 1,
    },
});
