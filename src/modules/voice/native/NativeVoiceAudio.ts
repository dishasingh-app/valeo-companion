// TurboModule spec for realtime voice audio (mic capture + streamed playback).
// Codegen turns this into NativeVoiceAudioSpec, implemented by
//   Android: android/app/src/main/java/com/valeo/companion/voice/VoiceAudioModule.kt
//   iOS:     ios/ValeoCompanion/VoiceAudio/ (see docs there)
//
// Audio crosses the bridge as base64 PCM16 little-endian mono. At 16 kHz with
// 100 ms chunks that is ~4.3 KB per event, 10 events/s: cheap enough.
//
// Echo cancellation: capture uses the platform voice-communication path
// (Android VOICE_COMMUNICATION source, iOS voice-processing I/O) so the
// assistant's own voice from the loudspeaker does not trigger barge-in.

import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

type Int32 = CodegenTypes.Int32;
type Double = CodegenTypes.Double;

export type VoiceCaptureChunk = {
  data: string; // base64 PCM16 LE mono at the capture sample rate
  level: Double; // 0..1, RMS loudness of this chunk (for the orb)
};

export type VoicePlaybackState = {
  // true when the first queued audio starts, false when everything queued has
  // actually been heard (not just written), or after flushPlayback().
  playing: boolean;
};

export type VoicePlaybackLevel = { level: Double }; // 0..1

export type VoiceAudioError = {
  // 'capture' | 'playback' | 'permission'
  source: string;
  message: string;
};

export interface Spec extends TurboModule {
  /** Configures the audio session for two-way voice (speaker + AEC). Idempotent. */
  prepare(): Promise<void>;
  /** Restores the audio session. Stops capture and playback. */
  release(): void;

  startCapture(sampleRate: Int32, chunkMs: Int32): Promise<void>;
  stopCapture(): void;

  startPlayback(sampleRate: Int32): void;
  /** Appends audio to the play queue. Queue is bounded; oldest audio drops first. */
  enqueuePlayback(base64Pcm: string): void;
  /** Interruption: drops everything queued and silences output immediately. */
  flushPlayback(): void;
  stopPlayback(): void;

  readonly onCaptureChunk: CodegenTypes.EventEmitter<VoiceCaptureChunk>;
  readonly onPlaybackState: CodegenTypes.EventEmitter<VoicePlaybackState>;
  readonly onPlaybackLevel: CodegenTypes.EventEmitter<VoicePlaybackLevel>;
  readonly onAudioError: CodegenTypes.EventEmitter<VoiceAudioError>;
}

// null where the native module is not linked (e.g. tests).
export default TurboModuleRegistry.get<Spec>('VoiceAudio');
