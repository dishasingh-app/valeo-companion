// @valeo/face-scan: public entry point.
//
// Everything a host app needs comes from here. The native module and its raw
// shapes stay internal (specs/), so the API can stay stable while the native
// side changes.

import { PermissionsAndroid, Platform } from 'react-native';
import NativeFaceScan from './specs/NativeFaceScan';
import { toScanResult } from './result';
import type { CoreInfo, ScanResult, TraceSample } from './types';

export * from './types';
export { toScanResult } from './result';
export { FaceScanView, type FaceScanViewProps } from './FaceScanView';

function native() {
  if (!NativeFaceScan) {
    throw new Error(
      '@valeo/face-scan: native module not linked (Android only for now).',
    );
  }
  return NativeFaceScan;
}

export const FaceScan = {
  /** False on iOS until Phase 3, and when the native module is not linked. */
  isAvailable(): boolean {
    return NativeFaceScan != null;
  },

  getInfo(): CoreInfo {
    return native().getInfo();
  },

  /**
   * Asks for the camera if needed. The host app calls this before setting
   * FaceScanView active; it should explain why first (consent).
   */
  async requestCameraPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    const camera = PermissionsAndroid.PERMISSIONS.CAMERA;
    if (await PermissionsAndroid.check(camera)) return true;
    const answer = await PermissionsAndroid.request(camera);
    return answer === PermissionsAndroid.RESULTS.GRANTED;
  },

  /** Runs the native core on a recorded trace (replay, tests). */
  async analyzeTrace(samples: TraceSample[]): Promise<ScanResult> {
    const mod = native();
    const raw = await mod.analyzeTrace(
      samples.map(s => s.t),
      samples.map(s => s.r),
      samples.map(s => s.g),
      samples.map(s => s.b),
    );
    return toScanResult(raw, mod.getInfo().algorithm);
  },
};
