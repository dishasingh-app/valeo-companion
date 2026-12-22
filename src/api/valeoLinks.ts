import { Linking } from 'react-native';
import { api, hasSession } from './client';
import { deviceLog } from '../devices/log';

export type ReferralSource =
  | 'today'
  | 'twin'
  | 'chat'
  | 'voice'
  | 'menu'
  | 'system'
  | 'insight';

/**
 * Opens a Valeo coach or blood-test page (a real feelvaleo.com URL). Records
 * the referral first; booking happens on the website.
 */
export async function openValeoItem(
  itemId: string,
  source: ReferralSource,
  knownUrl?: string,
): Promise<void> {
  let url = knownUrl;
  if (hasSession()) {
    try {
      const res = await api.referral(itemId, source);
      url = res.referral.url || url;
    } catch (e) {
      deviceLog('Valeo API', `referral not recorded: ${(e as Error).message}`);
    }
  }
  if (url) await Linking.openURL(url);
}
