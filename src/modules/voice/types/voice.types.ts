import type { ValeoCardItem } from '../../../components/ValeoItemCard';

// ---------------------------------------------------------------------------
// Wire protocol with valeo-voice-server.
// Mirror of valeo-voice-server/src/types/voice.types.ts — keep in step.
//
// One WebSocket per conversation (ws://<host>:<port>/voice):
//   TEXT frames   = JSON control events below
//   BINARY frames = raw PCM16 LE mono audio, no header
//                   app -> server 16 kHz (mic), server -> app 24 kHz (voice)
// ---------------------------------------------------------------------------

export const PROTOCOL_VERSION = 1;
export const MIC_SAMPLE_RATE = 16_000;
export const SPEAKER_SAMPLE_RATE = 24_000;
export const MIC_CHUNK_MS = 100;

export type ClientEvent =
  | {
      type: 'session.start';
      protocol: number;
      token?: string;
      resumeId?: string;
      /**
       * The user's Valeo Business session token. The voice server reads the
       * user's data with it (snapshot plus tools); without it, the mock twin.
       */
      valeoToken?: string;
    }
  | { type: 'audio.stop' }
  | { type: 'assistant.interrupt' }
  | { type: 'text.message'; text: string }
  | { type: 'session.end' }
  | { type: 'ping'; t: number };

export type SessionErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'config'
  | 'gemini_connect'
  | 'gemini_closed'
  | 'internal';

export type ServerEvent =
  | {
      type: 'session.ready';
      sessionId: string;
      resumeId: string;
      resumed: boolean;
      model: string;
      /** Where BioTwin's data comes from: the user's Valeo data, or the mock twin. */
      data?: 'valeo' | 'mock';
    }
  | { type: 'user.speech'; active: boolean }
  | { type: 'user.transcript'; delta: string }
  | { type: 'assistant.transcript'; delta: string }
  | { type: 'assistant.speaking'; speaking: boolean }
  | { type: 'assistant.interrupted'; source: 'user_speech' | 'client' }
  | { type: 'assistant.turn_complete' }
  /** Show this Valeo coach session or blood test with the current answer. */
  | { type: 'valeo.card'; item: ValeoCardItem }
  | {
      type: 'session.error';
      code: SessionErrorCode;
      message: string;
      retryable: boolean;
    }
  | { type: 'session.ended'; reason: string }
  | { type: 'pong'; t: number };

// ---------------------------------------------------------------------------
// App-side session model
// ---------------------------------------------------------------------------

export type VoiceState =
  | 'idle' // not started / ended
  | 'connecting' // opening socket + Gemini session
  | 'listening' // mic live, waiting for / hearing the user
  | 'processing' // user finished; waiting for the answer
  | 'speaking' // assistant audio is playing
  | 'interrupted' // answer was cut off (brief, then listening)
  | 'disconnected' // connection dropped; reconnecting
  | 'error'; // needs user action (retry)

export type TranscriptEntry = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  /** Turn finished (assistant turn_complete / user turn answered). */
  final: boolean;
  interrupted?: boolean;
  /** Valeo cards suggested in this answer. */
  cards?: ValeoCardItem[];
};

export type VoiceError = {
  message: string;
  retryable: boolean;
};

export type VoiceSnapshot = {
  state: VoiceState;
  muted: boolean;
  transcript: TranscriptEntry[];
  error: VoiceError | null;
  /** Reconnect attempt in progress (1-based), 0 otherwise. */
  reconnectAttempt: number;
};
