import { accountExport, shareAccountExport, deleteAccount } from '@/services/account';
import { useAuthStore } from '@/store/authStore';
import { useExpenseStore } from '@/store/expenseStore';
import { notify } from '@/utils/alerts';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import React from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    Switch,
    TextInput,
    TouchableOpacity
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccordionCard, AppText, AppView, SettingsListRow } from '@/components/ui';
import { useProfileScreen } from '@/hooks';
import { useSubscriptionStore } from '@/store/subscriptionStore';
import type { AppLanguage } from '@/types';


const LANGUAGES: ReadonlyArray<{ readonly code: AppLanguage; readonly label: string; readonly flag: string; }> = [
    { code: 'en', label: 'English', flag: '🇺🇸' },
    { code: 'es', label: 'Español', flag: '🇪🇸' },
    { code: 'ru', label: 'Русский', flag: '🇷🇺' },
];


export default function ProfileScreen() {
    const router = useRouter();
    const user = useAuthStore(s => s.user);
    const signOut = useAuthStore(s => s.signOut);
    const [signingOut, setSigningOut] = React.useState(false);
    const [deletionText, setDeletionText] = React.useState('');
    const [exportText, setExportText] = React.useState('');
    const ledger = useExpenseStore();
    const [cloudBusy, setCloudBusy] = React.useState(false);
    const refreshCloud = async (action: () => void | Promise<void>) => {
        setCloudBusy(true);
        try { await action(); } catch (error) { notify('Cloud sync', error instanceof Error ? error.message : 'Please try again.'); }
        finally { setCloudBusy(false); }
    };
    const localRecordCount = (ledger.accounts.local?.trips.length ?? 0) + (ledger.accounts.local?.flexibleExpenses.length ?? 0);

    const {
        C, isDark,
        openSettings, toggleSettings,
        openLanguage, toggleLanguage,
        openTheme, toggleTheme,
        phone,
        profileImageUri,
        initials, fullName,
        currentLanguage, themePreview,
        setLanguage, setTheme,
    } = useProfileScreen();

    React.useEffect(() => { setExportText(''); setDeletionText(''); }, [user?.id]);
    const activeLang = LANGUAGES.find((l) => l.code === currentLanguage);
    const isPremium = useSubscriptionStore((s) => s.isPremium);

    return (
        <SafeAreaView style={[ss.safe, { backgroundColor: C.topBarBg }]} edges={['top', 'left', 'right']}>
            <StatusBar barStyle={C.statusBar as "light-content" | "dark-content"} backgroundColor={C.topBarBg} />

            {/* Page header */}
            <AppView style={[ss.pageHeader, { backgroundColor: C.topBarBg }]}>
                <AppText style={[ss.pageTitle, { color: C.text }]}>Profile</AppText>
                <AppText style={[ss.pageTagline, { color: C.muted }]}>Your account & preferences</AppText>
            </AppView>

            <KeyboardAvoidingView style={ss.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView
                    style={[ss.scroll, { backgroundColor: C.bg }]}
                    contentContainerStyle={ss.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                <AppView style={{ padding: 16 }}>
                    <AppText style={{ color: C.muted }}>{user ? `Signed in: ${user.email}` : 'Local mode · data stays on this device'}</AppText>
                    <TouchableOpacity accessibilityRole="button" disabled={signingOut} onPress={async () => {
                        if (!user) { router.push('/(auth)/login'); return; }
                        setSigningOut(true);
                        try { await signOut(); } catch { notify('Sign out failed', 'Please try again.'); }
                        finally { setSigningOut(false); }
                    }} style={{ paddingVertical: 12 }}>
                        <AppText style={{ color: C.orange }}>{user ? 'Sign Out' : 'Sign In for Cloud Sync'}</AppText>
                    </TouchableOpacity>
                    {user && <AppView style={{ gap: 12 }}>
                        <AppText style={{ color: C.muted }}>
                            {ledger.isSyncing ? 'Syncing changes…' : ledger.syncQueue.length ? `${ledger.syncQueue.length} changes awaiting cloud backup` : ledger.cloudLoaded && ledger.lastSyncedAt ? 'Synchronized with cloud' : 'Loading cloud backup…'}
                        </AppText>
                        <AppText style={{ color: C.muted }}>This device keeps a small offline cache. Full history loads from your account when online.</AppText>
                        {ledger.syncError && <AppText accessibilityRole="alert" style={{ color: C.red }}>{ledger.syncError}</AppText>}
                        <TouchableOpacity accessibilityRole="button" disabled={cloudBusy || ledger.isSyncing} onPress={() => void refreshCloud(async () => { await ledger.processSyncQueue(); await ledger.loadFromCloud(user.id); })} style={{ minHeight: 44, justifyContent: 'center' }}>
                            <AppText style={{ color: C.orange }}>Sync now</AppText>
                        </TouchableOpacity>
                        {ledger.syncConflict && <AppView style={{ gap: 12 }}>
                            <AppText style={{ color: C.text }}>A record changed on another device: {ledger.syncConflict}. Choose which version to keep.</AppText>
                            <TouchableOpacity accessibilityRole="button" disabled={cloudBusy} onPress={() => void refreshCloud(() => ledger.resolveSyncConflict('device'))} style={{ minHeight: 44 }}><AppText style={{ color: C.orange }}>Use my device edit</AppText></TouchableOpacity>
                            <TouchableOpacity accessibilityRole="button" disabled={cloudBusy} onPress={() => void refreshCloud(() => ledger.resolveSyncConflict('cloud'))} style={{ minHeight: 44 }}><AppText style={{ color: C.orange }}>Use cloud version</AppText></TouchableOpacity>
                        </AppView>}
                        {localRecordCount > 0 && <AppView style={{ gap: 8 }}>
                            <AppText style={{ color: C.muted }}>{localRecordCount} records from local mode are available on this device. Your local source is preserved.</AppText>
                            <TouchableOpacity accessibilityRole="button" disabled={cloudBusy || !ledger.cloudLoaded} onPress={() => void refreshCloud(() => ledger.importLocalData())} style={{ minHeight: 44, justifyContent: 'center' }}><AppText style={{ color: C.orange }}>Back up local records to this account</AppText></TouchableOpacity>
                        </AppView>}
                    </AppView>}
                </AppView>


                    <AppView style={{ padding: 16, gap: 16 }}>
                        <TouchableOpacity accessibilityRole="button" onPress={() => void refreshCloud(async () => { setExportText(accountExport()); await shareAccountExport(); })}><AppText style={{ color: C.orange }}>Export complete account data (JSON)</AppText></TouchableOpacity>
                        {exportText ? <TextInput accessibilityLabel="Account JSON export" multiline value={exportText} editable={false} selectTextOnFocus style={{ color: C.text, maxHeight: 240, borderWidth: 1, borderColor: C.border, padding: 12 }} /> : null}
                        {user && <>
                            <AppText style={{ color: C.muted }}>Delete account, ledger and receipt files permanently. Export first. Pending edits must be synced. Type DELETE MY ACCOUNT to confirm.</AppText>
                            <TextInput accessibilityLabel="Account deletion confirmation" value={deletionText} onChangeText={setDeletionText} style={{ color: C.text, padding: 12, borderWidth: 1, borderColor: C.border }} />
                            <TouchableOpacity disabled={cloudBusy || deletionText !== 'DELETE MY ACCOUNT'} onPress={() => void refreshCloud(async () => { await deleteAccount(deletionText); setDeletionText(''); setExportText(''); })}><AppText style={{ color: C.red }}>Permanently delete account</AppText></TouchableOpacity>
                        </>}
                    </AppView>

                    {/* User Info → dedicated page */}
                    <TouchableOpacity
                        style={[ss.infoRow, { backgroundColor: C.card, borderColor: C.border }]}
                        onPress={() => router.push('/(modals)/user-info')}
                        activeOpacity={0.8}
                    >
                        <AppView style={[ss.infoAvatar, { backgroundColor: C.orangeFaint }]}>
                            {profileImageUri ? (
                                <AppView style={ss.infoAvatarImg} />
                            ) : (
                                <AppText style={[ss.infoAvatarInitials, { color: C.orange }]}>{initials}</AppText>
                            )}
                        </AppView>
                        <AppView style={ss.infoMeta}>
                            <AppText style={[ss.infoName, { color: C.text }]}>{fullName}</AppText>
                            <AppText style={[ss.infoSub, { color: C.muted }]}>{phone || 'Tap to add phone & photo'}</AppText>
                        </AppView>
                        {isPremium && (
                            <AppView style={[ss.proTag, { backgroundColor: C.orange }]}>
                                <Ionicons name="star" size={10} color="#FFF" />
                                <AppText style={ss.proTagText}>PRO</AppText>
                            </AppView>
                        )}
                        <Ionicons name="chevron-forward" size={18} color={C.faint} />
                    </TouchableOpacity>

                    <AccordionCard
                        colors={C}
                        icon="settings"
                        title="Settings"
                        preview="Driver setup, billing & more"
                        open={openSettings}
                        onToggle={toggleSettings}
                    >
                        <SettingsListRow
                            colors={C}
                            icon="construct-outline"
                            iconBg={C.orangeFaint}
                            iconColor={C.orange}
                            label="Driver & Fixed Expenses Setup"
                            onPress={() => router.push('/(modals)/driver-setup')}
                        />
                        <SettingsListRow
                            colors={C}
                            icon="card-outline"
                            iconBg={C.orangeFaint}
                            iconColor={C.orange}
                            label="Subscription & Billing"
                            onPress={() => router.push('/(modals)/settings')}
                        />
                        <SettingsListRow
                            colors={C}
                            icon="document-text-outline"
                            iconBg={C.orangeFaint}
                            iconColor={C.orange}
                            label="Terms & Conditions"
                            onPress={() => router.push('/(modals)/terms')}
                        />
                        <SettingsListRow
                            colors={C}
                            icon="call-outline"
                            iconBg={C.orangeFaint}
                            iconColor={C.orange}
                            label="Contact Support"
                            showDivider={false}
                            onPress={() => Linking.openURL('tel:+18005550100').catch(() => { })}
                        />
                    </AccordionCard>

                    <AccordionCard
                        colors={C}
                        icon="globe"
                        title="Language"
                        preview={activeLang ? `${activeLang.flag}  ${activeLang.label}` : 'English'}
                        open={openLanguage}
                        onToggle={toggleLanguage}
                    >
                        <AppView style={ss.langGrid}>
                            {LANGUAGES.map(({ code, label, flag }) => {
                                const active = currentLanguage === code;
                                return (
                                    <TouchableOpacity
                                        key={code}
                                        style={[
                                            ss.langCard,
                                            { borderColor: C.border, backgroundColor: C.bg },
                                            active && { borderColor: C.orange, backgroundColor: C.orangeFaint },
                                        ]}
                                        onPress={() => setLanguage(code)}
                                        activeOpacity={0.75}
                                    >
                                        <AppText style={ss.langFlag}>{flag}</AppText>
                                        <AppText
                                            style={[
                                                ss.langLabel,
                                                { color: active ? C.orange : C.muted },
                                                active && ss.langLabelActive,
                                            ]}
                                        >
                                            {label}
                                        </AppText>
                                        {active && (
                                            <AppView style={[ss.langCheck, { backgroundColor: C.orange }]}>
                                                <Ionicons name="checkmark" size={10} color="#FFF" />
                                            </AppView>
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </AppView>
                    </AccordionCard>

                    <AccordionCard
                        colors={C}
                        icon="color-palette"
                        title="Theme"
                        preview={themePreview}
                        open={openTheme}
                        onToggle={toggleTheme}
                    >
                        <TouchableOpacity
                            style={ss.themeRow}
                            onPress={() => setTheme('light')}
                            activeOpacity={0.7}
                        >
                            <AppView style={[ss.themeIcon, { backgroundColor: '#FFF7ED' }]}>
                                <Ionicons name="sunny" size={20} color="#F97316" />
                            </AppView>
                            <AppView style={ss.themeInfo}>
                                <AppText style={[ss.themeTitle, { color: C.text }]}>Light Mode</AppText>
                                <AppText style={[ss.themeSub, { color: C.muted }]}>Clean white background</AppText>
                            </AppView>
                            <AppView style={[ss.radio, { borderColor: C.border }, !isDark && { borderColor: C.orange }]}>
                                {!isDark && <AppView style={[ss.radioDot, { backgroundColor: C.orange }]} />}
                            </AppView>
                        </TouchableOpacity>

                        <AppView style={[ss.divider, { backgroundColor: C.border }]} />

                        <TouchableOpacity
                            style={ss.themeRow}
                            onPress={() => setTheme('dark')}
                            activeOpacity={0.7}
                        >
                            <AppView style={[ss.themeIcon, { backgroundColor: '#292524' }]}>
                                <Ionicons name="moon" size={20} color="#A78BFA" />
                            </AppView>
                            <AppView style={ss.themeInfo}>
                                <AppText style={[ss.themeTitle, { color: C.text }]}>Dark Mode</AppText>
                                <AppText style={[ss.themeSub, { color: C.muted }]}>Easy on the eyes at night</AppText>
                            </AppView>
                            <AppView style={[ss.radio, { borderColor: C.border }, isDark && { borderColor: '#A78BFA' }]}>
                                {isDark && <AppView style={[ss.radioDot, { backgroundColor: '#A78BFA' }]} />}
                            </AppView>
                        </TouchableOpacity>

                        <AppView style={[ss.divider, { backgroundColor: C.border }]} />

                        <AppView style={ss.toggleRow}>
                            <AppText style={[ss.toggleLabel, { color: C.muted }]}>Quick toggle</AppText>
                            <Switch
                                value={isDark}
                                onValueChange={(val) => setTheme(val ? 'dark' : 'light')}
                                trackColor={{ false: '#D6C9BF', true: C.orange }}
                                thumbColor="#FFFFFF"
                            />
                        </AppView>
                    </AccordionCard>

                    <AppView style={ss.bottomPad} />
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const ss = StyleSheet.create({
    safe: { flex: 1 },
    flex: { flex: 1 },
    pageHeader: { maxWidth: 900, width: '100%', alignSelf: 'center', paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20 },
    pageTitle: { fontSize: 28, fontWeight: '900', color: '#FFF', letterSpacing: -0.5 },
    pageTagline: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 3 },

    scroll: { borderTopLeftRadius: 24, borderTopRightRadius: 24 },
    scrollContent: { maxWidth: 900, width: '100%', alignSelf: 'center', paddingTop: 16, paddingHorizontal: 16, paddingBottom: 120, gap: 12 },
    bottomPad: { height: 120 },

    divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },

    // User info nav row
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 16,
        borderRadius: 18,
        borderWidth: 1,
    },
    infoAvatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    infoAvatarImg: { width: 48, height: 48, borderRadius: 24 },
    infoAvatarInitials: { fontSize: 18, fontWeight: '900' },
    infoMeta: { flex: 1 },
    infoName: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
    infoSub: { fontSize: 13, marginTop: 2 },
    proTag: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 4,
        marginRight: 6,
    },
    proTagText: { fontSize: 10, fontWeight: '900', color: '#FFF', letterSpacing: 1 },

    // Language grid
    langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 14 },
    langCard: { width: '47%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 14, borderWidth: 1.5, position: 'relative' },
    langFlag: { fontSize: 20 },
    langLabel: { fontSize: 13, fontWeight: '600' },
    langLabelActive: { fontWeight: '700' },
    langCheck: { position: 'absolute', top: 6, right: 6, width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },

    // Theme
    themeRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 16 },
    themeIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    themeInfo: { flex: 1 },
    themeTitle: { fontSize: 15, fontWeight: '700' },
    themeSub: { fontSize: 12, marginTop: 2 },
    radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    radioDot: { width: 10, height: 10, borderRadius: 5 },
    toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
    toggleLabel: { fontSize: 13, fontWeight: '600' },
});
