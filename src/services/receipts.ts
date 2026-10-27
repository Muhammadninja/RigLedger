import { supabase } from './supabase';
export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export function validateReceipt(type: string, size: number) {
    if (!TYPES.includes(type) || !Number.isInteger(size) || size < 1 || size > MAX_RECEIPT_BYTES)
        throw new Error('Use JPEG, PNG, WebP or PDF up to 10 MiB.');
}
async function owner() {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw new Error('Sign in again to manage receipts.');
    return data.user.id;
}
export async function uploadReceipt(uri: string, mimeType: string, expenseId: string, tripId?: string, uploadId = `${Date.now()}-${Math.random().toString(36).slice(2)}`) {
    const userId = await owner();
    const response = await fetch(uri);
    const bytes = await response.arrayBuffer();
    validateReceipt(mimeType, bytes.byteLength);
    // Unique immutable object: a retry never overwrites another receipt.
    const path = `${userId}/${expenseId.replace(/[^a-zA-Z0-9-]/g, '')}-${uploadId.replace(/[^a-zA-Z0-9-]/g, '')}`;
    const { error } = await supabase.storage.from('receipts').upload(path, bytes, { contentType: mimeType, upsert: false });
    if (error && !['409', 'Duplicate'].includes(String((error as { statusCode?: string }).statusCode)) && !error.message.toLowerCase().includes('already exists')) throw new Error('Upload failed. The expense is preserved; retry when online.');
    const metadata = await supabase.from('receipt_metadata').insert({ user_id: userId, object_path: path, expense_id: expenseId, trip_id: tripId ?? null, mime_type: mimeType, byte_size: bytes.byteLength });
    if (metadata.error?.code === '23505') {
        const existing = await supabase.from('receipt_metadata').select('object_path').eq('object_path', path).eq('user_id', userId).maybeSingle();
        if (existing.data) return { path, mimeType, size: bytes.byteLength };
    }
    if (metadata.error) {
        // Leave an unreferenced immutable file for age-based cleanup. A failed
        // metadata read must never delete a potentially confirmed receipt.
        throw new Error('Receipt metadata was not saved. Retry; the expense is preserved.');
    }
    return { path, mimeType, size: bytes.byteLength };
}
export async function viewReceipt(path: string) {
    const userId = await owner();
    if (!path.startsWith(`${userId}/`)) throw new Error('Receipt belongs to another account.');
    const { data, error } = await supabase.storage.from('receipts').createSignedUrl(path, 60);
    if (error) throw new Error('Receipt unavailable. Retry when online.');
    return data.signedUrl;
}
export async function deleteReceipt(path: string) {
    const userId = await owner();
    if (!path.startsWith(`${userId}/`)) throw new Error('Receipt belongs to another account.');
    const { error } = await supabase.storage.from('receipts').remove([path]);
    if (error) throw new Error('Receipt deletion failed. Retry when online.');
    const result = await supabase.from('receipt_metadata').delete().eq('user_id', userId).eq('object_path', path);
    if (result.error) throw new Error('Receipt metadata cleanup pending. Retry.');
}
