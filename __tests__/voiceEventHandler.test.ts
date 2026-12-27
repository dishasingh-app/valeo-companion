import { VoiceEventHandler } from '../src/modules/voice/services/VoiceEventHandler';
import {
  base64ToBytes,
  bytesToBase64,
} from '../src/modules/voice/utils/audioHelpers';

function clock(start = 1_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe('audioHelpers base64', () => {
  it('round-trips every length and matches Buffer', () => {
    for (let n = 0; n < 70; n++) {
      const bytes = Uint8Array.from(
        { length: n },
        (_, i) => (i * 37 + n) % 256,
      );
      const b64 = bytesToBase64(bytes);
      expect(b64).toBe(Buffer.from(bytes).toString('base64'));
      expect(Array.from(base64ToBytes(b64))).toEqual(Array.from(bytes));
    }
  });

  it('handles a 100 ms mic chunk (3200 bytes)', () => {
    const bytes = Uint8Array.from({ length: 3200 }, (_, i) => i % 256);
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(
      Array.from(bytes),
    );
  });
});

describe('VoiceEventHandler', () => {
  it('assembles user and assistant turns from deltas', () => {
    const c = clock();
    const h = new VoiceEventHandler(c.now);
    h.onServerEvent({ type: 'user.transcript', delta: 'How did I ' });
    h.onServerEvent({ type: 'user.transcript', delta: 'sleep last night?' });
    expect(h.transcript).toHaveLength(1);
    expect(h.transcript[0]).toMatchObject({ role: 'user', final: false });

    h.onServerEvent({ type: 'assistant.speaking', speaking: true });
    h.onServerEvent({ type: 'assistant.transcript', delta: 'You slept ' });
    h.onServerEvent({ type: 'assistant.transcript', delta: '7h 42m, Omar.' });
    h.onServerEvent({ type: 'assistant.turn_complete' });

    expect(h.transcript.map(t => [t.role, t.text, t.final])).toEqual([
      ['user', 'How did I sleep last night?', true],
      ['assistant', 'You slept 7h 42m, Omar.', true],
    ]);

    // Second question starts a new user entry in the same session.
    h.onServerEvent({ type: 'user.transcript', delta: 'And my steps?' });
    expect(h.transcript).toHaveLength(3);
  });

  it('derives listening -> processing -> speaking -> listening', () => {
    const c = clock();
    const h = new VoiceEventHandler(c.now);
    expect(h.conversationState()).toBe('listening');

    h.onMicLevel(0.8);
    h.onServerEvent({ type: 'user.transcript', delta: 'Hi' });
    expect(h.conversationState()).toBe('listening'); // still talking
    c.advance(800); // silence after speech
    expect(h.conversationState()).toBe('processing');

    expect(h.acceptAudio()).toBe(true);
    expect(h.conversationState()).toBe('processing'); // generating, not audible yet
    h.onPlaybackState(true);
    expect(h.conversationState()).toBe('speaking');

    h.onServerEvent({ type: 'assistant.turn_complete' });
    expect(h.conversationState()).toBe('speaking'); // buffered audio still playing
    h.onPlaybackState(false);
    expect(h.conversationState()).toBe('listening');
  });

  it('prefers Gemini VAD events over mic level when present', () => {
    const c = clock();
    const h = new VoiceEventHandler(c.now);
    h.onServerEvent({ type: 'user.speech', active: true });
    c.advance(5_000);
    expect(h.conversationState()).toBe('listening');
    h.onServerEvent({ type: 'user.speech', active: false });
    expect(h.conversationState()).toBe('processing');
  });

  it('barge-in from Gemini flushes playback and marks the answer interrupted', () => {
    const c = clock();
    const h = new VoiceEventHandler(c.now);
    h.acceptAudio();
    h.onServerEvent({
      type: 'assistant.transcript',
      delta: 'Your deep sleep was',
    });
    h.onPlaybackState(true);

    const fx = h.onServerEvent({
      type: 'assistant.interrupted',
      source: 'user_speech',
    });
    expect(fx).toEqual(['flush_playback']);
    h.onPlaybackState(false);
    expect(h.transcript[0]).toMatchObject({ interrupted: true, final: true });
    expect(h.conversationState()).toBe('interrupted');
    c.advance(800);
    expect(h.conversationState()).toBe('listening');
  });

  it('tap-to-interrupt drops stale audio until the server acks', () => {
    const c = clock();
    const h = new VoiceEventHandler(c.now);
    expect(h.interruptLocally()).toBe(false); // nothing to interrupt

    h.acceptAudio();
    h.onPlaybackState(true);
    expect(h.interruptLocally()).toBe(true);

    // In-flight frames of the old answer arrive before the ack: dropped.
    expect(h.acceptAudio()).toBe(false);
    h.onServerEvent({ type: 'assistant.transcript', delta: 'stale words' });
    expect(h.transcript.some(t => t.text.includes('stale'))).toBe(false);

    h.onServerEvent({ type: 'assistant.interrupted', source: 'client' });
    // Next answer plays normally.
    expect(h.acceptAudio()).toBe(true);
  });

  it('resetTurn after a reconnect keeps the transcript but clears the in-flight answer', () => {
    const h = new VoiceEventHandler(clock().now);
    h.onServerEvent({ type: 'user.transcript', delta: 'Hello' });
    h.acceptAudio();
    h.onPlaybackState(true);
    h.resetTurn();
    expect(h.transcript).toHaveLength(1);
    expect(h.conversationState()).toBe('listening');
  });

  const coach = {
    id: 'coach',
    type: 'coach_consultation',
    icon: 'person',
    tone: 'green',
    kicker: 'Coach consultation',
    title: 'Talk to a Valeo Health Coach',
    detail: '',
    priceLabel: 'Free with any blood test',
    cta: 'Book on Valeo',
    url: 'https://feelvaleo.com/en-ae/valeo-health-coach',
  };

  it('puts a card with its answer, whether it comes before or during the words', () => {
    const h = new VoiceEventHandler(clock().now);
    h.onServerEvent({ type: 'valeo.card', item: coach });
    expect(h.transcript).toHaveLength(0); // waits for the answer
    h.onServerEvent({ type: 'assistant.transcript', delta: 'A coach could ' });
    h.onServerEvent({
      type: 'valeo.card',
      item: { ...coach, id: 'full_body' },
    });
    h.onServerEvent({ type: 'assistant.transcript', delta: 'help.' });
    h.onServerEvent({ type: 'assistant.turn_complete' });
    expect(h.transcript).toHaveLength(1);
    expect(h.transcript[0].text).toBe('A coach could help.');
    expect(h.transcript[0].cards?.map(c => c.id)).toEqual([
      'coach',
      'full_body',
    ]);
  });

  it('still shows a card when no words follow it', () => {
    const h = new VoiceEventHandler(clock().now);
    h.onServerEvent({ type: 'valeo.card', item: coach });
    h.onServerEvent({ type: 'assistant.turn_complete' });
    expect(h.transcript).toMatchObject([{ text: '', cards: [coach] }]);
  });

  it('drops a card from an answer the user stopped', () => {
    const h = new VoiceEventHandler(clock().now);
    h.acceptAudio();
    h.interruptLocally();
    h.onServerEvent({ type: 'valeo.card', item: coach });
    h.onServerEvent({ type: 'assistant.interrupted', source: 'client' });
    expect(h.transcript).toHaveLength(0);
  });

  it('shows a tapped question as the user turn and waits for the answer', () => {
    const c = clock();
    const h = new VoiceEventHandler(c.now);
    c.advance(5_000);
    h.onUserText('Plan my week');
    expect(h.transcript).toMatchObject([
      { role: 'user', text: 'Plan my week', final: true },
    ]);
    expect(h.conversationState()).toBe('processing');
    h.onServerEvent({ type: 'assistant.transcript', delta: 'Sure.' });
    h.onServerEvent({ type: 'assistant.turn_complete' });
    expect(h.transcript.map(t => t.text)).toEqual(['Plan my week', 'Sure.']);
    expect(h.conversationState()).toBe('listening');
  });
});
