// ─── Expense Tracker Types for RigLedger ─────────────────────────────────────

// ── App Settings ─────────────────────────────────────────────────────────────

export type AppLanguage = 'en' | 'es' | 'ru' | 'pl';
export type AppTheme = 'light' | 'dark';

export interface AppSettings {
    language: AppLanguage;
    theme: AppTheme;
}

// ── Driver Personal Info ──────────────────────────────────────────────────────

export interface DriverPersonalInfo {
    firstName: string;
    lastName: string;
    phone: string;
    profileImageUri?: string;
}

// ── Driver & Compensation ─────────────────────────────────────────────────────

export type DriverType = 'Company driver' | 'Lease driver' | 'Owner operator';

export type DayOfWeek =
    | 'M'
    | 'T'
    | 'W'
    | 'Th'
    | 'F'
    | 'Sa'
    | 'Sun';

export type CompensationType = 'perMile' | 'percentageFromGross';

export interface DriverProfile {
    workStartedAt?: string;
    driverType: DriverType;
    companyName: string;
    workPeriodStart: DayOfWeek;
    compensationType: CompensationType;
    perMileAmount?: number;           // used when compensationType === 'perMile'
    percentageFromGross?: number;     // used when compensationType === 'percentageFromGross'
    grossWeeklyIncome?: number;       // used to compute dispatch fee
    taxEstimateRate?: number;         // % of net to set aside for taxes (IRS/CRA)
}

export type TrailerRentFrequency = 'weekly' | 'monthly';

export interface TrailerRent {
    frequency: TrailerRentFrequency;
    amount: number;
    paymentDayOfMonth?: number;       // only when frequency === 'monthly'
}

export type CargoInsuranceFrequency = 'weekly' | 'monthly';

export interface CargoInsurance {
    frequency: CargoInsuranceFrequency;
    amount: number;
}

export interface TruckLease {
    fixedPaymentPerWeek: number;
    perMilePayment: number;
}

/** All amounts are in USD. Frequencies noted in comments. */
export interface FixedExpenses {
    driverType?: DriverType;
    /** Explicit worked-day count by work-week start date (YYYY-MM-DD). */
    workDaysByWeek?: Record<string, number>;
    rateHistory?: { effectiveFrom: string; rates: Omit<FixedExpenses, 'rateHistory'> }[];
    dispatchFeePercentage: number;    // % of gross income
    cargoInsurance: CargoInsurance;   // weekly or monthly
    administrationFee: number;        // weekly
    ifta: number;                     // weekly
    eld: number;                      // weekly – Electronic Logging Device
    fuel?: number;                    // weekly (legacy – no longer shown in fixed expenses)
    def: number;                      // weekly
    trailerRent: TrailerRent;
    truckLease: TruckLease;
}

export type FlexibleExpenseType = 'violation' | 'late_fee' | 'fuel' | 'toll' | 'other' | 'repair' | 'maintenance' | 'parking' | 'wash' | 'scales' | 'meals' | 'lodging' | 'lease' | 'insurance';

export interface FlexibleExpense {
    workWeekStart?: string;
    calendarDate?: string;
    responsibility?: 'business' | 'driver';
    driverTypeAtEntry?: DriverType;
    replacesFixedCost?: 'dispatchFee' | 'cargoInsurance' | 'administrationFee' | 'ifta' | 'eld' | 'truckLease' | 'trailerRent';
    receipt?: { path: string; mimeType: string; size: number };
    id: string;
    type: FlexibleExpenseType;
    description: string;
    amount: number;
    date: string;       // ISO date string
    // ── Fuel-specific fields (only when type === 'fuel') ──
    fuelLocation?: string;
    fuelType?: 'Diesel' | 'DEF' | 'Gas';
    dieselAmount?: number;
    defAmount?: number;
    defPricePerGallon?: number;
    defTotalGallons?: number;
    pricePerGallon?: number;
    totalGallons?: number;
}

export interface ExpenseTotals {
    weekly: number;
    monthly: number;
    yearly: number;
}

// ── Trips / Ride History ──────────────────────────────────────────────────────

export interface Trip {
    calendarDate?: string;
    grossPayMeaning?: 'carrierRevenue' | 'driverEarnings' | 'unknown';
    payableMiles?: number;
    compensationSnapshot?: DriverProfile;
    workWeekStart?: string;
    id: string;
    name: string;           // e.g. "Chicago → LA" (auto-built from pickup/destination)
    pickup?: string;        // "City, State" origin
    destination?: string;   // "City, State" destination
    loadNumber?: string;    // optional load/order number
    date: string;           // ISO date string
    notes?: string;
    grossPay?: number;      // total income for this trip (used for RPM)
    distanceTrackingMethod: 'manual' | 'odometer';
    totalMiles: number;     // required — final calculated or entered distance
    odometerStart?: number; // only when method === 'odometer'
    odometerEnd?: number;   // only when method === 'odometer'
    expenses: FlexibleExpense[];
}
