// @openwith/core/expo: the app side of capture (ADR 0002, ADR 0006). The config plugin is app.plugin.cjs.
import { ExtensionStorage } from '@bacons/apple-targets';
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { type Captured, SLOT_KEY, takeResponse, takeSlot } from './capture.ts';

export { SLOT_KEY } from './capture.ts';

/** A link to route. `choose` is true when the user held the notification for "Choose app…" (Q14). */
export interface SourceLinkEvent {
  link: string;
  choose: boolean;
}

/** Takes the link the share extension left in the App Group, once. */
export const takeSourceLink = (appGroup: string) => takeSlot(new ExtensionStorage(appGroup))?.link ?? null;

const handled = new Set<string>();

/**
 * The newest link to route, from either way in: a tapped notification (its own link, Q7) or the App Group
 * slot when the app is opened directly. Each capture is delivered once; a new object means a new link.
 */
export function useSourceLink(appGroup: string): SourceLinkEvent | null {
  const [event, setEvent] = useState<SourceLinkEvent | null>(null);
  useEffect(() => {
    const store = new ExtensionStorage(appGroup);
    const deliver = ({ id, link }: Captured, choose: boolean) => {
      if (handled.has(id) && !choose) return;
      handled.add(id);
      setEvent({ link, choose });
    };
    const fromResponse = async (r: Notifications.NotificationResponse | null) => {
      const tapped = await takeResponse(r, Notifications);
      if (!tapped) return;
      const slot = takeSlot(store);
      if (slot && slot.id !== tapped.id) store.set(SLOT_KEY, JSON.stringify(slot)); // a newer capture stays for later
      deliver(tapped, tapped.choose);
    };
    const check = async () => {
      await fromResponse(await Notifications.getLastNotificationResponseAsync());
      const slot = takeSlot(store);
      if (slot) deliver(slot, false);
    };
    // ponytail: a tap's response can land just after the app turns active; 250 ms lets it win over the slot.
    // Upgrade path: one native module that reports both, if this proves flaky on devices.
    const later = () => setTimeout(check, 250);
    later();
    const app = AppState.addEventListener('change', (s) => s === 'active' && later());
    const tap = Notifications.addNotificationResponseReceivedListener((r) => void fromResponse(r));
    return () => {
      app.remove();
      tap.remove();
    };
  }, [appGroup]);
  return event;
}
