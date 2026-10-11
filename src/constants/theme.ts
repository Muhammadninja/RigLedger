// ─── RigLedger Design Tokens ──────────────────────────────────────────────────
//
// Usage:
//   import { theme } from '@/constants/theme';
//   style={{ color: theme.colors.primary }}       ← semantic token
//   style={{ color: theme.palette.orange500 }}    ← raw palette value
//
// In themed components, prefer the `C` object from useAppTheme() for
// light/dark-aware tokens. Use this file for static (non-theme) values such
// as icon colours, chart colours, spacing, and border radii.

// ─── Raw Palette ──────────────────────────────────────────────────────────────

export const palette = {
    // Blue / Brand (legacy orange token names retained for component compatibility)
    orange900: '#1E3A8A',
    orange800: '#1E40AF',
    orange700: '#1D4ED8',
    orange600: '#1D4ED8',
    orange500: '#2563EB',
    orange400: '#60A5FA',
    orange300: '#93C5FD',
    orange200: '#BFDBFE',
    orange100: '#DBEAFE',
    orange50: '#EFF6FF',

    // Red / Danger
    red600: '#B42318',
    red500: '#B42318',
    red400: '#F97066',
    red100: '#FEE2E2',
    red50: '#FEF2F2',

    // Amber / Warning
    amber600: '#475569',
    amber500: '#64748B',
    amber400: '#94A3B8',
    amber100: '#E2E8F0',
    amber50: '#F8FAFC',

    // Green / Success
    green600: '#334155',
    green500: '#334155',
    green400: '#94A3B8',
    green100: '#E2E8F0',
    green50: '#F8FAFC',

    // Purple / Info
    purple600: '#2563EB',
    purple500: '#2563EB',
    purple400: '#60A5FA',
    purple100: '#DBEAFE',
    purple50: '#EFF6FF',

    // Blue
    blue500: '#3B82F6',
    blue50: '#EFF6FF',

    // Neutral / Stone
    stone950: '#0B1220',
    stone900: '#172033',
    stone800: '#1E293B',
    stone700: '#334155',
    stone600: '#475569',
    stone500: '#64748B',
    stone400: '#94A3B8',
    stone300: '#CBD5E1',
    stone200: '#E2E8F0',
    stone100: '#F1F5F9',
    stone50: '#F8FAFC',

    white: '#FFFFFF',
    black: '#000000',
} as const;

// ─── Semantic Tokens (static, non-theme-aware) ────────────────────────────────

export const colors = {
    // Brand
    primary: palette.orange500,
    primaryDark: palette.orange600,
    primaryDeep: palette.orange700,
    primaryLight: palette.orange100,
    primaryFaint: palette.orange50,

    // Status
    danger: palette.red500,
    dangerDark: palette.red600,
    dangerBg: palette.red50,

    warning: palette.amber500,
    warningDark: palette.amber600,
    warningBg: palette.amber50,

    success: palette.green500,
    successDark: palette.green600,
    successBg: palette.green50,

    info: palette.purple500,
    infoDark: palette.purple600,
    infoBg: palette.purple50,

    // Expense type colours (use these instead of hardcoded hex in components)
    violation: palette.red500,
    violationBg: palette.red50,

    lateFee: palette.amber500,
    lateFeeBg: palette.amber50,

    other: palette.purple500,
    otherBg: palette.purple50,

    // Misc
    white: palette.white,
    black: palette.black,
} as const;

// ─── Spacing ──────────────────────────────────────────────────────────────────

export const spacing = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    '3xl': 32,
    '4xl': 40,
    '5xl': 48,
} as const;

// ─── Border Radius ────────────────────────────────────────────────────────────

export const radius = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 14,
    xl: 16,
    xxl: 20,
    full: 9999,
} as const;

// ─── Typography ───────────────────────────────────────────────────────────────

export const fontSize = {
    xs: 11,
    sm: 12,
    base: 14,
    md: 15,
    lg: 16,
    xl: 18,
    '2xl': 20,
    '3xl': 22,
    '4xl': 26,
    '5xl': 32,
} as const;

// ─── Shadows ──────────────────────────────────────────────────────────────────

export const shadow = {
    sm: {
        shadowColor: palette.black,
        shadowOpacity: 0.06,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    md: {
        shadowColor: palette.black,
        shadowOpacity: 0.10,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    lg: {
        shadowColor: palette.black,
        shadowOpacity: 0.16,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 7,
    },
    orange: (hex = palette.orange500) => ({
        shadowColor: hex,
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
        elevation: 6,
    }),
} as const;

// ─── Convenience bundle ───────────────────────────────────────────────────────

export const theme = {
    palette,
    colors,
    spacing,
    radius,
    fontSize,
    shadow,
} as const;

export type Theme = typeof theme;
export type Palette = typeof palette;
export type Colors = typeof colors;
export type Spacing = typeof spacing;
export type Radius = typeof radius;
export type FontSize = typeof fontSize;
