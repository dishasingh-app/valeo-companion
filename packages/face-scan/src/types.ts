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
  /**
   * Best guesses, also when a vital did not pass the quality check (then the
   * field above is missing). Show these only with a clear "low confidence"
   * label: a weak signal can put the peak on noise. Missing when the core
   * found no peak at all.
   */
  estimates: {
    heartRate?: Vital;
    respiratoryRate?: Vital;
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
  /** Interim heart rate, once it passes the quality check. */
  heartRate?: number;
  /** Interim breathing rate, once it passes the quality check. */
  respiratoryRate?: number;
  /**
   * Interim best guesses, also below the quality check. They jump around
   * early in a scan: show them only with a "low confidence" label.
   */
  estimates: {
    heartRate?: number;
    respiratoryRate?: number;
  };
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
