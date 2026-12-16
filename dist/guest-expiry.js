export const GUEST_TTL_MS = 60 * 60 * 1000;

export function isGuestImportActive(completedAt, now = Date.now()) {
  return Number.isSafeInteger(completedAt) && completedAt >= 0 &&
    Number.isSafeInteger(now) && now >= completedAt &&
    now - completedAt < GUEST_TTL_MS;
}
