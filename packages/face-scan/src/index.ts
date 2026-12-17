// @valeo/face-scan: public entry point.
//
// Everything a host app needs comes from here. The native module and its raw
// shapes stay internal (specs/), so the API can stay stable while the native
// side changes.

import NativeFaceScan, { type NativeScanResult } from './specs/NativeFaceScan';
import type { CoreInfo, ScanResult, TraceSample } from './types';

export * from './types';

/** Converts the core's flat result into the public ScanResult. */
export function toScanResult(
  n: NativeScanResult,
  algorithm: string,
): ScanResult {
  const issues: ScanResult['quality']['issues'] = [];
  if (!n.heartRateValid && n.frames > 0) issues.push('lowSignal');
  return {
    heartRate: n.heartRateValid
      ? { value: n.heartRateBpm, confidence: n.heartRateConfidence }
      : undefined,
    respiratoryRate: n.respiratoryRateValid
      ? {
          value: n.respiratoryRateBrpm,
          confidence: n.respiratoryRateConfidence,
        }
      : undefined,
    quality: {
      snr: n.snr,
      usableSeconds: n.usableSeconds,
      frameRate: n.frameRate,
      frames: n.frames,
      issues,
    },
    durationSec: n.durationSec,
    algorithm,
  };
}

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
