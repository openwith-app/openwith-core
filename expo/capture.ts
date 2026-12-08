// The App Group slot the share extension writes and the app takes once (ADR 0006, Q7: one slot, newest wins).
// Mirrored in targets/share/ShareViewController.swift.

export const SLOT_KEY = 'sourceLink';

export interface Captured {
  id: string;
  link: string;
}

/** Takes the captured link out of the slot, so it is handled once. */
export function takeSlot(store: { get(key: string): string | null; remove(key: string): void }): Captured | null {
  const raw = store.get(SLOT_KEY);
  if (raw === null) return null;
  store.remove(SLOT_KEY);
  try {
    const { id, link } = JSON.parse(raw);
    return typeof id === 'string' && typeof link === 'string' ? { id, link } : null;
  } catch {
    return null;
  }
}

/** The parts of a notification response the app reads (expo-notifications' NotificationResponse). */
export interface Response {
  actionIdentifier: string;
  notification: { request: { identifier: string; content: { data?: unknown } } };
}

/**
 * Takes a tapped notification's link, once: iOS keeps returning the last response until it is cleared, and a
 * delivered notification keeps its link in Notification Center until it is removed. `choose` is "Choose app…" (Q14).
 */
export async function takeResponse(
  r: Response | null,
  notifications: { clearLastNotificationResponseAsync(): Promise<void>; dismissNotificationAsync(id: string): Promise<void> },
): Promise<(Captured & { choose: boolean }) | null> {
  const { id, link } = (r?.notification.request.content.data ?? {}) as Record<string, unknown>;
  if (!r || typeof id !== 'string' || typeof link !== 'string') return null;
  await notifications.clearLastNotificationResponseAsync();
  await notifications.dismissNotificationAsync(r.notification.request.identifier);
  return { id, link, choose: r.actionIdentifier === 'choose' };
}
