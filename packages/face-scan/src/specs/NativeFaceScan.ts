// TurboModule spec for the face-scan native module.
// Codegen turns this file into NativeFaceScanSpec (Kotlin/Java), which
// android/src/main/java/com/valeo/facescan/FaceScanModule.kt extends.
//
// Values cross the bridge close to raw; src/index.ts turns them into the
// public ScanResult so that mapping can be unit tested in JS.

import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

type Double = CodegenTypes.Double;
type Int32 = CodegenTypes.Int32;

export type NativeCoreInfo = {
  coreVersion: string;
  algorithm: string;
};

// Flat result from the C++ core. A vital with valid = false was not measured.
export type NativeScanResult = {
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
};

export interface Spec extends TurboModule {
  getInfo(): NativeCoreInfo;
  // Runs the C++ core on a recorded colour trace: one entry per frame,
  // t in seconds, r/g/b = mean skin colour (0-255). Used for replaying saved
  // validation sessions and for testing the core without the camera.
  analyzeTrace(
    t: ReadonlyArray<Double>,
    r: ReadonlyArray<Double>,
    g: ReadonlyArray<Double>,
    b: ReadonlyArray<Double>,
  ): Promise<NativeScanResult>;
}

// null on iOS (until Phase 3) and anywhere the native module is not linked.
export default TurboModuleRegistry.get<Spec>('FaceScan');
