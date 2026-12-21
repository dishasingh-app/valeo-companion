import type { ClientEvent, ServerEvent } from '../types/voice.types';
import { toArrayBuffer } from '../utils/audioHelpers';

export type SocketCallbacks = {
  onOpen: () => void;
  onEvent: (e: ServerEvent) => void;
  onAudio: (pcm: Uint8Array) => void;
  /** clean = we closed it (or server closed with 1000). */
  onClose: (code: number, reason: string, clean: boolean) => void;
};

const CONNECT_TIMEOUT_MS = 8_000;
const PING_EVERY_MS = 10_000;
const PONG_TIMEOUT_MS = 8_000;
// Don't let mic audio pile up behind a stalled socket: ~1.5 s of 16 kHz PCM16.
const MAX_SEND_BACKLOG_BYTES = 48_000;

/**
 * One WebSocket to valeo-voice-server. JSON control events in text frames,
 * raw PCM in binary frames. Detects dead connections with an app-level ping
 * (RN WebSocket doesn't surface protocol pings). Reconnect policy lives in
 * VoiceSessionManager.
 */
export class GeminiSocketClient {
  private ws: WebSocket | null = null;
  private closedByUs = false;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastPong = 0;

  constructor(
    private readonly url: string,
    private readonly cb: SocketCallbacks,
  ) {}

  connect() {
    this.closedByUs = false;
    const ws = new WebSocket(this.url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    this.connectTimer = setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN)
        this.fail(ws, 4000, 'connect timeout');
    }, CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
      if (ws !== this.ws) return;
      this.clearConnectTimer();
      this.lastPong = Date.now();
      this.pingTimer = setInterval(() => this.heartbeat(ws), PING_EVERY_MS);
      this.cb.onOpen();
    };
    ws.onmessage = (m: WebSocketMessageEvent) => {
      if (ws !== this.ws) return;
      const data = m.data as unknown;
      if (typeof data === 'string') {
        let e: ServerEvent;
        try {
          e = JSON.parse(data);
        } catch {
          return;
        }
        if (e.type === 'pong') {
          this.lastPong = Date.now();
          return;
        }
        this.cb.onEvent(e);
      } else if (data instanceof ArrayBuffer) {
        this.lastPong = Date.now(); // any traffic proves liveness
        this.cb.onAudio(new Uint8Array(data));
      }
    };
    ws.onerror = () => {
      // onclose follows with the code; nothing else useful here.
    };
    ws.onclose = (e: WebSocketCloseEvent) => {
      if (ws !== this.ws) return;
      this.teardown();
      this.cb.onClose(
        e.code ?? 1006,
        e.reason ?? '',
        this.closedByUs || e.code === 1000,
      );
    };
  }

  get isOpen() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  send(e: ClientEvent) {
    if (this.isOpen) this.ws!.send(JSON.stringify(e));
  }

  sendAudio(pcm: Uint8Array) {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    // Realtime audio: if the link is stalled, dropping is better than lag.
    if (
      (ws as WebSocket & { bufferedAmount?: number }).bufferedAmount! >
      MAX_SEND_BACKLOG_BYTES
    )
      return;
    ws.send(toArrayBuffer(pcm));
  }

  close(code = 1000, reason = 'client close') {
    this.closedByUs = true;
    const ws = this.ws;
    this.teardown();
    this.ws = null;
    try {
      ws?.close(code, reason);
    } catch {}
  }

  private heartbeat(ws: WebSocket) {
    if (Date.now() - this.lastPong > PING_EVERY_MS + PONG_TIMEOUT_MS) {
      this.fail(ws, 4001, 'heartbeat timeout');
      return;
    }
    this.send({ type: 'ping', t: Date.now() });
  }

  /** Treat a hung socket as dropped: report and abandon it. */
  private fail(ws: WebSocket, code: number, reason: string) {
    if (ws !== this.ws) return;
    this.teardown();
    this.ws = null;
    try {
      ws.close();
    } catch {}
    this.cb.onClose(code, reason, false);
  }

  private clearConnectTimer() {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = null;
  }

  private teardown() {
    this.clearConnectTimer();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }
}
