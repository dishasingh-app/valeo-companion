// Public types of the face-scan module. Host apps only see these, never the
// native shapes in specs/.

export type ScanMetric = 'heartRate' | 'respiratoryRate';

export type QualityIssue = 'noFace' | 'tooDark' | 'moving' | 'lowSignal';

/** One measured value. confidence is 0..1. */
export interface Vital {
  value: number;
  confidence: number;
}

export interface ScanResult {
  /** bpm. Missing when the signal was too weak to trust. */
  heartRate?: Vital;
  /** breaths per minute. Missing when the signal was too weak to trust. */
  respiratoryRate?: Vital;
  quality: {
    snr: number;
    usableSeconds: number;
    frameRate: number;
    frames: number;
    issues: QualityIssue[];
  };
  durationSec: number;
  algorithm: string;
}

/** One camera frame reduced to the mean colour of the skin regions. */
export interface TraceSample {
  t: number; // seconds
  r: number; // 0-255
  g: number;
  b: number;
}

export interface ScanProgress {
  /** 0..1 of the usable seconds needed. */
  pct: number;
  /** Usable seconds so far (frames with a face, still, in good light). */
  elapsedSec: number;
  /** Interim heart rate, once the core has one. */
  heartRate?: number;
}

export interface ScanError {
  // E_PERMISSION | E_NO_ACTIVITY | E_CAMERA | E_MODEL | E_UNSUPPORTED
  code: string;
  message: string;
}

export interface CoreInfo {
  coreVersion: string;
  algorithm: string;
}
