// Public camera view of the face-scan module.
//
// Shows the front-camera preview and runs the scan while `active` is true.
// The camera, face tracking and signal processing all run natively; only
// progress, quality and the final result come back to JS. Android only for
// now: elsewhere it renders an empty view and reports E_UNSUPPORTED.

import React, { useEffect } from 'react';
import { Platform, View, type ViewProps } from 'react-native';
import NativeFaceScanView from './specs/FaceScanViewNativeComponent';
import { toScanResult } from './result';
import type {
  QualityIssue,
  ScanError,
  ScanProgress,
  ScanResult,
} from './types';

export interface FaceScanViewProps extends ViewProps {
  active: boolean;
  /** Usable seconds needed for a result. Default 30. */
  durationSec?: number;
  /** Draws the skin regions over the preview (development). */
  debugOverlay?: boolean;
  onProgress?: (p: ScanProgress) => void;
  /** null when the view is good again. */
  onQuality?: (issue: QualityIssue | null) => void;
  onResult?: (r: ScanResult) => void;
  onError?: (e: ScanError) => void;
}

const supported = Platform.OS === 'android';

export function FaceScanView({
  active,
  durationSec = 30,
  debugOverlay = false,
  onProgress,
  onQuality,
  onResult,
  onError,
  ...viewProps
}: FaceScanViewProps) {
  useEffect(() => {
    if (!supported && active) {
      onError?.({
        code: 'E_UNSUPPORTED',
        message: 'Face scan is only available on Android for now.',
      });
    }
  }, [active, onError]);

  if (!supported) return <View {...viewProps} />;

  return (
    <NativeFaceScanView
      {...viewProps}
      active={active}
      durationSec={Math.round(durationSec)}
      debugOverlay={debugOverlay}
      onScanProgress={e => {
        const { pct, elapsedSec, bpm, bpmValid, brpm, brpmValid } =
          e.nativeEvent;
        onProgress?.({
          pct,
          elapsedSec,
          heartRate: bpm > 0 && bpmValid ? bpm : undefined,
          respiratoryRate: brpm > 0 && brpmValid ? brpm : undefined,
          estimates: {
            heartRate: bpm > 0 ? bpm : undefined,
            respiratoryRate: brpm > 0 ? brpm : undefined,
          },
        });
      }}
      onScanQuality={e => {
        const issue = e.nativeEvent.issue;
        onQuality?.(issue === 'ok' ? null : (issue as QualityIssue));
      }}
      onScanResult={e => {
        const { algorithm, ...raw } = e.nativeEvent;
        onResult?.(toScanResult(raw, algorithm));
      }}
      onScanError={e => onError?.(e.nativeEvent)}
    />
  );
}
