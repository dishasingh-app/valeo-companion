import { AppState, type NativeEventSubscription } from 'react-native';
import { AudioManager } from './AudioManager';
import { GeminiSocketClient } from './GeminiSocketClient';
import { VoiceEventHandler } from './VoiceEventHandler';
import { currentToken } from '../../../api/client';
import {
  PROTOCOL_VERSION,
  type ServerEvent,
  type VoiceSnapshot,
  type VoiceState,
} from '../types/voice.types';

export type VoiceSessionOptions = {
  url: string;
  token?: string;
  log?: (msg: string) => void;
};

type Phase = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'error';
export type LevelSource = 'mic' | 'speaker';

// ~12 s total: rides out Wi-Fi blips and a quick server restart.
const RECONNECT_DELAYS_MS = [400, 1_000, 2_000, 3_500, 5_000];

/**
 * Runs one voice conversation: permission -> audio session -> socket ->
 * Gemini session -> streaming both ways, plus mute, interrupt, reconnect and
 * cleanup. UI reads it through useVoiceSession (useSyncExternalStore).
 */
export class VoiceSessionManager {
  private phase: Phase = 'idle';
  private muted = false;
  private error: VoiceSnapshot['error'] = null;
  private attempt = 0;
  private resumeId: string | null = null;
  private socket: GeminiSocketClient | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private tickTimer: ReturnType<typeof setTimeout> | null = null;
  private appStateSub: NativeEventSubscription | null = null;
  private pausedForBackground = false;
  /** A question tapped before the session was live; sent once it is. */
  private pendingText: string | null = null;

  private readonly handler = new VoiceEventHandler();
  private readonly audio: AudioManager;
  private snapshot: VoiceSnapshot = {
    state: 'idle',
    muted: false,
    transcript: [],
    error: null,
    reconnectAttempt: 0,
  };
  private listeners = new Set<() => void>();
  private levelListeners = new Set<
    (level: number, source: LevelSource) => void
  >();

  constructor(private readonly opts: VoiceSessionOptions) {
    this.audio = new AudioManager({
      onMicChunk: (pcm, level) => {
        if (this.phase !== 'live' || this.muted) return;
        this.socket?.sendAudio(pcm);
        this.handler.onMicLevel(level);
        if (this.snapshot.state !== 'speaking') this.emitLevel(level, 'mic');
        this.publish();
      },
      onPlaybackState: playing => {
        this.handler.onPlaybackState(playing);
        this.publish();
      },
      onPlaybackLevel: level => this.emitLevel(level, 'speaker'),
      onError: (message, source) => {
        this.log(`audio ${source}: ${message}`);
        if (source === 'permission' || source === 'capture')
          this.fail(`Microphone problem: ${message}`, true);
      },
    });
  }

  // ------------------------------------------------------------- public API

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.snapshot;

  /** Orb audio levels (0..1). Not React state: ~16 updates/s. */
  onLevel(fn: (level: number, source: LevelSource) => void) {
    this.levelListeners.add(fn);
    return () => {
      this.levelListeners.delete(fn);
    };
  }

  async start() {
    if (this.phase !== 'idle' && this.phase !== 'error') return;
    this.error = null;
    this.attempt = 0;
    this.phase = 'connecting';
    if (this.snapshot.state === 'idle') this.handler.reset(); // fresh conversation; keep transcript on retry
    this.publish();

    if (!AudioManager.isAvailable())
      return this.fail(
        'Voice audio is not available in this build. Rebuild the native app.',
        false,
      );
    try {
      if (!(await this.audio.requestMicPermission())) {
        return this.fail(
          'BioTwin needs microphone access. Enable it in Settings and try again.',
          true,
        );
      }
      await this.audio.open();
    } catch (e) {
      return this.fail(`Could not start audio: ${(e as Error).message}`, true);
    }
    if (this.phase !== 'connecting') return; // ended while we waited
    this.appStateSub ??= AppState.addEventListener('change', s =>
      this.onAppState(s),
    );
    this.openSocket();
  }

  /** Retry after an error; continues the same conversation when the server still has it. */
  retry() {
    if (this.phase === 'error') this.start();
  }

  end() {
    if (this.phase === 'idle') return;
    this.phase = 'idle';
    this.clearReconnect();
    this.socket?.send({ type: 'session.end' });
    this.socket?.close();
    this.socket = null;
    this.audio.stopMic();
    this.audio.close();
    this.appStateSub?.remove();
    this.appStateSub = null;
    this.handler.resetTurn();
    this.resumeId = null;
    this.pendingText = null;
    this.muted = false;
    this.publish();
  }

  setMuted(muted: boolean) {
    if (this.muted === muted) return;
    this.muted = muted;
    if (this.phase === 'live') {
      if (muted) {
        this.audio.stopMic();
        this.socket?.send({ type: 'audio.stop' });
        this.emitLevel(0, 'mic');
      } else {
        this.startMic();
      }
    }
    this.publish();
  }

  /** Tap-to-interrupt while the assistant talks. */
  interrupt() {
    if (this.phase !== 'live') return;
    if (!this.handler.interruptLocally()) return;
    this.audio.flush();
    this.socket?.send({ type: 'assistant.interrupt' });
    this.emitLevel(0, 'speaker');
    this.publish();
  }

  /** Asks a question as text, starting the conversation first if needed. */
  sendText(text: string) {
    const question = text.trim();
    if (!question) return;
    if (this.phase !== 'live') {
      this.pendingText = question;
      this.start(); // does nothing when already connecting
      return;
    }
    this.socket?.send({ type: 'text.message', text: question });
    this.handler.onUserText(question);
    this.publish();
  }

  // ------------------------------------------------------------- connection

  private openSocket() {
    const socket = new GeminiSocketClient(this.opts.url, {
      onOpen: () => {
        this.log(`socket open${this.resumeId ? ' (resuming)' : ''}`);
        socket.send({
          type: 'session.start',
          protocol: PROTOCOL_VERSION,
          token: this.opts.token,
          resumeId: this.resumeId ?? undefined,
          // So BioTwin answers from the user's own Valeo data.
          valeoToken: currentToken() ?? undefined,
        });
      },
      onEvent: e => this.onServerEvent(e),
      onAudio: pcm => {
        if (this.phase === 'live' && this.handler.acceptAudio()) {
          this.audio.play(pcm);
          this.publish();
        }
      },
      onClose: (code, reason, clean) => {
        if (socket !== this.socket) return;
        this.socket = null;
        this.log(`socket closed ${code} ${reason}`);
        if (this.phase === 'idle' || this.phase === 'error') return;
        this.onDropped(
          clean ? 'server closed the session' : reason || `code ${code}`,
        );
      },
    });
    this.socket = socket;
    socket.connect();
  }

  private onServerEvent(e: ServerEvent) {
    switch (e.type) {
      case 'session.ready':
        this.log(
          `ready model=${e.model} resumed=${e.resumed} data=${e.data ?? '?'}`,
        );
        this.resumeId = e.resumeId;
        this.attempt = 0;
        this.phase = 'live';
        if (!this.muted && !this.pausedForBackground) this.startMic();
        if (this.pendingText) {
          const question = this.pendingText;
          this.pendingText = null;
          this.sendText(question);
        }
        this.publish();
        return;
      case 'session.error':
        this.log(`server error ${e.code}: ${e.message}`);
        if (e.code === 'gemini_closed') this.resumeId = null;
        this.fail(friendlyError(e.code, e.message), e.retryable);
        return;
      case 'session.ended':
        return;
      default: {
        const effects = this.handler.onServerEvent(e);
        if (effects.includes('flush_playback')) {
          this.audio.flush();
          this.emitLevel(0, 'speaker');
        }
        this.publish();
      }
    }
  }

  private onDropped(why: string) {
    this.audio.stopMic();
    this.audio.flush();
    this.handler.resetTurn();
    if (this.attempt >= RECONNECT_DELAYS_MS.length) {
      this.fail(
        this.phase === 'connecting'
          ? "Can't reach the BioTwin voice server."
          : 'Lost connection to BioTwin.',
        true,
      );
      return;
    }
    const delay = RECONNECT_DELAYS_MS[this.attempt++];
    this.log(`dropped (${why}); reconnect ${this.attempt} in ${delay} ms`);
    this.phase = this.phase === 'connecting' ? 'connecting' : 'reconnecting';
    this.publish();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.phase === 'connecting' || this.phase === 'reconnecting')
        this.openSocket();
    }, delay);
  }

  private fail(message: string, retryable: boolean) {
    this.error = { message, retryable };
    this.phase = 'error';
    this.clearReconnect();
    this.socket?.close();
    this.socket = null;
    this.audio.stopMic();
    this.audio.flush();
    this.handler.resetTurn();
    this.publish();
  }

  private async startMic() {
    try {
      await this.audio.startMic();
    } catch (e) {
      this.fail(`Microphone unavailable: ${(e as Error).message}`, true);
    }
  }

  private onAppState(s: string) {
    // Android silences background mics anyway; pause cleanly and resume.
    if (s !== 'active' && this.phase === 'live' && this.audio.micOn) {
      this.pausedForBackground = true;
      this.audio.stopMic();
      this.socket?.send({ type: 'audio.stop' });
    } else if (s === 'active' && this.pausedForBackground) {
      this.pausedForBackground = false;
      if (this.phase === 'live' && !this.muted) this.startMic();
    }
  }

  private clearReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  // ------------------------------------------------------------- snapshot

  private stateNow(): VoiceState {
    switch (this.phase) {
      case 'idle':
        return 'idle';
      case 'connecting':
        return 'connecting';
      case 'reconnecting':
        return 'disconnected';
      case 'error':
        return 'error';
      case 'live':
        return this.handler.conversationState();
    }
  }

  /** Rebuilds the snapshot only when something visible changed. */
  private publish() {
    const prev = this.snapshot;
    const state = this.stateNow();
    const transcript = this.handler.transcript;
    const reconnectAttempt =
      this.phase === 'reconnecting' || this.phase === 'connecting'
        ? this.attempt
        : 0;
    const changed =
      prev.state !== state ||
      prev.muted !== this.muted ||
      prev.error !== this.error ||
      prev.reconnectAttempt !== reconnectAttempt ||
      !sameTranscript(prev.transcript, transcript);
    if (changed) {
      this.snapshot = {
        state,
        muted: this.muted,
        error: this.error,
        reconnectAttempt,
        transcript: transcript.map(t => ({ ...t })),
      };
      this.listeners.forEach(l => l());
    }
    // Some transitions (speech hangover -> processing, interrupted -> listening) are time-based.
    if (
      !this.tickTimer &&
      this.phase === 'live' &&
      this.handler.hasTimedTransition()
    ) {
      this.tickTimer = setTimeout(() => {
        this.tickTimer = null;
        this.publish();
      }, 150);
    }
  }

  private emitLevel(level: number, source: LevelSource) {
    this.levelListeners.forEach(l => l(level, source));
  }

  private log(msg: string) {
    this.opts.log?.(msg);
  }
}

function sameTranscript(
  a: VoiceSnapshot['transcript'],
  b: VoiceSnapshot['transcript'],
) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.text !== y.text ||
      x.final !== y.final ||
      x.interrupted !== y.interrupted ||
      x.cards?.length !== y.cards?.length
    )
      return false;
  }
  return true;
}

function friendlyError(code: string, message: string): string {
  switch (code) {
    case 'config':
      return 'The voice server is missing its Gemini key.';
    case 'unauthorized':
      return 'The voice server rejected this app (demo token).';
    case 'gemini_connect':
      return `Couldn't start the conversation. ${message}`;
    case 'gemini_closed':
      return 'The conversation ended unexpectedly.';
    default:
      return message;
  }
}
