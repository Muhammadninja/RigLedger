/** Strict US decimal input; commas are accepted only as thousands separators. */
export function parseNumber(value: string, precision = 2): number {
    const input = value.trim();
    const pattern = new RegExp(`^(?:\\d+|\\d{1,3}(?:,\\d{3})+)(?:\\.\\d{1,${precision}})?$`);
    if (!pattern.test(input)) return NaN;
    const number = Number(input.replace(/,/g, ''));
    return Number.isFinite(number) && number <= 1_000_000_000 ? number : NaN;
}
export function money(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
export function sumMoney(values: number[]): number {
    return values.reduce((sum, value) => sum + Math.round(value * 100), 0) / 100;
}
export function localDate(value = new Date()): string {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}
export function parseDate(value: string): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1900 || year > 2100) return null;
    const date = new Date(year, month - 1, day);
    return localDate(date) === value ? date : null;
}
export function calendarDays(since: Date, until: Date): number {
    const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.max(0, Math.round((day(until) - day(since)) / 86400000) + 1);
}
