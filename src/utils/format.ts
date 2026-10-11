/** Format a dollar amount rounded to the nearest dollar, e.g. "$1,234" */
export function fmt(amount: number): string {
    return amount.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

/** Format a dollar amount with two decimal places, e.g. "$1,234.56" */
export function fmtDec(amount: number): string {
    return amount.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}
