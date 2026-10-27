import { Platform } from 'react-native';
import { useExpenseStore } from '../store/expenseStore';
import { incomeSummary, tripIncome, uniqueExpenses, applicableExpense } from './financial';
import { sumMoney, money, parseDate } from './validation';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import type { DriverProfile, Trip, FlexibleExpense } from '@/types';

export function escapeHTML(value: string): string {
    return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function currency(n: number): string {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

function fmtDate(dateStr: string): string {
    return (parseDate(dateStr) ?? new Date(dateStr)).toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric',
    });
}

function tripExpenses(trip: Trip): number {
    return sumMoney(trip.expenses.map(e => e.amount));
}

// ─── HTML Template ────────────────────────────────────────────────────────────

export interface StatementCosts {
    standalone: FlexibleExpense[];
    fixedItems: Record<string, number>;
    analysis?: import('../store/expenseStore').DetailedPeriodAnalysis;
}
export function buildHTML(trips: Trip[], profile: DriverProfile | null, periodLabel: string, costs?: StatementCosts): string {
    const now = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const summary = incomeSummary(trips, profile);
    const totalGross = summary.income;
    const included = uniqueExpenses(trips, costs?.standalone ?? []).filter(e => applicableExpense(e, profile));
    const tripExpenseTotal = sumMoney(uniqueExpenses(trips, []).filter(e => applicableExpense(e, profile)).map(e => e.amount));
    const fuelTotal = sumMoney(included.filter(e => e.type === 'fuel').map(e => e.amount));
    const otherExpenseTotal = money(sumMoney(included.map(e => e.amount)) - fuelTotal);
    const fixedTotal = sumMoney(Object.values(costs?.fixedItems ?? {}));
    const totalExpenses = costs?.analysis?.totalDeductions ?? sumMoney([sumMoney(included.map(e => e.amount)), fixedTotal]);
    const netIncome = money(totalGross - totalExpenses);
    const info = useExpenseStore.getState().driverInfo;
    const driverName = escapeHTML([info?.firstName, info?.lastName].filter(Boolean).join(' ') || 'Driver');

    const tripRows = trips
        .slice()
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .map((t) => {
            const exp = tripExpenses(t);
            const income = tripIncome(t, profile).earnings;
            const net = (income ?? 0) - sumMoney(t.expenses.filter(e => applicableExpense(e, profile)).map(e => e.amount));
            return `
                <tr>
                    <td>${fmtDate(t.calendarDate ?? t.date)}</td>
                    <td>${escapeHTML(t.name)}${t.loadNumber ? ` <span class="badge">#${escapeHTML(t.loadNumber)}</span>` : ''}</td>
                    <td>${t.grossPay == null ? 'Not provided' : currency(t.grossPay)} · ${escapeHTML(t.grossPayMeaning ?? 'unknown legacy meaning')}</td>
                    <td class="num green">${income == null ? 'Incomplete' : currency(income)}</td>
                    <td class="num red">${exp > 0 ? currency(exp) : '—'}</td>
                    <td class="num ${net >= 0 ? 'green' : 'red'}">${currency(net)}</td>
                    <td class="num">${t.totalMiles ? t.totalMiles.toLocaleString() + ' mi' : '—'}</td>
                </tr>`;
        })
        .join('');

    const expenseRows = trips.flatMap(trip => trip.expenses.map(expense => `<tr>
        <td>${escapeHTML(trip.name)}</td><td>${fmtDate(expense.calendarDate ?? expense.date)}</td>
        <td>${escapeHTML(expense.defAmount != null ? 'Diesel + DEF' : expense.fuelType ?? expense.type)}</td><td>${escapeHTML(expense.description)}${expense.defAmount != null && expense.dieselAmount != null ? `<br>Diesel: ${currency(expense.dieselAmount)} · DEF: ${currency(expense.defAmount)}` : ''}</td>
        <td class="num">${currency(expense.amount)}</td></tr>`)).join('');

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; color: #172033; background: #fff; padding: 40px; font-size: 13px; }

    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2563eb; padding-bottom: 20px; margin-bottom: 28px; }
    .brand { font-size: 26px; font-weight: 900; color: #2563eb; letter-spacing: -0.5px; }
    .brand span { color: #172033; }
    .meta { text-align: right; color: #64748b; font-size: 12px; line-height: 1.7; }

    .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-bottom: 28px; }
    .info-card { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 14px 18px; }
    .info-card .label { font-size: 10px; font-weight: 700; color: #1d4ed8; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 4px; }
    .info-card .value { font-size: 22px; font-weight: 900; color: #172033; }
    .info-card .value.green { color: #334155; }
    .info-card .value.red { color: #b42318; }

    h2 { font-size: 14px; font-weight: 800; color: #172033; margin-bottom: 10px; border-left: 3px solid #2563eb; padding-left: 10px; }

    table { width: 100%; border-collapse: collapse; margin-bottom: 28px; }
    thead tr { background: #172033; color: #fff; }
    thead th { padding: 10px 12px; text-align: left; font-size: 11px; font-weight: 700; letter-spacing: 0.5px; }
    tbody tr:nth-child(even) { background: #fafaf9; }
    tbody tr:hover { background: #eff6ff; }
    td { padding: 9px 12px; border-bottom: 1px solid #e7e5e4; vertical-align: middle; }
    .num { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
    .green { color: #334155; }
    .red { color: #b42318; }
    .badge { background: #dbeafe; color: #1d4ed8; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; }

    .total-row td { font-weight: 800; background: #172033; color: #fff; padding: 11px 12px; }
    .total-row .green { color: #e2e8f0; }
    .total-row .red { color: #f87171; }

    .footer { text-align: center; color: #a8a29e; font-size: 11px; margin-top: 32px; border-top: 1px solid #e7e5e4; padding-top: 16px; }
    .footer strong { color: #2563eb; }
</style>
</head>
<body>

<div class="header">
    <div>
        <div class="brand">Rig<span>Ledger</span></div>
        <div style="color:#64748b;font-size:12px;margin-top:4px;">${costs ? 'Income & Expense Statement' : 'Trip & Expense Statement (excludes fixed and standalone expenses)'}</div>
    </div>
    <div class="meta">
        <div><strong>Driver:</strong> ${driverName}</div>
        <div><strong>Period:</strong> ${escapeHTML(periodLabel)}</div>
        <div><strong>Generated:</strong> ${now}</div>
        ${profile?.driverType ? `<div><strong>Type:</strong> ${escapeHTML(profile.driverType)}</div>` : ''}
    </div>
</div>

<p>Income: ${summary.incomeComplete ? 'known for listed trips' : 'INCOMPLETE — missing or unresolved values; totals are partial'}. ${escapeHTML([...new Set([...summary.warnings, ...(costs?.analysis?.warnings ?? [])])].join(' '))}</p>
<p>Carrier revenue identified: ${currency(summary.carrierRevenue)}. Company driver totals exclude business expenses unless explicitly marked as driver deductions.</p>
<p>Calculated result, not bank receipts. Tax reserve is a user estimate, not a tax liability.</p>
<div class="info-grid">
    <div class="info-card">
        <div class="label">Income before deductions</div>
        <div class="value green">${currency(totalGross)}</div>
    </div>
    <div class="info-card">
        <div class="label">Total Expenses</div>
        <div class="value red">${currency(totalExpenses)}</div>
    </div>
    <div class="info-card">
        <div class="label">Calculated result</div>
        <div class="value ${netIncome >= 0 ? 'green' : 'red'}">${currency(netIncome)}</div>
    </div>
</div>

<h2>Trip Details — ${trips.length} trip${trips.length !== 1 ? 's' : ''}</h2>

<table>
    <thead>
        <tr>
            <th>Date</th>
            <th>Trip / Load</th>
            <th>Original amount / meaning</th>
            <th style="text-align:right">Driver income</th>
            <th style="text-align:right">Expenses</th>
            <th style="text-align:right">Net</th>
            <th style="text-align:right">Miles</th>
        </tr>
    </thead>
    <tbody>
        ${tripRows}
        <tr class="total-row">
            <td colspan="3">TOTAL</td>
            <td class="num green">${currency(totalGross)}</td>
            <td class="num red">${currency(tripExpenseTotal)}</td>
            <td class="num ${netIncome >= 0 ? 'green' : 'red'}">${currency(money(totalGross - tripExpenseTotal))}</td>
            <td class="num">—</td>
        </tr>
    </tbody>
</table>

<h2>Itemized Trip Expenses</h2>
<table><thead><tr><th>Trip</th><th>Date</th><th>Category</th><th>Description</th><th>Amount</th></tr></thead>
<tbody>${expenseRows || '<tr><td colspan="5">No trip expenses</td></tr>'}</tbody></table>
${costs ? `<h2>Standalone Expenses</h2>
<table><thead><tr><th>Date</th><th>Category</th><th>Description / Receipt breakdown</th><th class="num">Amount</th></tr></thead><tbody>
${costs.standalone.map(expense => `<tr><td>${fmtDate(expense.calendarDate ?? expense.date)}</td><td>${escapeHTML(expense.fuelType ?? expense.type)}</td><td>${escapeHTML(expense.description)}${expense.defAmount != null && expense.dieselAmount != null ? `<br>Diesel: ${currency(expense.dieselAmount)} · DEF: ${currency(expense.defAmount)}` : ''}</td><td class="num">${currency(expense.amount)}</td></tr>`).join('') || '<tr><td colspan="4">No standalone expenses</td></tr>'}
</tbody></table>
<h2>Fixed Expenses</h2><p>Estimated allocations using effective-dated settings; undated history is disclosed and excluded.</p>
<table><thead><tr><th>Expense</th><th class="num">Amount</th></tr></thead><tbody>
${Object.entries(costs.fixedItems).filter(([, value]) => value > 0).map(([label, value]) => `<tr><td>${escapeHTML(label)}</td><td class="num">${currency(value)}</td></tr>`).join('') || '<tr><td colspan="2">No fixed expenses</td></tr>'}
</tbody></table><h2>Period Totals</h2><table><tbody>
<tr><td>Income before deductions</td><td class="num">${currency(totalGross)}</td></tr>
<tr><td>Fuel &amp; DEF Total</td><td class="num">${currency(fuelTotal)}</td></tr>
<tr><td>Other Expenses</td><td class="num">${currency(otherExpenseTotal)}</td></tr>
<tr><td>Fixed Expenses</td><td class="num">${currency(fixedTotal)}</td></tr>
<tr><td>Total Expenses</td><td class="num">${currency(totalExpenses)}</td></tr>
<tr class="total-row"><td>Calculated result</td><td class="num">${currency(netIncome)}</td></tr>
</tbody></table>` : ''}
<div class="footer">
    Generated by <strong>RigLedger Pro</strong> · For tax purposes, consult a qualified accountant.
</div>

</body>
</html>`;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Generate a PDF tax statement from the given trips and share/print it.
 * @param trips       Trips to include (already filtered by caller)
 * @param profile     Driver profile for name/type metadata
 * @param periodLabel Human-readable period string, e.g. "May 2026" or "All Time"
 */
export async function generateAndShareStatement(
    trips: Trip[],
    profile: DriverProfile | null,
    periodLabel: string,
    costs?: StatementCosts,
): Promise<void> {
    const state = useExpenseStore.getState();
    if (state.userId && !state.cloudLoaded) throw new Error('Complete cloud history must load before export.');
    const html = buildHTML(trips, profile, periodLabel, costs);

    if (Platform.OS === 'web') {
        const report = window.open('about:blank', '_blank');
        if (!report) throw new Error('Allow popups to open the report.');
        report.opener = null;
        report.document.open();
        report.document.write(html);
        report.document.close();
        report.focus();
        report.print();
        return;
    }

    const { uri } = await Print.printToFileAsync({ html, base64: false });

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
        await Sharing.shareAsync(uri, {
            mimeType: 'application/pdf',
            dialogTitle: 'Save or Share Statement',
            UTI: 'com.adobe.pdf',
        });
    } else {
        // Fallback: open the print dialog
        await Print.printAsync({ html });
    }
}
