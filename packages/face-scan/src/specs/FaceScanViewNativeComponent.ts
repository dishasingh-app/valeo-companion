// Fabric component spec for the camera view. Codegen generates the Android
// view-manager interface/delegate and the C++ component descriptor from it.
// Host apps use the FaceScanView wrapper in ../FaceScanView.tsx instead.

import type { CodegenTypes, HostComponent, ViewProps } from 'react-native';
import { codegenNativeComponent } from 'react-native';

type Double = CodegenTypes.Double;
type Int32 = CodegenTypes.Int32;

export type NativeProgressEvent = Readonly<{
  pct: Double; // 0..1 of the usable seconds needed
  elapsedSec: Double; // usable seconds so far
  bpm: Double; // interim heart-rate estimate, 0 while none
  bpmValid: boolean; // bpm passes the quality check
  brpm: Double; // interim breathing estimate, 0 while none
  brpmValid: boolean; // brpm passes the quality check
}>;

export type NativeQualityEvent = Readonly<{
  // 'ok' | 'noFace' | 'tooDark' | 'moving'
  issue: string;
}>;

export type NativeResultEvent = Readonly<{
  frames: Int32;
  durationSec: Double;
  frameRate: Double;
  heartRateValid: boolean;
  heartRateBpm: Double;
  heartRateConfidence: Double;
  respiratoryRateValid: boolean;
  respiratoryRateBrpm: Double;
  respiratoryRateConfidence: Double;
  snr: Double;
  usableSeconds: Double;
  algorithm: string;
}>;

export type NativeErrorEvent = Readonly<{
  // 'E_PERMISSION' | 'E_NO_ACTIVITY' | 'E_CAMERA' | 'E_MODEL'
  code: string;
  message: string;
}>;

export interface NativeProps extends ViewProps {
  /** Camera runs and the scan counts only while true. */
  active?: CodegenTypes.WithDefault<boolean, false>;
  /** Usable seconds needed for a result. */
  durationSec?: CodegenTypes.WithDefault<Int32, 30>;
  /** Draws the skin regions over the preview. */
  debugOverlay?: CodegenTypes.WithDefault<boolean, false>;
  onScanProgress?: CodegenTypes.DirectEventHandler<NativeProgressEvent>;
  onScanQuality?: CodegenTypes.DirectEventHandler<NativeQualityEvent>;
  onScanResult?: CodegenTypes.DirectEventHandler<NativeResultEvent>;
  onScanError?: CodegenTypes.DirectEventHandler<NativeErrorEvent>;
}

export default codegenNativeComponent<NativeProps>(
  'FaceScanView',
) as HostComponent<NativeProps>;
