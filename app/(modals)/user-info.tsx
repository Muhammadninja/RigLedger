import { useSaveNotice } from '@/components/ui/SaveNotice';
import { flushLocalWrites, useStorageHealth } from '@/services/localStorage';
import { AppText, AppView, AvatarPicker } from '@/components/ui';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '@/hooks';
import { useExpenseStore } from '@/store';

export default function UserInfoScreen() {
    const router = useRouter();
    const { C } = useAppTheme();
    const { driverInfo, setDriverInfo } = useExpenseStore();

    const [firstName, setFirstName] = useState(driverInfo?.firstName ?? '');
    const [lastName, setLastName] = useState(driverInfo?.lastName ?? '');
    const [phone, setPhone] = useState(driverInfo?.phone ?? '');
    const [imageUri, setImageUri] = useState(driverInfo?.profileImageUri ?? '');

    const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || '?';
    const fullName = [firstName, lastName].filter(Boolean).join(' ') || 'Not set';

    async function pickImage() {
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
            setImageUri(result.assets[0].uri);
        }
    }

    async function handleSave() {
        try { setDriverInfo({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            phone: phone.trim(),
            profileImageUri: imageUri || undefined,
        }); } catch (error) { Alert.alert('Unable to save', error instanceof Error ? error.message : 'Please try again.'); return; }
        await flushLocalWrites();
        if (!useStorageHealth.getState().error) useSaveNotice.getState().show('Personal info saved');
        router.back();
    }

    return (
        <SafeAreaView style={[s.safe, { backgroundColor: C.bg }]} edges={['top', 'left', 'right']}>
            {/* Header */}
            <AppView style={[s.header, { backgroundColor: C.card, borderBottomColor: C.border }]}>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={[s.backBtn, { backgroundColor: C.inputBg }]}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                    <Ionicons name="chevron-back" size={20} color={C.text} />
                </TouchableOpacity>
                <AppView style={s.headerCenter}>
                    <AppText style={[s.headerTitle, { color: C.text }]}>Personal Info</AppText>
                    <AppText style={[s.headerSub, { color: C.muted }]}>Name, photo & contact</AppText>
                </AppView>
                <AppView style={{ width: 36 }} />
            </AppView>

            <KeyboardAvoidingView
                style={s.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    contentContainerStyle={s.scroll}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Avatar */}
                    <AppView style={[s.avatarSection, { backgroundColor: C.card, borderColor: C.border }]}>
                        <AvatarPicker
                            colors={C}
                            uri={imageUri || undefined}
                            initials={initials}
                            onPress={pickImage}
                        />
                        <AppView style={s.avatarMeta}>
                            <AppText style={[s.avatarName, { color: C.text }]}>{fullName}</AppText>
                            <AppText style={[s.avatarSub, { color: C.muted }]}>
                                {phone || 'No phone added'}
                            </AppText>
                        </AppView>
                    </AppView>

                    {/* Fields */}
                    <AppView style={[s.card, { backgroundColor: C.card, borderColor: C.border }]}>
                        <AppView style={s.field}>
                            <AppText style={[s.label, { color: C.muted }]}>First Name</AppText>
                            <TextInput
                                style={[s.input, { color: C.text, borderColor: C.inputBorder, backgroundColor: C.inputBg }]}
                                value={firstName}
                                onChangeText={setFirstName}
                                placeholder="John"
                                placeholderTextColor={C.placeholder}
                                autoCorrect={false}
                            />
                        </AppView>

                        <AppView style={[s.divider, { backgroundColor: C.border }]} />

                        <AppView style={s.field}>
                            <AppText style={[s.label, { color: C.muted }]}>Last Name</AppText>
                            <TextInput
                                style={[s.input, { color: C.text, borderColor: C.inputBorder, backgroundColor: C.inputBg }]}
                                value={lastName}
                                onChangeText={setLastName}
                                placeholder="Doe"
                                placeholderTextColor={C.placeholder}
                                autoCorrect={false}
                            />
                        </AppView>

                        <AppView style={[s.divider, { backgroundColor: C.border }]} />

                        <AppView style={s.field}>
                            <AppText style={[s.label, { color: C.muted }]}>Phone Number</AppText>
                            <TextInput
                                style={[s.input, { color: C.text, borderColor: C.inputBorder, backgroundColor: C.inputBg }]}
                                value={phone}
                                onChangeText={setPhone}
                                placeholder="+1 555 000 0000"
                                placeholderTextColor={C.placeholder}
                                keyboardType="phone-pad"
                            />
                        </AppView>
                    </AppView>

                    {/* Save */}
                    <TouchableOpacity
                        style={[s.saveBtn, { backgroundColor: C.orange, shadowColor: C.orange }]}
                        onPress={handleSave}
                        activeOpacity={0.85}
                    >
                        <Ionicons name="checkmark-circle" size={20} color="#FFF" />
                        <AppText style={s.saveBtnText}>Save Info</AppText>
                    </TouchableOpacity>

                    <AppView style={{ height: 40 }} />
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    safe: { flex: 1 },
    flex: { flex: 1 },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        gap: 12,
    },
    backBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerCenter: { flex: 1, alignItems: 'center' },
    headerTitle: { fontSize: 17, fontWeight: '800' },
    headerSub: { fontSize: 12, marginTop: 1 },

    scroll: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40, gap: 14 },

    avatarSection: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        padding: 18,
        borderRadius: 18,
        borderWidth: 1,
    },
    avatarMeta: { flex: 1 },
    avatarName: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
    avatarSub: { fontSize: 13, marginTop: 3 },

    card: {
        borderRadius: 18,
        borderWidth: 1,
        overflow: 'hidden',
    },
    field: {
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    label: { fontSize: 12, fontWeight: '600', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
    input: {
        fontSize: 15,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
    },
    divider: { height: StyleSheet.hairlineWidth },

    saveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 16,
        borderRadius: 16,
        shadowOpacity: 0.3,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    saveBtnText: { fontSize: 16, fontWeight: '800', color: '#FFF' },
});
