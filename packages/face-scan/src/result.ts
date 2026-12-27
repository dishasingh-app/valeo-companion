import type { NativeScanResult } from './specs/NativeFaceScan';
import type { ScanResult } from './types';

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
    estimates: {
      heartRate:
        n.heartRateBpm > 0
          ? { value: n.heartRateBpm, confidence: n.heartRateConfidence }
          : undefined,
      respiratoryRate:
        n.respiratoryRateBrpm > 0
          ? {
              value: n.respiratoryRateBrpm,
              confidence: n.respiratoryRateConfidence,
            }
          : undefined,
    },
    durationSec: n.durationSec,
    algorithm,
  };
}
