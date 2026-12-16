import type {
  ConnectionState,
  HealthSample,
  MetricType,
  WearableDevice,
  WearableProvider,
} from '../types';

const UNITS: Record<MetricType, string> = {
  heartRate: 'bpm',
  hrv: 'ms',
  restingHeartRate: 'bpm',
  steps: 'count',
  sleep: 'min',
  spo2: '%',
  stress: 'score',
  skinTemperature: '°C',
};

const BASE: Record<MetricType, number> = {
  heartRate: 72,
  hrv: 48,
  restingHeartRate: 58,
  steps: 6500,
  sleep: 420,
  spo2: 97,
  stress: 35,
  skinTemperature: 33.4,
};

// Stand-in for the real third-party SDK so screens can be built and tested
// before device integration. Returns one sample per hour with small noise.
export class MockWearableProvider implements WearableProvider {
  readonly id = 'mock';
  readonly displayName = 'Demo wearable';
  private listeners = new Set<(s: ConnectionState) => void>();

  async isAvailable() {
    return true;
  }

  async requestPermissions() {
    return true;
  }

  async connect(): Promise<WearableDevice> {
    this.emit('connecting');
    await new Promise<void>(resolve => setTimeout(resolve, 500));
    this.emit('connected');
    return {
      id: 'mock-1',
      name: 'Demo wearable',
      providerId: this.id,
      batteryLevel: 82,
    };
  }

  async disconnect() {
    this.emit('disconnected');
  }

  async getSamples(
    type: MetricType,
    from: Date,
    to: Date,
  ): Promise<HealthSample[]> {
    const out: HealthSample[] = [];
    const hour = 3600_000;
    for (let t = from.getTime(); t < to.getTime(); t += hour) {
      const noise = (Math.random() - 0.5) * BASE[type] * 0.1;
      out.push({
        type,
        value: Math.round((BASE[type] + noise) * 10) / 10,
        unit: UNITS[type],
        start: new Date(t).toISOString(),
        end: new Date(t + hour).toISOString(),
        source: this.id,
      });
    }
    return out;
  }

  onConnectionChange(listener: (s: ConnectionState) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(state: ConnectionState) {
    this.listeners.forEach(l => l(state));
  }
}
