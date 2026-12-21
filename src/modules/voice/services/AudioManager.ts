import {
  PermissionsAndroid,
  Platform,
  type EventSubscription,
} from 'react-native';
import NativeVoiceAudio from '../native/NativeVoiceAudio';
import {
  MIC_CHUNK_MS,
  MIC_SAMPLE_RATE,
  SPEAKER_SAMPLE_RATE,
} from '../types/voice.types';
import { base64ToBytes, bytesToBase64 } from '../utils/audioHelpers';

export type AudioCallbacks = {
  /** 100 ms of 16 kHz PCM16 mic audio plus its loudness (0..1). */
  onMicChunk: (pcm: Uint8Array, level: number) => void;
  /** Assistant audio actually audible (true) / fully played or flushed (false). */
  onPlaybackState: (playing: boolean) => void;
  onPlaybackLevel: (level: number) => void;
  onError: (message: string, source: string) => void;
};

/**
 * Thin JS facade over the VoiceAudio TurboModule: permission, mic capture,
 * and a streamed speaker queue. Owns no conversation logic.
 */
export class AudioManager {
  private subs: EventSubscription[] = [];
  private capturing = false;
  private playbackOn = false;

  static isAvailable(): boolean {
    return NativeVoiceAudio != null;
  }

  constructor(private readonly cb: AudioCallbacks) {}

  /** Android asks here; iOS asks inside startCapture (AVAudioSession). */
  async requestMicPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    const p = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
    if (await PermissionsAndroid.check(p)) return true;
    const r = await PermissionsAndroid.request(p, {
      title: 'Talk to your BioTwin',
      message: 'Valeo needs the microphone so you can talk with your BioTwin.',
      buttonPositive: 'Allow',
    });
    return r === PermissionsAndroid.RESULTS.GRANTED;
  }

  async open(): Promise<void> {
    const native = this.native();
    if (!this.subs.length) {
      this.subs = [
        native.onCaptureChunk(e => {
          if (this.capturing)
            this.cb.onMicChunk(base64ToBytes(e.data), e.level);
        }),
        native.onPlaybackState(e => this.cb.onPlaybackState(e.playing)),
        native.onPlaybackLevel(e => this.cb.onPlaybackLevel(e.level)),
        native.onAudioError(e => this.cb.onError(e.message, e.source)),
      ];
    }
    await native.prepare();
    if (!this.playbackOn) {
      native.startPlayback(SPEAKER_SAMPLE_RATE);
      this.playbackOn = true;
    }
  }

  async startMic(): Promise<void> {
    if (this.capturing) return;
    await this.native().startCapture(MIC_SAMPLE_RATE, MIC_CHUNK_MS);
    this.capturing = true;
  }

  stopMic() {
    if (!this.capturing) return;
    this.capturing = false;
    this.native().stopCapture();
  }

  get micOn() {
    return this.capturing;
  }

  /** Queue 24 kHz PCM16 from the assistant. */
  play(pcm: Uint8Array) {
    if (this.playbackOn) this.native().enqueuePlayback(bytesToBase64(pcm));
  }

  /** Barge-in: silence the assistant now and drop anything queued. */
  flush() {
    if (this.playbackOn) this.native().flushPlayback();
  }

  close() {
    this.capturing = false;
    this.playbackOn = false;
    for (const s of this.subs) s.remove();
    this.subs = [];
    NativeVoiceAudio?.release();
  }

  private native() {
    if (!NativeVoiceAudio)
      throw new Error('Voice audio is not available in this build');
    return NativeVoiceAudio;
  }
}
