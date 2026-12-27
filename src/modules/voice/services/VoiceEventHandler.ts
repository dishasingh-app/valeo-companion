import type {
  ServerEvent,
  TranscriptEntry,
  VoiceState,
} from '../types/voice.types';
import { SPEECH_LEVEL } from '../utils/audioHelpers';

const MAX_ENTRIES = 40;
const INTERRUPTED_SHOW_MS = 700;
const SPEECH_HANGOVER_MS = 700;

export type HandlerEffect = 'flush_playback';

/**
 * Pure conversation logic (no React Native imports, unit tested):
 * folds server events and local audio signals into the transcript and the
 * conversational part of the voice state.
 */
export class VoiceEventHandler {
  transcript: TranscriptEntry[] = [];
  private nextId = 1;
  /** Cards that arrived before the first words of their answer. */
  private pendingCards: NonNullable<TranscriptEntry['cards']> = [];

  /** User has spoken since the last answer started. */
  private userTurnOpen = false;
  /** Model is generating an answer (first output .. turn_complete/interrupted). */
  private assistantTurnOpen = false;
  /** Native player is producing sound right now. */
  private audible = false;
  /** Tapped interrupt; ignore old-answer audio until the server acks. */
  private discardAudio = false;
  private interruptedAt = 0;
  private lastLoudAt = 0;
  /** From Gemini VAD events, if the model sends them; null = unknown. */
  private vadSpeaking: boolean | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  reset() {
    this.transcript = [];
    this.pendingCards = [];
    this.resetTurn();
  }

  /** After a reconnect the old in-flight answer is gone; keep the transcript. */
  resetTurn() {
    this.placePendingCards();
    this.closeOpen('user');
    this.closeOpen('assistant');
    this.userTurnOpen = false;
    this.assistantTurnOpen = false;
    this.audible = false;
    this.discardAudio = false;
    this.vadSpeaking = null;
  }

  // ------------------------------------------------------------- inputs

  onServerEvent(e: ServerEvent): HandlerEffect[] {
    switch (e.type) {
      case 'user.speech':
        this.vadSpeaking = e.active;
        if (e.active) this.userTurnOpen = true;
        return [];
      case 'user.transcript':
        this.closeOpen('assistant'); // a barge-in ends the visible answer
        this.append('user', e.delta);
        this.userTurnOpen = true;
        return [];
      case 'assistant.speaking':
        if (e.speaking) this.startAnswer();
        return [];
      case 'assistant.transcript':
        if (this.discardAudio) return [];
        this.startAnswer();
        this.append('assistant', e.delta);
        return [];
      case 'assistant.interrupted': {
        if (e.source === 'client') this.discardAudio = false; // server now drops the rest
        const last = this.openEntry('assistant');
        if (last) last.interrupted = true;
        this.placePendingCards();
        this.closeOpen('assistant');
        this.assistantTurnOpen = false;
        this.interruptedAt = this.now();
        return ['flush_playback'];
      }
      case 'valeo.card': {
        if (this.discardAudio) return []; // part of the answer the user stopped
        const open = this.openEntry('assistant');
        if (open) this.addCards(open, [e.item]);
        else this.pendingCards.push(e.item);
        return [];
      }
      case 'assistant.turn_complete':
        this.placePendingCards();
        this.closeOpen('assistant');
        this.assistantTurnOpen = false;
        return [];
      default:
        return [];
    }
  }

  /** A question sent as text (a tapped suggestion). The server doesn't echo it. */
  onUserText(text: string) {
    this.closeOpen('assistant');
    this.closeOpen('user');
    this.append('user', text);
    this.closeOpen('user');
    this.vadSpeaking = null;
    this.userTurnOpen = true;
  }

  /** Whether an incoming assistant audio frame should be played. */
  acceptAudio(): boolean {
    if (this.discardAudio) return false;
    this.startAnswer();
    return true;
  }

  /** User tapped to interrupt. Returns false if there was nothing to interrupt. */
  interruptLocally(): boolean {
    if (!this.audible && !this.assistantTurnOpen) return false;
    this.discardAudio = true;
    const last = this.openEntry('assistant');
    if (last) last.interrupted = true;
    this.closeOpen('assistant');
    this.assistantTurnOpen = false;
    this.audible = false;
    this.interruptedAt = this.now();
    return true;
  }

  onMicLevel(level: number) {
    if (level >= SPEECH_LEVEL) this.lastLoudAt = this.now();
  }

  onPlaybackState(playing: boolean) {
    this.audible = playing;
  }

  // ------------------------------------------------------------- outputs

  /** Conversational state while connected (connection states are the manager's). */
  conversationState(): VoiceState {
    const now = this.now();
    if (this.audible) return 'speaking';
    if (now - this.interruptedAt < INTERRUPTED_SHOW_MS) return 'interrupted';
    if (this.assistantTurnOpen) return 'processing'; // generating, not audible yet
    if (this.userTurnOpen && !this.userIsSpeaking(now)) return 'processing';
    return 'listening';
  }

  /** True while a state may change purely with time (caller re-evaluates). */
  hasTimedTransition(): boolean {
    const now = this.now();
    return (
      now - this.interruptedAt < INTERRUPTED_SHOW_MS ||
      (this.userTurnOpen && now - this.lastLoudAt < SPEECH_HANGOVER_MS)
    );
  }

  // ------------------------------------------------------------- helpers

  private userIsSpeaking(now: number) {
    if (this.vadSpeaking !== null) return this.vadSpeaking;
    return now - this.lastLoudAt < SPEECH_HANGOVER_MS;
  }

  private startAnswer() {
    if (this.assistantTurnOpen) return;
    this.assistantTurnOpen = true;
    this.userTurnOpen = false;
    this.vadSpeaking = null;
    this.closeOpen('user');
  }

  private openEntry(
    role: TranscriptEntry['role'],
  ): TranscriptEntry | undefined {
    for (let i = this.transcript.length - 1; i >= 0; i--) {
      const t = this.transcript[i];
      if (t.role === role && !t.final) return t;
    }
    return undefined;
  }

  private closeOpen(role: TranscriptEntry['role']) {
    const open = this.openEntry(role);
    if (!open) return;
    open.final = true;
    open.text = open.text.trim();
    if (!open.text && !open.interrupted && !open.cards)
      this.transcript = this.transcript.filter(t => t !== open);
  }

  private addCards(entry: TranscriptEntry, cards: typeof this.pendingCards) {
    const updated = { ...entry, cards: [...(entry.cards ?? []), ...cards] };
    this.transcript = this.transcript.map(t => (t === entry ? updated : t));
  }

  /** The answer ended without words after its card: show the card anyway. */
  private placePendingCards() {
    if (!this.pendingCards.length) return;
    const cards = this.pendingCards;
    this.pendingCards = [];
    const open = this.openEntry('assistant');
    if (open) return this.addCards(open, cards);
    this.transcript = [
      ...this.transcript,
      {
        id: this.nextId++,
        role: 'assistant' as const,
        text: '',
        final: true,
        cards,
      },
    ].slice(-MAX_ENTRIES);
  }

  private append(role: TranscriptEntry['role'], delta: string) {
    if (!delta) return;
    const open = this.openEntry(role);
    if (open) {
      // Replace the entry object so React sees a change.
      const updated = { ...open, text: open.text + delta };
      this.transcript = this.transcript.map(t => (t === open ? updated : t));
      return;
    }
    const entry: TranscriptEntry = {
      id: this.nextId++,
      role,
      text: delta.trimStart(),
      final: false,
    };
    if (role === 'assistant' && this.pendingCards.length) {
      entry.cards = this.pendingCards;
      this.pendingCards = [];
    }
    this.transcript = [...this.transcript, entry].slice(-MAX_ENTRIES);
  }
}
