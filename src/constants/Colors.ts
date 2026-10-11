// ─── RigLedger Color Palettes ─────────────────────────────────────────────────
// Raw hex values live in theme.ts → palette. This file re-exports them under
// the semantic names used by the light/dark theme objects.

import { palette } from './theme';

const shared = {
    orange: palette.orange500,
    accentText: '#1D4ED8',
    orangeDark: palette.orange600,
    orangeDeep: palette.orange700,
    orangeFaint: palette.orange50,
    orangeLight: palette.orange100,
    red: palette.red500,
    redBg: palette.red50,
    amber: palette.amber500,
    amberBg: palette.amber50,
    purple: palette.purple500,
    purpleBg: palette.purple50,
    green: palette.green500,
    greenBg: palette.green50,
    white: palette.white,
};

export const lightColors = {
    ...shared,
    bg: palette.stone100,
    card: palette.white,
    cardAlt: palette.stone50,
    border: palette.stone200,
    inputBorder: palette.stone300,
    inputBg: palette.white,
    text: palette.stone900,
    textSecondary: palette.stone700,
    muted: palette.stone500,
    faint: palette.stone500,
    placeholder: palette.stone500,
    navBg: palette.white,
    statusBar: 'dark-content' as const,
    topBarBg: palette.white,
    topBarText: palette.stone900,
    shadow: palette.black,
};

export const darkColors = {
    ...shared,
    accentText: '#93C5FD',
    orangeDark: '#93C5FD',
    orangeDeep: '#BFDBFE',
    orangeFaint: '#172D4D',
    orangeLight: '#243E63',
    green: '#CBD5E1',
    greenBg: '#253248',
    red: '#F97066',
    redBg: '#3A2229',
    bg: palette.stone900,
    card: palette.stone800,
    cardAlt: '#253248',
    border: palette.stone700,
    inputBorder: palette.stone600,
    inputBg: palette.stone800,
    text: palette.stone50,
    textSecondary: palette.stone200,
    muted: palette.stone400,
    faint: palette.stone400,
    placeholder: palette.stone400,
    navBg: palette.stone800,
    statusBar: 'light-content' as const,
    topBarBg: palette.stone800,
    topBarText: palette.stone50,
    shadow: palette.black,
};

export type AppColors = { [K in keyof typeof lightColors]: string };

// Legacy export for any existing usage
export default { light: lightColors, dark: darkColors };
