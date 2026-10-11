import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert } from 'react-native';

import type { AppColors } from '@/constants/Colors';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useExpenseStore } from '@/store';
import type { AppLanguage, AppTheme } from '@/types';

// ─── Public shape returned by the hook ───────────────────────────────────────

export interface ProfileScreenState {
    // Theme
    C: AppColors;
    isDark: boolean;

    // Accordion open/close
    openInfo: boolean;
    openSettings: boolean;
    openLanguage: boolean;
    openTheme: boolean;
    toggleInfo: () => void;
    toggleSettings: () => void;
    toggleLanguage: () => void;
    toggleTheme: () => void;

    // Personal info fields
    firstName: string;
    lastName: string;
    phone: string;
    profileImageUri: string;
    setFirstName: (v: string) => void;
    setLastName: (v: string) => void;
    setPhone: (v: string) => void;

    // Derived display values
    initials: string;
    fullName: string;

    // Actions
    pickImage: () => Promise<void>;
    saveInfo: () => void;

    // App settings
    currentLanguage: AppLanguage;
    themePreview: string;
    setLanguage: (code: AppLanguage) => void;
    setTheme: (theme: AppTheme) => void;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useProfileScreen(): ProfileScreenState {
    const { C, isDark } = useAppTheme();
    const { driverInfo, appSettings, setDriverInfo, setAppSettings } = useExpenseStore();

    // ── Accordion state ────────────────────────────────────────────────────
    const [openInfo, setOpenInfo] = useState(true);
    const [openSettings, setOpenSettings] = useState(false);
    const [openLanguage, setOpenLanguage] = useState(false);
    const [openTheme, setOpenTheme] = useState(false);

    // ── Personal info ──────────────────────────────────────────────────────
    const [firstName, setFirstName] = useState(driverInfo?.firstName ?? '');
    const [lastName, setLastName] = useState(driverInfo?.lastName ?? '');
    const [phone, setPhone] = useState(driverInfo?.phone ?? '');
    const [profileImageUri, setProfileImageUri] = useState(driverInfo?.profileImageUri ?? '');

    // ── Actions ────────────────────────────────────────────────────────────

    async function pickImage(): Promise<void> {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
            Alert.alert('Permission needed', 'Please allow access to your photo library.');
            return;
        }
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.7,
        });
        if (!result.canceled && result.assets.length > 0) {
            setProfileImageUri(result.assets[0].uri);
        }
    }

    function saveInfo(): void {
        setDriverInfo({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            phone: phone.trim(),
            profileImageUri: profileImageUri || undefined,
        });
        Alert.alert('Saved', 'Your personal info has been updated.');
    }

    function setLanguage(code: AppLanguage): void {
        setAppSettings({ language: code });
    }

    function setTheme(theme: AppTheme): void {
        setAppSettings({ theme });
    }

    // ── Derived values ─────────────────────────────────────────────────────

    const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || '?';
    const fullName = [firstName, lastName].filter(Boolean).join(' ') || 'Not set';
    const themePreview = isDark ? '🌙 Dark Mode' : '☀️ Light Mode';

    return {
        C,
        isDark,

        openInfo,
        openSettings,
        openLanguage,
        openTheme,
        toggleInfo: () => setOpenInfo((v) => !v),
        toggleSettings: () => setOpenSettings((v) => !v),
        toggleLanguage: () => setOpenLanguage((v) => !v),
        toggleTheme: () => setOpenTheme((v) => !v),

        firstName,
        lastName,
        phone,
        profileImageUri,
        setFirstName,
        setLastName,
        setPhone,

        initials,
        fullName,

        pickImage,
        saveInfo,

        currentLanguage: appSettings.language ?? 'en',
        themePreview,
        setLanguage,
        setTheme,
    };
}
