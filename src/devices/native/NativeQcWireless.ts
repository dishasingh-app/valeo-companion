// TurboModule spec for the QC Wireless wearable SDK (Android only).
// Codegen turns this file into NativeQcWirelessSpec (Kotlin), which
// android/app/src/main/java/com/valeo/companion/qc/QcWirelessModule.kt extends.
//
// Values are passed through close to raw; unit conversion lives in
// src/devices/providers/QcWirelessProvider.ts so it can be unit tested in JS.

import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

type Int32 = CodegenTypes.Int32;
type Double = CodegenTypes.Double;

export type QcScanResult = {
  mac: string;
  name: string;
  rssi: Int32;
};

export type QcConnectionEvent = {
  // 'connecting' | 'connected' | 'ready' | 'disconnected' | 'bluetoothOff'
  state: string;
  mac: string;
};

export type QcScanStopped = { reason: string };

// Feature flags the watch reports after SetTimeReq.
export type QcCapabilities = {
  temperature: boolean;
  bloodOxygen: boolean;
  bloodPressure: boolean;
  manualHeartRate: boolean;
  oneKeyCheck: boolean;
  weather: boolean;
  newSleepProtocol: boolean;
  maxWatchFace: Int32;
};

export type QcTodaySummary = {
  totalSteps: Int32;
  runningSteps: Int32;
  calorie: Int32;
  walkDistance: Int32;
  sportDuration: Int32;
  sleepDuration: Int32;
};

// One 15-minute slot; timeIndex 0..95.
export type QcStepSlot = {
  year: Int32;
  month: Int32;
  day: Int32;
  timeIndex: Int32;
  walkSteps: Int32;
  runSteps: Int32;
  calorie: Int32;
  distance: Int32;
};

export type QcSleepSegment = {
  start: Double; // unix seconds
  end: Double; // unix seconds
  type: Int32; // raw SDK stage code
};

export type QcSleepDay = {
  found: boolean;
  // Stage codes differ by protocol. Old: 1 deep, 2 light, 3 awake.
  // New: 2 light, 3 deep, 5 awake.
  newProtocol: boolean;
  sleepTime: Double; // unix seconds
  wakeTime: Double; // unix seconds
  segments: QcSleepSegment[];
};

export type QcHeartRateDay = {
  utcTime: Double; // unix seconds of the first slot
  intervalMinutes: Int32; // 5
  values: Int32[]; // bpm, 0 = no reading
};

export type QcSpO2Hour = {
  date: string;
  unixTime: Double;
  min: Int32[]; // 24 hourly values, %
  max: Int32[];
};

export type QcStressDay = {
  intervalMinutes: Int32; // 30
  values: Int32[]; // raw, divide by 10
};

export type QcMeasurement = {
  kind: string;
  value: Int32;
  sbp: Int32;
  dbp: Int32;
  errorCode: Int32;
};

// Last watch that reached ready; empty strings when none.
export type QcSavedDevice = { mac: string; name: string };

// Continuous monitoring switches on the watch. Off = no automatic history.
export type QcMonitoring = {
  heartRate: boolean;
  heartIntervalMinutes: Int32; // 10, 15, 20, 30 or 60
  spo2: boolean;
  stress: boolean;
};

export type QcLiveEvent = { dataType: Int32 };

export interface Spec extends TurboModule {
  isBluetoothEnabled(): boolean;
  isConnected(): boolean;
  getSavedDevice(): QcSavedDevice;

  startScan(timeoutMs: Double): void;
  stopScan(): void;
  connect(mac: string, timeoutMs: Double): Promise<void>;
  disconnect(): Promise<void>;
  unbind(): Promise<void>;

  syncTime(): Promise<QcCapabilities>;
  getBattery(): Promise<Int32>;
  getTodaySummary(): Promise<QcTodaySummary>;
  getMonitoring(): Promise<QcMonitoring>;
  setMonitoring(
    heartRate: boolean,
    heartIntervalMinutes: Int32,
    spo2: boolean,
    stress: boolean,
  ): Promise<QcMonitoring>;
  getStepDetails(dayOffset: Int32): Promise<QcStepSlot[]>;
  getSleep(dayOffset: Int32): Promise<QcSleepDay>;
  getHeartRate(dayOffset: Int32): Promise<QcHeartRateDay>;
  getSpO2(): Promise<QcSpO2Hour[]>;
  getStress(dayOffset: Int32): Promise<QcStressDay>;
  // kind: 'heartRate' | 'bloodPressure' | 'spo2' | 'stress'
  measure(kind: string): Promise<QcMeasurement>;
  setLiveUpdates(enabled: boolean): void;

  readonly onScanResult: CodegenTypes.EventEmitter<QcScanResult>;
  readonly onScanStopped: CodegenTypes.EventEmitter<QcScanStopped>;
  readonly onConnectionChange: CodegenTypes.EventEmitter<QcConnectionEvent>;
  readonly onLiveData: CodegenTypes.EventEmitter<QcLiveEvent>;
}

// null on iOS and anywhere the native module is not linked.
export default TurboModuleRegistry.get<Spec>('QcWireless');
