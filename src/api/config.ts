// Where the app finds the Valeo Business server (priyanshupriyamvaleo/valeo-business).
//
// Debug builds use a server running on this Mac (`./run.sh` in that repo):
// - Emulator or phone over USB: `npm run api:reverse` (also part of
//   `npm run phone`) forwards the phone's localhost:5050 to the Mac.
// - Phone on Wi-Fi: set LOCAL_URL to the Mac's LAN IP, e.g. 'http://192.168.1.2:5050'.
// - To try the deployed server from a debug build, set USE_DEPLOYED = true.
//
// Release builds use the server deployed on Render. Android release builds
// block plain http://, so DEPLOYED_URL must stay https://.
const DEPLOYED_URL = 'https://valeo-business.onrender.com';
const LOCAL_URL = 'http://localhost:5050';
const USE_DEPLOYED = false;

export const API_BASE_URL = __DEV__ && !USE_DEPLOYED ? LOCAL_URL : DEPLOYED_URL;

// DEMO_ACCESS_KEY of the Render service (Render generates it; copy it from the
// service's Environment tab, or ask Priyanshu). Sent only to the deployed server,
// and only when creating a session. Demo-grade, not authentication: anyone with
// the APK can extract it. The local server needs none.
const DEPLOYED_DEMO_KEY: string | undefined =
  'EmA2Y+TUm6zLKJ+v3pXOPFfKPGSD2JKWFI7d8dMbecU=';

export const API_DEMO_KEY: string | undefined =
  API_BASE_URL === DEPLOYED_URL ? DEPLOYED_DEMO_KEY : undefined;
