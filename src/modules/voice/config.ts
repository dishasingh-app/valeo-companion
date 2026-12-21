// Where the app finds valeo-voice-server (see its README).
//
// Release builds use the server deployed on Render (valeo-voice-server/render.yaml).
// Android release builds block plain ws://, so this must stay wss://.
//
// Debug builds use a server running on this Mac:
// - Android emulator or phone over USB: `npm run voice:reverse` forwards the
//   phone's localhost:8787 to this Mac, so the default works as-is.
// - Phone on Wi-Fi (incl. iPhone): set the Mac's LAN IP, which the server
//   prints on startup, e.g. 'ws://192.168.1.2:8787/voice'.
// - To try the deployed server from a debug build, set USE_DEPLOYED = true.
//
// Not a secret: the Gemini key lives only on the server.
const DEPLOYED_URL = 'wss://valeo-voice-server.onrender.com/voice';
const LOCAL_URL = 'ws://localhost:8787/voice';
const USE_DEPLOYED = false;

export const VOICE_SERVER_URL =
  __DEV__ && !USE_DEPLOYED ? LOCAL_URL : DEPLOYED_URL;

// Must match VOICE_DEMO_TOKEN on the server (Render generates it: copy it from
// the service's Environment tab). The local server leaves it unset, so it is
// only sent to the deployed one. Demo-grade, not authentication: anyone with
// the APK can extract it.
const DEPLOYED_TOKEN: string | undefined =
  'klI8MYcOp0g3J7PKuZqWowfh9+Z64ufQ4F2OLy7GsZQ=';

export const VOICE_DEMO_TOKEN: string | undefined =
  VOICE_SERVER_URL === DEPLOYED_URL ? DEPLOYED_TOKEN : undefined;
