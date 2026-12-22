import { toScanResult } from '../src/result';
import type { NativeScanResult } from '../src/specs/NativeFaceScan';

const base: NativeScanResult = {
  frames: 901,
  durationSec: 30,
  frameRate: 30,
  heartRateValid: false,
  heartRateBpm: 0,
  heartRateConfidence: 0,
  respiratoryRateValid: false,
  respiratoryRateBrpm: 0,
  respiratoryRateConfidence: 0,
  snr: 0,
  usableSeconds: 0,
};

describe('toScanResult', () => {
  it('leaves vitals out and flags lowSignal when the core found none', () => {
    const r = toScanResult(base, 'none');
    expect(r.heartRate).toBeUndefined();
    expect(r.respiratoryRate).toBeUndefined();
    expect(r.quality.issues).toEqual(['lowSignal']);
    expect(r.estimates).toEqual({
      heartRate: undefined,
      respiratoryRate: undefined,
    });
    expect(r.quality.frames).toBe(901);
    expect(r.durationSec).toBe(30);
    expect(r.algorithm).toBe('none');
  });

  it('maps valid vitals with their confidence', () => {
    const r = toScanResult(
      {
        ...base,
        heartRateValid: true,
        heartRateBpm: 72,
        heartRateConfidence: 0.9,
        respiratoryRateValid: true,
        respiratoryRateBrpm: 14,
        respiratoryRateConfidence: 0.6,
        snr: 6.5,
        usableSeconds: 28,
      },
      'pos-v1',
    );
    expect(r.heartRate).toEqual({ value: 72, confidence: 0.9 });
    expect(r.respiratoryRate).toEqual({ value: 14, confidence: 0.6 });
    expect(r.quality.issues).toEqual([]);
    expect(r.quality.snr).toBe(6.5);
  });

  it('keeps a below-threshold peak as an estimate only', () => {
    const r = toScanResult(
      {
        ...base,
        heartRateBpm: 92,
        heartRateConfidence: 0.2,
        respiratoryRateBrpm: 8.5,
        respiratoryRateConfidence: 0.1,
        snr: -1.5,
      },
      'pos-v1',
    );
    expect(r.heartRate).toBeUndefined();
    expect(r.respiratoryRate).toBeUndefined();
    expect(r.estimates.heartRate).toEqual({ value: 92, confidence: 0.2 });
    expect(r.estimates.respiratoryRate).toEqual({
      value: 8.5,
      confidence: 0.1,
    });
    expect(r.quality.issues).toEqual(['lowSignal']);
  });

  it('reports no issues for an empty trace', () => {
    const r = toScanResult({ ...base, frames: 0, durationSec: 0 }, 'none');
    expect(r.quality.issues).toEqual([]);
  });
});
