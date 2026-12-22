// WearableProvider for QC Wireless watches/bands (Android BLE SDK).
//
// The only file outside src/devices/native that knows the vendor exists.
// Native calls return raw SDK shapes; the pure map* functions below convert
// them to HealthSample so the rest of the app stays vendor-neutral.

import { PermissionsAndroid, Platform } from 'react-native';
import NativeQcWireless, {
  type QcHeartRateDay,
  type QcSleepDay,
  type QcSpO2Hour,
  type QcStepSlot,
  type QcStressDay,
} from '../native/NativeQcWireless';
import type {
  ConnectionState,
  HealthSample,
  MetricType,
  ScanHandlers,
  SleepStage,
  WearableDevice,
  WearableProvider,
} from '../types';
import { deviceLog } from '../log';
import { withCallLogging } from '../native/logCalls';

const log = (msg: string, data?: unknown) => deviceLog('QcWireless', msg, data);

export const QC_PROVIDER_ID = 'qc-wireless';

const MINUTE = 60_000;
const DAY = 86_400_000;

// How far back the watch keeps each metric (SDK doc).
const HISTORY_DAYS: Partial<Record<MetricType, number>> = {
  heartRate: 3,
  steps: 7,
  sleep: 7,
  stress: 7,
  spo2: 7,
};

// ---------------------------------------------------------------- mapping

export function startOfLocalDay(daysAgo: number, now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
}

function sample(
  type: MetricType,
  value: number,
  unit: string,
  start: Date,
  minutes: number,
  extra?: Partial<HealthSample>,
): HealthSample {
  return {
    type,
    value,
    unit,
    start: start.toISOString(),
    end: new Date(start.getTime() + minutes * MINUTE).toISOString(),
    source: QC_PROVIDER_ID,
    ...extra,
  };
}

/** 5-minute heart-rate slots; 0 means no reading. */
export function mapHeartRate(
  day: QcHeartRateDay,
  dayStart: Date,
): HealthSample[] {
  // Slot i is minute i*5 of the local day (SDK doc). Verified on a G69/K69
  // watch: utcTime is just the request time, not the slot-0 time, so ignore it.
  const base = dayStart;
  const step = day.intervalMinutes || 5;
  return day.values.flatMap((bpm, i) =>
    bpm > 0 && bpm < 250
      ? [
          sample(
            'heartRate',
            bpm,
            'bpm',
            new Date(base.getTime() + i * step * MINUTE),
            step,
          ),
        ]
      : [],
  );
}

/** 15-minute step slots (timeIndex 0..95). */
export function mapSteps(slots: QcStepSlot[], dayStart: Date): HealthSample[] {
  return slots.flatMap(s =>
    s.walkSteps > 0
      ? [
          sample(
            'steps',
            s.walkSteps,
            'count',
            new Date(dayStart.getTime() + s.timeIndex * 15 * MINUTE),
            15,
          ),
        ]
      : [],
  );
}

const OLD_STAGES: Record<number, SleepStage> = {
  1: 'deep',
  2: 'light',
  3: 'awake',
};
const NEW_STAGES: Record<number, SleepStage> = {
  2: 'light',
  3: 'deep',
  4: 'rem',
  5: 'awake',
};

/** One sample per sleep segment; value = minutes in that stage. */
export function mapSleep(day: QcSleepDay): HealthSample[] {
  if (!day.found) return [];
  const stages = day.newProtocol ? NEW_STAGES : OLD_STAGES;
  return day.segments.flatMap(seg => {
    const stage = stages[seg.type];
    const minutes = Math.round((seg.end - seg.start) / 60);
    if (!stage || minutes <= 0) return [];
    return [
      sample('sleep', minutes, 'min', new Date(seg.start * 1000), minutes, {
        stage,
      }),
    ];
  });
}

/** Half-hourly stress; raw values are x10. */
export function mapStress(day: QcStressDay, dayStart: Date): HealthSample[] {
  const step = day.intervalMinutes || 30;
  return day.values.flatMap((raw, i) =>
    raw > 0
      ? [
          sample(
            'stress',
            raw / 10,
            'score',
            new Date(dayStart.getTime() + i * step * MINUTE),
            step,
          ),
        ]
      : [],
  );
}

/** Hourly SpO2; keeps the hourly minimum (the conservative reading). */
export function mapSpO2(days: QcSpO2Hour[]): HealthSample[] {
  return days.flatMap(d => {
    const start =
      d.unixTime > 0
        ? new Date(d.unixTime * 1000)
        : new Date(`${d.date}T00:00:00`);
    if (Number.isNaN(start.getTime())) return [];
    return d.min.flatMap((min, hour) => {
      const value = min > 0 ? min : d.max[hour] ?? 0;
      return value >= 70 && value <= 100
        ? [
            sample(
              'spo2',
              value,
              '%',
              new Date(start.getTime() + hour * 60 * MINUTE),
              60,
            ),
          ]
        : [];
    });
  });
}

/** Day offsets (0 = today) that overlap [from, to], capped by history. */
export function dayOffsets(
  from: Date,
  to: Date,
  maxDays: number,
  now = new Date(),
): number[] {
  const today = startOfLocalDay(0, now).getTime();
  const newest = Math.max(
    0,
    Math.floor((today - startOfLocalDay(0, to).getTime()) / DAY),
  );
  const oldest = Math.min(
    maxDays - 1,
    Math.floor((today - startOfLocalDay(0, from).getTime()) / DAY),
  );
  const out: number[] = [];
  for (let o = newest; o <= oldest; o++) out.push(o);
  return out;
}

// ---------------------------------------------------------------- provider

const STATE_MAP: Record<string, ConnectionState> = {
  connecting: 'connecting',
  connected: 'connecting', // GATT up, services not yet discovered
  ready: 'connected',
  disconnected: 'disconnected',
  bluetoothOff: 'disconnected',
};

export class QcWirelessProvider implements WearableProvider {
  readonly id = QC_PROVIDER_ID;
  readonly displayName = 'Smartwatch (QC Wireless)';
  private names = new Map<string, string>();

  async isAvailable() {
    return Platform.OS === 'android' && NativeQcWireless != null;
  }

  async requestPermissions(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    const P = PermissionsAndroid.PERMISSIONS;
    const wanted =
      Number(Platform.Version) >= 31
        ? [P.BLUETOOTH_SCAN, P.BLUETOOTH_CONNECT]
        : [P.ACCESS_FINE_LOCATION];
    const result = await PermissionsAndroid.requestMultiple(wanted);
    log('permissions', result);
    return wanted.every(p => result[p] === PermissionsAndroid.RESULTS.GRANTED);
  }

  isConnected(): boolean {
    return NativeQcWireless?.isConnected() ?? false;
  }

  /** The watch paired last time (native side reconnects it on launch). */
  savedDevice(): { id: string; name: string } | null {
    const d = NativeQcWireless?.getSavedDevice();
    return d && d.mac ? { id: d.mac, name: d.name || 'Smartwatch' } : null;
  }

  /**
   * Turns on continuous heart rate (every 10 min), SpO2 and stress if any is
   * off. Without these the watch records no history to sync.
   */
  async ensureMonitoring(): Promise<void> {
    const native = requireNative();
    try {
      const current = await native.getMonitoring();
      log('monitoring', current);
      if (current.heartRate && current.spo2 && current.stress) return;
      const after = await native.setMonitoring(true, 10, true, true);
      log('monitoring enabled', after);
    } catch (e) {
      log('monitoring check failed', e);
    }
  }

  /** The watch's own running totals for today. */
  todayTotals() {
    return requireNative().getTodaySummary();
  }

  /** Battery percentage, 0-100. */
  battery(): Promise<number> {
    return requireNative().getBattery();
  }

  /**
   * One on-demand heart-rate reading (30-60 s on the wrist). The automatic
   * history records at most one reading every 10 minutes, too sparse for a run.
   * null when the watch gave no reading.
   */
  async measureHeartRate(): Promise<number | null> {
    const m = await requireNative().measure('heartRate');
    log('measure heartRate', m);
    return m.errorCode === 0 && m.value >= 25 && m.value <= 250
      ? m.value
      : null;
  }

  isBluetoothOn(): boolean {
    return NativeQcWireless?.isBluetoothEnabled() ?? false;
  }

  scan({ onDevice, onStop, timeoutMs = 15_000 }: ScanHandlers): () => void {
    const native = requireNative();
    let count = 0;
    const found = native.onScanResult(d => {
      count++;
      log(`scan: ${d.name || '<no name>'} ${d.mac} rssi=${d.rssi}`);
      this.names.set(d.mac, d.name);
      onDevice({ id: d.mac, name: d.name, signal: d.rssi });
    });
    const stopped = native.onScanStopped(e => {
      log(`scan stopped: ${e.reason}, ${count} devices`);
      cleanup();
      onStop?.(e.reason);
    });
    const cleanup = () => {
      found.remove();
      stopped.remove();
    };
    log(
      `scan start (${timeoutMs} ms), bluetooth=${native.isBluetoothEnabled()}`,
    );
    native.startScan(timeoutMs);
    return () => {
      cleanup();
      native.stopScan();
    };
  }

  async connect(deviceId?: string): Promise<WearableDevice> {
    const native = requireNative();
    if (!deviceId) throw new Error('Pick a device from the scan first.');
    log(`connect ${deviceId}`);
    try {
      await native.connect(deviceId, 20_000);
      log('connected, syncing time');
      // SetTimeReq must be the first command; it also reports capabilities.
      log('capabilities', await native.syncTime());
      await this.ensureMonitoring();
    } catch (e) {
      log('connect failed', e);
      throw e;
    }
    const batteryLevel = await native.getBattery().catch(e => {
      log('battery failed', e);
      return undefined;
    });
    log(`battery ${batteryLevel ?? '?'}%`);
    return {
      id: deviceId,
      name: this.names.get(deviceId) ?? 'Smartwatch',
      providerId: this.id,
      batteryLevel,
    };
  }

  async disconnect() {
    await requireNative().disconnect();
  }

  async getSamples(
    type: MetricType,
    from: Date,
    to: Date,
  ): Promise<HealthSample[]> {
    const native = requireNative();
    const maxDays = HISTORY_DAYS[type];
    if (!maxDays) return []; // hrv, restingHeartRate, skinTemperature: not from this SDK yet

    if (type === 'spo2') {
      const raw = await native.getSpO2();
      log('raw spo2', raw);
      const mapped = within(mapSpO2(raw), from, to);
      log(`spo2: ${mapped.length} samples in range`);
      return mapped;
    }

    const out: HealthSample[] = [];
    let timeoutsInARow = 0;
    // BLE commands are serial on the watch; do not parallelise.
    for (const offset of dayOffsets(from, to, maxDays)) {
      // Each timeout costs 15-30 s. Two days in a row means the older days are
      // empty too, or the watch has stopped answering: don't wait for each one.
      if (timeoutsInARow >= 2) {
        log(
          `${type}: 2 days timed out in a row; skipping day -${offset} and older`,
        );
        break;
      }
      const dayStart = startOfLocalDay(offset);
      try {
        let mapped: HealthSample[] = [];
        if (type === 'heartRate') {
          const raw = await native.getHeartRate(offset);
          log(`raw heartRate day -${offset}`, {
            utcTime: raw.utcTime,
            utcAsDate: new Date(raw.utcTime * 1000).toString(),
            dayStart: dayStart.toString(),
            nonZero: raw.values.filter(v => v > 0).length,
            lastNonZeroIndex: raw.values.reduce(
              (acc, v, i) => (v > 0 ? i : acc),
              -1,
            ),
            values: raw.values.join(','),
          });
          mapped = mapHeartRate(raw, dayStart);
        }
        if (type === 'steps') {
          const raw = await native.getStepDetails(offset);
          log(`raw steps day -${offset}`, raw);
          mapped = mapSteps(raw, dayStart);
        }
        if (type === 'sleep') {
          const raw = await native.getSleep(offset);
          log(`raw sleep day -${offset}`, {
            ...raw,
            sleepTime: new Date(raw.sleepTime * 1000).toString(),
            wakeTime: new Date(raw.wakeTime * 1000).toString(),
          });
          mapped = mapSleep(raw);
        }
        if (type === 'stress') {
          mapped = mapStress(await native.getStress(offset), dayStart);
        }
        log(`${type} day -${offset}: ${mapped.length} samples`);
        out.push(...mapped);
        timeoutsInARow = 0;
      } catch (e) {
        // A day with no data often times out; keep the other days.
        log(`${type} day -${offset} failed`, e);
        if ((e as { code?: string }).code !== 'E_TIMEOUT') throw e;
        timeoutsInARow++;
      }
    }
    return within(out, from, to);
  }

  /**
   * Pushes from the watch when one of its readings changes
   * (1 heart rate, 3 SpO2, 4 steps, 5 temperature, 7 new workout).
   */
  onLiveData(listener: (dataType: number) => void): () => void {
    if (!NativeQcWireless) return () => {};
    const native = NativeQcWireless;
    native.setLiveUpdates(true);
    const sub = native.onLiveData(e => {
      log(`live push: dataType=${e.dataType}`);
      listener(e.dataType);
    });
    return () => {
      sub.remove();
      native.setLiveUpdates(false);
    };
  }

  onConnectionChange(listener: (state: ConnectionState) => void): () => void {
    if (!NativeQcWireless) return () => {};
    const sub = NativeQcWireless.onConnectionChange(e => {
      log(`connection ${e.state} ${e.mac}`);
      const state = STATE_MAP[e.state];
      if (state) listener(state);
    });
    return () => sub.remove();
  }
}

function within(samples: HealthSample[], from: Date, to: Date) {
  const a = from.getTime();
  const b = to.getTime();
  return samples.filter(s => {
    const t = Date.parse(s.start);
    return t >= a && t <= b;
  });
}

// Every async SDK call (getHeartRate, getSleep, ...) is logged with its raw
// result in dev; see src/devices/native/logCalls.ts.
const loggedNative = NativeQcWireless
  ? withCallLogging(NativeQcWireless, 'QcWireless')
  : null;

function requireNative() {
  if (!loggedNative) {
    throw new Error('QC Wireless is only available in the Android app.');
  }
  return loggedNative;
}
