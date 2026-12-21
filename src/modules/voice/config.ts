// Where the app finds valeo-voice-server (see its README).
//
// - Android emulator or phone over USB: `npm run voice:reverse` forwards the
//   phone's localhost:8787 to this Mac, so the default works as-is.
// - Phone on Wi-Fi (incl. iPhone): set the Mac's LAN IP, which the server
//   prints on startup, e.g. 'ws://192.168.1.2:8787/voice'.
//
// Not a secret: the Gemini key lives only on the server.
export const VOICE_SERVER_URL = 'ws://localhost:8787/voice';

// Only if the server sets VOICE_DEMO_TOKEN. Demo-grade, not authentication.
export const VOICE_DEMO_TOKEN: string | undefined = undefined;
