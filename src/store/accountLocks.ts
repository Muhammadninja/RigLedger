// Transient account-specific lock while irreversible deletion is in progress.
const locked = new Set<string>();
export const lockAccount = (id: string) => locked.add(id);
export const unlockAccount = (id: string) => locked.delete(id);
export const accountLocked = (id: string | null) => Boolean(id && locked.has(id));
