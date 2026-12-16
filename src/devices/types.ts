// Vendor-neutral wearable contract. The third-party wearable SDK (and the
// Valeo Ring) will each implement WearableProvider; the rest of the app only
// ever talks to this interface, never to a vendor SDK directly.

export type MetricType =
  | 'heartRate'
  | 'hrv'
  | 'restingHeartRate'
  | 'steps'
  | 'sleep'
  | 'spo2'
  | 'stress'
  | 'skinTemperature';

export type SleepStage = 'deep' | 'light' | 'rem' | 'awake';

export interface HealthSample {
  type: MetricType;
  value: number;
  unit: string;
  start: string; // ISO timestamp
  end: string; // ISO timestamp
  source: string; // provider id, e.g. 'mock', 'qc-wireless'
  stage?: SleepStage; // only for type 'sleep' (value = minutes in that stage)
}

// A device found while scanning, before the user picks it.
export interface DiscoveredDevice {
  id: string; // BLE MAC on Android
  name: string;
  signal?: number; // RSSI, dBm
}

export interface ScanHandlers {
  onDevice: (device: DiscoveredDevice) => void;
  onStop?: (reason: string) => void;
  timeoutMs?: number;
}

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export interface WearableDevice {
  id: string;
  name: string;
  providerId: string;
  batteryLevel?: number;
}

export interface WearableProvider {
  readonly id: string;
  readonly displayName: string;
  isAvailable(): Promise<boolean>;
  requestPermissions(metrics: MetricType[]): Promise<boolean>;
  // Providers that need the user to pick a nearby device implement scan();
  // connect() then takes the chosen DiscoveredDevice id.
  scan?(handlers: ScanHandlers): () => void;
  connect(deviceId?: string): Promise<WearableDevice>;
  disconnect(): Promise<void>;
  getSamples(type: MetricType, from: Date, to: Date): Promise<HealthSample[]>;
  onConnectionChange(listener: (state: ConnectionState) => void): () => void;
}
