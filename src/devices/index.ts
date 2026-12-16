import { MockWearableProvider } from './providers/MockWearableProvider';
import { QcWirelessProvider } from './providers/QcWirelessProvider';
import type { WearableProvider } from './types';

export * from './types';
export { QC_PROVIDER_ID } from './providers/QcWirelessProvider';

// Register providers here. Screens look providers up by id and never import
// a vendor SDK directly.
const providers: WearableProvider[] = [
  new MockWearableProvider(),
  new QcWirelessProvider(),
];

export function listProviders(): WearableProvider[] {
  return providers;
}

export function getProvider(id: string): WearableProvider | undefined {
  return providers.find(p => p.id === id);
}
